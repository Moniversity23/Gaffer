import { clamp } from '../core/math'
import { chance, hash, makeRng } from '../core/rng'
import { ATTR_NAMES, ATTRS } from '../engine/types'
import { develop, FOCUS } from './life'
import { mail } from './mail'
import { GKA, rate } from './ratings'
import { injure, squad } from './season'
import type { Player, World } from './types'

/**
 * Intense training: one player at a time, six weeks alone with a coach. It is made for the men who seldom play.
 * It gives several weeks' growth in one, most to those without games. It costs a place (your coaches have only so many), energy, and a little risk.
 */
export const WEEKS = 6, REST = 28, TIRED = 86
const abs = (w: World) => w.yr * 364 + w.day
/** the work that suits each place on the pitch, when you have not chosen any */
export const WORK: Record<string, string> = { GK: 'keeper', CB: 'defend', LB: 'defend', RB: 'defend', DM: 'tactical', CM: 'possession', AM: 'attack', LM: 'attack', RM: 'attack', LW: 'attack', RW: 'attack', ST: 'attack' }
export const workOf = (p: Player) => (FOCUS[p.tr]?.k.length ? p.tr : WORK[p.pos])
export const inExtra = (w: World, p: Player) => !!w.xt?.some(x => x.pid === p.id) && p.club === w.user
export const extraOf = (w: World, id: number) => w.xt?.find(x => x.pid === id)
/** how many your coaches can take at once */
export const places = (w: World) => clamp(2 + w.staff.filter(s => s.kind === 'coach').length + (w.staff.some(s => s.kind === 'assistant') ? 1 : 0), 2, 6)
/** days until he may go again */
export const restLeft = (w: World, id: number) => Math.max(0, (w.xr?.[id] ?? 0) - abs(w))
/** how long he still has, in words */
export const daysLeft = (w: World, id: number) => { const n = extraOf(w, id)?.left ?? 0; return `${n} week${n === 1 ? '' : 's'}` }
export function extraWhy(w: World, p: Player): string {
  if (p.club !== w.user || p.loan) return 'He is not training with you'; if (inExtra(w, p)) return 'He is in it already'; if (p.inj > 0) return 'He is injured'
  const d = restLeft(w, p.id); if (d) return `He needs ${Math.ceil(d / 7)} more week${d > 7 ? 's' : ''} of rest first`
  return (w.xt?.length ?? 0) >= places(w) ? `Your coaches are busy with ${places(w)} already` : ''
}
export function startExtra(w: World, p: Player): string { const e = extraWhy(w, p); if (!e) (w.xt ??= []).push({ pid: p.id, left: WEEKS, from: p.a.map(x => Math.round(x)), r: rate(p.a, p.pos) }); return e }
export function stopExtra(w: World, id: number) { const x = extraOf(w, id); w.xt = (w.xt ?? []).filter(y => y.pid !== id); if (x && x.left < WEEKS) (w.xr ??= {})[id] = abs(w) + REST }
/** games he has had, as a share of what there was */
export const used = (w: World, p: Player) => (w.day < 21 ? 0 : clamp(p.st.min / Math.max(1, (w.day / 7 - 3) * 60), 0, 1))
/** who should be in it: men with room to grow who hardly play */
export const seldom = (w: World) => squad(w, w.user).filter(p => !p.loan && p.inj <= 0 && p.pot > p.ovr && p.age < 28 && used(w, p) < 0.3 && !inExtra(w, p)).sort((a, b) => outlookKey(w, b) - outlookKey(w, a))
const outlookKey = (_w: World, p: Player) => (p.pot - p.ovr) * (p.age < 21 ? 1.2 : p.age < 24 ? 0.85 : 0.4)
/** what six weeks would do for his rating, with it and without it */
export function promise(w: World, p: Player): { on: number; off: number } {
  const run = (on: boolean) => { const q = { ...p, a: [...p.a] }, v: World = { ...w, rng: makeRng(hash(w.seed, p.id, 61)), xt: on ? [{ pid: p.id, left: WEEKS, from: [], r: 0 }] : [] }; for (let i = 0; i < WEEKS; i++) develop(v, q, w.C[w.user]); return rate(q.a, q.pos) - rate(p.a, p.pos) }
  return { on: run(true), off: run(false) }
}
/** the skills that went up most since he began */
export function gains(p: Player, from: number[]) { return ATTRS.map((k, i) => ({ k, n: ATTR_NAMES[k].toLowerCase().replace('gk ', ''), d: Math.round(p.a[i]) - from[i] })).filter(x => x.d > 0 && (p.pos === 'GK' || !GKA.has(x.k))).sort((a, b) => b.d - a.d) }
/** every week, after everybody has trained */
export function extraWeek(w: World) {
  if (!w.xt?.length) return; const r = makeRng(hash(w.seed, w.yr, w.day, 88)), out: string[] = [], who: number[] = []
  for (const x of [...w.xt]) {
    const p = w.P[x.pid]; if (!p || p.club !== w.user || p.loan) { w.xt = w.xt.filter(y => y !== x); continue }
    if (p.inj > 0) { const g = gains(p, x.from).slice(0, 2); stopExtra(w, p.id); who.push(p.id); out.push(`${p.f} ${p.l} had to stop because he is injured${g.length ? `, but he gained ${g.map(s => `${s.d} in ${s.n}`).join(' and ')}` : ''}.`); continue }
    p.sharp = Math.min(100, Math.max(p.sharp, 58) + 3); if (chance(r, p.cond < 60 ? 0.02 : 0.007)) { const was = w.rng; w.rng = r; injure(w, p); w.rng = was; mail(w, 'medical', `${p.l} is hurt in training`, `${p.injN}, in his extra work. He will be out for about ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}.`, { who: p.id }); stopExtra(w, p.id); continue }
    if (--x.left > 0) continue
    const g = gains(p, x.from).slice(0, 3), d = rate(p.a, p.pos) - x.r; stopExtra(w, p.id); who.push(p.id)
    out.push(`${p.f} ${p.l}: ${d >= 0.05 ? `+${d.toFixed(1)} on his rating` : 'no better on the whole'}${g.length ? `, with ${g.map(s => `${s.d} more in ${s.n}`).join(', ')}` : ''}.`); p.mor = clamp(p.mor + 5, 0, 100)
  }
  if (out.length) mail(w, 'coach', out.length > 1 ? 'Intense training: the results' : 'Intense training is over', `${out.join(' ')} ${out.length > 1 ? 'They rest' : 'He rests'} for four weeks before another round, and ${(places(w) - (w.xt?.length ?? 0))} place${places(w) - (w.xt?.length ?? 0) === 1 ? ' is' : 's are'} free now.`, { who: who.length === 1 ? who[0] : -1, from: w.staff.find(s => s.kind === 'coach')?.name ?? 'Your coaches' })
}
