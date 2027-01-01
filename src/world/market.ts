import { vex } from './foe'
import { clamp } from '../core/math'
import { partings } from './deals'
import { chance, gauss, int, pick, range, rnd, shuffle } from '../core/rng'
import type { Pos } from '../engine/types'
import { BASES, FORMATIONS, keyOf, letterOf, suits } from '../engine/tactics'
import { stir } from './biz'
import { bill, level, nameOf, purse, wageRoom } from './books'
import { fairWage, value } from './ratings'
import { eff, money, pickXI, rosters, canTrade } from './season'
import { type Bid, type Club, type Player, type World } from './types'
import { mail, news } from './mail'

export const eur = (n: number) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e9 ? `${s}€${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}€${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${s}€${a < 9950 ? +(a / 1e3).toFixed(1) : Math.round(a / 1e3)}K` : `${s}€${Math.round(a)}` }
export const nice = (v: number) => { if (v <= 0) return 0; const q = Math.pow(10, Math.max(3, Math.floor(Math.log10(v)) - 1)); return Math.round(v / q) * q }
export const nm = (p: Player) => `${p.f} ${p.l}`

/** how much a club needs to keep him: 0 surplus … 1 irreplaceable */
export function importance(w: World, p: Player, R?: Player[]): number { if (p.club < 0) return 0; const l = (R ?? w.P.filter(x => x && x.club === p.club)).filter(x => x.pos === p.pos && x.sq !== 2).sort((a, b) => b.ovr - a.ovr), i = l.indexOf(p), nx = l[i + 1]; return clamp((i === 0 ? 0.6 : i === 1 ? 0.35 : 0.1) + (nx ? (p.ovr - nx.ovr) * 0.04 : 0.3), 0, 1) }
/** the least the selling club would take, in private */
export function askPrice(w: World, p: Player, buyer: Club, S?: Player[]): number {
  if (p.club < 0) return 0
  const c = w.C[p.club], im = importance(w, p, S), left = p.until - w.yr
  let k = 0.92 + im * 0.85 + clamp((buyer.rep - c.rep) * 0.006, -0.1, 0.25) + (p.pot - p.ovr > 8 && p.age < 22 ? 0.35 : 0)
  if (p.list === 1) k *= 0.68; if (p.want === 'leave') k *= 0.82; if (left <= 0) k *= 0.6; if (buyer.id === c.rival) k *= 1.4; if (c.cash < 0) k *= 0.85; if (!canTrade(w)) k *= 1.2
  return nice(p.val * k)
}
/** would he come? returns 0..1 plus his reason if not */
/** a man of yours with no way into the team, or one you have put up for sale, would rather play for a smaller club than wait */
const spare = (w: World, p: Player) => p.club === w.user && (p.sq === 2 || p.list > 0 || p.ovr < w.C[p.club].str - 8)
export function interest(w: World, p: Player, to: Club): { v: number; why: string } {
  // your club is judged by its team too: a side that has outgrown its small name can sign men of its own level
  const from = p.club >= 0 ? w.C[p.club] : null, rep = to.id === w.user ? Math.max(to.rep, nameOf(to.str) - 4) : to.rep, lv = 50 + (rep - 4) / 2.45, fitL = lv + 6 - p.ovr
  let v = 0.55 + clamp(-fitL * -0.04, -0.6, 0.2) + (from ? clamp((rep - from.rep) * 0.013, spare(w, p) ? -0.1 : -0.55, 0.4) : 0.35)
  if (p.want === 'leave') v += 0.3; if (p.pers === 1) v += (rep - (from?.rep ?? 40)) * 0.004; if (p.pers === 2 && from) v -= 0.18; if (from && from.rival === to.id) v -= 0.25; if (to.id === w.user) v += clamp((w.me.rep - 50) * 0.003, -0.12, 0.15); if (p.home === to.id && from) v += 0.25; if (p.age > 31) v += 0.1
  const why = fitL < -6 ? `${p.l} wants to play at a higher level.` : from && rep < from.rep - 12 ? `${p.l} sees it as a step down from ${from.name}.` : `${p.l} is settled where he is.`
  return { v: clamp(v, 0, 1), why }
}
/** how he came to be good: raised here, found young and made here, or bought as a finished player */
export function roots(p: Player): 'ours' | 'made' | '' { if (p.ac || p.home === p.club) return 'ours'; const b = p.buy; return b && b.age <= 21 && (p.ovr - b.ovr >= 4 || p.hist.filter(h => h.club === p.club && h.yr >= b.yr).length >= 2) ? 'made' : '' }
/** what part of the going rate he asks from the club that made him. It creeps up as he gets older, but it never reaches a stranger's wage. */
export function bond(p: Player): number { const o = roots(p), k = o === 'ours' ? (p.age <= 21 ? 0.5 : p.age <= 23 ? 0.55 : p.age <= 26 ? 0.62 : 0.7) : o === 'made' ? (p.age <= 23 ? 0.65 : 0.74) : 1; return k + (p.pers === 2 ? -0.05 : p.pers === 1 ? 0.06 : 0) }
/** the going rate for him at a club: what a stranger of his age and quality would ask */
export const going = (p: Player, to: Club) => fairWage(p.ovr + Math.max(0, p.pot - p.ovr) * (p.age < 23 ? 0.18 : 0), p.age, to.rep)
const tidy = (v: number) => Math.round(v / 50) * 50
/** the weekly wage he has in mind. A boy you raised or a talent you found asks his own club for less, and never leaps from pocket money to a star's pay in one go. */
export function wantWage(p: Player, to: Club): number {
  // a man who grew up at a club comes back to it for a little less
  const f = going(p, to), back = p.home === to.id ? 0.86 : 1; if (p.club !== to.id) return tidy(Math.max(f * 1.05 * back, p.club >= 0 ? p.wage * (back < 1 ? 1 : 1.08) : f * 0.8 * back))
  const o = roots(p), b = f * 1.05 * bond(p); return tidy(o ? Math.max(p.wage * 1.05, Math.min(b, Math.max(p.wage * 2.5, f * 0.32))) : Math.max(p.wage * (p.age > 31 ? 0.8 : 1.05), b))
}

