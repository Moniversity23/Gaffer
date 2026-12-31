import { clamp } from '../core/math'
import type { MatchTeam, Pos } from '../engine/types'
import { FORMATIONS } from '../engine/tactics'
import { places, seldom, startExtra } from './extra'
import { comp, inDays, nextFx } from './game'
import { mail } from './mail'
import { nm } from './market'
import { eff, fit, pickXI, squad } from './season'
import type { Order, Player, World } from './types'

/**
 * What you have asked of your assistant. He keeps to it when he picks the team, on the bench of every match you do not watch, and in his advice.
 * About one man: 'min' (more minutes: from the start, off the bench, or as he sees fit), 'key' (in the team whenever he is fit), 'easy' (go easy on him).
 * About the team: 'cup', 'lead', 'tired', 'kid', 'card', 'extra'.
 */
export const MAN: { k: string; n: string; d: string; v?: [string, string][] }[] = [
  { k: 'min', n: 'Give him more minutes', d: 'For his development, or to find his form. He gets a third to a half of the minutes, more if the others are weak.', v: [['any', 'As he sees fit'], ['start', 'From the start'], ['sub', 'Off the bench']] },
  { k: 'key', n: 'Always in the team', d: 'He starts every match he is fit for.' },
  { k: 'easy', n: 'Go easy on him', d: 'He starts only when he is fresh, and comes off after an hour.' },
  { k: 'out', n: 'Leave him out', d: 'He is not picked at all, unless there is nobody else. For a man you want to sell, or who needs to think.' },
]
export const TEAM: { k: string; n: string; d: string; v?: [string, string][] }[] = [
  { k: 'cup', n: 'Rest the best in cup games', d: 'The others play in the cups, unless the other team is stronger than yours or it is a final.' },
  { k: 'lead', n: 'Young players on when we lead', d: 'With two goals in hand, the under-21s on the bench get the last half hour.' },
  { k: 'kid', n: 'One of our own boys on the bench', d: 'The best boy from the youth team sits with the first team every match, and gets a few minutes when it is safe.' },
  { k: 'tired', n: 'No tired players from the start', d: 'Nobody starts below this much energy, if there is someone to take his place.', v: [['70', '70%'], ['75', '75%'], ['80', '80%'], ['85', '85%']] },
  { k: 'card', n: 'Take off men with a yellow card', d: 'Once we are level or ahead after an hour, before they get a second one.' },
  { k: 'extra', n: 'Keep intense training full', d: 'When a place is free, he sends the player who has most to gain and seldom plays.' },
]
export const mate = (w: World) => w.staff.filter(s => s.kind === 'assistant').sort((a, b) => b.skill - a.skill)[0]
const abs = (w: World) => w.yr * 364 + w.day, total = (w: World) => w.me.w + w.me.d + w.me.l
export const orderOn = (w: World, k: string, pid = 0) => w.ord?.find(o => o.k === k && o.pid === pid)
/** what holds now: orders for men who have left are over, and without an assistant nobody carries them out */
const live = (w: World) => (mate(w) ? (w.ord ?? []).filter(o => !o.pid || (w.P[o.pid]?.club === w.user)) : [])
/** give an order, change it (another `v`), or take it back (`v` null). One man has one order at a time. */
export function order(w: World, k: string, pid: number, v: string | null): string {
  const was = orderOn(w, k, pid), p = pid ? w.P[pid] : null, L = (w.ord ?? []).filter(o => (pid ? o.pid !== pid : o.k !== k || o.pid))
  if (v !== null) L.push(was ? { ...was, v } : { k, pid, v, yr: w.yr, day: w.day, g: total(w), ap: p?.st.ap ?? 0, min: p?.st.min ?? 0, ovr: p?.ovr ?? 0 }); w.ord = L
  const who = mate(w)?.name ?? 'Your assistant'; return v === null ? 'Taken back' : p ? `${who} will see to ${p.l}` : `${who} will see to it`
}
/** how it has gone since you asked */
export function since(w: World, o: Order) {
  const p = w.P[o.pid], g = Math.max(0, total(w) - o.g), min = p ? Math.max(0, p.st.min - o.min) : 0, ap = p ? Math.max(0, p.st.ap - o.ap) : 0
  return { g, ap, min, share: g ? clamp(min / (g * 90), 0, 1) : 0, up: p ? p.ovr - o.ovr : 0 }
}
/** a new season counts from nought */
export function ordersSeason(w: World) { for (const o of w.ord ?? []) { const p = w.P[o.pid]; if (o.pid && p) { o.yr = w.yr; o.day = 0; o.g = total(w); o.ap = 0; o.min = 0 } } w.ord = (w.ord ?? []).filter(o => !o.pid || w.P[o.pid]?.club === w.user || w.P[o.pid]?.loan?.from === w.user) }

