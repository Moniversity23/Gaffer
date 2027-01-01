// Your assistant. Looks at the team, the next opponent, the contracts and the books every day, says in plain words what matters most, and does the jobs you hand over.
import { clamp } from '../core/math'
import { FORMATIONS } from '../engine/tactics'
import { Match } from '../engine/match'
import { asked, bestSub } from '../engine/coach'
import type { Tactics } from '../engine/types'
import { CAMPS, campBar, campCost, campFit } from './biz'
import { outlook, WEEKS } from './books'
import { comeHome, ending, GROWN, hand, homeWage, lost, moveUp } from './deals'
import { act, autoXI, inDays, nextFx } from './game'
import { answer } from './life'
import { WORK } from './extra'
import { inExtra } from './extra'
import { momentView, MOMENTS } from './moments'
import { carryOut, order, orderOn } from './orders'
import { loadOf } from './heal'
import { mail } from './mail'
import { agentFee, askPrice, endLoan, eur, going, interest, nm, plays, roots, wantWage, worth } from './market'
import { odds, tip } from './progress'
import { eff, fit, money, squad, tradeDays, canTrade } from './season'
import type { Msg, Player, Staff, World } from './types'

export type Job = 'team' | 'train' | 'renew' | 'deals' | 'mail'
export const JOBS: [Job, string, string][] = [
  ['team', 'Pick the team', 'The best fit eleven before every match. You can still change it.'],
  ['train', 'Look after the young players', 'Training that suits each one, and those who are ready move up to the first team.'],
  ['renew', 'Look after the contracts', 'First team, youth team and men on loan: whoever is worth keeping gets a new deal at a fair wage in good time. You hear about the others before they go.'],
  ['deals', 'Sell the players you list', 'A good offer for a man on your transfer list is accepted at once.'],
  ['mail', 'Answer the small letters', 'Rows, school visits and the like. The big decisions still come to you.'],
]
/** one piece of advice. `to` opens a page, `act` is something that can be done with one tap. */
export interface Tip { k: string; ic: string; n: number; t: string; b: string; who?: number; to?: { tab?: 'squad' | 'club' | 'market' | 'world'; sub?: string; page?: string; id?: number }; act?: { n: string; k: string; a?: number; b?: number } }
const PLACE: Record<string, string> = { GK: 'in goal', CB: 'at centre-back', LB: 'at left-back', RB: 'at right-back', DM: 'in front of the defence', CM: 'in midfield', AM: 'behind the striker', LM: 'on the left', RM: 'on the right', LW: 'on the left wing', RW: 'on the right wing', ST: 'up front' }
const MAN: Record<string, string> = { GK: 'goalkeeper', CB: 'centre-back', LB: 'left-back', RB: 'right-back', DM: 'defensive midfielder', CM: 'midfielder', AM: 'attacking midfielder', LM: 'left midfielder', RM: 'right midfielder', LW: 'left winger', RW: 'right winger', ST: 'striker' }
export const mate = (w: World): Staff | undefined => w.staff.filter(s => s.kind === 'assistant').sort((a, b) => b.skill - a.skill)[0]
const abs = (w: World) => w.yr * 364 + w.day

