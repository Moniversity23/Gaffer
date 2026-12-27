import { attendance, squad } from './season'
import { type Club, NATS, type Player, type World } from './types'

/** weeks of books in a season: what the bank has to last for */
export const WEEKS = 45
/** what comes in and goes out of a club every week, apart from wages, gates and prizes. The weekly books and the wage limit both read this. */
export function flows(w: World, c: Club): Record<string, number> {
  const info = NATS[c.nat], base = Math.exp((c.rep - 50) * 0.052) * Math.sqrt(info.tv), L = {} as Record<string, number>
  L['Television'] = info.tv * (c.tier === 1 ? 1.15e6 : 1.5e5) * (0.7 + c.rep / 150); L['Sponsorship'] = base * 3.5e5; L['Merchandise'] = base * 1.0e5 * (0.5 + c.fans / 100)
  L['Staff'] = -(c.id === w.user ? w.staff.reduce((s, x) => s + x.wage, 0) + 4000 : base * 60000); L['Upkeep'] = -(Object.values(c.fac).reduce((a, b) => a + b * b, 0) * 260 + c.cap * 0.75) * Math.sqrt(info.tv + 0.05); L['Operations'] = -0.3 * (L['Television'] + L['Sponsorship'] + L['Merchandise'])
  return L
}
export const repay = (c: Club) => (c.debt ? Math.min(c.debt, Math.max(20000, c.debt * 0.012)) : 0)
export const acadWeek = (c: Club, l: number) => 5500 * l * l * Math.sqrt(NATS[c.nat].tv + 0.08)
/** the wages the club really pays each week, with loans shared as agreed */
export const bill = (w: World, c: Club, S: Player[] = squad(w, c.id)) => S.reduce((s, p) => s + p.wage * (p.loan ? 1 - p.loan.share : 1), 0) + w.P.reduce((s, p) => (p && p.loan && p.loan.from === c.id ? s + p.wage * p.loan.share : s), 0)
/** what a home league game brings in, against the average visitor */
export function gateGuess(w: World, c: Club) { const O = w.C.filter(x => x.nat === c.nat && x.tier === c.tier && x.id !== c.id); return (O.reduce((s, a) => s + attendance(w, c, a, 'league'), 0) / Math.max(1, O.length)) * c.ticket * (1 + c.fac.stad * 0.03) }
/** cup nights drawn so far this season: the gate at home, and the fee both clubs get for a World Champions Cup match */
export function cups(w: World, c: Club) { let s = 0; for (const f of w.fx) if ((f.h === c.id || f.a === c.id) && !f.n) { const k = w.comps[f.c].k; if (k === 'league' || k === 'friendly') continue; if (f.h === c.id) s += attendance(w, c, w.C[f.a], k) * c.ticket * (1 + c.fac.stad * 0.03); if (k === 'champ') s += 6e5 } return s }
/** bank money nobody has set aside for transfers, plus what you moved over yourself */
export const spare = (c: Club) => { const cash = Math.max(0, c.cash), mv = c.moved ?? 0; return Math.min(cash, Math.max(cash - c.budget - mv, cash * 0.4) + mv) }

export interface Limit { v: number; inc: [string, number][]; out: [string, number][]; bank: number; own: number; floor: boolean }
const tidy = (v: number) => { const q = v < 2e5 ? 500 : v < 2e6 ? 5000 : 2.5e4; return Math.round(v / q) * q }
/**
 * How much the board lets you pay in wages a week: whatever the club can carry for a whole season from what it earns
 * and what it has in the bank. It moves as the club does, and never drops under the figure agreed in the summer plus what you moved over since.
 * Prize money counts once it is paid, because the wages are due every week until then.
 */
export function wageLimit(w: World, c: Club): Limit {
  const L = flows(w, c), gate = (gateGuess(w, c) * 15) / WEEKS, cup = cups(w, c) / WEEKS, ac = c.id === w.user ? Object.values(w.acad).reduce((s, l) => s + (l ? acadWeek(c, l) : 0), 0) : 0, loan = repay(c), bank = spare(c) / WEEKS
  const inc: [string, number][] = [['Television', L['Television']], ['Sponsors and shop', L['Sponsorship'] + L['Merchandise']], ['League home games', gate]], out: [string, number][] = [['Staff, ground and running costs', -L['Staff'] - L['Upkeep'] - L['Operations']]]
  if (cup) inc.push(['Cup nights', cup]); if (ac) out.push(['Academies', ac]); if (loan) out.push(['Loan repayments', loan])
  const net = inc.reduce((s, x) => s + x[1], 0) - out.reduce((s, x) => s + x[1], 0), own = tidy(Math.max(0, net + bank)), kept = c.wageCap ? tidy(c.wageCap + (c.moved ?? 0) / WEEKS) : 0; return { v: Math.max(own, kept), inc, out, bank, own, floor: kept > own }
}
export const limit = (w: World, c: Club) => wageLimit(w, c).v
/**
 * The new season's wages and transfer money, set together so that all of both can be spent and the bank still lasts.
 * If you were using last season's limit it stays while the club can carry it, and transfer money gives way first.
 */
export function plan(w: World, c: Club, was: number) {
  const L = wageLimit(w, { ...c, wageCap: 0 }), net = L.own - L.bank, cash = Math.max(0, c.cash); c.wageCap = Math.max(L.own, tidy(Math.max(0, Math.min(was, bill(w, c) * 1.15, net + (cash * 0.7) / WEEKS))))
  const left = Math.max(cash * 0.3, cash - Math.max(0, c.wageCap - net) * WEEKS, Math.exp((c.rep - 50) * 0.055) * Math.sqrt(NATS[c.nat].tv) * 6e5), q = c.budget < 2e6 ? 1e4 : 1e5; c.budget = Math.round(Math.min(c.budget, left) / q) * q
}
/** how far over the limit an offer may go before the board says no */
export const SLACK = 1.04

/** one tap's worth of transfer money */
export const chunk = (c: Club) => { const x = Math.max(1e4, (c.budget + (c.moved ?? 0)) / 10), q = 10 ** Math.floor(Math.log10(x)); return Math.max(1e4, Math.round(x / q) * q) }
/** move transfer money into wages, or back again (negative). It has to pay for a whole season. Returns what is wrong, or nothing. */
export function shift(w: World, c: Club, amt: number): string {
  const mv = c.moved ?? 0
  if (amt > 0) { if (amt > c.budget) return 'There is not that much left for transfers.'; if (c.cash < mv + amt) return 'The bank does not have that much.' }
  if (amt < 0) { if (-amt > mv) return 'That is all you moved.'; const c2 = { ...c, budget: c.budget - amt, moved: mv + amt }; if (bill(w, c) > limit(w, c2) * SLACK) return 'Your players are already being paid out of it.' }
  c.budget -= amt; c.moved = mv + amt; return ''
}
/** transfer money that has to move before a player on this much more a week fits, once his fee is paid: 0 if he fits already, -1 if there is not enough of it */
export function short(w: World, c: Club, extra: number, fee = 0): number {
  const pay = bill(w, c) + extra, left = c.budget - fee, fits = (x: number) => pay <= limit(w, { ...c, cash: c.cash - fee, budget: left - x, moved: (c.moved ?? 0) + x }) * SLACK
  if (fits(0)) return 0; if (left <= 0 || !fits(left)) return -1
  let lo = 0, hi = left; for (let i = 0; i < 30 && hi - lo > 500; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m } return Math.min(left, Math.ceil(hi / 1000) * 1000)
}