/** is this the day a man with an order should start? */
function due(w: World, o: Order, p: Player, gap: number): boolean {
  if (o.k === 'key') return p.cond > 62; if (o.k !== 'min' || o.v === 'sub' || p.cond < 70) return false
  const s = since(w, o); return o.v === 'start' ? s.g < 1 || s.share < 0.5 || (gap >= 4 && s.share < 0.7) : (gap >= 3 && s.share < 0.6) || (s.g > 1 && s.share < 0.25)
}
const next = (w: World) => { const f = nextFx(w), c = w.C[w.user]; if (!f) return null; const o = w.C[f.h === c.id ? f.a : f.h], k = comp(w, f).k; return { f, n: f.day - w.day, gap: c.str - o.str + (f.h === c.id && !f.n ? 1.5 : 0), cup: (k === 'cup' || k === 'friendly') && !f.n, opp: o } }
/** how your orders change the way he sees a man when he picks the eleven for the next match */
export function seen(w: World): ((p: Player) => Player) | null {
  const L = live(w), N = next(w); if (!L.length || !N) return null
  const by = new Map(L.filter(o => o.pid).map(o => [o.pid, o])), T = (k: string) => L.find(o => !o.pid && o.k === k), rest = T('cup') && N.cup && N.gap > -1, low = +(T('tired')?.v ?? 0), top = rest ? new Set(squad(w, w.user).filter(p => fit(p) && p.sq !== 2).sort((a, b) => b.ovr - a.ovr).slice(0, 11).map(p => p.id)) : null
  return p => {
    const o = by.get(p.id); let d = 0; if (o) { if (due(w, o, p, N.gap)) d += o.k === 'key' ? 40 : 25; else if (o.k === 'easy') d -= p.cond < 88 ? 14 : 3; else if (o.k === 'out') d -= 60 }
    if (top?.has(p.id) && d < 20 && p.pos !== 'GK') d -= 14; if (top?.has(p.id) && d < 20 && p.pos === 'GK') d -= 8; if (low && p.cond < low && d < 30) d -= 22
    return d || (o && p.sq === 2) ? { ...p, ovr: clamp(p.ovr + d, 20, 130), sq: 0 } : p
  }
}
/** the men who must sit on the bench if they do not start: the ones you want on, and a boy of your own */
function benched(w: World, xi: number[], day: (p: Player) => Player): number[] {
  const L = live(w), ok = (p?: Player) => p && !xi.includes(p.id) && fit(day(p)) && !p.loan === (p.loan?.from !== w.user), out = L.filter(o => o.k === 'min' && ok(w.P[o.pid])).map(o => o.pid)
  if (L.some(o => o.k === 'kid')) { const k = squad(w, w.user).filter(p => ok(p) && p.age <= 20 && p.pos !== 'GK' && (p.sq === 2 || p.ac || p.home === w.user)).sort((a, b) => b.ovr - a.ovr)[0]; if (k && !out.includes(k.id)) out.push(k.id) }
  return out
}
function sit(w: World, xi: number[], bench: number[], day: (p: Player) => Player): number[] {
  const must = benched(w, xi, day), b = bench.filter(id => !xi.includes(id) && !must.includes(id)), gk = b.filter(id => w.P[id]?.pos === 'GK').slice(0, 1), rest = b.filter(id => !gk.includes(id))
  return [...gk, ...must, ...rest].slice(0, 9)
}
const inThen = (w: World) => { const N = next(w), n = N ? N.n : 0; return (p: Player) => inDays(w, p, n) }
/** the assistant's own eleven, with everything you asked for. Boys of the youth team wait until you send them up, unless he runs out of men */
export function pickFor(w: World) { const c = w.C[w.user], day = inThen(w), see = seen(w), all = squad(w, c.id).map(day).map(see ?? (p => p)), men = all.filter(p => p.sq !== 2 && !orderOn(w, 'out', p.id)), s = pickXI(men.filter(fit).length > 13 ? men : all, c.tac.formation); return see || live(w).length ? { xi: s.xi, bench: sit(w, s.xi, s.bench, day) } : s }
/**
 * On the day of a match, when you pick the team yourself: he makes only the changes you asked for, and tells you which.
 * You can still undo them before the match.
 */