// ───────── the team ─────────
export interface Swap { i: number; off: Player | null; on: Player; was: number; now: number; why: 'out' | 'tired' | 'better' }
/** how many days your men still have before the next match */
export const restDays = (w: World) => { const f = nextFx(w); return f ? Math.max(0, f.day - w.day) : 0 }
/** your men as they will be on the day of the next match */
export const forDay = (w: World, n = restDays(w)) => (p: Player) => inDays(w, p, n)
/** every man who could take a place in the next match, the best fit first */
export function takers(w: World, i: number, see = forDay(w)): { p: Player; v: number; bench: boolean }[] {
  const c = w.C[w.user], s = FORMATIONS[c.tac.formation][i]; if (!s) return []
  return squad(w, c.id).map(see).filter(p => !c.xi.includes(p.id) && fit(p) && (p.sq !== 2 || p.ovr > 58 || c.bench.includes(p.id)) && (p.pos === 'GK') === (s.pos === 'GK')).map(p => ({ p, v: eff(p, s.pos), bench: c.bench.includes(p.id) })).sort((a, b) => b.v - a.v)
}
/** changes that would make the team for the next match stronger, the biggest gain first, nobody twice, and never against what you asked for. A better assistant sees smaller differences. */
export function swaps(w: World, skill = mate(w)?.skill ?? 0): Swap[] {
  const c = w.C[w.user], F = FORMATIONS[c.tac.formation], gap = 6.5 - skill * 0.05, see = forDay(w), all: Swap[] = [], out: Swap[] = []
  F.forEach((s, i) => { const q = w.P[c.xi[i]], p = q ? see(q) : null, ok = !!p && p.club === c.id && fit(p), was = ok ? eff(p, s.pos) : 0; if (ok && (orderOn(w, 'min', p.id) || orderOn(w, 'key', p.id))) return; for (const b of takers(w, i, see).slice(0, 12)) if (!(ok && orderOn(w, 'out', b.p.id)) && b.v - was > (ok ? gap : -1)) all.push({ i, off: p, on: b.p, was, now: b.v, why: !ok ? 'out' : p.cond < 74 && b.v - was < (88 - p.cond) * 0.4 ? 'tired' : 'better' }) })
  for (const x of all.sort((a, b) => b.now - b.was - (a.now - a.was))) if (!out.some(o => o.i === x.i || o.on.id === x.on.id)) out.push(x)
  return out
}
/** two men change places: one of the eleven and anyone else at the club */
export function trade(w: World, i: number, on: number) {
  const c = w.C[w.user], off = c.xi[i], xi = [...c.xi], b = c.bench.indexOf(on), can = !!off && fit(forDay(w)(w.P[off])); xi[i] = on; c.xi = xi
  if (b >= 0) c.bench = can ? c.bench.map(x => (x === on ? off : x)) : c.bench.filter(x => x !== on); else if (can) c.bench = [off, ...c.bench].slice(0, 9)
}
const swapText = (s: Swap, pos: string) => s.why === 'out' ? `${s.off ? `${s.off.l} cannot play` : 'The place is empty'}. ${s.on.l} rates ${Math.round(s.now)} ${PLACE[pos]}.` : s.why === 'tired' ? `${s.off!.l} will have only ${Math.round(s.off!.cond)}% energy for the next match. ${s.on.l} rates ${Math.round(s.now)} there, against ${Math.round(s.was)}.` : `${s.on.l} rates ${Math.round(s.now)} there, against ${Math.round(s.was)} for ${s.off!.l}.`

// ───────── the plan ─────────
const same = (a: Tactics, b: Tactics) => a.formation === b.formation && a.line === b.line && a.press === b.press && a.focus === b.focus && a.mentality === b.mentality && a.passing === b.passing
/** how you usually set up, as somebody who watched your last six games would put it: the commonest shape, and the middle of every instruction */
export function usualPlan(w: World): Tactics {
  const c = w.C[w.user], H = w.habit ?? []; if (H.length < 2) return c.tac
  const mode = <K extends keyof Tactics>(k: K) => { const n = new Map<Tactics[K], number>(); H.forEach((t, i) => n.set(t[k], (n.get(t[k]) ?? 0) + 1 + i * 0.05)); return [...n].sort((a, b) => b[1] - a[1])[0][0] }, t = { ...H[H.length - 1] }
  for (const k of ['formation', 'mentality', 'press', 'line', 'passing', 'focus', 'width', 'tempo'] as const) (t as any)[k] = mode(k); return t
}
/** the other coach has prepared for the team you were, and you are playing as another one */
export const surprise = (w: World) => (w.habit?.length ?? 0) >= 3 && !same(usualPlan(w), w.C[w.user].tac)
/** a plan for one match: your usual instructions come back after it */
export function planFor(w: World, x: Partial<Tactics>) {
  const c = w.C[w.user], was = { ...w.once?.was }, now = { ...w.once?.now }; for (const k of Object.keys(x) as (keyof Tactics)[]) if (c.tac[k] !== x[k]) { if (!(k in was)) (was as any)[k] = c.tac[k]; (now as any)[k] = x[k] }
  if (!Object.keys(now).length) return; w.once = { was, now }; c.tac = { ...c.tac, ...x }
}
export function planOver(w: World) { const o = w.once, c = w.C[w.user]; if (!o) return; const t = { ...c.tac } as any; for (const k of Object.keys(o.now) as (keyof Tactics)[]) if (t[k] === o.now[k]) t[k] = o.was[k]; c.tac = t; delete w.once }

