import { hash, makeRng, rnd, range, type RngState } from '../core/rng'
import { clamp } from '../core/math'

/** Everything that makes a footballer look like himself. Pure function of his id, age and origin, so he is the same man on every screen. */
export interface Look {
  morph: Record<string, number>
  skin: [string, string, number] // two source skins and the blend between them
  tint: [number, number, number]
  hair: string; hairCol: [number, number, number]; buzz: number
  beard: number; goatee: number; stubble: number
  brow: number; eye: number
  scale: number // height relative to the base body
  sweat: number
}
/** face pools: how often each ancestry blend appears in a name group. [caucasian, african, asian, tone range] — a spread, never a rule. */
const POOL: Record<string, [number, number, number, number, number][]> = {
  // weight, african share, asian share, tone lo, tone hi
  eng: [[0.62, 0.04, 0.05, 0.02, 0.2], [0.26, 0.85, 0, 0.6, 0.95], [0.12, 0.45, 0.05, 0.35, 0.6]],
  spa: [[0.62, 0.08, 0.12, 0.14, 0.36], [0.24, 0.2, 0.32, 0.3, 0.5], [0.14, 0.7, 0.1, 0.55, 0.85]],
  ita: [[0.86, 0.06, 0.05, 0.1, 0.32], [0.14, 0.7, 0, 0.5, 0.9]],
  ger: [[0.74, 0.03, 0.04, 0.02, 0.2], [0.14, 0.15, 0.15, 0.2, 0.4], [0.12, 0.85, 0, 0.6, 0.95]],
  fra: [[0.42, 0.06, 0.04, 0.05, 0.25], [0.44, 0.92, 0, 0.65, 1], [0.14, 0.4, 0.05, 0.3, 0.55]],
  por: [[0.44, 0.12, 0.08, 0.14, 0.38], [0.34, 0.5, 0.1, 0.4, 0.68], [0.22, 0.9, 0, 0.68, 0.96]],
  nga: [[1, 0.98, 0, 0.66, 1]], waf: [[1, 0.98, 0, 0.7, 1]],
  nld: [[0.62, 0.03, 0.03, 0.02, 0.18], [0.38, 0.8, 0.04, 0.55, 0.92]],
  sla: [[1, 0.02, 0.07, 0.03, 0.24]], nor: [[0.9, 0.02, 0.03, 0, 0.14], [0.1, 0.85, 0, 0.6, 0.9]],
  jpn: [[1, 0, 0.95, 0.12, 0.32]], kor: [[1, 0, 0.97, 0.08, 0.26]], ara: [[0.85, 0.22, 0.12, 0.28, 0.52], [0.15, 0.7, 0, 0.55, 0.85]],
}
const FACE = ['nose-scale-horiz', 'nose-scale-vert', 'chin-prominent', 'chin-width', 'chin-height', 'mouth-scale-horiz', 'forehead-scale-vert', 'head-fat', 'ear-scale', 'eye-scale', 'cheek-volume'] as const
const SHAPES = ['head-oval', 'head-round', 'head-rectangular', 'head-square', 'head-triangular', 'head-invertedtriangular', 'head-diamond']
const HAIRC: Record<string, [number, number, number]> = { black: [0.022, 0.018, 0.016], dark: [0.045, 0.03, 0.022], brown: [0.11, 0.066, 0.038], light: [0.24, 0.155, 0.085], blond: [0.46, 0.33, 0.17], ginger: [0.36, 0.13, 0.045], bleach: [0.72, 0.6, 0.36], grey: [0.32, 0.31, 0.3] }
const wpick = <T,>(r: RngState, a: [T, number][]): T => { let s = 0; for (const x of a) s += x[1]; let v = rnd(r) * s; for (const x of a) { v -= x[1]; if (v <= 0) return x[0] } return a[a.length - 1][0] }
const bell = (r: RngState) => (rnd(r) + rnd(r) + rnd(r)) / 1.5 - 1 // -1..1, centred

