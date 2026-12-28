import { ATTRS, type AttrKey, type Attrs, type Pos } from '../engine/types'
import { clamp } from '../core/math'
import { gauss, rnd, type RngState } from '../core/rng'
import type { Player } from './types'

/** Position-specific weightings: what each job actually needs. Overall is the weighted mean, so it means something on the pitch. */
const W: Record<Pos, Partial<Record<AttrKey, number>>> = {
  GK: { ref: 22, gkp: 18, han: 16, div: 16, one: 9, aer: 8, dis: 4, con: 4, dec: 3 },
  CB: { tac: 17, pos: 14, hea: 11, str: 11, ant: 10, con: 7, jum: 7, pac: 6, dec: 6, com: 4, agg: 3, pas: 4 },
  LB: { tac: 13, pos: 10, pac: 11, acc: 7, sta: 9, cro: 9, ant: 7, wor: 6, pas: 7, dri: 5, fir: 4, agi: 4, dec: 5, str: 3 },
  RB: { tac: 13, pos: 10, pac: 11, acc: 7, sta: 9, cro: 9, ant: 7, wor: 6, pas: 7, dri: 5, fir: 4, agi: 4, dec: 5, str: 3 },
  DM: { tac: 13, pos: 11, pas: 11, ant: 10, dec: 9, sta: 8, wor: 7, str: 7, fir: 6, com: 6, vis: 5, con: 4, tea: 3 },
  CM: { pas: 15, dec: 10, vis: 10, fir: 9, sta: 9, ctl: 8, wor: 6, com: 6, tac: 6, dri: 5, tea: 5, ant: 5, lon: 4, pos: 2 },
  AM: { pas: 12, vis: 13, fir: 10, dri: 11, ctl: 10, dec: 8, com: 7, lon: 7, fin: 7, agi: 6, acc: 5, sho: 4 },
  LM: { cro: 12, pac: 11, dri: 11, acc: 8, sta: 9, pas: 9, fir: 7, ctl: 7, wor: 6, agi: 5, dec: 5, tac: 4, fin: 4, vis: 2 },
  RM: { cro: 12, pac: 11, dri: 11, acc: 8, sta: 9, pas: 9, fir: 7, ctl: 7, wor: 6, agi: 5, dec: 5, tac: 4, fin: 4, vis: 2 },
  LW: { dri: 15, pac: 13, acc: 11, ctl: 9, fin: 9, agi: 8, cro: 8, fir: 7, sho: 5, vis: 4, pas: 5, com: 3, dec: 3 },
  RW: { dri: 15, pac: 13, acc: 11, ctl: 9, fin: 9, agi: 8, cro: 8, fir: 7, sho: 5, vis: 4, pas: 5, com: 3, dec: 3 },
  ST: { fin: 21, sho: 9, com: 10, ant: 9, fir: 8, pac: 9, acc: 7, hea: 7, str: 6, ctl: 5, dri: 4, jum: 3, dec: 2 },
}
const IDX = Object.fromEntries(ATTRS.map((k, i) => [k, i])) as Record<AttrKey, number>
export const at = (p: Player, k: AttrKey) => p.a[IDX[k]]
export const setAt = (p: Player, k: AttrKey, v: number) => { p.a[IDX[k]] = v }
const TAB = Object.fromEntries(Object.entries(W).map(([p, w]) => { const e = Object.entries(w).map(([k, v]) => [IDX[k as AttrKey], v] as [number, number]); const s = e.reduce((a, b) => a + b[1], 0); return [p, e.map(([k, v]) => [k, v / s] as [number, number])] })) as Record<Pos, [number, number][]>
export function rate(a: number[], pos: Pos): number { let s = 0; for (const [k, w] of TAB[pos]) s += a[k] * w; return s }
export const weights = (pos: Pos) => TAB[pos]
export const attrs = (p: Player): Attrs => { const o = {} as Attrs; ATTRS.forEach((k, i) => (o[k] = p.a[i])); return o }
export const GKA = new Set<AttrKey>(['ref', 'han', 'gkp', 'div', 'aer', 'dis', 'one'])
const LOW: Partial<Record<Pos, AttrKey[]>> = { GK: ['tac', 'dri', 'fin', 'cro', 'sho', 'lon', 'fk', 'hea'], CB: ['dri', 'fin', 'cro', 'lon', 'fk', 'vis'], LB: ['fin', 'hea', 'lon'], RB: ['fin', 'hea', 'lon'], DM: ['fin', 'cro', 'fk'], AM: ['tac', 'hea', 'str', 'pos'], LW: ['tac', 'hea', 'pos', 'str'], RW: ['tac', 'hea', 'pos', 'str'], ST: ['tac', 'cro', 'pos', 'fk'], LM: ['hea', 'str'], RM: ['hea', 'str'], CM: ['hea', 'fin'] }

