import { hash, makeRng, rnd, range, type RngState } from '../core/rng'
import { clamp } from '../core/math'

/** Everything that makes a footballer look like himself. Pure function of his id, age and origin, so he is the same man on every screen. */
export interface Look {
  morph: Record<string, number>
  skin: [string, string, number] // two source skins and the blend between them
  tint: [number, number, number]
  /** his cut, by name (see hair.ts), or '' for a shaved or bald head, and how much shadow that leaves on the scalp */
  hair: string; hairCol: [number, number, number]; buzz: number
  /** hairline pushed back 0..1, length against the usual for the cut, parting on the other side */
  rec: number; hairLen: number; flip: boolean
  beard: number; goatee: number; stubble: number
  brow: number; eye: number
  scale: number // height relative to the base body
  sweat: number
  /** share of each scanned head (African, European, East Asian) in this face, and how strongly his own features show over it */
  scan?: { w: [number, number, number]; own: number }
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
const HAIRC: Record<string, [number, number, number]> = { black: [0.025, 0.0185, 0.0145], dark: [0.042, 0.027, 0.018], brown: [0.1, 0.055, 0.026], light: [0.19, 0.115, 0.056], blond: [0.32, 0.2, 0.1], ginger: [0.27, 0.1, 0.036], bleach: [0.52, 0.38, 0.22], grey: [0.32, 0.31, 0.3] }
// the scanned heads' own skins: average colour of each (linear light), and the tones a football world runs through
const SCAN = ['tpA', 'tpB', 'tpC'] as const, REF = [[115, 84, 69], [153, 108, 81], [180, 134, 103]].map(c => c.map(v => (v / 255) ** 2.2))
const TONES: [number, number, number, number][] = [[0, 202, 156, 133], [0.18, 188, 139, 113], [0.36, 171, 120, 92], [0.55, 146, 98, 72], [0.75, 112, 74, 55], [1, 76, 50, 39]]
function toneAt(t: number): number[] { let i = 0; while (i < TONES.length - 2 && t > TONES[i + 1][0]) i++; const a = TONES[i], b = TONES[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3].map(c => ((a[c] + (b[c] - a[c]) * k) / 255) ** 2.2) }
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
  one(rnd(r) < 0.5 ? 'mouth-trans-up' : 'mouth-trans-down', 0.6, 0.1, 0.5); one('mouth-angles-up', 0.4, 0.1, 0.5); m['mouth-angles-up'] = Math.max(0.22, m['mouth-angles-up'] ?? 0)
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
  } else if (as > 0.55) { hc = wpick(r, [['black', 9], ['dark', 1.5], ['light', 0.5]]); hair = wpick(r, [['short02', 2.6], ['short03', 2], ['side', 2.6], ['short01', 1.4], ['short04', 1], ['', 3]]); buzz = hair === '' ? 0.95 : 0.7 }
  else {
    const n = group === 'nor' || group === 'nld' ? 2.6 : group === 'sla' || group === 'ger' || group === 'eng' ? 1.3 : 0.35
    hc = tone > 0.28 ? wpick(r, [['black', 5], ['dark', 4], ['brown', 1]]) : wpick(r, [['dark', 3.6], ['brown', 4], ['light', 1.6 * n], ['blond', 1.1 * n], ['ginger', group === 'eng' ? 0.55 : 0.12], ['black', 1.5]])
    hair = wpick(r, [['short02', 2.6], ['short03', 1.9], ['short04', 1.7], ['side', 2.7], ['short01', 1.4], ['', 4], ['bun', 0.4], ['pony', 0.2]]); buzz = hair === '' ? (age > 29 && AG[3] < 0.45 ? 0.1 : 0.8 + AG[4] * 0.2) : 0.7
  }
  if (age > 30 && AG[5] < 0.16) { hair = ''; buzz = 0.15 }
  let col = HAIRC[hc]; if (age > 35 && AG[6] < 0.4) col = HAIRC.grey
  { const L = range(r, 0.8, 1.2), g = range(r, 0.94, 1.03), b = range(r, 0.88, 1.08); col = [col[0] * L, col[1] * L * g, col[2] * L * b] }
  // some sculpts and wigs never look like a footballer: tame the extremes, swap the fringes and plaits for barbershop cuts
  m['forehead-scale-vert-decr'] = Math.max(0.55, m['forehead-scale-vert-decr'] ?? 0)
  for (const [q, top] of [['eyebrows-trans-forward', 0.22], ['forehead-scale-vert-incr', 0], ['forehead-nubian-incr', 0.25], ['eyebrows-trans-up', 0.45], ['eyebrows-trans-down', 0.5], ['head-triangular', 0.35], ['eye-height2-decr', 0.4], ['eyebrows-angle-up', 0.35]] as const) if (m[q] > top) m[q] = top
  // the cut itself: its own dice, so restyling the league never changes a face
  const cr = makeRng(hash(id, 5099, 3)), bald = hair === '' && buzz < 0.3
  if (bald) hair = ''
  else if (curly || (af > 0.3 && rnd(cr) < 0.6)) hair = wpick(cr, [['fade', 4], ['waves', 1.8], ['buzz', 1.4], ['curls', 2.4], ['afro', 0.9], ['twists', 1.3], ['rows', 0.5]])
  else if (as > 0.5) hair = wpick(cr, [['crop', 2.6], ['part', 2.4], ['messy', 2.2], ['quiff', 1.2], ['buzz', 0.7], ['fade', 0.7], ['slick', 0.4]])
  else hair = wpick(cr, [['crop', 2.6], ['part', 2.4], ['quiff', 2.1], ['messy', 1.4], ['slick', 0.9], ['buzz', 1.5], ['fade', tone > 0.28 ? 1.2 : 0.4], ['curls', 0.8]])
  if (age > 32 && (hair === 'messy' || hair === 'curls')) hair = AG[7] < 0.5 ? 'crop' : 'buzz'
  buzz = bald ? 0.3 : 1
  const rec = bald ? 1 : clamp(range(cr, 0, 0.35) + clamp((age - 27) / 10, 0, 1) * AG[7] * 0.8, 0, 1), hairLen = range(cr, 0.85, 1.15), flip = rnd(cr) < 0.4
  const can = clamp((age - 17) / 5, 0, 1), k = rnd(r)
  const beard = k < 0.24 ? range(r, 0.55, 1) * can : 0, goatee = k > 0.24 && k < 0.38 ? range(r, 0.5, 0.95) * can : 0, stubble = range(r, 0, as > 0.5 ? 0.18 : 0.42) * can
  // his scanned face: mostly his own ancestry, pushed about so no two men come out the same
  const sr = makeRng(hash(id, 4241, 9)), raw = [af, 1 - af - as, as].map(v => Math.max(0, v) ** 1.3), S = [0, 1, 2].map(i => raw[i] + bell(sr) * 0.24 + 0.04), sum = S[0] + S[1] + S[2]
  const w = S.map(v => v / sum) as [number, number, number], ord = [0, 1, 2].sort((a, b) => S[b] - S[a]), p1 = ord[0], p2 = ord[1], sm = clamp(S[p2] / (S[p1] + Math.max(0, S[p2])), 0, 0.5)
  const want = toneAt(tone), have = [0, 1, 2].map(c => REF[p1][c] * (1 - sm) + REF[p2][c] * sm)
  skin = [SCAN[p1], SCAN[p2], sm]
  const jit = [range(sr, 0.97, 1.05), 1, range(sr, 0.94, 1.05)], lum = range(sr, 0.93, 1.07); for (let c = 0; c < 3; c++) tint[c] = (want[c] / have[c]) * jit[c] * lum
  return { morph: m, scan: { w, own: 0.6 }, skin, tint, hair, hairCol: col, buzz, rec, hairLen, flip, beard, goatee, stubble, brow: [1, 2, 4, 4, 12, 10, 10, 8, 1, 10, 11, 12][Math.floor(rnd(r) * 12)], eye: tone > 0.34 || as > 0.5 ? (rnd(r) < 0.8 ? 0 : 1) : wpick(r, [[0, 4], [1, 2.4], [2, 2], [3, 0.8], [4, 1], [5, 1]]), scale: height / 178.5, sweat: 0 }
}