// ───────── men worth having ─────────
/** the place in the team that lags furthest behind the rest */
export function weakSpot(w: World): { pos: Player['pos']; best: number } | null {
  const c = w.C[w.user], S = squad(w, c.id).filter(p => p.sq !== 2), need = new Map<Player['pos'], number>(); for (const s of FORMATIONS[c.tac.formation]) need.set(s.pos, (need.get(s.pos) ?? 0) + 1)
  let b: { pos: Player['pos']; best: number } | null = null, g = 2; for (const [pos, n] of need) { const L = S.filter(p => p.pos === pos || p.alt.includes(pos)).sort((x, y) => y.ovr - x.ovr), v = L[n - 1]?.ovr ?? 40, d = c.str + 1 - v + (L.length <= n ? 1.5 : 0); if (d > g) { g = d; b = { pos, best: v } } } return b
}
/** before you buy, look at home: a boy from the youth team, a man out on loan, or one who grew up here and has no club now */
export function homeMan(w: World, pos: Player['pos'], best: number): { p: Player; k: 'up' | 'back' | 'home' } | null {
  const L = [...squad(w, w.user, 2).filter(p => !p.loan && p.age >= 16 && p.ovr > best - 2).map(p => ({ p, k: 'up' as const })), ...(canTrade(w) ? w.P.filter(p => p?.loan?.from === w.user && p.ovr > best).map(p => ({ p, k: 'back' as const })) : []), ...lost(w).filter(p => p.ovr > best).map(p => ({ p, k: 'home' as const }))].filter(x => plays(x.p, pos) && !x.p.inj)
  return L.sort((a, b) => b.p.ovr - a.p.ovr)[0] ?? null
}
/** men you can pay for who would come and who are better than what you have */
export function targets(w: World, pos: Player['pos'], min: number, n = 3): { p: Player; ask: number; wage: number }[] {
  const c = w.C[w.user], L = outlook(w, c), room = Math.max(0, Math.min(c.cash * 0.85, L.end > 0 ? c.cash : c.cash * 0.5))
  const up = (p: Player) => p.ovr + Math.max(0, p.pot - p.ovr) * (p.age < 24 ? 0.3 : 0), all = w.P.filter(p => p && plays(p, pos) && p.club !== c.id && p.club !== -2 && !p.loan && p.ovr > min && p.ovr < min + 14 && p.age < 32 && (p.club < 0 || p.val < room * 1.1)).sort((a, b) => up(b) - up(a))
  // the best eight who would come, then the one who gives most for the money: all of what you can spend has to buy eight points more
  const L8: { p: Player; ask: number; wage: number; q: number }[] = []; for (const p of [...all.slice(0, 120), ...all.filter(p => p.club < 0).slice(0, 12)]) { if (L8.length >= 24) break; if (L8.some(x => x.p === p) || interest(w, p, c).v < 0.42) continue; const wage = wantWage(p, c), ask = p.club < 0 ? agentFee(p, wage, 0) : askPrice(w, p, c); if (ask > room || (L.left && L.end - ask - wage * L.left < -c.cash * 0.1)) continue; L8.push({ p, ask, wage, q: up(p) - (8 * (ask + (wage * WEEKS) / 2)) / Math.max(1, room) }) }
  return L8.sort((a, b) => b.q - a.q).slice(0, n).map(({ p, ask, wage }) => ({ p, ask, wage }))
}