// ───────── what a man is worth when it is you who sells ─────────
/** games he has played for you since he came */
export const games = (p: Player) => { const y = p.buy?.yr ?? 0; return Math.max(0, p.st.ap + p.hist.reduce((s, h) => s + (h.club === p.club && h.yr >= y ? h.ap : 0), 0) - (p.buy?.ap ?? 0)) }
/**
 * What other clubs would really pay you for him. They know what you paid: a man who was free last month is not worth millions this month, whatever the papers say.
 * Every point he improves with you counts in full from the first day. A bargain is proven by playing, and even then a quarter of the luck stays luck.
 * Boys from the academy have to be seen in a senior shirt before anybody pays the full price.
 */
export function worth(w: World, p: Player): number {
  if ((p.loan ? p.loan.from : p.club) !== w.user) return p.val
  const n = games(p), b = p.buy; if (b) { const luck = Math.max(0, b.v - b.paid) * (1 - Math.min(1, n / 40) * 0.75); return nice(Math.max(Math.min(p.val, b.paid * 0.9, p.val * 0.9), p.val - luck, 1e4)) }
  return p.ac ? nice(Math.max(1e4, p.val * (0.3 + 0.7 * Math.min(1, n / 25)))) : p.val
}

export function movePlayer(w: World, p: Player, to: number, fee: number, wage: number, yrs: number, o: { sellOn?: number; clause?: number; free?: boolean } = {}) {
  const from = p.club, C = w.C[to], F = from >= 0 ? w.C[from] : null
  if (F && fee) { money(w, F, 'Transfers in', fee); for (const s of w.sold.filter(s => s.pid === p.id && s.to === from)) { const cut = Math.round((fee * s.pct) / 100); money(w, F, 'Transfers out', -cut); money(w, w.C[s.from], 'Transfers in', cut); if (s.from === w.user) mail(w, 'transfer', `Sell-on clause pays ${eur(cut)}`, `${nm(p)} has moved from ${F.name} to ${C.name} for ${eur(fee)}. Your ${s.pct}% clause earns the club ${eur(cut)}.`, { who: p.id }) } w.sold = w.sold.filter(s => s.pid !== p.id) }
  if (fee) money(w, C, 'Transfers out', -fee)
  if (to === w.user && w.foe) { if (w.foe.club === from && F) vex(w, 7, `You bought ${p.l} from his team`); else if (w.bids.some(b => b.pid === p.id && b.to === to && b.rivals.includes(w.foe!.club))) vex(w, 5, `You signed ${p.l}, and he wanted him too`) } else if (from === w.user && w.foe?.club === to) vex(w, -3, `He bought ${p.l} from you`)
  // a boy you raised who signs for somebody else pays you back a little: his new club owes you for the years you trained him
  if (from < 0 && to !== w.user && p.home === w.user && p.age <= 23 && w.C[w.user]) { const pay = Math.min(C.cash * 0.1, nice(Math.max(2000, p.val * 0.15))); if (pay >= 1000) { money(w, C, 'Transfers out', -pay); money(w, w.C[w.user], 'Transfers in', pay); mail(w, 'transfer', `${eur(pay)} for raising ${p.l}`, `${nm(p)} has found a club: ${C.name}. They owe you ${eur(pay)} for the years you trained him.`, { who: p.id, club: to }) } }
  if (o.sellOn && from >= 0) w.sold.push({ pid: p.id, from, to, pct: o.sellOn })
  p.club = to; p.sq = 0; p.wage = wage; p.until = w.yr + yrs; p.clause = o.clause ?? 0; p.list = 0; p.want = ''; p.loan = null; p.joined = w.yr; p.paid = fee; p.mor = clamp(p.mor + 10, 40, 95); p.sharp = Math.min(p.sharp, 70); p.role = 0
  p.val = value(p.ovr, p.age, p.pot, p.until - w.yr); delete p.buy; delete p.ac; if (p.home === to && to === w.user) p.ac = 1; if (to === w.user) stir(C, p, 1); if (from === w.user && F) stir(F, p, -0.5); if (to === w.user) p.buy = { v: p.val, paid: fee, yr: w.yr, ovr: p.ovr, age: p.age, ap: from === to ? 0 : p.st.ap }
  for (const c of [F, C]) if (c) c.xi = c.xi.map(i => (i === p.id ? 0 : i))
  if (fee > 3.5e7 || (to === w.user || from === w.user) || (F && F.nat === w.C[w.user]?.nat && fee > 1.2e7)) news(w, `${nm(p)} joins ${C.name}${F ? ` from ${F.name}` : ''}${fee ? ` for ${eur(fee)}` : ' on a free transfer'}`, 'transfer', to, p.id)
  if (fee && (!w.rec.fee || fee > w.rec.fee.v)) w.rec.fee = { v: fee, t: `${nm(p)} → ${C.name} (${eur(fee)})` }
}
export function loanOut(w: World, p: Player, to: number, weeks: number, share: number, opt = 0) { p.loan = { from: p.club, until: w.day + weeks * 7, opt, share, sq: p.sq }; p.club = to; p.sq = 0; p.list = 0; news(w, `${nm(p)} joins ${w.C[to].name} on loan from ${w.C[p.loan.from].name}`, 'transfer', to, p.id) }
export function endLoan(w: World, p: Player) { if (!p.loan) return; const o = p.loan; p.club = o.from; p.loan = null; p.sq = (o.sq ?? (p.age < 19 ? 2 : 0)) === 2 && p.age < 20 ? 2 : o.sq === 1 ? 1 : 0; if (o.from === w.user) mail(w, 'transfer', `${p.l} is back from his loan`, `${nm(p)} returns after ${p.st.ap} appearances and ${p.st.g} goals this season. His coaches rate him ${p.ovr} now.`, { who: p.id }) }

