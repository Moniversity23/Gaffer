import { clamp, lerp } from '../core/math'

/** How a man runs, from an easy stride to a flat sprint. Joint angles through one cycle of the left leg, which lands at 0; the right leg is half a cycle behind.
 *  Between landing and push-off the foot stands still on the grass and the leg is worked out from there, so no boot slides. */
const D = Math.PI / 180
/** share of the key table that belongs to the foot on the ground */
const ON = 0.3
// g, thigh (forward +), knee bend, ankle (toes up +): easy run, then sprint
const EASY = [[0, 28, 18, -2], [0.12, 17, 36, 10], [0.22, -4, 30, 8], [0.3, -25, 14, -20], [0.37, -27, 34, -24], [0.48, -10, 78, -16], [0.6, 16, 96, -6], [0.72, 36, 84, 0], [0.84, 42, 50, 2], [0.94, 34, 20, 2]]
const FAST = [[0, 27, 20, -10], [0.12, 14, 32, 4], [0.22, -8, 26, 2], [0.3, -29, 13, -26], [0.36, -30, 42, -30], [0.47, -8, 100, -20], [0.58, 26, 126, -8], [0.7, 58, 112, 0], [0.8, 68, 78, 2], [0.91, 48, 28, -4]]
const N = 96
/** a smooth closed curve through the keys, sampled once */
function table(K: number[][]): Float32Array {
  const o = new Float32Array(N * 3), n = K.length
  for (let i = 0; i < N; i++) {
    const g = i / N; let a = n - 1; for (let k = 0; k < n; k++) if (K[k][0] <= g) a = k
    const k0 = K[(a + n - 1) % n], k1 = K[a], k2 = K[(a + 1) % n], k3 = K[(a + 2) % n], w = (x: number) => ((x % 1) + 1) % 1, h = w(k2[0] - k1[0]), h0 = w(k1[0] - k0[0]), h2 = w(k3[0] - k2[0]), t = (g - k1[0]) / h
    for (let c = 1; c < 4; c++) { const m1 = ((k2[c] - k1[c]) / h + (k1[c] - k0[c]) / h0) / 2, m2 = ((k3[c] - k2[c]) / h2 + (k2[c] - k1[c]) / h) / 2, t2 = t * t, t3 = t2 * t; o[i * 3 + c - 1] = ((2 * t3 - 3 * t2 + 1) * k1[c] + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * k2[c] + (t3 - t2) * h * m2) * D }
  }
  return o
}
const TE = table(EASY), TF = table(FAST)
/** metres from landing to push-off, measured at the ball of the foot, and where it lands ahead of the hips */
const TRAVEL = 0.8, LAND = 0.385
/** stride length of a run by speed: how far one full cycle (two steps) carries him */
export const runStride = (v: number) => (v < 5.4 ? lerp(2.4, 3.25, clamp((v - 3.1) / 2.3, 0, 1)) : lerp(3.25, 4.5, clamp((v - 5.4) / 3.6, 0, 1)))
export interface Leg { thigh: number; knee: number; foot: number; /** how firmly the foot is held to the ground, 0 to 1 */ hold: number; /** ball of the foot ahead of the hips, and how far it is off the grass */ z: number; up: number }
export const newLeg = (): Leg => ({ thigh: 0, knee: 0, foot: 0, hold: 0, z: 0, up: 0 })
export const sprintness = (v: number) => clamp((v - 3.4) / 4.6, 0, 1)
export function runLeg(p: number, v: number, S: number, o: Leg) {
  p -= Math.floor(p); const s = sprintness(v), ps = TRAVEL / S, g = p < ps ? (ON * p) / ps : ON + ((1 - ON) * (p - ps)) / (1 - ps), f = g * N, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f)
  const at = (c: number) => { const a = TE[i * 3 + c] + (TE[j * 3 + c] - TE[i * 3 + c]) * u, b = TF[i * 3 + c] + (TF[j * 3 + c] - TF[i * 3 + c]) * u; return a + (b - a) * s }
  o.thigh = at(0); o.knee = at(1); const free = o.thigh - o.knee + at(2)
  // on the ground: heel (or the ball, at a sprint) first, flat, then up on to the toes
  const q = p / ps, E = 0.055, land = lerp(6, -9, s) * D, st = q < 0.18 ? land * (1 - q / 0.18) : q < 0.5 ? 0 : -58 * D * ((q - 0.5) / 0.5) ** 1.7
  const near = p > 0.5 ? p - 1 : p, out = near < 0 ? -near : Math.max(0, near - ps); o.hold = clamp(1 - out / E, 0, 1); o.hold *= o.hold * (3 - 2 * o.hold)
  o.foot = near < 0 ? free + (land - free) * o.hold : q <= 1 ? st : free + (-58 * D - free) * o.hold
  o.z = LAND - near * S; o.up = (out / E) ** 2 * 0.05
}
/** height of the hips through the step: lowest over the standing leg, highest in the air */
export const runHips = (p: number, v: number, S: number) => { const s = sprintness(v), ps = TRAVEL / S; return lerp(0.888, 0.884, s) - lerp(0.024, 0.03, s) * Math.cos(2 * Math.PI * (2 * p - ps)) }
/** right arm (add half a cycle for the left): angle of the upper arm and bend of the elbow */
export const runArm = (p: number, v: number): [number, number] => { const s = sprintness(v), c = Math.cos(2 * Math.PI * (p - 0.03)); return [(-14 + lerp(27, 43, s) * c) * D, (lerp(88, 93, s) + lerp(14, 20, s) * c) * D] }
/** Side steps and running backwards while facing play: steps a second, and where each foot is. `back` is 0 for straight sideways, 1 for straight back. */
export const stepRate = (v: number, back: number) => lerp(1.45, 2.95, clamp((v - 0.5) / 3, 0, 1)) * lerp(1, 0.84, back)
const DOWN = 0.62
export interface Step { /** ahead of the middle of its swing, along the way he goes */ at: number; up: number; foot: number }
export function step(p: number, v: number, S: number, back: number, o: Step) {
  p -= Math.floor(p); const h = S * DOWN / 2
  if (p < DOWN) { const q = p / DOWN; o.at = h - q * 2 * h; o.up = 0; o.foot = -0.5 * clamp((q - 0.55) / 0.45, 0, 1) ** 1.6 - back * 0.35 * clamp(1 - q / 0.3, 0, 1); return } // sideways he pushes off his toes; going back he lands on them
  const q = (p - DOWN) / (1 - DOWN), e = q * q * (3 - 2 * q), a = Math.sin(Math.PI * q)
  o.at = -h + e * 2 * h; o.up = (0.035 + 0.028 * Math.min(v, 4)) * a * (1 + back * 0.6); o.foot = lerp(-0.5, -0.35 * back, e)
}
