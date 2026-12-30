import type { Pos, Tactics } from './types'
import { clamp, lerp } from '../core/math'
import { baseOf, FORMATIONS, type Letter, type Slot } from './shapes'
import { T as K } from './tune'

export { ABOUT, BASES, baseOf, FORMATIONS, GROUPS, keyOf, letterOf, LETTER, LETTERS, type Letter, type Move, type Slot } from './shapes'

/** the shape a team really plays: the eleven places, with your own orders on top of what the version brings */
const made = new WeakMap<object, Slot[]>()
export function layout(t: Pick<Tactics, 'formation' | 'moves'>): Slot[] {
  const F = FORMATIONS[t.formation] ?? FORMATIONS[baseOf(t.formation)] ?? FORMATIONS['4-3-3'], m = t.moves?.[t.formation]; if (!m) return F
  let L = made.get(m); if (!L) made.set(m, (L = F.map((s, i) => (i && m[i] ? { ...s, mv: m[i] } : s)))); return L
}
/** where he stands on the drawing board once his orders count: how far up, and how far out */
export const farUp = (s: Slot, ball = true) => s.x + (s.mv ? s.mv[ball ? 0 : 2] : 0)
export const farOut = (s: Slot, ball = true) => s.z + (s.mv ? s.mv[ball ? 1 : 3] : 0)
/** The same ten men in another shape: everybody goes to the free place nearest to where he was, as long as it is one he can play. Returns the new place of each old one. */
export function settle(from: Slot[], to: Slot[], can: (old: number, pos: Pos) => number): number[] {
  const cost = (i: number, j: number) => Math.hypot((from[i].x - to[j].x) * 1.5, from[i].z - to[j].z) + (1 - can(i, to[j].pos)) * 4, at = from.map((_, i) => i)
  for (let n = 0, go = true; go && n < 12; n++) { go = false; for (let i = 1; i < 11; i++) for (let k = i + 1; k < 11; k++) if (cost(i, at[k]) + cost(k, at[i]) < cost(i, at[i]) + cost(k, at[k]) - 1e-9) { const t = at[i]; at[i] = at[k]; at[k] = t; go = true } }
  return at
}
/** the version of a shape that fits how a coach likes to play */
export const suits = (t: Tactics): Letter => (t.mentality < 0 || t.counter || t.line === 0 ? 'D' : t.passing === 0 || t.tempo === 0 ? 'C' : t.mentality > 0 || (t.press === 2 && t.tempo === 2) ? 'B' : 'A')
export const MENTALITY = ['Park the bus', 'Defensive', 'Balanced', 'Attacking', 'Ultra attacking']

/**
 * Where a slot wants to be, in attack coordinates (own goal at x = -52.5, target goal at +52.5), given the ball and how much we "have" it.
 * Out: [x, z]
 */
export function shape(slot: Slot, t: Tactics, bx: number, bz: number, att: number, line: number, out: [number, number]) {
  const men = t.mentality
  // block length: stretched with the ball, compact without
  const len = lerp((t.line ? 27 : 23) - (t.line === 2 ? 2 : 0) - (men < -1 ? 4 : 0), 43 + men, att)
  const mv = slot.mv, ox = mv ? lerp(mv[2], mv[0], att) : 0, oz = mv ? lerp(mv[3], mv[1], att) : 0 // his own orders, with the ball and without
  let x = line + (slot.x + ox) * len
  const full = slot.pos === 'LB' || slot.pos === 'RB' || (slot.pos === 'LM' || slot.pos === 'RM')
  if (full) x += att * (6 + men * 1.9 + clamp((bx + 10) * 0.12, 0, 5))
  if (slot.pos === 'DM') x -= att * 2
  if (slot.pos === 'ST' || slot.pos === 'LW' || slot.pos === 'RW') x += (1 - att) * (men * (men > 0 ? 2 : 3) + t.counter * 2)
  if (slot.pos === 'CM' || slot.pos === 'AM') x += att * men * 1.5
  const w = lerp(21 + t.width * 1.5, 27.5 + t.width * 2.4 + t.focus * 1.2, att)
  let z = (slot.z + oz) * w
  z = lerp(z * 0.86 + bz * 0.46, z + bz * 0.16, att)
  // never leave the pitch, never stand behind the goal line
  out[0] = clamp(x, -47, 46)
  out[1] = clamp(z, -32.5, 32.5)
}

/** Height of the back line in attack coordinates. */
export function lineTarget(t: Tactics, bx: number, att: number): number {
  const men = t.mentality > 0 ? t.mentality * 0.4 : t.mentality // the front men go, the back line only follows a little: that is where the space comes from
  const deep = lerp((t.line ? 19 - t.line * 4 : 14) - men * 1.2, 24 - t.line * 3 - men * 1.6, att)
  const top = lerp(K.lineTop + 2 + t.line * 6 - (t.line === 2 ? 3 : 0) + men * 2.5 + (t.press === 2 && t.line ? 2.5 : 0), 2 + t.line * 5 + men * 1.8, att)
  return clamp(bx - deep, -41, top)
}
/** How far up the pitch (attack coords of the defending side) this team starts to press. */
export const pressHeight = (t: Tactics) => [K.pressH - 22, K.pressH, 34][t.press] + t.mentality * 5

/** Effectiveness of a player in a slot that isn't his natural one. */
const FAM: Record<Pos, Partial<Record<Pos, number>>> = {
  GK: {}, CB: { DM: .86, LB: .84, RB: .84 }, LB: { LM: .9, CB: .85, RB: .82, LW: .78 }, RB: { RM: .9, CB: .85, LB: .82, RW: .78 },
  DM: { CM: .94, CB: .86 }, CM: { DM: .93, AM: .92, LM: .82, RM: .82 }, AM: { CM: .91, LW: .87, RW: .87, ST: .87 },
  LM: { LW: .95, LB: .86, RM: .86, CM: .84 }, RM: { RW: .95, RB: .86, LM: .86, CM: .84 },
  LW: { LM: .94, RW: .9, ST: .88, AM: .88 }, RW: { RM: .94, LW: .9, ST: .88, AM: .88 }, ST: { AM: .87, LW: .86, RW: .86 },
}
export const familiarity = (nat: Pos, slot: Pos) => (nat === slot ? 1 : nat === 'GK' || slot === 'GK' ? 0.3 : FAM[nat][slot] ?? 0.74)
