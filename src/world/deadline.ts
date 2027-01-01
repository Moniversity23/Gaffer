// The last day of a transfer window, hour by hour. The other clubs do their late business, the telephone rings for your men, agents call with players you could still get, and at eleven at night the doors shut.
import { clamp } from '../core/math'
import { chance, int, pick, range, rnd, shuffle } from '../core/rng'
import { level, outlook, purse } from './books'
import { comeHome, homeWage, lost } from './deals'
import { vex } from './foe'
import { fixXI } from './game'
import { mate, targets, weakSpot } from './help'
import { lapse } from './life'
import { news } from './mail'
import { agentFee, askPrice, eur, importance, interest, loanFit, loanOut, movePlayer, nice, nm, plays, shopping, wantWage, worth } from './market'
import { money, rosters, squad } from './season'
import type { Pos } from '../engine/types'
import type { Club, Dead, Player, World } from './types'

export const OPENS = 10, SHUTS = 23, LAST: [number, number] = [63, 182]
export const deadlineDay = (d: number) => LAST.includes(d)
export const hh = (h: number) => `${h}:00`
/** the day is on, and the doors are still open */
export const onNow = (w: World) => !!w.dd && !w.dd.end && w.dd.yr === w.yr && w.dd.day === w.day
type Bid = Dead['bids'][number]; type Man = Dead['men'][number]
const say = (w: World, k: Dead['log'][number]['k'], t: string, c = -1, p = -1) => { const D = w.dd!; D.log.unshift({ h: D.h, t, k, c, p }); if (D.log.length > 90) D.log.length = 90 }
/** money you have promised for men who are with the doctor */
export const promised = (w: World) => (w.dd?.men ?? []).filter(m => m.st === 'med').reduce((s, m) => s + total(w, m), 0)
/** what his agent wants. A man who comes home has none */
const agent = (w: World, m: Man) => { const p = w.P[m.pid]; return m.kind === 'loan' || (m.kind === 'free' && p.home === w.user) ? 0 : agentFee(p, m.wage, m.fee) }
/** what a man costs on the day, his agent included */
export const total = (w: World, m: Man) => m.paid ?? m.fee + agent(w, m)
export const openBids = (w: World) => (w.dd?.bids ?? []).filter(b => !b.st)
export const openMen = (w: World) => (w.dd?.men ?? []).filter(m => !m.st || m.st === 'med' || m.st === 'war')
/** something on the table that only you can answer */
export const waiting = (w: World) => openBids(w).length + (w.dd?.men ?? []).filter(m => !m.st || m.st === 'war').length