// ───────── what matters most today ─────────
let memo: { k: string; v: Tip[] } = { k: '', v: [] }
/** the assistant's list, the most pressing thing first */
export function counsel(w: World): Tip[] {
  const c = w.C[w.user], h = mate(w); if (!c) return []
  if (!h) return [{ k: 'hire', ic: 'aide', n: 5, t: 'You have no assistant', b: 'A good one warns you about tired legs, contracts and money, and can take whole jobs off your hands.', to: { tab: 'club', sub: 'staff' } }]
  const key = [w.seed, w.yr, w.day, w.user, w.mid, c.xi.join(), c.bench.join(), JSON.stringify(c.tac), Math.round(c.cash / 1e3), h.id, w.short.length, w.training.load, w.training.focus, JSON.stringify([w.help ?? 0, w.ord ?? 0, w.xt?.length ?? 0, w.dl?.hand.length ?? 0, w.dl?.go.length ?? 0, Object.keys(w.dl?.no ?? {}).length]), Object.keys(c.biz?.offers ?? {}).length, w.P.length, squad(w, c.id).map(p => p.sq + '' + p.until + p.list).join('')].join('|'); if (memo.k === key) return memo.v
  const T: Tip[] = [], S = squad(w, c.id), A = S.filter(p => p.sq !== 2 && !p.loan), f = nextFx(w), opp = f ? w.C[f.h === c.id ? f.a : f.h] : null, near = f ? f.day - w.day : 99, F = FORMATIONS[c.tac.formation], L = outlook(w, c), sk = h.skill, open = canTrade(w), wd = tradeDays(w), soon = open || -wd < 30, lg = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id)), games = lg?.table.find(r => r.t === c.id)?.p ?? 0
  // the team
  const X = swaps(w, sk), far = Math.max(0, Math.min(near, 9) - 3) * 5; if (f && !w.help?.team) { if (X.length >= 3) T.push({ k: 'xi', ic: 'squad', n: 88 - far, t: `${X.length} changes would make the team stronger`, b: X.slice(0, 3).map(s => `${s.on.l} ${PLACE[F[s.i].pos]}`).join(', ') + '.', act: { n: 'Make them all', k: 'best' } }); else for (const s of X.slice(0, 2)) T.push({ k: 'swap' + s.i, ic: 'swap', n: (s.why === 'out' ? 95 : 70 + s.now - s.was) - far, t: s.why === 'out' ? `You need a man ${PLACE[F[s.i].pos]}` : s.why === 'tired' ? `Rest ${s.off!.l}` : `Play ${s.on.l} ${PLACE[F[s.i].pos]}`, b: swapText(s, F[s.i].pos), who: s.on.id, act: { n: `Bring in ${s.on.l}`, k: 'swap', a: s.i, b: s.on.id } }) }
  // the opponent
  if (opp && near < 5) { const t = tip(opp), x = t.x(c.tac), k = Object.keys(x) as (keyof Tactics)[], fresh = k.filter(q => c.tac[q] !== x[q]); if (fresh.length && sk > 35) T.push({ k: 'plan', ic: 'tac', n: 62, t: `A plan for ${opp.name}`, b: `${t.see} ${t.so} Your usual instructions come back after the match.`, act: { n: 'Use it this once', k: 'plan' } }); if (opp.mgr.lvl >= 3 && (w.habit?.length ?? 0) >= 3 && !surprise(w) && odds(w, f!)[0] < 70) T.push({ k: 'read', ic: 'eye', n: opp.mgr.lvl >= 4 ? 58 : 44, t: `${opp.mgr.name} knows how you play`, b: `You have set up much the same way for weeks, and good coaches prepare for that. Change your shape or your line and the homework is wasted.`, to: { tab: 'squad', sub: 'tac' } }) }
  if (A.filter(p => p.cond < 70).length >= 5 && loadOf(w) > 0) T.push({ k: 'load', ic: 'plus', n: 64, t: 'The players are tired', b: `${A.filter(p => p.cond < 70).length} men are under 70% energy. Lighter training would bring them back sooner.`, act: { n: 'Train lighter', k: 'load' } })
  // the money
  if (c.cash < 0) T.push({ k: 'red', ic: 'coin', n: 99, t: 'The club is overdrawn', b: `You are ${eur(-c.cash)} below zero. Sell somebody or borrow before the board loses patience.`, to: { tab: 'club', sub: 'fin' } }); else if (L.dry && L.dry < L.left && L.end < 0) T.push({ k: 'dry', ic: 'coin', n: 92 - L.dry, t: `The money lasts about ${L.dry} week${L.dry > 1 ? 's' : ''}`, b: `At this pace you end the season ${eur(-L.end)} short. Wages are the biggest part of it.`, to: { tab: 'club', sub: 'fin' } })
  const off = Object.keys(c.biz?.offers ?? {}).filter(k => c.biz!.offers[k as 'shirt']?.L.length).length; if (off) T.push({ k: 'deal', ic: 'gift', n: 66, t: off > 1 ? `${off} sponsor places are open` : 'A sponsor place is open', b: 'Companies are waiting for your answer, and every week without one costs you money.', to: { tab: 'club', sub: 'biz' } })
  else if (c.biz && !c.biz.camps.some(x => x.to > abs(w))) { const k = Object.keys(CAMPS).filter(k => !campBar(w, k) && campCost(w, c, k) < Math.max(L.safe, c.cash * 0.1) * 0.25).map(k => ({ k, q: campFit(w, k) })).sort((a, b) => b.q - a.q)[0]; if (k && k.q >= 1.05) T.push({ k: 'camp', ic: 'star', n: 34 + k.q * 8, t: `Good moment for a campaign: ${CAMPS[k.k].name.toLowerCase()}`, b: `${CAMPS[k.k].what} It costs ${eur(campCost(w, c, k.k))}, under Club, Business.`, to: { tab: 'club', sub: 'biz' } }) }
  // contracts
  const due = ending(w).filter(r => r.st === 'open' || r.st === 'no'), ex = due.map(r => r.p); if (ex.length) { const p = ex[0], ask = wantWage(p, c), o = roots(p), y = due.filter(r => r.k === 'youth').length, l = due.filter(r => r.k === 'loan').length, them = due.some(r => r.st === 'no') || !!w.help?.renew
    const kind = [y ? `${y} of them ${y > 1 ? 'are boys who turn' : 'is a boy who turns'} ${GROWN}` : '', l ? `${l} ${l > 1 ? 'are' : 'is'} out on loan` : ''].filter(Boolean).join(', and ')
    T.push({ k: 'ex', ic: 'pen', n: clamp(40 + w.day / 5 + (them ? 8 : 0), 40, 96), t: ex.length > 1 ? `${ex.length} contracts end this summer` : `${p.l} can leave for nothing this summer`, b: ex.length > 1 ? `${ex.slice(0, 2).map(x => x.l).join(ex.length > 2 ? ', ' : ' and ')}${ex.length > 2 ? ` and ${ex.length - 2} more` : ''} can then leave for nothing.${kind ? ` ${kind}.` : ''}` : due[0].k === 'youth' ? due[0].why : `He would sign again for about ${eur(ask)} a week${o ? `, less than a stranger, because ${o === 'ours' ? 'he grew up here' : 'you made him'}` : ''}. Losing him would cost you ${eur(worth(w, p))}.`, who: p.id, act: them ? undefined : { n: ex.length > 1 ? 'You talk to them' : 'You talk to him', k: 'hand' }, to: { page: 'deals' } }) }
  // young players
  const kid = S.filter(p => p.sq === 2 && p.age >= 16 && p.ovr >= c.str - 7).sort((a, b) => b.ovr - a.ovr)[0]; if (kid && !w.help?.train) T.push({ k: 'kid', ic: 'acad', n: 52, t: `${kid.l} is ready for the first team`, b: `He is ${kid.age}, and close enough to the others to learn from real games. The league also pays you for playing your own boys.`, who: kid.id, act: { n: 'Move him up', k: 'up', a: kid.id } })
  const gem = A.filter(p => p.age <= 21 && p.pot >= c.str + 4 && games > 8 && p.st.ap < games * 0.3 && !p.inj && !p.list && !orderOn(w, 'min', p.id) && !orderOn(w, 'key', p.id) && !orderOn(w, 'out', p.id) && !inExtra(w, p)).sort((a, b) => b.pot - a.pot)[0]; if (gem) T.push({ k: 'gem', ic: 'star', n: 42, t: `${gem.l} needs games`, b: `He could become one of your best, but he has played ${gem.st.ap} of ${games}. I can see to it that he gets about half the minutes. A loan or intense training would help too.`, who: gem.id, act: { n: 'Give him minutes', k: 'minutes', a: gem.id }, to: { page: 'player', id: gem.id } })
  // the market
  const weak = weakSpot(w), own = weak && homeMan(w, weak.pos, weak.best); if (weak && own) T.push({ k: 'weak', ic: 'scout', n: 60, t: `The team is short of a ${MAN[weak.pos]}`, b: `${nm(own.p)} rates ${own.p.ovr}, and your best there rates ${weak.best}. ${own.k === 'up' ? `He is ${own.p.age} and plays in your youth team.` : own.k === 'back' ? `He is yours, on loan at ${w.C[own.p.club].name}.` : `He grew up here and has no club now. He would come home for ${eur(homeWage(w, own.p))} a week, with no fee.`} Look at him before you buy.`, who: own.p.id, act: { n: own.k === 'up' ? 'Move him up' : own.k === 'back' ? 'Call him back' : 'Bring him home', k: own.k, a: own.p.id }, to: { page: 'player', id: own.p.id } })
  if (own) { const i = T.findIndex(t => t.k === 'kid' && t.who === own.p.id); if (i >= 0) T.splice(i, 1) }
  if (soon) {
    if (weak && !own) { const L2 = targets(w, weak.pos, Math.max(weak.best + 1, c.str - 3), 1), t = L2[0]; T.push({ k: 'weak', ic: 'scout', n: open ? (wd < 14 ? 68 : 54) : 30, t: `The team is short of a ${MAN[weak.pos]}`, b: t ? `${nm(t.p)}${t.p.club >= 0 ? ` of ${w.C[t.p.club].name}` : ', without a club,'} rates about ${t.p.ovr} and would cost around ${eur(t.ask)}, with ${eur(t.wage)} a week.${open || t.p.club < 0 ? '' : ` The window opens ${wd === -1 ? 'tomorrow' : `in ${-wd} days`}.`}` : `Your best rates ${weak.best}, and nobody better fits what you can pay. Look for a loan, or sell to buy.`, who: t?.p.id, to: t ? { page: 'player', id: t.p.id } : { tab: 'market', sub: 'find' } }) }
    const idle = A.filter(p => p.age > 22 && !p.list && p.ovr < c.str - 1 && games > 9 && p.st.ap < games * 0.25 && p.inj <= 0 && A.filter(q => q.pos === p.pos || q.alt.includes(p.pos)).length > 3).sort((a, b) => b.wage - a.wage)[0]; if (idle && A.length > 21) T.push({ k: 'idle', ic: 'coin', n: 36, t: `${idle.l} hardly plays`, b: `He costs ${eur(idle.wage)} a week and has played ${idle.st.ap} of ${games}. A sale would bring about ${eur(worth(w, idle))}.`, who: idle.id, act: { n: 'Put him up for sale', k: 'list', a: idle.id } })
  }
  const sad = A.filter(p => p.ovr >= c.str && p.mor < 38).sort((a, b) => b.ovr - a.ovr)[0]; if (sad) T.push({ k: 'sad', ic: 'mail', n: 50, t: `${sad.l} is unhappy`, b: `${sad.want === 'leave' ? 'He wants to leave.' : 'Games, a new deal or a few wins would help.'} If it goes on, he will ask to go.`, who: sad.id, to: { page: 'player', id: sad.id } })
  // a weaker assistant misses some of it
  const max = sk > 70 ? 8 : sk > 50 ? 6 : 4, out = T.sort((a, b) => b.n - a.n).filter((t, i) => i < max || /^(xi|swap)/.test(t.k)); if (!out.length) out.push({ k: 'calm', ic: 'check', n: 1, t: 'Nothing presses today', b: 'The team is picked, the money is in order and nobody is waiting for an answer.' })
  memo = { k: key, v: out }; return out
}
/** one tap on a piece of advice */
export function follow(w: World, t: Tip): string {
  const c = w.C[w.user], a = t.act; if (!a) return ''; const p = w.P[a.b ?? a.a ?? 0]
  if (a.k === 'best') { autoXI(w); return 'The strongest fit eleven is picked' } if (a.k === 'swap') { trade(w, a.a!, a.b!); return `${p.l} comes in` }
  if (a.k === 'plan') { const f = nextFx(w); if (f) planFor(w, tip(w.C[f.h === c.id ? f.a : f.h]).x(c.tac)); return 'The plan is set for this match only' } if (a.k === 'load') { const l = loadOf(w); w.training.load = Math.max(0, l - 1); return l ? 'Lighter training from today' : 'Training is as light as it gets' }
  if (a.k === 'minutes') return order(w, 'min', p.id, 'any')
  if (a.k === 'hand') { const L = ending(w).filter(r => r.st === 'open').map(r => r.p.id); hand(w, L); return `${mate(w)!.name} talks to ${L.length > 1 ? `${L.length} men` : 'him'} and writes to you` } if (a.k === 'back') { endLoan(w, p); return `${p.l} is back from his loan` } if (a.k === 'home') return comeHome(w, p)
  if (a.k === 'up') { const x = moveUp(w, p); p.mor = clamp(p.mor + 20, 0, 100); return `${p.l} moves up to the first team. ${x}`.trim() } if (a.k === 'list') { p.list = 1; return `${p.l} is for sale` } return ''
}