// ───────── you, at the table ─────────
/** make or raise an offer. The club answers there and then, the way a phone call goes. */
export function makeBid(w: World, p: Player, fee: number, o: { kind?: 'buy' | 'loan'; sellOn?: number; opt?: number } = {}): { bid: Bid; msg: string } {
  const me = w.C[w.user], from = w.C[p.club]; let b = w.bids.find(x => x.pid === p.id && x.to === w.user && x.st === 'open')
  if (!b) { b = { id: w.mid++, pid: p.id, from: p.club, to: w.user, fee, kind: o.kind ?? 'buy', opt: o.opt ?? 0, sellOn: o.sellOn ?? 0, day: w.day, st: 'open', round: 0, rivals: [] }; w.bids.push(b); if (p.ovr > 72 && chance(w.rng, 0.3 + (p.pot > 84 ? 0.2 : 0))) { const riv = w.C.filter(c => c.id !== w.user && c.id !== p.club && Math.abs(c.rep - Math.max(me.rep, from.rep)) < 14 && purse(w, c) > p.val && c.nat !== 'NGA'); if (riv.length) b.rivals.push(pick(w.rng, riv).id) }
    const F = w.foe && w.foe.club >= 0 && w.foe.club !== p.club && w.foe.heat >= 40 ? w.C[w.foe.club] : null; if (F && !b.rivals.includes(F.id) && b.kind === 'buy' && p.ovr >= me.str - 1 && purse(w, F) > p.val && interest(w, p, F).v > 0.3 && chance(w.rng, 0.35)) { b.rivals.unshift(F.id); vex(w, 2, `He went after ${p.l} as soon as you did`) } }
  b.fee = fee; b.sellOn = o.sellOn ?? 0; b.opt = o.opt ?? 0; b.kind = o.kind ?? 'buy'; b.round++
  if (b.kind === 'loan') { const im = importance(w, p), ok = (p.list === 2 ? 0.95 : 0.55 - im * 0.7 + (p.age < 23 ? 0.25 : 0)) + clamp(fee / Math.max(1, p.val * 0.08), 0, 0.4); if (ok > 0.55 + rnd(w.rng) * 0.2) { b.st = 'agreed'; return { bid: b, msg: `${from.name} agree to the loan.` } } if (b.round >= 3) { b.st = 'rejected'; return { bid: b, msg: `${from.name} end the talks. ${p.l} is part of their plans.` } } return { bid: b, msg: im > 0.5 ? `${from.name}: "He's too important to us to go out on loan."` : `${from.name} want a bigger loan fee.` } }
  if (p.clause && fee >= p.clause) { b.st = 'agreed'; return { bid: b, msg: `You have met the ${eur(p.clause)} release clause. ${from.name} cannot refuse.` } }
  let ask = askPrice(w, p, me) * (1 - b.sellOn * 0.006); if (b.rivals.length) ask *= 1.08; ask *= [0.94, 0.97, 1, 1.03, 1.06][w.me.diff - 1] ?? 1
  const q = fee / Math.max(1, ask)
  if (q >= 1) { b.st = 'agreed'; return { bid: b, msg: `${from.name} accept ${eur(fee)}${b.sellOn ? ` with a ${b.sellOn}% sell-on` : ''}. You can talk to the player.` } }
  if (q < 0.55) { b.round++; if (b.round >= 3) { b.st = 'rejected'; return { bid: b, msg: `${from.name} are insulted and have stopped answering your calls.` } } return { bid: b, msg: `${from.name}: "That isn't a serious offer." They value him far higher.` } }
  if (b.rivals.length && b.round >= 2 && chance(w.rng, 0.22)) { const rv = w.C[b.rivals[0]]; b.st = 'lost'; if (w.foe?.club === rv.id) vex(w, -4, `He took ${p.l} away from you`); movePlayer(w, p, rv.id, nice(ask * 1.02), wantWage(p, rv), 4); return { bid: b, msg: `Too slow. ${rv.name} have just agreed ${eur(ask * 1.02)} and ${p.l} is on his way there.` } }
  if (b.round >= 5) { b.st = 'rejected'; return { bid: b, msg: `${from.name} walk away from the table.` } }
  const hint = nice(ask * range(w.rng, 1.02, 1.14)); return { bid: b, msg: `${from.name} turn it down and ask for ${eur(hint)}.${b.rivals.length ? ` ${w.C[b.rivals[0]].name} are interested too.` : ''}` }
}
export interface Terms { wage: number; yrs: number; clause: number; bonus: number; role: number }
/** the agent takes his part of a fee. A man without a club has no fee, so he asks for a signing-on payment instead: about a seventh of what he would be worth under contract. */
/** a boy you raised has no agent yet, so he costs nothing but his wage */
export const agentFee = (p: Player, wage: number, fee: number) => p.ac && p.age <= 21 ? 0 : nice(Math.max(wage * 6, p.club < 0 ? value(p.ovr, p.age, p.pot, 3) * 0.14 : fee * 0.045) * (p.pers === 1 ? 1.4 : 1))
/** a wage as an agent says it: rounded up to what `eur` shows, so the figure he names is a figure he takes */
const up = (n: number) => { const q = n >= 1e6 ? 1e5 : n > 9900 ? 1e3 : n >= 1e3 ? 100 : 50; return Math.ceil(n / q) * q }
/** personal terms, for signings and renewals alike */
export function offerTerms(w: World, p: Player, t: Terms, renew: boolean): { ok: boolean; msg: string; walk: boolean } {
  const me = w.C[w.user], ask = wantWage(p, me) * (renew ? (p.mor > 70 ? 0.95 : p.mor < 45 ? 1.25 : 1.05) * (p.pers === 2 ? 0.9 : 1) : 1), I = renew ? { v: p.want === 'leave' ? 0.2 : clamp(0.4 + p.mor / 160 + (me.rep - (50 + (p.ovr - 50) * 2)) * 0.006, 0, 1), why: `${p.l} wants to see how the season goes before committing.` } : interest(w, p, me)
  if (I.v < 0.24) return { ok: false, msg: I.why, walk: true }
  const roleNeed = p.ovr >= 50 + (me.rep - 4) / 2.45 + 2 ? 2 : p.ovr >= 50 + (me.rep - 4) / 2.45 - 4 ? 1 : 0
  const rest = (I.v - 0.5) * 1.1 + (t.bonus / Math.max(1, ask * 20)) * 0.35 + (t.role - roleNeed) * 0.22 + (t.clause && t.clause < p.val * 2.2 ? 0.12 : 0) - (p.age < 24 ? 0 : Math.abs(t.yrs - (p.age > 31 ? 2 : 4)) * 0.03)
  const s = (t.wage / ask - 1) * 3.2 + rest + gauss(w.rng) * 0.05
  if (s >= 0.08) return { ok: true, msg: `${nm(p)} agrees terms.`, walk: false }
  const k = `${p.id}:${w.day}`; w.tseen[k] = (w.tseen[k] ?? 0) + 1; if (w.tseen[k] >= 4) return { ok: false, msg: `His agent closes the folder. "We're done here for now."`, walk: true }
  const msg = t.role < roleNeed ? `"He expects to be ${roleNeed === 2 ? 'one of the first names on the team sheet' : 'a regular'}, not a squad player."` : `His agent wants around ${eur(up(Math.max(t.wage + 1, ask * (1 + (0.2 - rest) / 3.2))))} a week.`
  return { ok: false, msg, walk: false }
}