export function openDay(w: World) {
  const c = w.C[w.user]; w.dd = { yr: w.yr, day: w.day, h: OPENS, end: 0, log: [], bids: [], men: [], cash: c.cash }
  say(w, 'word', `The last day of the window. The doors shut at ${hh(SHUTS)}.`, c.id); offers(w); offers(w); if (squad(w, c.id).some(p => p.list)) calls(w, rosters(w))
}
/** the assistant and the agents: who can still come, and at what price */
function offers(w: World) {
  const D = w.dd!, c = w.C[w.user], r = w.rng; if (openMen(w).length >= 3 || D.h >= SHUTS) return; const seen = new Set(D.men.map(m => m.pid)), late = (D.h - OPENS) / (SHUTS - OPENS)
  const gap = weakSpot(w), S = squad(w, c.id, 0), low = [...S].filter(p => !p.loan).sort((a, b) => a.ovr - b.ovr)[0]; if (!low) return
  const spot = gap && chance(r, 0.7) ? gap : (() => { const pos = pick(r, S).pos as Pos, L = S.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr); return { pos, best: L[Math.min(1, L.length - 1)].ovr } })()
  const full = (p: Player) => p && !seen.has(p.id) && p.joined !== w.yr && !p.loan && p.club !== w.user
  // a man who grew up here and left for nothing calls first: he wants no fee, and he has no agent
  const H = lost(w).filter(p => full(p) && p.ovr > spot.best - 3 && p.ovr >= c.str - 6)[0], roll = H && chance(r, 0.5) ? 1 : rnd(r), kind: Man['kind'] = roll < 0.56 ? 'buy' : roll < 0.84 ? 'loan' : 'free'
  const free = Math.max(0, c.cash - promised(w)); let m: Man | null = null; const h = D.h + int(r, 2, 4)
  if (kind === 'buy') {
    const T = targets(w, spot.pos, spot.best, 8).filter(x => full(x.p) && x.p.club >= 0 && x.ask < free); if (T.length) { const x = pick(r, T.slice(0, 5)), cut = range(r, 0.78, 0.96) - late * 0.1, fee = nice(x.ask * cut); m = { pid: x.p.id, fee, wage: round(x.wage * range(r, 0.96, 1.08)), yrs: clamp(33 - x.p.age, 1, 4), kind, why: pick(r, [`${w.C[x.p.club].name} need the money tonight, so he is cheaper than usual.`, `His move to another club broke down at noon, and his bags are still packed.`, `He fell out with his coach, and they want him gone before the doors shut.`, `They have just bought a man for his place.`]), h, st: '' } }
  } else if (kind === 'loan') {
    const lv = level(c.rep), L = w.P.filter(p => full(p) && p.club >= 0 && plays(p, spot.pos) && p.ovr > spot.best && p.ovr < spot.best + 8 && p.age < 30 && importance(w, p) < 0.72 && p.ovr < lv + 7 && p.val * 0.05 < free).sort((a, b) => b.ovr - a.ovr).slice(0, 14); if (L.length) { const p = pick(r, L); m = { pid: p.id, fee: nice(p.val * range(r, 0.02, 0.06)), wage: p.wage, yrs: 0, kind, why: `${w.C[p.club].name} want him to play, and they have no place for him. He would stay until the end of the season.`, h, st: '' } }
  } else {
    if (H) m = { pid: H.id, fee: 0, wage: homeWage(w, H), yrs: 3, kind, why: 'He grew up here and he has no club. He called himself: no agent, no fee, he only wants to come home.', h, st: '' }
    else { const L = w.P.filter(p => full(p) && p.club === -1 && plays(p, spot.pos) && p.ovr > spot.best - 1 && p.age < 35 && interest(w, p, c).v > 0.35).sort((a, b) => b.ovr - a.ovr).slice(0, 5); if (L.length) { const p = pick(r, L); m = { pid: p.id, fee: 0, wage: round(wantWage(p, c)), yrs: p.age > 31 ? 1 : 2, kind, why: 'No club has him under contract. His agent is calling everybody he knows.', h, st: '' } } }
  }
  if (m && total(w, m) < free) { const p = w.P[m.pid]; D.men.unshift(m); say(w, 'word', p.home === w.user && p.club < 0 ? `${p.l} grew up here, and he wants to come home` : `${p.l} can be had. His agent has called you.`, p.club, p.id) }
}
const round = (n: number) => { const u = n > 3000 ? 50 : 5; return Math.ceil(n / u) * u }
/** clubs that ring for your men. A listed man draws calls all day; the later it gets, the more they pay and the less time you have. */
function calls(w: World, R: Player[][]) {
  const D = w.dd!, r = w.rng, me = w.C[w.user], late = (D.h - OPENS) / (SHUTS - OPENS)
  for (const p of R[w.user]) {
    if (p.loan || (p.sq === 2 && !p.list) || openBids(w).some(b => b.pid === p.id) || openBids(w).length >= 4) continue; const past = D.bids.filter(b => b.pid === p.id).length; if (past > 2) continue
    if (!chance(r, p.list ? 0.17 + late * 0.1 : (0.004 + Math.max(0, p.ovr - me.str) * 0.0016 + (p.want === 'leave' ? 0.09 : 0)) * (w.day > 100 && p.until <= w.yr + 1 ? 2.2 : 1) * (1 + late))) continue
    const v = worth(w, p), fitting = loanFit(w, p), L = w.C.filter(k => k.id !== w.user && (p.list === 2 ? fitting(k) : Math.abs(level(k.rep) - p.ovr) < 7) && k.cash > v * 1.1 && (p.list === 2 || (interest(w, p, k).v > 0.36 && purse(w, k, R[k.id]) > v * 0.9))); if (!L.length) continue
    const F = w.foe && w.foe.heat >= 35 ? L.find(k => k.id === w.foe!.club) : null, t = F && chance(r, 0.5) ? F : pick(r, L)
    ring(w, p, t, p.list === 2 ? 'loan' : 'buy', p.list === 2 ? nice(v * range(r, 0.03, 0.08)) : nice(v * range(r, p.list ? 0.84 : 0.98, p.list ? 1.06 : 1.22) * (1 + late * 0.12)))
  }
  // the man who has it in for you leaves it late
  const F = w.foe && w.foe.club >= 0 && w.foe.heat >= 40 ? w.C[w.foe.club] : null; if (F && D.h >= 17 && !D.bids.some(b => b.to === F.id) && chance(r, 0.16)) { const p = R[w.user].filter(p => !p.loan && p.sq !== 2 && p.joined !== w.yr && p.ovr >= me.str && purse(w, F) > worth(w, p) && interest(w, p, F).v > 0.3 && !openBids(w).some(b => b.pid === p.id)).sort((a, b) => a.mor - b.mor)[0]; if (p) { ring(w, p, F, 'buy', nice(worth(w, p) * range(r, 1.05, 1.3))); vex(w, 2, `He rang for ${p.l} on the last day`) } }
}
function ring(w: World, p: Player, t: Club, kind: Bid['kind'], fee: number) { const D = w.dd!; D.bids.unshift({ id: w.mid++, pid: p.id, to: t.id, fee, max: nice(fee * range(w.rng, 1, 1.3)), h: Math.min(SHUTS, D.h + 2), kind, n: 0, st: '' }); say(w, w.foe?.club === t.id ? 'foe' : 'word', kind === 'loan' ? `${t.name} want ${p.l} on loan` : `${t.name} call about ${p.l}: ${eur(fee)}${w.day > 100 && p.until <= w.yr + 1 ? '. His contract ends this summer' : ''}`, t.id, p.id) }