// ───────── what he thinks of a letter ─────────
/** the assistant's view on a letter: one line, and the answer he would give */
export function view(w: World, m: Msg): { t: string; e: string } | null {
  const c = w.C[w.user], a = m.act, d = a?.d ?? {}, p = d.pid ? w.P[d.pid] : null; if (!a || a.done || !mate(w)) return null
  const S = () => squad(w, c.id).filter(x => x.sq !== 2), cover = p ? S().filter(x => x !== p && !x.loan && (x.pos === p.pos || x.alt.includes(p.pos)) && x.ovr >= p.ovr - 4).length : 0
  if (a.k === 'bid' && p) { const v = worth(w, p), k = d.fee / Math.max(1, v), more = a.opts.some(o => o.e === 'more'), key = p.ovr >= c.str + 2 && !cover, gem = p.age <= 21 && p.pot >= c.str + 5
    if (p.want === 'leave') return k > 0.85 ? { t: 'He wants to go and the money is fair. I would let him.', e: 'yes' } : { t: 'He wants to go, but this is too little. I would ask for more.', e: more ? 'more' : 'no' }
    if (gem && k < 1.6) return { t: `He is ${p.age} and will be worth far more. I would keep him.`, e: 'no' }; if (key && k < 1.35) return { t: 'You have nobody as good in his place. I would keep him unless they pay a lot more.', e: more && k > 1 ? 'more' : 'no' }
    return k >= 1.12 ? { t: `That is ${Math.round((k - 1) * 100)}% more than he is worth. I would take it.`, e: 'yes' } : k >= 0.92 ? { t: p.list === 1 ? 'A fair price for a man you want to sell. I would take it.' : 'A fair price. I would ask for a little more first.', e: p.list === 1 || !more ? 'yes' : 'more' } : { t: 'It is below what he is worth. I would ask for more.', e: more ? 'more' : 'no' } }
  if (a.k === 'loanbid' && p) return p.age <= 23 ? { t: 'He would play every week there and come back better. I would say yes.', e: 'yes' } : cover ? { t: 'You have cover, and they pay his wages. I would say yes.', e: 'yes' } : { t: 'You are thin in his position. I would keep him.', e: 'no' }
  if (a.k === 'raise' && p) { const f = going(p, c), k = (d.ask ?? p.wage * 1.35) / f, o = roots(p); return p.ovr >= c.str - 2 || p.pot >= c.str + 3 ? { t: k < 0.8 ? `Another man as good would cost ${eur(f)} a week${o ? ', and he is one of our own' : ''}. I would agree.` : 'It is what such players earn. I would agree.', e: 'raise' } : { t: 'He is not one of the first names on the sheet. It can wait.', e: 'later' } }
  if (MOMENTS.includes(a.k)) return momentView(w, m)
  if (a.k === 'minutes' && p) return p.ovr >= c.str ? { t: 'He is good enough to start. Promise him games, and keep the promise.', e: 'promise' } : { t: 'Others are ahead of him. He should earn it.', e: 'earn' }
  if (a.k === 'kid' && p) return p.ovr >= c.str - 5 ? { t: 'He is as good as some who are with us already. I would move him up.', e: 'up' } : { t: 'He plays every youth game now, and that makes him better. With us he would sit and watch. I would wait.', e: 'wait' }; if (a.k === 'leave' && p) return p.ovr >= c.str + 4 ? { t: 'Talk to him first. He is hard to replace.', e: 'stay' } : { t: 'A man who wants to go rarely plays well. I would list him.', e: 'list' }
  if (a.k === 'row') return S().some(x => x.pers === 5) ? { t: 'We have a leader in the room. Sit them down together.', e: 'talk' } : { t: 'A small fine for both keeps the peace.', e: 'fine' }
  if (a.k === 'slump') { const av = S().reduce((s, x) => s + x.cond, 0) / Math.max(1, S().length); return av < 76 ? { t: 'They are tired more than anything. Give them two days off.', e: 'rest' } : { t: 'Their legs are fine. Talk to them.', e: 'meet' } }
  if (a.k === 'charity') return c.fans < 60 ? { t: 'The fans need a reason to smile. Everyone goes.', e: 'go' } : { t: 'Send the injured players and keep the training day.', e: 'some' }; if (a.k === 'foe') return (w.foe?.heat ?? 0) > 55 ? { t: 'He wants you to shout back, and he uses it when you do. Be polite.', e: 'kind' } : c.fans < 55 ? { t: 'The fans want to see some fire. Give it back to him.', e: 'hit' } : { t: 'Do not give him a word to work with.', e: 'none' }; if (a.k === 'press') return { t: 'Praise your players and leave him to it.', e: 'praise' }
  return null
}