export function carryOut(w: World): string[] {
  const c = w.C[w.user], N = next(w), out: string[] = [], L = live(w); if (!L.length || !N || c.xi.length !== 11) return out
  const F = FORMATIONS[c.tac.formation], see = seen(w)!, day = inThen(w), v = (p: Player | undefined, pos: Pos) => (p ? eff(see(day(p)), pos) : 0), S = squad(w, c.id).filter(p => fit(day(p)) && !(p.loan && p.loan.from === w.user))
  if (L.some(o => o.k === 'cup') && N.cup && N.gap > -1) { const s = pickFor(w), was = new Set(c.xi), n = s.xi.filter(i => !was.has(i)).length; c.xi = s.xi; c.bench = s.bench; if (n) out.push(`${n} change${n > 1 ? 's' : ''} for the cup, to rest the best`) }
  else for (let i = 0; i < 5; i++) { // the swap that helps your orders most, one after another
    let b: { s: number; p: Player; g: number } | null = null; for (const p of S) { if (c.xi.includes(p.id)) continue; const q = see(day(p)); for (let s = 0; s < 11; s++) { if ((F[s].pos === 'GK') !== (p.pos === 'GK')) continue; const now = w.P[c.xi[s]], asked = q.ovr > p.ovr + 5 || (now && see(day(now)).ovr < now.ovr - 2); if (!asked) continue; if (eff(p, F[s].pos) < p.ovr * 0.8) continue; const g = v(p, F[s].pos) - v(now, F[s].pos); if (g > 4 && (!b || g > b.g)) b = { s, p, g } } }
    if (!b) break; const old = w.P[c.xi[b.s]]; c.xi = c.xi.map((id, s) => (s === b!.s ? b!.p.id : id)); c.bench = [...c.bench.filter(x => x !== b!.p.id), ...(old && fit(day(old)) ? [old.id] : [])]; out.push(`${b.p.l} starts for ${old?.l ?? 'nobody'}`)
  }
  const was = new Set(c.bench); c.bench = sit(w, c.xi, c.bench, day); for (const id of c.bench) if (!was.has(id)) out.push(`${w.P[id].l} is on the bench`)
  return out
}
/** before the match: what your orders will mean for it, in one line. Nothing is changed here. */
export function ahead(w: World): string {
  const c = w.C[w.user], xi = c.xi, b = c.bench, N = next(w), L = live(w); if (!L.length || !N) return ''
  const did = N.n > 0 ? carryOut(w) : [], out = did.filter(s => s.includes('for the cup')), day = inThen(w)
  for (const o of L) { const p = w.P[o.pid]; if (!o.pid || !p || o.k === 'out') continue; const on = c.xi.includes(p.id), sub = c.bench.includes(p.id); if (o.k === 'easy') { if (on) out.push(`${p.l} should come off after an hour`) } else if (!fit(day(p))) out.push(`${p.l} cannot play in this one`); else if (on) { if (N.n > 0) out.push(`${p.l} starts`) } else if (o.k === 'min' && sub) out.push(N.n > 0 ? `${p.l} is on the bench and should come on after an hour` : `${p.l} should come on after an hour`) }
  c.xi = xi; c.bench = b; const say = out.slice(0, 3).join(', '); return say ? `${N.n > 0 ? 'As you asked' : 'Do not forget'}: ${say}.` : ''
}
/** what he will do during the match */
export function wishes(w: World, T: MatchTeam): MatchTeam['wish'] {
  const L = live(w); if (!L.length) return undefined; const on: [number, number][] = [], off: number[] = [], ix = (id: number) => T.players.findIndex(p => p.id === id)
  for (const o of L) { const i = o.pid ? ix(o.pid) : -1; if (i < 0) continue; if (o.k === 'min' && i >= 11) on.push([o.pid, o.v === 'any' ? 65 : 60]); if (o.k === 'easy' && i < 11) off.push(o.pid) }
  const t = (k: string) => L.some(o => !o.pid && o.k === k), kids = T.players.slice(11).filter(p => { const q = w.P[p.id]; return p.pos !== 'GK' && ((t('lead') && q.age < 21) || (t('kid') && q.age <= 20 && (q.sq === 2 || !!q.ac))) }).map(p => p.id)
  return on.length || off.length || kids.length || t('card') ? { on, off, kids, card: t('card') } : undefined
}
/** every week: free places in intense training, if you asked for that. Every five weeks: how it goes */
export function ordersWeek(w: World) {
  const L = live(w), h = mate(w); if (!L.length || !h) return
  if (L.some(o => o.k === 'extra')) { const went: Player[] = []; while ((w.xt?.length ?? 0) < places(w)) { const p = seldom(w).find(x => !went.includes(x) && !startExtra(w, x)); if (!p) break; went.push(p) } if (went.length) mail(w, 'coach', `${went.length > 1 ? `${went.length} players` : went[0].l} in intense training`, `${went.map(nm).join(', ')} start${went.length > 1 ? '' : 's'} six weeks of extra work. You asked me to keep the places full.`, { who: went[0].id, from: h.name }) }
  if (Math.floor(w.day / 7) % 5 !== 3 || w.day > 316) return
  const men = L.filter(o => o.pid && o.k !== 'easy' && o.k !== 'out' && since(w, o).g > 1 && abs(w) - (o.yr * 364 + o.day) >= 21), say = men.map(o => word(w, o)).filter(Boolean)
  if (say.length) mail(w, 'coach', say.length > 1 ? 'The players you asked about' : `${w.P[men[0].pid].l}: how it goes`, say.join(' '), { who: men[0].pid, from: h.name })
}
/** one sentence or two about a man you asked about */
export function word(w: World, o: Order): string {
  const p = w.P[o.pid], s = since(w, o); if (!p || p.club !== w.user) return ''; if (o.k === 'out') return `${p.l} is not picked, as you asked.`; if (!s.g) return `${p.l}: no match since you asked.`
  const r = p.form.length ? p.form.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, p.form.length) : 0, base = `${p.l} has played in ${Math.min(s.ap, s.g)} of ${s.g} match${s.g > 1 ? 'es' : ''}, ${Math.round(s.min)} minutes`
  const up = s.up > 0 ? ` and has gone from ${o.ovr} to ${p.ovr}` : '', then = p.inj > 0 ? ` He is out for ${Math.ceil(p.inj / 7)} more week${p.inj > 7 ? 's' : ''}.` : s.ap < 1 ? ' I have not found the right moment yet.' : r >= 7.1 ? ` At ${r.toFixed(1)} lately, he has earned his place.` : r && r < 6.1 ? ` It is hard for him at this level, ${r.toFixed(1)} lately. A loan might teach him more.` : ' He does what we ask.'
  return `${base}${up}.${then}`
}