/** your answer to a call for one of your men */
export function reply(w: World, id: number, e: 'yes' | 'more' | 'no'): string {
  const D = w.dd, b = D?.bids.find(x => x.id === id); if (!D || !b || b.st) return ''; const p = w.P[b.pid], t = w.C[b.to]; if (!p || p.club !== w.user) { b.st = 'no'; return 'He has already gone.' }
  if (e === 'yes') { b.st = 'yes'; if (b.kind === 'loan') { money(w, w.C[w.user], 'Transfers in', b.fee); money(w, t, 'Transfers out', -b.fee); loanOut(w, p, t.id, back(w), 0) } else movePlayer(w, p, t.id, b.fee, wantWage(p, t), clamp(33 - p.age, 1, 4)); fixXI(w); D.bids.forEach(x => { if (x.pid === p.id && !x.st) x.st = 'no' }); const s = b.kind === 'loan' ? `${p.l} joins ${t.name} on loan` : `${p.l} is sold to ${t.name} for ${eur(b.fee)}`; say(w, 'you', s, t.id, p.id); return `${s}.` }
  if (e === 'more') { const a = nice(b.fee * 1.15); b.n++; if (a <= b.max) { b.fee = a; b.h = Math.min(SHUTS, D.h + 2); return `They come back with ${eur(a)}.` } b.st = 'no'; say(w, 'word', `${t.name} give up on ${p.l}`, t.id, p.id); return `${t.name} say that is too much, and hang up.` }
  b.st = 'no'; if (p.pers === 1 && t.rep > w.C[w.user].rep + 6) p.mor = clamp(p.mor - 10, 0, 100); return `You tell ${t.name} no.`
}
const back = (w: World) => Math.max(4, Math.ceil((315 - w.day) / 7))
/** you want him: the papers go out and he drives to the doctor. The answer comes with the next hour. */
export function goFor(w: World, pid: number): string {
  const D = w.dd, c = w.C[w.user], m = D?.men.find(x => x.pid === pid); if (!D || !m || (m.st && m.st !== 'war')) return ''; const p = w.P[pid]
  const fee = m.st === 'war' ? m.up! : m.fee, cost = fee + agent(w, { ...m, fee }), left = c.cash - promised(w); if (cost > left) return `You need ${eur(cost)} and have ${eur(Math.max(0, left))}.`
  m.fee = fee; m.st = 'med'; m.h = D.h; say(w, 'you', `${p.l} is on his way to the medical`, c.id, p.id); return ''
}
/** another club has offered more, and you let him go */
export function letGo(w: World, pid: number) { const D = w.dd, m = D?.men.find(x => x.pid === pid); if (!D || !m || m.st === 'med' || m.st === 'in' || m.st === 'lost') return; if (m.st === 'war') gone(w, m); else m.st = 'lost' }
function gone(w: World, m: Man) { const p = w.P[m.pid], t = w.C[m.by ?? -1]; m.st = 'lost'; if (!t || !p || p.club === w.user) return; if (m.kind === 'loan') loanOut(w, p, t.id, back(w), 0); else movePlayer(w, p, t.id, m.kind === 'free' ? 0 : m.up ?? m.fee, wantWage(p, t), m.yrs || 2); const foe = w.foe?.club === t.id; if (foe) vex(w, -4, `He took ${p.l} from under your nose`); say(w, foe ? 'foe' : 'deal', foe ? `${w.foe!.name} gets ${p.l}, the man you wanted` : `${p.l} chooses ${t.name}`, t.id, p.id) }
function sign(w: World, m: Man) {
  const D = w.dd!, c = w.C[w.user], p = w.P[m.pid], from = p.club, af = agent(w, m)
  if (c.cash < m.fee + af || (m.kind === 'free' ? from !== -1 : from < 0 || from === c.id || !!p.loan)) { m.st = 'lost'; say(w, 'word', `The ${p.l} move is off`, c.id, p.id); return }
  if (m.kind === 'loan') { money(w, c, 'Transfers out', -m.fee); money(w, w.C[from], 'Transfers in', m.fee); loanOut(w, p, c.id, back(w), 0, nice(askPrice(w, p, c) * 1.15)) } else if (m.kind === 'free' && p.home === c.id) comeHome(w, p); else { movePlayer(w, p, c.id, m.fee, m.wage, m.yrs, { free: m.kind === 'free' }); money(w, c, 'Agents and bonuses', -af); if (p.buy) p.buy.paid += af; if (p.age < 18) p.sq = 2 }
  m.st = 'in'; m.h = D.h; m.paid = m.fee + af; fixXI(w); say(w, 'you', `Done! ${p.l} signs ${m.kind === 'loan' ? 'on loan' : m.fee ? `for ${eur(m.fee)}` : 'on a free transfer'}`, c.id, p.id)
}
/** what the doctor and the other clubs say about the men you went for */
function medicals(w: World) {
  const D = w.dd!, r = w.rng, end = D.h >= SHUTS
  for (const m of D.men) {
    const p = w.P[m.pid]; if (m.st === 'war' && D.h > m.h) { gone(w, m); continue } if (m.st !== 'med') { if (!m.st && (D.h >= m.h || end || p.club === w.user)) { m.st = 'lost'; if (p.club !== w.user) say(w, 'word', `${p.l} stays where he is`, p.club, p.id) } continue }
    const x = rnd(r); if (m.up || end || x < 0.8) { if (end && x > 0.94) { m.st = 'lost'; say(w, 'word', `The papers for ${p.l} came one minute too late`, w.user, p.id) } else sign(w, m); continue }
    if (x < 0.87) { m.st = 'lost'; say(w, 'word', `${p.l} fails the medical. The move is off.`, w.user, p.id); continue }
    const F = w.foe && w.foe.club >= 0 && w.foe.heat >= 30 ? w.C[w.foe.club] : null, me = w.C[w.user], ok = (k: Club) => k.id !== w.user && k.id !== p.club && Math.abs(k.rep - me.rep) < 16 && purse(w, k) > m.fee * 1.15 && interest(w, p, k).v > 0.36, by = F && ok(F) ? F : pick(r, w.C.filter(ok)); if (!by) { sign(w, m); continue }
    m.st = 'war'; m.by = by.id; m.up = nice(Math.max(m.fee * range(r, 1.08, 1.2), m.fee + 1000)); m.h = D.h; say(w, by === F ? 'foe' : 'word', by === F ? `${w.foe!.name} has called ${p.l} and offered more` : `${by.name} offer more for ${p.l}`, by.id, p.id); if (by === F) vex(w, 4, `He tried to take ${p.l} on the last day`)
  }
}
/** the others: half the clubs do something today, most of them late */
function others(w: World, R: Player[][]) {
  const D = w.dd!, r = w.rng, me = w.C[w.user], late = (D.h - OPENS) / (SHUTS - OPENS), mine = new Set(openMen(w).map(m => m.pid)), base = (D.day < 100 ? 0.09 : 0.065) * (0.45 + late * 1.2), got: { t: string; c: number; p: number; v: number; f: boolean }[] = []
  for (const c of shuffle(r, w.C.filter(c => c.id !== w.user && chance(r, base + (w.foe?.club === c.id && w.foe.heat > 30 ? 0.05 : 0))))) {
    const d = shopping(w, c, R, true, -1.2); if (!d) continue; if (mine.has(d.p.id)) { const m = D.men.find(m => m.pid === d.p.id)!; m.st = 'lost'; say(w, 'word', `${d.p.l} has signed for ${c.name} instead`, c.id, d.p.id); continue }
    const F = w.foe?.club === c.id, near = c.nat === me.nat && c.tier === me.tier; got.push({ t: `${c.name} ${pick(r, ['sign', 'sign', 'land', 'get'])} ${nm(d.p)}${d.from >= 0 ? ` from ${w.C[d.from].name}` : ''}${d.fee ? ` for ${eur(d.fee)}` : ' on a free transfer'}`, c: c.id, p: d.p.id, v: d.fee + (F ? 1e9 : near ? 2e7 : c.nat === me.nat ? 5e6 : 0), f: F })
  }
  got.sort((a, b) => b.v - a.v).slice(0, 4).reverse().forEach(x => say(w, x.f ? 'foe' : 'deal', x.t, x.c, x.p))
}
const COLOR = ['Fans are waiting at the gate for news', 'The fax machine has run out of paper', 'Reporters are eating cold pizza outside the ground', 'A black car has driven in. Nobody saw who was inside', 'The lights are still on in the chairman’s office', 'Two agents are shouting at each other in the car park', 'Somebody has seen a player at the airport, or a man who looks like him']
/** one hour later */
export function hour(w: World) {
  const D = w.dd; if (!D || D.end) return; D.h++; const R = rosters(w)
  medicals(w); for (const b of D.bids) if (!b.st && (D.h >= b.h || w.P[b.pid]?.club !== w.user)) { b.st = 'no'; if (w.P[b.pid]?.club === w.user) say(w, 'word', `${w.C[b.to].name} stop waiting for ${w.P[b.pid].l}`, b.to, b.pid) }
  if (D.h >= SHUTS) { others(w, R); shut(w); return }
  others(w, R); calls(w, R); if (chance(w.rng, 0.62)) offers(w); if (chance(w.rng, 0.2)) say(w, 'word', pick(w.rng, COLOR), w.user)
}
/** eleven o'clock */
function shut(w: World) { const D = w.dd!; D.men.forEach(m => { if (m.st === 'war' || !m.st || m.st === 'med') m.st = 'lost' }); D.bids.forEach(b => { if (!b.st) b.st = 'no' }); D.end = 1; lapse(w); fixXI(w); say(w, 'word', 'The doors are shut. The window is closed.', w.user); const s = sum(w); if (s.into.length + s.out.length) news(w, `${w.C[w.user].name}: ${s.into.length} in and ${s.out.length} out on the last day of the window`, 'transfer', w.user) }
/** the things on the table right now, each with a key of its own: a call, a man who can be had, a club that has offered more */
export const table = (w: World) => [...openBids(w).map(b => 'b' + b.id + b.n), ...(w.dd?.men ?? []).filter(m => !m.st || m.st === 'war').map(m => (m.st || 'new') + m.pid)]
/** go on hour by hour until something needs you, or to the end of the day */
export function run(w: World, all = false) {
  const D = w.dd; if (!D) return; let n = 0
  while (!D.end && n++ < 20) {
    if (all && w.help?.deals && mate(w)) for (const b of openBids(w)) { const p = w.P[b.pid]; if (b.kind === 'loan' || (p?.list === 1 && b.fee >= worth(w, p) * 0.92)) reply(w, b.id, 'yes') }
    const was = new Set(table(w)); hour(w); if (!all && table(w).some(k => !was.has(k))) return
  }
}
/** what came of the day */
export function sum(w: World) {
  const D = w.dd!, into = D.men.filter(m => m.st === 'in'), out = D.bids.filter(b => b.st === 'yes'), F = D.log.filter(l => l.k === 'foe' && /sign|land|gets? /.test(l.t))
  return { into, out, spent: into.reduce((s, m) => s + total(w, m), 0), got: out.reduce((s, b) => s + b.fee, 0), foe: F, deals: D.log.filter(l => l.k === 'deal').length, look: outlook(w, w.C[w.user]) }
}
/** the morning after, for the letter */
export function morning(w: World): string {
  const D = w.dd; if (!D || D.yr !== w.yr) return ''; const s = sum(w), n = (l: { pid: number }[]) => l.map(x => w.P[x.pid]?.l).filter(Boolean).join(', ')
  return [s.into.length ? `You signed ${n(s.into)} on the last day.` : '', s.out.length ? `${n(s.out)} left.` : '', s.foe[0] ? `${s.foe[0].t}.` : ''].filter(Boolean).join(' ')
}