// ───────── the jobs you handed over ─────────
/** before a match, if picking the team is his job */
export function helpTeam(w: World) {
  const c = w.C[w.user], D = w.did; w.did = undefined; if (!mate(w)) return; if (w.help?.team) { autoXI(w); return }
  if (D && D.now.join() === c.xi.join()) c.xi = [...D.was] // his changes were for one match: your own eleven comes back first
  const was = [...c.xi], t = carryOut(w); if (t.length) w.did = { d: w.day, t, was, now: [...c.xi] }
}
/** every day, after the post has come */
export function helpDay(w: World) {
  const h = mate(w), J = w.help, c = w.C[w.user]; if (!h || !J || !c) return; const from = h.name
  for (const m of w.msg) { if (!m.act || m.act.done) continue; const p = m.act.d?.pid ? w.P[m.act.d.pid] : null
    if (J.mail && ['row', 'charity', 'slump', 'press', 'kid', ...MOMENTS].includes(m.act.k)) { const v = view(w, m); if (v) { const out = answer(w, m.id, v.e); if (out) { m.act.done = `${from} answered for you. ${out}`; m.read = 0 } } }
    else if (J.deals && p?.list === 1 && m.act.k === 'bid' && m.act.d.fee >= worth(w, p) * 0.92) { const out = act(w, m.id, 'yes'); m.act.done = `${from} took the offer. ${out}`; m.read = 0 }
    else if (J.deals && p?.list === 2 && m.act.k === 'loanbid') { const out = act(w, m.id, 'yes'); m.act.done = `${from} said yes. ${out}`; m.read = 0 } }
  if (w.day % 7) return
  if (J.train) { for (const p of squad(w, c.id)) if (p.age < 23 && !p.tr) p.tr = WORK[p.pos] ?? ''; const up = squad(w, c.id, 2).filter(p => p.age >= 16 && p.ovr >= c.str - 6); for (const p of up.slice(0, 1)) { const t = moveUp(w, p); p.mor = clamp(p.mor + 20, 0, 100); mail(w, 'grow', `${p.l} moves up to the first team`, `${from} thinks he is ready. He is ${p.age} and one of your own. ${t}`.trim(), { who: p.id, from }) } }
}

