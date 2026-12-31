import { does } from './build'
import { attendance, squad } from './season'
import { type Club, type Deal, NATS, type Player, type World } from './types'

/** weekly pay days in a season, and the league games at home */
export const WEEKS = 45, HOMES = 15
/** how big money is at a club: 1 is a middling English one. Events, buildings and help from the owners are sized with it. */
export const scale = (c: Club) => Math.exp((c.rep - 50) * 0.052) * Math.sqrt(NATS[c.nat].tv)

// ───────── one balance: what comes in and what goes out ─────────
/** television pays the famous far more, and small countries a little less */
/** the very top is flatter than the climb to it, or the best club would never have to choose again */
const top = (rep: number) => (rep > 86 ? 86 + (rep - 86) * 0.55 : rep)
export const tvWeek = (c: Club) => (NATS[c.nat].tv ** 0.15 * (c.tier === 1 ? 89000 : 13500) * (Math.exp((top(c.rep) - 60) * 0.07) + (c.tier === 1 ? 0.12 : 0.35)))
/** what the name of a club is worth to sponsors in a week, all three places together */
export const sponsorWeek = (c: Club) => 23500 * Math.exp((top(c.rep) - 50) * 0.115) + 35000 * Math.exp((c.rep - 50) * 0.035) * NATS[c.nat].tv ** 0.15
/** how a sponsor's weekly money stands today: one kind of contract follows the mood of the supporters */
export const dealWeek = (c: Club, d: Deal) => (d.k === 'fans' ? d.wk * Math.max(0.5, Math.min(1.3, 0.45 + c.fans / 110)) : d.wk)
/** the level a club with this name usually has in its team, and the other way round */
export const level = (rep: number) => 49 + 0.41 * rep
export const nameOf = (str: number) => (str - 49) / 0.41
/** the faces on the posters: how much better your five best players are than people expect of a club like yours */
export const starPower = (c: Club, S: Player[]) => { const L = S.filter(p => p.sq !== 2 && !(p.loan && p.loan.from === c.id)).map(p => p.ovr).sort((a, b) => b - a).slice(0, 5); return L.length ? Math.max(0.7, Math.min(1.7, 1 + (L.reduce((s, x) => s + x, 0) / L.length - level(c.rep) - 3) * 0.055)) : 0.7 }
/** shirts sell because of the name of the club, the men who wear them, and how well they are loved */
export const shirtWeek = (c: Club, S: Player[]) => {
  const b = c.biz; return 354 * Math.exp(Math.min(94, c.rep) * 0.0904) * starPower(c, S) * (0.4 + c.fans / 103) * (b ? b.pull * (1 + b.shop * 0.08) * b.camps.reduce((s, x) => s * (1 + (SELL[x.k] ?? 0) * x.q), 1) : 1)
}
/** how much a running campaign adds to shirt sales, at normal quality */
export const SELL: Record<string, number> = { launch: 0.5, derby: 0.25, film: 0.12, local: 0.06 }
/** what comes in and goes out of a club every week, apart from wages, gates, prizes, academies and loans */
export function flows(w: World, c: Club, S: Player[] = squad(w, c.id)): Record<string, number> {
  const mine = c.id === w.user, L = {} as Record<string, number>, k = scale(c)
  L['Television'] = tvWeek(c); L['Sponsors'] = mine && c.biz ? c.biz.deals.reduce((s, d) => s + dealWeek(c, d), 0) : sponsorWeek(c); L['Shirts and shop'] = shirtWeek(c, S)
  L['Staff'] = -(mine ? w.staff.reduce((s, x) => s + x.wage, 0) + 8000 * k : 14000 * k); L['Upkeep'] = -(Object.values(c.fac).reduce((a, b) => a + b * b, 0) * 340 + c.cap) * Math.sqrt(NATS[c.nat].tv + 0.05); L['Running costs'] = -0.2 * (L['Television'] + L['Sponsors'])
  return L
}
export const repay = (c: Club) => (c.debt > 0 ? Math.min(c.debt, c.due || Math.max(20000, c.debt * 0.012)) : 0)
export const acadWeek = (c: Club, l: number) => 5500 * l * l * Math.sqrt(NATS[c.nat].tv + 0.08) * Math.min(1.1, 0.3 + c.rep / 75)
/** pocket money for a boy in the youth team */
export const youthWage = (c: Club) => Math.round(Math.max(20, Math.min(250, scale(c) * 900)) / 10) * 10
/** the wages the club really pays each week, with loans shared as agreed */
export const bill = (w: World, c: Club, S: Player[] = squad(w, c.id), out: Player[] = w.P) => S.reduce((s, p) => s + p.wage * (p.loan ? 1 - p.loan.share : 1), 0) + out.reduce((s, p) => (p && p.loan && p.loan.from === c.id ? s + p.wage * p.loan.share : s), 0)

/** a home crowd in money: tickets sold on the day (season tickets were paid for in the summer), less stewards, police and cleaning */
export const DAYCOST = 0.25
export const takings = (c: Club, att: number, league: boolean) => Math.max(0, att - (league && c.biz?.pass ? c.biz.pass.n : 0)) * c.ticket * does.stad(c.fac.stad)
export const gateNet = (c: Club, att: number, league: boolean) => takings(c, att, league) - DAYCOST * att * c.ticket * does.stad(c.fac.stad)
/** what a home league game brings in, against the average visitor */
export function gateGuess(w: World, c: Club) { let s = 0, n = 0; for (const a of w.C) if (a.nat === c.nat && a.tier === c.tier && a.id !== c.id) { s += attendance(w, c, a, 'league'); n++ } return gateNet(c, s / Math.max(1, n), true) }
/** the crowd and the money of an ordinary home league game if a ticket cost this much */
export function crowdAt(w: World, c: Club, ticket: number) { const C = { ...c, ticket }; let s = 0, n = 0; for (const a of w.C) if (a.nat === c.nat && a.tier === c.tier && a.id !== c.id) { s += attendance(w, C, a, 'league'); n++ } const att = Math.round(s / Math.max(1, n) / 10) * 10; return { att, net: gateNet(C, att, true) } }
/** the league's money for a place in the table */
export const prizeAt = (c: Club, pos: number) => NATS[c.nat].tv * (c.tier === 1 ? 4.2e7 : 6e6) * (0.22 + 0.78 * ((17 - pos) / 16) ** 1.5)