export function makeLook(id: number, group: string, age: number, height: number, weight: number): Look {
  const r = makeRng(hash(id, 7717, 31)), AG = Array.from({ length: 8 }, () => rnd(r)), pool = POOL[group] ?? POOL.eng
  const pk = wpick(r, pool.map(p => [p, p[0]] as [typeof p, number]))
  const af = clamp(pk[1] + bell(r) * 0.12, 0, 1), as = clamp(pk[2] + bell(r) * 0.1, 0, 1 - af), tone = clamp(range(r, pk[3], pk[4]) + bell(r) * 0.05, 0, 1)
  const m: Record<string, number> = { race_african: af, race_asian: as, race_caucasian: 1 - af - as }
  const sh = SHAPES[Math.floor(rnd(r) * SHAPES.length)], sh2 = SHAPES[Math.floor(rnd(r) * SHAPES.length)]
  m[sh] = range(r, 0.15, 0.62); m[sh2] = (m[sh2] ?? 0) + range(r, 0, 0.3)
  for (const f of FACE) { const v = bell(r) * 0.85, k = f + (v > 0 ? '-incr' : '-decr'); m[k] = Math.abs(v) }
  const one = (k: string, p: number, a: number, b: number) => { if (rnd(r) < p) m[k] = range(r, a, b) }
  one('nose-hump-incr', 0.35, 0.2, 0.8); one('nose-curve-concave', 0.2, 0.2, 0.7); one(rnd(r) < 0.5 ? 'nose-point-up' : 'nose-point-down', 0.6, 0.1, 0.6); one('nose-volume-incr', 0.3, 0.1, 0.6); one('nose-scale-depth-incr', 0.4, 0.1, 0.6); one('nose-nostrils-width-incr', 0.35, 0.1, 0.7)
  one('chin-bones-incr', 0.45, 0.2, 0.9); one('chin-cleft-incr', 0.2, 0.3, 1); one('cheek-bones-incr', 0.5, 0.2, 0.9); one('cheek-inner-decr', 0.4, 0.2, 0.8)
  one(rnd(r) < 0.55 ? 'mouth-upperlip-volume-incr' : 'mouth-upperlip-volume-decr', 0.6, 0.1, 0.7); one(rnd(r) < 0.55 ? 'mouth-lowerlip-volume-incr' : 'mouth-lowerlip-volume-decr', 0.6, 0.1, 0.6)
  one(rnd(r) < 0.5 ? 'mouth-trans-up' : 'mouth-trans-down', 0.6, 0.1, 0.5); one('mouth-angles-up', 0.4, 0.1, 0.5)
  one(rnd(r) < 0.6 ? 'eyebrows-trans-down' : 'eyebrows-trans-up', 0.7, 0.1, 0.8); one('eyebrows-angle-up', 0.3, 0.1, 0.7); one('eyebrows-trans-forward', 0.4, 0.2, 0.9)
  one(rnd(r) < 0.5 ? 'eye-trans-in' : 'eye-trans-out', 0.6, 0.1, 0.6); one('eye-height2-decr', 0.5, 0.1, 0.8); one(rnd(r) < 0.5 ? 'eye-corner2-up' : 'eye-corner2-down', 0.6, 0.1, 0.8)
  one('forehead-nubian-incr', 0.25, 0.1, 0.6); one('forehead-temple-decr', 0.3, 0.1, 0.7); one('ear-wing-incr', 0.35, 0.1, 0.7); one('head-scale-depth-incr', 0.3, 0.1, 0.5); one('head-scale-horiz-decr', 0.4, 0.1, 0.5)
  one('neck-scale-horiz-incr', 0.4, 0.1, 0.6)
  m.age = clamp((age - 23) / 38, 0, 0.55) * (0.7 + AG[0] * 0.5); if (age > 29) m['eye-bag-incr'] = clamp((age - 28) / 14, 0, 0.8) * AG[1]
  const bmi = weight / (height / 100) ** 2, b = bmi - 23.2
  if (b > 0) { m.muscle = clamp(b / 3, 0, 0.75); m.heavy = clamp((b - 1.4) / 7, 0, 0.35) } else m.lean = clamp(-b / 3.2, 0, 0.85)
  const old = clamp((age - 31) / 16, 0, 0.75)
  const light = as > 0.5 ? 'skC' : rnd(r) < 0.5 ? 'skA' : 'skB', dark = age > 31 && AG[2] < 0.7 ? 'skF' : 'skD'
  let skin: Look['skin'] = [light, dark, clamp((tone - 0.12) / 0.86, 0, 0.97)]
  if (tone < 0.2 && old > 0) skin = [light, 'skE', old]
  const v = range(r, 0.94, 1.07)
  const tint: Look['tint'] = tone < 0.2 ? [v * range(r, 0.97, 1.03), v * range(r, 0.96, 1.02), v * range(r, 0.94, 1.03)] : tone < 0.6 ? [v * range(r, 0.98, 1.06), v, v * range(r, 0.9, 1)] : ((k: number): [number, number, number] => [v * k * 1.03, v * k, v * k * range(r, 0.9, 1)])(range(r, 1, 1.5))
  // hair: what actually turns up on football pitches
  let hc: string, hair: string, buzz = 0
  const curly = af > 0.6
  if (curly) {
    hc = wpick(r, [['black', 9], ['dark', 1.4], ['bleach', 0.55]])
    hair = wpick(r, [['', 7.4], ['afro', 1.7], ['short01', 0.5], ['braid', 0.45], ['bun', 0.35]]); buzz = hair === '' ? (rnd(r) < 0.13 ? 0.12 : range(r, 0.8, 1)) : 1
  } else if (as > 0.55) { hc = wpick(r, [['black', 9], ['dark', 1.5], ['light', 0.5]]); hair = wpick(r, [['short02', 2.6], ['short03', 2], ['side', 2.6], ['short01', 1.4], ['short04', 1], ['', 0.5]]); buzz = hair === '' ? 0.85 : 0.5 }
  else {
    const n = group === 'nor' || group === 'nld' ? 2.6 : group === 'sla' || group === 'ger' || group === 'eng' ? 1.3 : 0.35
    hc = tone > 0.28 ? wpick(r, [['black', 5], ['dark', 4], ['brown', 1]]) : wpick(r, [['dark', 3.6], ['brown', 4], ['light', 1.6 * n], ['blond', 1.1 * n], ['ginger', group === 'eng' ? 0.55 : 0.12], ['black', 1.5]])
    hair = wpick(r, [['short02', 2.6], ['short03', 1.9], ['short04', 1.7], ['side', 2.7], ['short01', 2], ['', 2.3], ['bun', 0.4], ['pony', 0.2]]); buzz = hair === '' ? (age > 29 && AG[3] < 0.45 ? 0.1 : 0.55 + AG[4] * 0.35) : 0.45
  }
  if (age > 30 && AG[5] < 0.16) { hair = ''; buzz = 0.15 }
  let col = HAIRC[hc]; if (age > 35 && AG[6] < 0.4) col = HAIRC.grey
  col = [col[0] * range(r, 0.8, 1.2), col[1] * range(r, 0.8, 1.2), col[2] * range(r, 0.8, 1.2)]
  const can = clamp((age - 17) / 5, 0, 1), k = rnd(r)
  const beard = k < 0.24 ? range(r, 0.55, 1) * can : 0, goatee = k > 0.24 && k < 0.38 ? range(r, 0.5, 0.95) * can : 0, stubble = range(r, 0, as > 0.5 ? 0.18 : 0.42) * can
  return { morph: m, skin, tint, hair, hairCol: col, buzz, beard, goatee, stubble, brow: 1 + Math.floor(rnd(r) * 12), eye: tone > 0.34 || as > 0.5 ? (rnd(r) < 0.8 ? 0 : 1) : wpick(r, [[0, 4], [1, 2.4], [2, 2], [3, 0.8], [4, 1], [5, 1]]), scale: height / 178.5, sweat: 0 }
}