/** attributes with a natural profile for the position, shifted until the overall lands on target */
export function makeAttrs(r: RngState, pos: Pos, ovr: number): number[] {
  const a = ATTRS.map(k => { const w = W[pos][k] ?? 0; const gk = GKA.has(k); if (gk !== (pos === 'GK') && gk) return 6 + rnd(r) * 14; let v = ovr + gauss(r) * 6.5 + (w > 9 ? 3 : w > 5 ? 1 : w ? 0 : -6); if (LOW[pos]?.includes(k)) v -= pos === 'GK' ? 34 : 15; return v })
  for (let i = 0; i < 4; i++) { const d = ovr - rate(a, pos); for (const [k] of TAB[pos]) a[k] = clamp(a[k] + d, 8, 98); a.forEach((v, k) => (a[k] = clamp(v, 5, 98))) }
  return a.map(v => Math.round(v * 10) / 10)
}
/** card face stats */
export function face(p: Player): [string, number][] {
  const g = (...k: AttrKey[]) => Math.round(k.reduce((s, x) => s + at(p, x), 0) / k.length)
  return p.pos === 'GK' ? [['DIV', g('div')], ['HAN', g('han')], ['KIC', g('dis')], ['REF', g('ref')], ['SPD', g('pac', 'acc')], ['POS', g('gkp', 'one')]] : [['PAC', g('pac', 'acc')], ['SHO', g('fin', 'fin', 'sho', 'lon')], ['PAS', g('pas', 'pas', 'vis', 'cro')], ['DRI', g('dri', 'ctl', 'agi', 'fir')], ['DEF', g('tac', 'tac', 'pos', 'ant')], ['PHY', g('str', 'sta', 'jum', 'agg')]]
}
export type Tier = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
export function tier(p: Player): Tier { const o = p.ovr; return o >= 86 ? 'legendary' : o >= 80 ? 'epic' : o >= 74 ? 'rare' : o >= 66 ? 'uncommon' : 'common' }
export const value = (ovr: number, age: number, pot: number, left: number) => {
  const up = Math.max(0, pot - ovr), y = clamp((25 - age) / 7, 0, 1), eff = ovr + up * 0.42 * y
  const ag = age < 21 ? 1.3 : age < 24 ? 1.2 : age < 27 ? 1.12 : age < 29 ? 1 : age < 31 ? 0.72 : age < 33 ? 0.45 : age < 35 ? 0.22 : 0.09
  const v = 300_000 * Math.exp((eff - 60) * 0.205) * ag * (left <= 0 ? 0.35 : left === 1 ? 0.72 : left === 2 ? 0.92 : 1)
  const q = Math.pow(10, Math.floor(Math.log10(Math.max(1000, v))) - 1); return Math.max(10_000, Math.round(v / q) * q)
}
export const fairWage = (ovr: number, age: number, rep: number) => { const w = 1250 * Math.exp((ovr - 60) * 0.2) * (age < 21 ? 0.55 : age < 23 ? 0.8 : age > 32 ? 0.85 : 1) * (0.55 + rep / 130); return Math.max(150, Math.round(w / 50) * 50) }
export const bestPos = (a: number[]): Pos => { let b: Pos = 'CM', v = 0; for (const p of Object.keys(W) as Pos[]) { const r = rate(a, p); if (r > v) { v = r; b = p } } return b }