// ───────── during a match ─────────
/** the change he would make now: who is spent, hurt or lost, and who does it better */
export function change(m: Match, t: 0 | 1, skill = 50): { out: number; inn: number; why: string } | null {
  const s = m.s, T = m.set.teams[t], min = m.time() / 60; if (s.so || s.tm[t].subs + s.subQ.filter(q => q.team === t).length >= 5) return null
  const A = min > 50 ? asked(m, t, s.tm[t].score - s.tm[1 - t].score, min) : null; if (A) { const n = T.players.find(p => p.id === A.id)?.name ?? ''; return { out: A.out, inn: A.inn, why: A.k === 'on' ? `You asked for minutes for ${n}` : A.k === 'off' ? `You asked me to go easy on ${n}` : A.k === 'kid' ? `We lead by two, a good moment for ${n}` : `${n} has a yellow card, and you asked me to take no risk` } }
  const name = (r: number) => T.players[r].name, L = s.p.filter(p => p.team === t && p.on && !s.subQ.some(q => q.out === p.i)).map(p => { const r = Match.rating(p.st, T.players[p.ref].pos, s.tm[1 - t].score, min - p.st.on); return { p, r, w: (p.inj ? 9 : 0) + (0.74 - p.en) * 2.4 + (p.yel && min > 40 ? 0.14 : 0) + (min > 35 && r < 6 ? (6 - r) * 0.22 : 0) - (p.st.g ? 0.2 : 0) - (T.players[p.ref].pos === 'GK' && !p.inj ? 5 : 0) } }).sort((a, b) => b.w - a.w)
  for (const { p, r, w } of L.slice(0, 4)) { if (w < 0.62 - skill * 0.003 - Math.max(0, min - 60) * 0.006) break; const inn = bestSub(m, t, p.slot); if (inn < 0) continue; return { out: p.i, inn, why: p.inj ? `${name(p.ref)} is hurt` : p.en < 0.62 ? `${name(p.ref)} has little left, ${Math.round(p.en * 100)}% energy` : p.yel ? `${name(p.ref)} is one foul from a red card` : r < 6 ? `${name(p.ref)} is having a poor game` : `${name(p.ref)} is getting tired, ${Math.round(p.en * 100)}% energy` } } return null
}
/** what he would say to the players at the break, and what he would change */
export function atBreak(m: Match, t: 0 | 1): { talk: 'calm' | 'demand' | 'praise'; t: string; x?: Partial<Tactics>; n?: string } {
  const a = m.s.tm[t], b = m.s.tm[1 - t], d = a.score - b.score, pos = a.poss / Math.max(1, a.poss + b.poss), tac = a.tac, A = a.st, B = b.st
  if (d < 0) return { talk: 'demand', t: d < -1 ? 'We have nothing to lose. Demand more, and send men forward.' : `${pos < 0.43 ? 'They have had most of the ball. Press them and win it back.' : 'We have the ball but not enough chances. Go forward sooner.'}`, x: d < -1 ? { mentality: Math.min(2, tac.mentality + 1) } : pos < 0.43 ? { press: 2 } : { tempo: 2, mentality: Math.min(2, tac.mentality + 1) }, n: d < -1 ? 'Send men forward' : pos < 0.43 ? 'Press harder' : 'Go forward sooner' }
  if (d > 0) return { talk: 'praise', t: (B.sho ?? 0) > (A.sho ?? 0) + 3 ? 'We lead, but they have the chances. Praise them and close the middle.' : 'We are in control. Praise them and keep going.', ...((B.sho ?? 0) > (A.sho ?? 0) + 3 ? { x: { line: 0, counter: 1 } as Partial<Tactics>, n: 'Sit deeper and counter' } : {}) }
  return { talk: 'calm', t: (B.sho ?? 0) > (A.sho ?? 0) + 3 ? 'They are getting closer. Keep calm, and do not stand so high.' : 'It is there to be won. Keep calm and wait for the chance.', ...((B.sho ?? 0) > (A.sho ?? 0) + 3 && tac.line > 0 ? { x: { line: 0 } as Partial<Tactics>, n: 'Drop deeper' } : {}) }
}
