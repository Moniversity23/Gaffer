import { clamp } from '../core/math'
import { hash, makeRng, range, shuffle } from '../core/rng'
import { level, purse } from './books'
import { moveUp } from './deals'
import { stopExtra } from './extra'
import { fixXI } from './game'
import { boyFloor, eur, interest, loanFit, loanOut, movePlayer, nice, nm, STAND, standing, wantWage, worth } from './market'
import { news } from './mail'
import { canTrade, END_DAY, money, squad } from './season'
import type { Club, Player, World } from './types'

/**
 * The quick moves: what the menu under your finger does with a player, without opening his page.
 * Clubs that would take him are worked out from the week and the man, never with the world's own dice, so looking costs and changes nothing.
 */
export interface Taker { c: Club; fee: number; say: string; rank: number }
const own = (w: World, p: Player, n: number) => makeRng(hash(w.seed, w.yr, Math.floor(w.day / 7), p.id, n))
export { loanFit, STAND, standing }

/** up to four clubs ready to take him on loan today, best for his minutes first */
export function loanClubs(w: World, p: Player, n = 4): Taker[] {
  if (p.club !== w.user || p.loan || !canTrade(w)) return []
  const r = own(w, p, 71), v = worth(w, p), out = new Map<number, number>(); w.P.forEach(q => { if (q?.loan?.from === w.user) out.set(q.club, (out.get(q.club) ?? 0) + 1) })
  const L = shuffle(r, w.C.filter(loanFit(w, p)).filter(c => (out.get(c.id) ?? 0) < 2)).slice(0, 14).map(c => { const rank = standing(w, p, c); return { c, rank, fee: nice(v * range(r, 0.012, 0.045) * (1.1 - rank * 0.25)), say: STAND[rank] } }).filter(x => x.c.cash > x.fee * 2)
  return L.sort((a, b) => a.rank - b.rank || b.c.rep - a.c.rep).slice(0, n)
}
/** up to three clubs that would buy him today. They know you are in a hurry, so waiting for calls usually brings more */
export function buyers(w: World, p: Player, n = 3): Taker[] {
  if (p.club !== w.user || p.loan || !canTrade(w)) return []
  const r = own(w, p, 72), v = worth(w, p)
  const L = shuffle(r, w.C.filter(c => c.id !== w.user && Math.abs(level(c.rep) - Math.max(p.ovr, boyFloor(w))) < 7 && c.cash > v)).slice(0, 30).filter(c => interest(w, p, c).v > 0.36 && purse(w, c) > v * 0.9).slice(0, n).map(c => ({ c, rank: standing(w, p, c), fee: nice(v * range(r, 0.7, 0.88)), say: '' }))
  return L.sort((a, b) => b.fee - a.fee)
}
/** he goes, so nothing of yours may still count on him */
function gone(w: World, p: Player) { const c = w.C[w.user]; stopExtra(w, p.id); c.xi = c.xi.map(i => (i === p.id ? 0 : i)); c.bench = c.bench.filter(i => i !== p.id); w.msg.forEach(m => { if (m.act && !m.act.done && m.act.d?.pid === p.id && m.k === 'bid') m.act.done = 'He has gone in the meantime.' }) }
export function sendOn(w: World, p: Player, x: Taker): string {
  if (!canTrade(w) || p.club !== w.user || p.loan) return ''
  gone(w, p); if (x.fee) { money(w, w.C[w.user], 'Transfers in', x.fee); money(w, x.c, 'Transfers out', -x.fee) } loanOut(w, p, x.c.id, Math.max(4, Math.ceil((END_DAY - 7 - w.day) / 7)), 0); fixXI(w)
  return `${p.l} joins ${x.c.name} on loan until the summer`
}
export function sellTo(w: World, p: Player, x: Taker): string {
  if (!canTrade(w) || p.club !== w.user || p.loan) return ''
  gone(w, p); movePlayer(w, p, x.c.id, x.fee, wantWage(p, x.c), clamp(33 - p.age, 1, 4)); fixXI(w)
  return `${p.l} is sold to ${x.c.name} for ${eur(x.fee)}`
}
/** up to the first team, or back to the boys */
export function place(w: World, p: Player, sq: 0 | 1 | 2): string {
  if (p.club !== w.user || p.sq === sq) return ''
  const c = w.C[w.user], up = sq === 0, t = p.sq === 2 && sq < 2 ? moveUp(w, p) : ''; p.sq = sq
  if (up) { p.mor = clamp(p.mor + 5, 0, 100); if (p.age < 20 && !p.st.ap && !p.hist.some(h => h.ap)) news(w, `${nm(p)}, ${p.age}, moves up to the first team`, 'club', c.id, p.id) }
  else { c.xi = c.xi.map(i => (i === p.id ? 0 : i)); c.bench = c.bench.filter(i => i !== p.id); if (p.age > 18) p.mor = clamp(p.mor - 4, 0, 100) }
  fixXI(w); return up ? `${p.l} trains with the first team now. ${t}`.trim() : sq === 2 ? `${p.l} plays for the youth team now` : `${p.l} is with the reserves now. ${t}`.trim()
}
/** the lists other clubs read. Being put up for sale hurts a little, once */
export function list(w: World, p: Player, v: 0 | 1 | 2): string { if (v === 1 && p.list !== 1 && !p.want) p.mor = Math.max(0, p.mor - 6); p.list = v; return v === 1 ? `${p.l} is for sale. Clubs will call${canTrade(w) ? '' : ' once the window opens'}` : v === 2 ? `${p.l} is up for loan. Clubs will call${canTrade(w) ? '' : ' once the window opens'}` : `${p.l} is off the list` }
/** what it costs to end his contract today */
export const payOff = (w: World, p: Player) => p.wage * Math.max(4, (p.until - w.yr) * 22)
export function release(w: World, p: Player): string { const pay = payOff(w, p); gone(w, p); money(w, w.C[w.user], 'Wages', -pay); p.club = -1; p.list = 0; p.want = ''; p.sq = 0; fixXI(w); return `${p.l} has left the club` }

/** for the next match: in the team, on the bench or not in the squad */
export const spot = (w: World, p: Player): 0 | 1 | 2 => { const c = w.C[w.user]; return c.xi.includes(p.id) ? 0 : c.bench.includes(p.id) ? 1 : 2 }
/** puts him on the bench, or leaves him out. Whoever fits best takes the place he leaves */
export function seat(w: World, p: Player, to: 1 | 2): string {
  const c = w.C[w.user], was = spot(w, p); if (was === to) return ''
  c.xi = c.xi.map(i => (i === p.id ? 0 : i)); c.bench = c.bench.filter(i => i !== p.id)
  if (was === 0) { const held = p.inj; p.inj = 999; fixXI(w); p.inj = held; c.bench = c.bench.filter(i => i !== p.id) }
  if (to === 1) { if (c.bench.length >= 9) { const last = [...c.bench].reverse().find(i => w.P[i]?.pos !== 'GK' || p.pos === 'GK'); c.bench = c.bench.filter(i => i !== last) } c.bench.push(p.id) }
  return to === 1 ? `${p.l} is on the bench` : `${p.l} is left out of the next match`
}
