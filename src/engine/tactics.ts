import type { Pos, Tactics } from './types'
import { clamp, lerp } from '../core/math'
import { T as K } from './tune'

export interface Slot { pos: Pos; x: number; z: number } // x: 0 (deepest outfielder) … 1 (most advanced); z: -1 left … 1 right
const S = (s: string): Slot[] => s.trim().split(/\s+/).map(t => { const [pos, x, z] = t.split(':'); return { pos: pos as Pos, x: +x, z: +z } })
/** Eleven slots each; index 0 is always the goalkeeper. */
export const FORMATIONS: Record<string, Slot[]> = {
  '4-3-3': S('GK:0:0 LB:.1:-.86 CB:0:-.3 CB:0:.3 RB:.1:.86 DM:.32:0 CM:.5:-.42 CM:.5:.42 LW:.88:-.86 ST:1:0 RW:.88:.86'),
  '4-2-3-1': S('GK:0:0 LB:.1:-.86 CB:0:-.3 CB:0:.3 RB:.1:.86 DM:.34:-.28 DM:.34:.28 LW:.76:-.84 AM:.7:0 RW:.76:.84 ST:1:0'),
  '4-4-2': S('GK:0:0 LB:.08:-.84 CB:0:-.3 CB:0:.3 RB:.08:.84 LM:.55:-.84 CM:.42:-.26 CM:.42:.26 RM:.55:.84 ST:1:-.24 ST:.94:.24'),
  '4-1-4-1': S('GK:0:0 LB:.08:-.84 CB:0:-.3 CB:0:.3 RB:.08:.84 DM:.28:0 LM:.62:-.85 CM:.54:-.32 CM:.54:.32 RM:.62:.85 ST:1:0'),
  '4-3-1-2': S('GK:0:0 LB:.14:-.88 CB:0:-.3 CB:0:.3 RB:.14:.88 DM:.3:0 CM:.46:-.5 CM:.46:.5 AM:.72:0 ST:1:-.28 ST:1:.28'),
  '4-4-1-1': S('GK:0:0 LB:.06:-.82 CB:0:-.28 CB:0:.28 RB:.06:.82 LM:.52:-.82 CM:.38:-.26 CM:.38:.26 RM:.52:.82 AM:.76:.06 ST:1:0'),
  '3-5-2': S('GK:0:0 CB:0:-.48 CB:-.03:0 CB:0:.48 LM:.44:-.95 DM:.3:0 CM:.5:-.36 CM:.5:.36 RM:.44:.95 ST:1:-.24 ST:.96:.24'),
  '3-4-3': S('GK:0:0 CB:0:-.48 CB:-.03:0 CB:0:.48 LM:.46:-.92 CM:.4:-.24 CM:.4:.24 RM:.46:.92 LW:.88:-.64 ST:1:0 RW:.88:.64'),
  '5-3-2': S('GK:0:0 LB:.1:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.1:.92 CM:.42:-.42 DM:.34:0 CM:.42:.42 ST:1:-.24 ST:.94:.24'),
  '5-4-1': S('GK:0:0 LB:.06:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.06:.92 LM:.5:-.74 CM:.36:-.24 CM:.36:.24 RM:.5:.74 ST:1:0'),
}
export const FORMATION_NAMES = Object.keys(FORMATIONS)
export const MENTALITY = ['Park the bus', 'Defensive', 'Balanced', 'Attacking', 'Ultra attacking']

/**
 * Where a slot wants to be, in attack coordinates (own goal at x = -52.5, target goal at +52.5), given the ball and how much we "have" it.
 * Out: [x, z]
 */
export function shape(slot: Slot, t: Tactics, bx: number, bz: number, att: number, line: number, out: [number, number]) {
  const men = t.mentality
  // block length: stretched with the ball, compact without
  const len = lerp((t.line ? 27 : 23) - (t.line === 2 ? 2 : 0) - (men < -1 ? 4 : 0), 43 + men, att)
  let x = line + slot.x * len
  const full = slot.pos === 'LB' || slot.pos === 'RB' || (slot.pos === 'LM' || slot.pos === 'RM')
  if (full) x += att * (6 + men * 1.9 + clamp((bx + 10) * 0.12, 0, 5))
  if (slot.pos === 'DM') x -= att * 2
  if (slot.pos === 'ST' || slot.pos === 'LW' || slot.pos === 'RW') x += (1 - att) * (men * 3 + t.counter * 2)
  if (slot.pos === 'CM' || slot.pos === 'AM') x += att * men * 1.5
  const w = lerp(21 + t.width * 1.5, 27.5 + t.width * 2.4 + t.focus * 1.2, att)
  let z = slot.z * w
  z = lerp(z * 0.86 + bz * 0.46, z + bz * 0.16, att)
  // never leave the pitch, never stand behind the goal line
  out[0] = clamp(x, -47, 46)
  out[1] = clamp(z, -32.5, 32.5)
}

/** Height of the back line in attack coordinates. */
export function lineTarget(t: Tactics, bx: number, att: number): number {
  const deep = lerp((t.line ? 19 - t.line * 4 : 14) - t.mentality * 1.2, 24 - t.line * 3 - t.mentality * 1.6, att)
  const top = lerp(K.lineTop + 2 + t.line * 6 + t.mentality * 2.5, 2 + t.line * 5 + t.mentality * 1.8, att)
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