export interface Look { week: number; home: number; left: number; prize: number; end: number; safe: number; dry: number; inc: [string, number][]; out: [string, number][] }
/**
 * The season ahead in one look: what a normal week adds or takes, what the home games still to come bring in, and where the balance ends if nothing changes.
 * `safe` is what you can spend today and still finish the season out of the red, before any prize money. `dry` is the number of weeks until the money runs out, or 0.
 */
export function outlook(w: World, c: Club, S: Player[] = squad(w, c.id)): Look {
  const L = flows(w, c, S), ac = c.id === w.user ? Object.values(w.acad).reduce((s, l) => s + (l ? acadWeek(c, l) : 0), 0) : 0, loan = repay(c), pay = bill(w, c, S), left = Math.max(0, WEEKS - Math.floor(w.day / 7))
  const inc: [string, number][] = [], out: [string, number][] = [['Wages', pay]]; for (const k in L) (L[k] >= 0 ? inc : out).push([k, Math.abs(L[k])]); if (ac) out.push(['Academies', ac]); if (loan) out.push(['Bank loan', loan])
  let home = 0; for (const f of w.fx) if (f.h === c.id && !f.done && !f.n) { const k = w.comps[f.c].k; home += gateNet(c, attendance(w, c, w.C[f.a], k), k === 'league') }
  const week = inc.reduce((s, x) => s + x[1], 0) - out.reduce((s, x) => s + x[1], 0), end = c.cash + week * left + home, per = week + home / Math.max(1, left)
  return { week, home, left, prize: prizeAt(c, Math.min(16, c.aim + 2)), end, safe: Math.max(0, Math.min(c.cash, end)), dry: per < 0 && c.cash > 0 ? Math.min(99, Math.floor(c.cash / -per)) : 0, inc, out }
}
/** an ordinary week's income before anything is paid, home games and season tickets included: banks go by it */
export function turnover(w: World, c: Club, S?: Player[]) { const L = flows(w, c, S), g = c.biz?.pass ? { ...c, biz: { ...c.biz, pass: undefined } } : c; return L['Television'] + L['Sponsors'] + L['Shirts and shop'] + (Math.max(0, gateGuess(w, g)) * HOMES) / WEEKS + prizeAt(c, c.aim || 8) / WEEKS }
/** the size of a club in the eyes of advertisers and builders. It is the same the day before and the day after you sign a sponsor or start a campaign. */
export const size = (w: World, c: Club, S?: Player[]) => turnover(w, { ...c, biz: undefined }, S)

// ───────── how the other clubs look after their money ─────────
/** what a whole season leaves for wages, by the week */
export const wageRoom = (w: World, c: Club, S?: Player[]) => { const L = flows(w, c, S); let n = 0; for (const k in L) n += L[k]; return n + (gateGuess(w, c) * HOMES + prizeAt(c, c.aim || 8)) / WEEKS - repay(c) }
/** what they dare to spend on players: most of the balance, once the rest of the season's wages are covered */
export function purse(w: World, c: Club, S?: Player[]) { if (c.cash <= 0) return 0; const left = Math.max(8, WEEKS - Math.floor(w.day / 7)), n = wageRoom(w, c, S) - bill(w, c, S, []); return Math.max(0, 0.72 * Math.min(c.cash, c.cash + n * left)) }

// ───────── the bank ─────────
export interface Loan { t: string; amt: number; back: number; wk: number; n: number }
const round = (v: number) => { const q = 10 ** Math.max(2, Math.floor(Math.log10(Math.max(100, v))) - 1); return Math.round(v / q) * q }
/** three sizes of loan. The bigger the loan, the dearer the money. Nobody lends more than about fifteen weeks of income in all. */
export function loans(w: World, c: Club): Loan[] { const t = turnover(w, c); return ([['Small', 4, 0.08, 30], ['Medium', 8, 0.12, 45], ['Large', 14, 0.16, 90]] as const).map(([n, k, r, wk]) => { const amt = round(t * k), back = Math.round(amt * (1 + r)); return { t: n, amt, back, wk: Math.round(back / wk), n: wk } }).filter(l => c.debt + l.back <= t * 17) }
export function borrow(w: World, l: Loan) { const c = w.C[w.user]; money2(c, 'Bank loan', l.amt); c.due = repay(c) + l.wk; c.debt += l.back }
/** paying it all back at once saves five in a hundred of what is left */
export const settleCost = (c: Club) => Math.round(c.debt * 0.95)
export function settle(w: World): string { const c = w.C[w.user], x = settleCost(c); if (!c.debt) return 'There is nothing to pay back.'; if (c.cash < x) return 'There is not enough money for that.'; money2(c, 'Bank loan', -x); c.debt = 0; c.due = 0; return '' }
const money2 = (c: Club, k: string, v: number) => { c.cash += v; c.fin.season[k] = (c.fin.season[k] ?? 0) + v }
