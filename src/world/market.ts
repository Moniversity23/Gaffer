import { clamp } from '../core/math'
import { chance, gauss, int, pick, range, rnd, shuffle } from '../core/rng'
import type { Pos } from '../engine/types'
import { FORMATIONS } from '../engine/tactics'
import { fairWage, value } from './ratings'
import { money, rosters, windowOpen } from './season'
import { type Bid, type Club, type Player, type World } from './types'
import { mail, news } from './mail'

export const eur = (n: number) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e9 ? `${s}€${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}€${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `${s}€${a < 9950 ? +(a / 1e3).toFixed(1) : Math.round(a / 1e3)}K` : `${s}€${Math.round(a)}` }
export const nice = (v: number) => { if (v <= 0) return 0; const q = Math.pow(10, Math.max(3, Math.floor(Math.log10(v)) - 1)); return Math.round(v / q) * q }
export const nm = (p: Player) => `${p.f} ${p.l}`

/** how much a club needs to keep him: 0 surplus … 1 irreplaceable */
export function importance(w: World, p: Player, R?: Player[]): number { if (p.club < 0) return 0; const l = (R ?? w.P.filter(x => x && x.club === p.club)).filter(x => x.pos === p.pos && x.sq !== 2).sort((a, b) => b.ovr - a.ovr), i = l.indexOf(p), nx = l[i + 1]; return clamp((i === 0 ? 0.6 : i === 1 ? 0.35 : 0.1) + (nx ? (p.ovr - nx.ovr) * 0.04 : 0.3), 0, 1) }
/** the least the selling club would take, in private */
export function askPrice(w: World, p: Player, buyer: Club): number {
  if (p.club < 0) return 0
  const c = w.C[p.club], im = importance(w, p), left = p.until - w.yr
  let k = 0.92 + im * 0.85 + clamp((buyer.rep - c.rep) * 0.006, -0.1, 0.25) + (p.pot - p.ovr > 8 && p.age < 22 ? 0.35 : 0)
  if (p.list === 1) k *= 0.68; if (p.want === 'leave') k *= 0.82; if (left <= 0) k *= 0.6; if (buyer.id === c.rival) k *= 1.4; if (c.cash < 0) k *= 0.85; if (!windowOpen(w.day)) k *= 1.2
  return nice(p.val * k)
}
/** would he come? returns 0..1 plus his reason if not */
export function interest(w: World, p: Player, to: Club): { v: number; why: string } {
  const from = p.club >= 0 ? w.C[p.club] : null, lv = 50 + (to.rep - 4) / 2.45, fitL = lv + 6 - p.ovr
  let v = 0.55 + clamp(-fitL * -0.04, -0.6, 0.2) + (from ? clamp((to.rep - from.rep) * 0.013, -0.55, 0.4) : 0.35)
  if (p.want === 'leave') v += 0.3; if (p.pers === 1) v += (to.rep - (from?.rep ?? 40)) * 0.004; if (p.pers === 2 && from) v -= 0.18; if (from && from.rival === to.id) v -= 0.25; if (to.id === w.user) v += clamp((w.me.rep - 50) * 0.003, -0.12, 0.15); if (p.home === to.id && from) v += 0.25; if (p.age > 31) v += 0.1
  const why = fitL < -6 ? `${p.l} wants to play at a higher level.` : from && to.rep < from.rep - 12 ? `${p.l} sees it as a step down from ${from.name}.` : `${p.l} is settled where he is.`
  return { v: clamp(v, 0, 1), why }
}
export const wantWage = (p: Player, to: Club) => { const f = fairWage(p.ovr + Math.max(0, p.pot - p.ovr) * (p.age < 23 ? 0.18 : 0), p.age, to.rep); return Math.round(Math.max(f * 1.05, p.club >= 0 ? p.wage * 1.08 : f * 0.8) / 50) * 50 }

export function movePlayer(w: World, p: Player, to: number, fee: number, wage: number, yrs: number, o: { sellOn?: number; clause?: number; free?: boolean } = {}) {
  const from = p.club, C = w.C[to], F = from >= 0 ? w.C[from] : null
  if (F && fee) { money(w, F, 'Transfers in', fee); F.budget += Math.round(fee * 0.75); for (const s of w.sold.filter(s => s.pid === p.id && s.to === from)) { const cut = Math.round((fee * s.pct) / 100); money(w, F, 'Transfers out', -cut); money(w, w.C[s.from], 'Transfers in', cut); if (s.from === w.user) mail(w, 'transfer', `Sell-on clause pays ${eur(cut)}`, `${nm(p)} has moved from ${F.name} to ${C.name} for ${eur(fee)}. Your ${s.pct}% clause earns the club ${eur(cut)}.`, { who: p.id }) } w.sold = w.sold.filter(s => s.pid !== p.id) }
  if (fee) { money(w, C, 'Transfers out', -fee); C.budget -= fee }
  if (o.sellOn && from >= 0) w.sold.push({ pid: p.id, from, to, pct: o.sellOn })
  p.club = to; p.sq = 0; p.wage = wage; p.until = w.yr + yrs; p.clause = o.clause ?? 0; p.list = 0; p.want = ''; p.loan = null; p.joined = w.yr; p.paid = fee; p.mor = clamp(p.mor + 10, 40, 95); p.sharp = Math.min(p.sharp, 70); p.role = 0
  p.val = value(p.ovr, p.age, p.pot, p.until - w.yr)
  for (const c of [F, C]) if (c) c.xi = c.xi.map(i => (i === p.id ? 0 : i))
  if (fee > 3.5e7 || (to === w.user || from === w.user) || (F && F.nat === w.C[w.user]?.nat && fee > 1.2e7)) news(w, `${nm(p)} joins ${C.name}${F ? ` from ${F.name}` : ''}${fee ? ` for ${eur(fee)}` : ' on a free transfer'}`, 'transfer', to, p.id)
  if (fee && (!w.rec.fee || fee > w.rec.fee.v)) w.rec.fee = { v: fee, t: `${nm(p)} → ${C.name} (${eur(fee)})` }
}
export function loanOut(w: World, p: Player, to: number, weeks: number, share: number, opt = 0) { p.loan = { from: p.club, until: w.day + weeks * 7, opt, share }; p.club = to; p.sq = 0; p.list = 0; news(w, `${nm(p)} joins ${w.C[to].name} on loan from ${w.C[p.loan.from].name}`, 'transfer', to, p.id) }
export function endLoan(w: World, p: Player) { if (!p.loan) return; const o = p.loan; p.club = o.from; p.loan = null; p.sq = p.age < 19 ? 2 : 0; if (o.from === w.user) mail(w, 'transfer', `${p.l} is back from his loan`, `${nm(p)} returns after ${p.st.ap} appearances and ${p.st.g} goals this season. His coaches rate him ${p.ovr} now.`, { who: p.id }) }

// ───────── you, at the table ─────────
/** make or raise an offer. The club answers there and then, the way a phone call goes. */
export function makeBid(w: World, p: Player, fee: number, o: { kind?: 'buy' | 'loan'; sellOn?: number; opt?: number } = {}): { bid: Bid; msg: string } {
  const me = w.C[w.user], from = w.C[p.club]; let b = w.bids.find(x => x.pid === p.id && x.to === w.user && x.st === 'open')
  if (!b) { b = { id: w.mid++, pid: p.id, from: p.club, to: w.user, fee, kind: o.kind ?? 'buy', opt: o.opt ?? 0, sellOn: o.sellOn ?? 0, day: w.day, st: 'open', round: 0, rivals: [] }; w.bids.push(b); if (p.ovr > 72 && chance(w.rng, 0.3 + (p.pot > 84 ? 0.2 : 0))) { const riv = w.C.filter(c => c.id !== w.user && c.id !== p.club && Math.abs(c.rep - Math.max(me.rep, from.rep)) < 14 && c.budget > p.val && c.nat !== 'NGA'); if (riv.length) b.rivals.push(pick(w.rng, riv).id) } }
  b.fee = fee; b.sellOn = o.sellOn ?? 0; b.opt = o.opt ?? 0; b.kind = o.kind ?? 'buy'; b.round++
  if (b.kind === 'loan') { const im = importance(w, p), ok = (p.list === 2 ? 0.95 : 0.55 - im * 0.7 + (p.age < 23 ? 0.25 : 0)) + clamp(fee / Math.max(1, p.val * 0.08), 0, 0.4); if (ok > 0.55 + rnd(w.rng) * 0.2) { b.st = 'agreed'; return { bid: b, msg: `${from.name} agree to the loan.` } } if (b.round >= 3) { b.st = 'rejected'; return { bid: b, msg: `${from.name} end the talks. ${p.l} is part of their plans.` } } return { bid: b, msg: im > 0.5 ? `${from.name}: "He's too important to us to go out on loan."` : `${from.name} want a bigger loan fee.` } }
  if (p.clause && fee >= p.clause) { b.st = 'agreed'; return { bid: b, msg: `You have met the ${eur(p.clause)} release clause. ${from.name} cannot refuse.` } }
  let ask = askPrice(w, p, me) * (1 - b.sellOn * 0.006); if (b.rivals.length) ask *= 1.08; ask *= [0.94, 0.97, 1, 1.03, 1.06][w.me.diff - 1] ?? 1
  const q = fee / Math.max(1, ask)
  if (q >= 1) { b.st = 'agreed'; return { bid: b, msg: `${from.name} accept ${eur(fee)}${b.sellOn ? ` with a ${b.sellOn}% sell-on` : ''}. You can talk to the player.` } }
  if (q < 0.55) { b.round++; if (b.round >= 3) { b.st = 'rejected'; return { bid: b, msg: `${from.name} are insulted and have stopped answering your calls.` } } return { bid: b, msg: `${from.name}: "That isn't a serious offer." They value him far higher.` } }
  if (b.rivals.length && b.round >= 2 && chance(w.rng, 0.22)) { const rv = w.C[b.rivals[0]]; b.st = 'lost'; movePlayer(w, p, rv.id, nice(ask * 1.02), wantWage(p, rv), 4); return { bid: b, msg: `Too slow. ${rv.name} have just agreed ${eur(ask * 1.02)} and ${p.l} is on his way there.` } }
  if (b.round >= 5) { b.st = 'rejected'; return { bid: b, msg: `${from.name} walk away from the table.` } }
  const hint = nice(ask * range(w.rng, 1.02, 1.14)); return { bid: b, msg: `${from.name} turn it down and ask for ${eur(hint)}.${b.rivals.length ? ` ${w.C[b.rivals[0]].name} are interested too.` : ''}` }
}
export interface Terms { wage: number; yrs: number; clause: number; bonus: number; role: number }
export const agentFee = (p: Player, wage: number, fee: number) => nice(Math.max(wage * 6, fee * 0.045) * (p.pers === 1 ? 1.4 : 1))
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
function need(c: Club, R: Player[]): { pos: Pos; min: number } | null {
  const slots = FORMATIONS[c.tac.formation], by = new Map<Pos, number>(); for (const s of slots) by.set(s.pos, (by.get(s.pos) ?? 0) + 1)
  let b: { pos: Pos; min: number } | null = null, bg = 0.8
  for (const [pos, n] of by) { const l = R.filter(p => (p.pos === pos || p.alt.includes(pos)) && p.sq !== 2 && !p.loan).sort((a, z) => z.ovr - a.ovr), st = l[n - 1]?.ovr ?? 40, dep = l[n]?.ovr ?? 40, g = (c.str + 2 - st) + Math.max(0, c.str - 7 - dep) * 0.5 + (l[0] && l[0].age > 32 ? 1.5 : 0); if (g > bg) { bg = g; b = { pos, min: Math.max(st + 1, c.str - 4) } } }
  return b
}
/** one day of business. Rich clubs hunt upgrades, small clubs sell well, prospects are poached, and everybody respects a budget. */
export function aiMarket(w: World) {
  const open = windowOpen(w.day), r = w.rng, late = w.day > 55 && w.day < 63, R = rosters(w), diff = w.me.diff
  // your loan-listed / transfer-listed players and stars attract calls
  if (open) incoming(w, R)
  const act = shuffle(r, w.C.filter(c => c.id !== w.user && chance(r, open ? (late ? 0.3 : 0.14) : 0.012)))
  for (const c of act) {
    const mine = R[c.id], n = need(c, mine); if (!n) continue
    if (!open) { const fa = w.P.filter(p => p && p.club < 0 && p.pos === n.pos && p.ovr >= n.min - 2).sort((a, b) => b.ovr - a.ovr)[0]; if (fa && mine.length < 27) movePlayer(w, fa, c.id, 0, fairWage(fa.ovr, fa.age, c.rep), 1); continue }
    let best: Player | null = null, bs = 0, price = 0
    for (let k = 0; k < 90; k++) {
      const p = w.P[1 + Math.floor(rnd(r) * (w.P.length - 1))]; if (!p || p.pos !== n.pos || p.club === c.id || p.loan || p.club === w.user || p.ovr < n.min || p.joined === w.yr && p.club >= 0) continue
      const ask = p.club < 0 ? 0 : askPrice(w, p, c) * range(r, 0.96, 1.12); if (ask > c.budget || ask > p.val * 2 || ask > 2.4e8) continue
      if (interest(w, p, c).v < 0.42) continue
      const smart = 0.6 + c.mgr.lvl * 0.08 + diff * 0.03, s = (p.ovr - n.min) + Math.max(0, p.pot - p.ovr) * (p.age < 24 ? 0.4 : 0) * smart - (ask / Math.max(1e6, c.budget)) * 2.5 - Math.max(0, p.age - 29) * 0.7 + 1
      if (s > bs) { bs = s; best = p; price = ask }
    }
    if (best) { movePlayer(w, best, c.id, nice(price), wantWage(best, c), clamp(33 - best.age, 1, 5)); if (mine.length > 27) offload(w, c, mine) }
    else if (mine.length < 21) { const p = w.P.filter(p => p && p.club < 0 && p.pos === n.pos).sort((a, b) => b.ovr - a.ovr)[0]; if (p) movePlayer(w, p, c.id, 0, fairWage(p.ovr, p.age, c.rep), 1) }
  }
}
function offload(w: World, c: Club, mine: Player[]) { const x = mine.filter(p => p.sq !== 2 && !p.loan).sort((a, b) => a.ovr + (a.pot - a.ovr) * 0.4 - b.ovr - (b.pot - b.ovr) * 0.4)[0]; if (!x) return; const to = w.C.filter(k => k.id !== c.id && k.id !== w.user && Math.abs(50 + (k.rep - 4) / 2.45 - x.ovr) < 4 && k.budget > x.val * 0.6); if (to.length) movePlayer(w, x, pick(w.rng, to).id, nice(x.val * 0.7), x.wage, 2) }
function incoming(w: World, R: Player[][]) {
  const r = w.rng, me = w.C[w.user]; if (!me) return
  for (const p of R[w.user]) {
    if (p.loan || w.msg.some(m => m.act && !m.act.done && m.act.d?.pid === p.id && m.k === 'bid')) continue
    const pr = p.list === 1 ? 0.13 : p.list === 2 ? 0.12 : 0.0016 + Math.max(0, p.ovr - me.str - 2) * 0.0011 + (p.want === 'leave' ? 0.05 : 0) + (p.pot > 84 && p.age < 22 ? 0.004 : 0); if (!chance(r, pr)) continue
    if (p.list === 2) { const c = w.C.filter(k => k.id !== w.user && 50 + (k.rep - 4) / 2.45 > p.ovr - 4 && 50 + (k.rep - 4) / 2.45 < p.ovr + 6); if (!c.length) continue; const t = pick(r, c), fee = nice(p.val * range(r, 0.02, 0.07)); mail(w, 'bid', `${t.name} want ${p.l} on loan`, `${t.name} offer ${eur(fee)} and will cover his wages until the end of the season. He would play regularly there.`, { who: p.id, club: t.id, act: { k: 'loanbid', d: { pid: p.id, to: t.id, fee }, done: '', opts: [{ t: 'Accept', e: 'yes' }, { t: 'Reject', e: 'no' }] } }); continue }
    const c = w.C.filter(k => k.id !== w.user && k.budget > p.val * 0.8 && interest(w, p, k).v > 0.4 && Math.abs(50 + (k.rep - 4) / 2.45 - p.ovr) < 7); if (!c.length) continue
    const t = pick(r, c), hot = p.clause && t.budget > p.clause && chance(r, 0.35), fee = hot ? p.clause : nice(p.val * (p.list === 1 ? range(r, 0.72, 1.02) : range(r, 0.95, 1.5)))
    if (hot) { mail(w, 'transfer', `${t.name} trigger ${p.l}'s release clause`, `${t.name} have paid ${eur(p.clause)}. The decision is out of your hands and ${nm(p)} has left the club.`, { who: p.id, club: t.id }); movePlayer(w, p, t.id, p.clause, wantWage(p, t), 4); continue }
    mail(w, 'bid', `${t.name} bid ${eur(fee)} for ${p.l}`, `You value ${nm(p)} at ${eur(p.val)}. ${p.want === 'leave' ? 'He has already told you he wants to go. ' : ''}${importance(w, p, R[w.user]) > 0.6 ? 'He is a key man and hard to replace.' : 'You have cover in his position.'}`, { who: p.id, club: t.id, act: { k: 'bid', d: { pid: p.id, to: t.id, fee, max: nice(fee * range(r, 1.02, 1.32)), n: 0 }, done: '', opts: [{ t: `Accept ${eur(fee)}`, e: 'yes' }, { t: 'Ask for 20% more', e: 'more' }, { t: 'Reject', e: 'no' }] } })
  }
}
/** contracts that ran out, renewals at other clubs */
export function contracts(w: World) {
  w.P.forEach(p => {
    if (!p || p.club < 0) return; if (p.loan) return
    if (p.until <= w.yr) {
      if (p.club === w.user) { mail(w, 'contract', `${p.l} has left on a free`, `${nm(p)}'s contract ended and was not renewed.`, { who: p.id }); p.club = -1; p.want = ''; p.list = 0; return }
      const c = w.C[p.club], keep = p.age < 35 && p.ovr > c.str - 7 && chance(w.rng, 0.86); if (keep) { p.until = w.yr + int(w.rng, 1, p.age > 30 ? 2 : 4); p.wage = Math.max(p.wage, fairWage(p.ovr, p.age, c.rep)) } else { p.club = -1; p.list = 0; p.want = '' }
    } else if (p.club !== w.user && p.until - w.yr === 1 && p.ovr > w.C[p.club].str - 4 && chance(w.rng, 0.62)) { p.until += int(w.rng, 2, 4); p.wage = Math.max(p.wage, fairWage(p.ovr, p.age, w.C[p.club].rep)) }
  })
}