// ───────── every other club ─────────
/** the places where a club falls short of its own standard, the worst first */
export function need(c: Club, R: Player[], bar = 0.8): { pos: Pos; min: number }[] {
  const slots = FORMATIONS[c.tac.formation], by = new Map<Pos, number>(); for (const s of slots) by.set(s.pos, (by.get(s.pos) ?? 0) + 1)
  const out: { pos: Pos; min: number; g: number }[] = []
  for (const [pos, n] of by) { const l = R.filter(p => (p.pos === pos || p.alt.includes(pos)) && p.sq !== 2 && !p.loan).sort((a, z) => z.ovr - a.ovr), st = l[n - 1]?.ovr ?? 40, dep = l[n]?.ovr ?? 40, g = (c.str + 2 - st) + Math.max(0, c.str - 7 - dep) * 0.5 + (l[0] && l[0].age > 32 ? 1.5 : 0); if (g > bar) out.push({ pos, min: Math.max(st + 1, c.str - 4), g }) }
  return out.sort((a, b) => b.g - a.g)
}
/** the grown men in a squad, without the youth team */
export const men = (S: Player[]) => S.reduce((n, p) => n + (p.sq !== 2 ? 1 : 0), 0)
export interface Deal { p: Player; from: number; to: number; fee: number }
/** nobody calls himself a wide midfielder, but many can play there */
const wide = (q: Pos) => q === 'LM' || q === 'RM'
export const plays = (p: Player, pos: Pos) => p.pos === pos || (wide(pos) && p.alt.includes(pos))
const SHELF = new WeakMap<World, { d: number; m: Map<Pos, Player[]> }>()
/** everybody who plays there, the best first */
export const shelf = (w: World, pos: Pos) => { const d = w.yr * 1000 + w.day; let s = SHELF.get(w); if (!s || s.d !== d) { s = { d, m: new Map() }; for (const p of w.P) if (p && p.club !== -2) for (const q of [p.pos, ...p.alt.filter(wide)]) { const l = s.m.get(q); if (l) l.push(p); else s.m.set(q, [p]) } for (const l of s.m.values()) l.sort((a, b) => b.ovr - a.ovr || a.id - b.id); SHELF.set(w, s) } return s.m.get(pos) ?? [] }
/**
 * What the other clubs do about their own squads, week by week while the window is open. Men who are not needed go up for sale, boys who need games may go out on loan,
 * and a player who has outgrown his club starts to look around. So the market always has real sellers, and a reason behind every sale.
 */
