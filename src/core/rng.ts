/** Deterministic PRNG (sfc32-style mix over a single 32-bit state). State is a plain number so it can live in saves and snapshots. */
export interface RngState { s: number }
export const makeRng = (seed: number): RngState => ({ s: (seed >>> 0) || 1 })
export function rnd(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0
  let t = r.s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function gauss(r: RngState): number {
  let u = rnd(r); if (u < 1e-9) u = 1e-9
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307179586 * rnd(r))
}
export const range = (r: RngState, a: number, b: number) => a + (b - a) * rnd(r)
export const int = (r: RngState, a: number, b: number) => a + Math.floor(rnd(r) * (b - a + 1))
export const pick = <T,>(r: RngState, a: readonly T[]): T => a[Math.floor(rnd(r) * a.length)]
export const chance = (r: RngState, p: number) => rnd(r) < p
export function shuffle<T>(r: RngState, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(r) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t }
  return a
}
export function weighted<T>(r: RngState, a: readonly T[], w: (t: T) => number): T {
  let s = 0; for (const t of a) s += Math.max(0, w(t))
  let v = rnd(r) * s
  for (const t of a) { v -= Math.max(0, w(t)); if (v <= 0) return t }
  return a[a.length - 1]
}
export function hash(...n: number[]): number {
  let h = 2166136261
  for (const v of n) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13 }
  return h >>> 0
}
export function hashStr(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