export function plans(w: World, R = rosters(w)) {
  const r = w.rng, open = canTrade(w), me = w.C[w.user]
  for (const c of w.C) {
    if (c.id === w.user) continue; const S = R[c.id].filter(p => !p.loan), slot = new Map<Pos, number>(); for (const s of FORMATIONS[c.tac.formation]) slot.set(s.pos, (slot.get(s.pos) ?? 0) + 1)
    const v = (p: Player) => p.ovr + Math.max(0, p.pot - p.ovr) * (p.age < 23 ? 0.45 : 0), have = new Map<Pos, number>(); for (const p of S) if (p.sq === 2 && p.ovr >= c.str - 9) p.sq = 0; let spare = men(S) - 24
    for (const p of [...S].sort((a, b) => v(b) - v(a))) { const n = (have.get(p.pos) ?? 0) + 1; have.set(p.pos, n); const over = n > (slot.get(p.pos) ?? 0) + 2 || (n > 2 && !slot.has(p.pos)); if (p.list && !over && spare <= 0) p.list = 0; else if (over && p.sq !== 2 && p.joined !== w.yr) { p.list = p.age < 22 && p.pot > c.str + 1 ? 2 : 1; spare-- } }
    if (!open) continue
    const big = S.find(p => !p.want && p.age > 20 && p.age < 31 && p.ovr > level(c.rep) + 5 && p.joined !== w.yr); if (big && chance(r, 0.012)) { big.want = 'leave'; if (c.nat === me?.nat || big.ovr > 82) news(w, `${nm(big)} tells ${c.name} that he wants to leave`, 'transfer', c.id, big.id) }
    const kid = S.find(p => p.list === 2 && p.age < 22); if (kid && w.day > 20 && chance(r, 0.16)) { const to = pick(r, w.C); if (to.id !== c.id && to.id !== w.user && Math.abs(level(to.rep) - kid.ovr) < 4 && R[to.id].length < 27) { kid.loan = { from: c.id, until: w.day + Math.max(4, Math.ceil((315 - w.day) / 7)) * 7, opt: 0, share: 0 }; kid.club = to.id; kid.sq = 0; kid.list = 0 } }
  }
}
/** good coaches pick the shape that suits the men they have */
export function shape(w: World, c: Club, S: Player[]) {
  if (c.mgr.lvl < 3 || c.id === w.user) return; const by = new Map(S.map(p => [p.id, p])), f = (n: string) => pickXI(S, n).xi.reduce((s, id, i) => s + (by.has(id) ? eff(by.get(id)!, FORMATIONS[n][i].pos) : 40), 0), now = f(c.tac.formation)
  let b = c.tac.formation, v = now + 8; for (const m of BASES) { const n = keyOf(m, letterOf(b)), x = f(n); if (x > v) { v = x; b = n } } if (b !== c.tac.formation) c.tac = { ...c.tac, formation: b }
}
/** careers from before a shape had versions: every other coach picks the one that goes with his ideas and his men, once */
export function newShapes(w: World) {
  if (w.shapes) return; w.shapes = 1; const R = rosters(w)
  for (const c of w.C) if (c.id !== w.user) { c.tac = { ...c.tac, formation: keyOf(c.tac.formation, suits(c.tac)) }; shape(w, c, R[c.id]) }
}
/** one club looks for the man it needs most and signs him if it can. Every club respects its own books. */
export function shopping(w: World, c: Club, R: Player[][], open: boolean, bar = 0.8): Deal | null {
  const mine = R[c.id], r = w.rng, diff = w.me.diff, done = (p: Player, fee: number, wage: number, yrs: number): Deal => { const from = p.club; movePlayer(w, p, c.id, fee, wage, yrs); return { p, from, to: c.id, fee } }
  const own = men(mine), short = own < 20; if (short) bar = -4; if (open && c.cash < 0 && own > 21) { offload(w, c, mine); return null } const N = need(c, mine, bar).slice(0, 3); if (!N.length) return null; let n = N[0]
  if (!open) { const fa = w.P.filter(p => p && p.club === -1 && plays(p, n.pos) && p.ovr >= n.min - 2).sort((a, b) => b.ovr - a.ovr)[0]; return fa && own < 25 ? done(fa, 0, fairWage(fa.ovr, fa.age, c.rep), 1) : null }
  if (mine.filter(p => p.joined === w.yr && !p.ac).length >= (bar < 0 && !short ? 9 : 6)) return null
  // the scouts put every man in the world who could help on one list, and look closely at a part of it
  const gold = purse(w, c, mine), pay = bill(w, c, mine, []), room = Math.max(wageRoom(w, c, mine) * 1.04, c.cash > pay * 40 ? pay * 1.12 : 0) - pay, top = level(c.rep) + 9, thick = own > 23
  let best: Player | null = null, bs = 0, price = 0; for (n of N) { const L = shelf(w, n.pos).filter(p => p.ovr >= n.min && p.ovr <= top && p.club !== c.id && p.club !== -2 && !p.loan && p.club !== w.user && (p.club < 0 || (p.joined !== w.yr && p.val < gold * 1.3))), step = Math.max(1, L.length / 46), at0 = rnd(r) * step
  for (let x = at0; x < L.length; x += step) {
    const p = L[Math.floor(x)]; if (p.club >= 0 && p.sq !== 2 && men(R[p.club]) < 19) continue; const ask = p.club < 0 ? 0 : askPrice(w, p, c, R[p.club]) * range(r, 0.96, 1.12); if (ask > gold || ask > p.val * 2 || ask > 2.4e8) continue
    if (interest(w, p, c).v < 0.42 || wantWage(p, c) > room + (thick ? p.wage * 0.4 : 0)) continue
    // a good coach pays for what a man will become, and never the whole purse for a small step up
    const smart = 0.6 + c.mgr.lvl * 0.08 + diff * 0.03, s = (p.ovr - n.min) + Math.max(0, p.pot - p.ovr) * (p.age < 24 ? 0.4 : 0) * smart - (ask / Math.max(1e6, gold)) * (2.5 + smart * 1.5) - Math.max(0, p.age - 29) * 0.7 + 1
    if (s > bs) { bs = s; best = p; price = ask }
  } if (best) break } // nobody for the worst hole? then the next one
  if (best) { const d = done(best, nice(price), wantWage(best, c), clamp(33 - best.age, 1, 5)); if (own > 25) offload(w, c, mine); return d }
  if (short) { const lv = level(c.rep), p = shelf(w, N[0].pos).find(p => p.club === -1 && p.ovr < lv + 6); if (p) return done(p, 0, fairWage(p.ovr, p.age, c.rep), 1) } return null
}
/** one day of business. Rich clubs hunt upgrades, small clubs sell well, prospects are poached, and everybody respects a budget. */
export function aiMarket(w: World) {
  const open = canTrade(w), r = w.rng, late = w.day > 55 && w.day < 64, R = rosters(w)
  // your loan-listed / transfer-listed players and stars attract calls
  if (open) incoming(w, R)
  const act = shuffle(r, w.C.filter(c => c.id !== w.user && chance(r, open ? (late ? 0.3 : 0.14) : 0.012)))
  for (const c of act) shopping(w, c, R, open)
}
/** a letter with an offer for one of your players. `x` is said on top of the usual words. */
export function bidLetter(w: World, p: Player, t: Club, fee: number, max: number, x = '') {
  mail(w, 'bid', `${t.name} bid ${eur(fee)} for ${p.l}`, `${x}Clubs would usually pay about ${eur(worth(w, p))} for ${nm(p)}. ${p.want === 'leave' ? 'He has already told you he wants to go. ' : ''}${importance(w, p) > 0.6 ? 'He is a key man and hard to replace.' : 'You have cover in his position.'}${p.until <= w.yr + 1 && p.age >= 19 ? ' His contract ends this summer, so without a new one he could then leave for nothing.' : ''}`, { who: p.id, club: t.id, act: { k: 'bid', d: { pid: p.id, to: t.id, fee, max, n: 0 }, done: '', opts: [{ t: `Accept ${eur(fee)}`, e: 'yes' }, { t: 'Ask for 20% more', e: 'more' }, { t: 'Reject', e: 'no' }] } })
}
function offload(w: World, c: Club, mine: Player[]) { const x = mine.filter(p => p.sq !== 2 && !p.loan).sort((a, b) => a.ovr + (a.pot - a.ovr) * 0.4 - b.ovr - (b.pot - b.ovr) * 0.4)[0]; if (!x) return; const to = w.C.filter(k => k.id !== c.id && k.id !== w.user && Math.abs(50 + (k.rep - 4) / 2.45 - x.ovr) < 4 && purse(w, k) > x.val * 0.6); if (to.length) movePlayer(w, x, pick(w.rng, to).id, nice(x.val * 0.7), x.wage, 2) }
/** how many of a side play at each place */
const TWO: Partial<Record<Pos, number>> = { CB: 2, CM: 2 }
/** where he would stand among another club's men: 0 plays most weeks, 1 is in and out, 2 waits */
export function standing(w: World, p: Player, c: Club): 0 | 1 | 2 { const n = w.P.filter(q => q && q.club === c.id && q.sq !== 2 && q.id !== p.id && plays(q, p.pos) && q.ovr >= p.ovr).length, k = TWO[p.pos] ?? 1; return n < k ? 0 : n < k * 2 ? 1 : 2 }
export const STAND = ['He would play most weeks', 'He would be in and out of the team', 'He would mostly sit on the bench']
/** no club stands below this, so boys rated lower still find one that wants them */
export const boyFloor = (w: World) => Math.min(...w.C.filter(c => c.id !== w.user).map(c => level(c.rep)))
/** clubs that suit a man of his level for a loan; the smallest clubs also take boys who are not quite there yet */
export const loanFit = (w: World, p: Player) => { const small = w.C.filter(c => c.id !== w.user).map(c => level(c.rep)).sort((a, b) => a - b)[11] ?? 0, top = Math.max(p.ovr + 6, boyFloor(w) + 3, small + 0.01); return (c: Club) => c.id !== w.user && level(c.rep) > p.ovr - 5 && level(c.rep) < top }
function incoming(w: World, R: Player[][]) {
  const r = w.rng, me = w.C[w.user]; if (!me) return; const low = boyFloor(w)
  for (const p of R[w.user]) {
    if (p.loan || w.msg.some(m => m.act && !m.act.done && m.act.d?.pid === p.id && m.k === 'bid')) continue
    const pr = p.list === 1 ? 0.13 : p.list === 2 ? 0.12 : 0.0016 + Math.max(0, p.ovr - me.str - 2) * 0.0011 + (p.want === 'leave' ? 0.05 : 0) + (p.pot > 84 && p.age < 22 ? 0.004 : 0); if (!chance(r, pr)) continue
    if (p.list === 2) { const c = w.C.filter(loanFit(w, p)); if (!c.length) continue; const two = [pick(r, c), pick(r, c)].map(k => ({ k, s: standing(w, p, k) })).sort((a, b) => a.s - b.s)[0], t = two.k, fee = nice(worth(w, p) * range(r, 0.02, 0.07)); mail(w, 'bid', `${t.name} want ${p.l} on loan`, `${t.name} offer ${eur(fee)} and will cover his wages until the end of the season. ${STAND[two.s]} there.`, { who: p.id, club: t.id, act: { k: 'loanbid', d: { pid: p.id, to: t.id, fee }, done: '', opts: [{ t: 'Accept', e: 'yes' }, { t: 'Reject', e: 'no' }] } }); continue }
    const v = worth(w, p), fresh = p.joined === w.yr, c = w.C.filter(k => k.id !== w.user && k.cash > v && interest(w, p, k).v > 0.4 && Math.abs(level(k.rep) - Math.max(p.ovr, low)) < 7 && purse(w, k, R[k.id]) > v * 0.8); if (!c.length) continue
    const t = pick(r, c), hot = p.clause && p.clause <= v * 1.25 && purse(w, t, R[t.id]) > p.clause && chance(r, 0.35), fee = hot ? p.clause : nice(v * (p.list === 1 ? range(r, 0.72, 1.02) : range(r, 0.95, fresh ? 1.1 : 1.5)))
    if (hot) { mail(w, 'transfer', `${t.name} trigger ${p.l}'s release clause`, `${t.name} have paid ${eur(p.clause)}. The decision is out of your hands and ${nm(p)} has left the club.`, { who: p.id, club: t.id }); movePlayer(w, p, t.id, p.clause, wantWage(p, t), 4); continue }
    bidLetter(w, p, t, fee, nice(fee * range(r, 1.02, 1.32)))
  }
}
/** too few men left to play a season: the best of those who may go get one more year, so a club is never left without a team */
function stopgap(w: World) {
  const c = w.C[w.user], all = w.P.filter(p => p && p.club === c?.id && !p.loan && p.sq !== 2), L = all.filter(p => p.until <= w.yr && p.want !== 'leave' && p.age < 36).sort((a, b) => b.ovr - a.ovr), S = all.filter(p => p.until > w.yr), got: Player[] = [], take = (p?: Player) => { if (!p) return; L.splice(L.indexOf(p), 1); S.push(p); got.push(p); p.until = w.yr + 1; p.wage = Math.max(p.wage, Math.round(wantWage(p, c) / 5) * 5) }
  if (!S.some(p => p.pos === 'GK') || (S.length < 18 && S.filter(p => p.pos === 'GK').length < 2)) take(L.find(p => p.pos === 'GK')); while (S.length < 18 && L.length) take(L[0])
  if (got.length) mail(w, 'contract', got.length > 1 ? `${got.length} men stay one more year` : `${got[0].l} stays one more year`, `Their contracts were over, and without them you would not have a full squad. The club gave ${got.map(p => p.l).join(', ')} one more year. Find new men or longer deals before next summer.`)
}
/** no club lets one of its best men go for nothing if it can help it */
const gem = (c: Club, p: Player) => p.age < 33 && (p.ovr >= c.str + 2 || p.ovr >= 80 || (p.age < 24 && p.pot >= c.str + 5))
/** contracts that ran out, renewals at other clubs */
export function contracts(w: World) {
  stopgap(w)
  const R = rosters(w), spare = new Set<Player>(); for (const c of w.C) if (c.id !== w.user) { const S = R[c.id].filter(p => !p.loan), B = bill(w, c, S, []), max = wageRoom(w, c, S) * 0.92; let n = men(S), pay = B; for (const p of S.filter(p => p.age > 19).sort((a, b) => a.ovr + (a.pot - a.ovr) * 0.3 - b.ovr - (b.pot - b.ovr) * 0.3)) { if (n <= 21 || (n <= 25 && pay <= max)) break; if (gem(c, p)) continue; spare.add(p); n--; pay -= p.wage } }
  w.P.forEach(p => {
    if (!p || p.club < 0) return; if (p.loan) return
    if (p.club !== w.user && p.want && chance(w.rng, 0.6)) p.want = ''
    if (spare.has(p)) { p.club = -1; p.list = 0; p.want = ''; return }
    if (p.until <= w.yr) {
      if (p.club === w.user) return // your own men: see partings()
      const c = w.C[p.club], keep = p.age < 35 && (p.ovr > c.str - 7 || (p.sq === 2 && p.pot > c.str - 4)) && chance(w.rng, gem(c, p) ? 0.97 : 0.86); if (keep) { p.until = w.yr + int(w.rng, 1, p.age > 30 ? 2 : 4); p.wage = fairWage(p.ovr, p.age, c.rep) } else { p.club = -1; p.list = 0; p.want = '' }
    } else if (p.club !== w.user && p.until - w.yr === 1 && p.ovr > w.C[p.club].str - 4 && chance(w.rng, 0.62)) { p.until += int(w.rng, 2, 4); p.wage = Math.max(p.wage, fairWage(p.ovr, p.age, w.C[p.club].rep)) }
  })
  partings(w)
}
