import type { Pack, Clip } from './assets'
import type { ActKind } from '../engine/types'
import { WIND } from '../engine/match'
import { clamp, lerp, smooth } from '../core/math'

/** What the animator needs to know about one man at one instant. Everything is derived from recorded match state, so replays pose identically. */
export interface Actor {
  id: number
  fwd: number; side: number // velocity in body space (m/s); side + = to his left
  phase: number // gait phase 0..1, advanced by distance covered
  act: ActKind; at: number; ad: number
  ax: number; ay: number; az: number
  look: number; lookUp: number // where the head points, relative to the chest (radians)
  lean: number; pitch: number
  foot: 0 | 1
  tired: number; gk: boolean; time: number; mood: number // 1 = running to celebrate
  stand?: 1 | 3 // posing for a picture: hands on hips, relaxed
}
const NB = 22
const Q = new Float32Array(NB * 4), H = new Float32Array(3), A = new Float32Array(NB * 4), AH = new Float32Array(3)
const G = new Float32Array(NB * 4), P = new Float32Array(NB * 3)
const OV = new Float32Array(NB * 4), OW = new Float32Array(NB)
const [HIPS, , , CHEST, NECK, HEAD, , LARM, LFORE, LHAND, , RARM, RFORE, RHAND, LUP, LLEG, LFOOT, , RUP, RLEG, RFOOT] = Array.from({ length: NB }, (_, i) => i)

function nlerp(d: Float32Array, i: number, bx: number, by: number, bz: number, bw: number, t: number) {
  const s = d[i] * bx + d[i + 1] * by + d[i + 2] * bz + d[i + 3] * bw < 0 ? -t : t, u = 1 - t
  const x = d[i] * u + bx * s, y = d[i + 1] * u + by * s, z = d[i + 2] * u + bz * s, w = d[i + 3] * u + bw * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  d[i] = x * l; d[i + 1] = y * l; d[i + 2] = z * l; d[i + 3] = w * l
}
function sample(c: Clip, u: number, q: Float32Array, h: Float32Array) { // u = frame position
  let i = Math.floor(u); const f = u - i, n = c.n
  let j: number
  if (c.loop) { i = ((i % n) + n) % n; j = (i + 1) % n } else { i = clamp(i, 0, n - 1); j = Math.min(n - 1, i + 1) }
  const a = i * NB * 4, b = j * NB * 4
  for (let k = 0; k < NB * 4; k += 4) { q[k] = c.q[a + k]; q[k + 1] = c.q[a + k + 1]; q[k + 2] = c.q[a + k + 2]; q[k + 3] = c.q[a + k + 3]; nlerp(q, k, c.q[b + k], c.q[b + k + 1], c.q[b + k + 2], c.q[b + k + 3], f) }
  for (let k = 0; k < 3; k++) h[k] = c.h[i * 3 + k] * (1 - f) + c.h[j * 3 + k] * f
}
function mix(q: Float32Array, h: Float32Array, w: number, upperOnly = false) {
  if (w <= 0) return
  for (let b = 0; b < NB; b++) { if (upperOnly && (b === 0 || b >= LUP)) continue; nlerp(Q, b * 4, q[b * 4], q[b * 4 + 1], q[b * 4 + 2], q[b * 4 + 3], w) }
  if (!upperOnly) for (let k = 0; k < 3; k++) H[k] = H[k] * (1 - w) + h[k] * w
}
function qmul(o: Float32Array, i: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) {
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** stride length by speed: how far one full cycle carries him */
export const stride = (v: number) => (v < 1.44 ? 1.5 : v < 3.1 ? lerp(1.55, 2.35, (v - 1.44) / 1.7) : v < 5.4 ? lerp(2.35, 3.05, (v - 3.1) / 2.3) : lerp(3.05, 4.45, clamp((v - 5.4) / 3.6, 0, 1)))

const KICK: Record<string, [string, number]> = { pass: ['pass', 0.8], long: ['strike2', 0.95], shot: ['shot', 1], tackle: ['pass', 0.55] }

export class Animator {
  private d = new Float32Array(NB * 3) // rest offsets child-parent
  constructor(private pk: Pack) {}
  private c(n: string) { return this.pk.clips[n] }
  /** direction a limb bone points in the rest pose */
  private rest(J: Float32Array, a: number, b: number, o: number[]) { const x = J[b * 3] - J[a * 3], y = J[b * 3 + 1] - J[a * 3 + 1], z = J[b * 3 + 2] - J[a * 3 + 2], l = Math.hypot(x, y, z); o[0] = x / l; o[1] = y / l; o[2] = z / l }
  private rd = [0, 0, 0]
  /** override bone a so that it points along (x,y,z) in hip space (or chest space for arms) */
  private aim(J: Float32Array, a: number, b: number, x: number, y: number, z: number, w: number) {
    const r = this.rd; this.rest(J, a, b, r)
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l
    const d = r[0] * x + r[1] * y + r[2] * z
    let cx = r[1] * z - r[2] * y, cy = r[2] * x - r[0] * z, cz = r[0] * y - r[1] * x, cw = 1 + d
    if (cw < 1e-4) { cx = 0; cy = 0; cz = 1; cw = 0 }
    const n = 1 / Math.sqrt(cx * cx + cy * cy + cz * cz + cw * cw), o = a * 4
    OV[o] = cx * n; OV[o + 1] = cy * n; OV[o + 2] = cz * n; OV[o + 3] = cw * n; OW[a] = w
  }
  private arms(J: Float32Array, u: [number, number, number], f: [number, number, number], w: number, side = 0) { // mirrored pair; x is outwards
    if (side >= 0) { this.aim(J, LARM, LFORE, u[0], u[1], u[2], w); this.aim(J, LFORE, LHAND, f[0], f[1], f[2], w) }
    if (side <= 0) { this.aim(J, RARM, RFORE, -u[0], u[1], u[2], w); this.aim(J, RFORE, RHAND, -f[0], f[1], f[2], w) }
  }
  private legs(J: Float32Array, side: number, t: [number, number, number], s: [number, number, number], w: number) {
    const L = side > 0; this.aim(J, L ? LUP : RUP, L ? LLEG : RLEG, t[0], t[1], t[2], w); this.aim(J, L ? LLEG : RLEG, L ? LFOOT : RFOOT, s[0], s[1], s[2], w)
  }

  /** writes skinning matrices (column-major, 22×16) for one man, in his own space (metres, before height scaling) */
  pose(a: Actor, J: Float32Array, out: Float32Array) {
    OW.fill(0)
    const v = Math.hypot(a.fwd, a.side), dir = Math.atan2(a.side, a.fwd)
    // ── legs and body from captured gaits ──
    sample(this.c('idle'), ((a.time * 15 + a.id * 9.7) % this.c('idle').n), Q, H)
    const back = smooth(1.95, 2.5, Math.abs(dir)), sideW = (1 - back) * smooth(0.8, 1.2, Math.abs(dir)), fwd = 1 - back - sideW
    const ph = a.phase
    if (v > 0.12) {
      const go = smooth(0.12, 0.9, v)
      if (fwd > 0.01) {
        const w0 = this.c('walk'), j = this.c('jog'), r = this.c('run'), s = this.c('sprint')
        let c0 = w0, c1 = j, t = 0
        if (v < 1.44) { c1 = w0 } else if (v < 3.1) t = (v - 1.44) / 1.66
        else if (v < 5.2) { c0 = j; c1 = r; t = (v - 3.1) / 2.1 } else { c0 = r; c1 = s; t = clamp((v - 5.2) / 3, 0, 1) }
        sample(c0, ph * c0.n, A, AH); mix(A, AH, go)
        if (t > 0) { sample(c1, ph * c1.n, A, AH); mix(A, AH, t) }
      }
      if (sideW > 0.01) { const c = this.c(a.side > 0 ? 'side_m' : 'side'); sample(c, ph * c.n, A, AH); AH[1] += 0.06; mix(A, AH, go * sideW * smooth(0.3, 1.5, v)) }
      if (back > 0.01) { const c = this.c('back'); sample(c, ph * c.n, A, AH); mix(A, AH, go * back * clamp(v / 3, 0.35, 0.9)) }
    }
    let hx = H[0], hy = H[1], hz = H[2], roll = a.lean, pit = a.pitch, spin = 0
    let look = a.look, headUp = a.lookUp
    if (a.gk && !a.act && v < 3) { // set position: knees bent, hands ready
      const k = 1 - smooth(1.5, 3, v); hy -= 0.075 * k; pit += 0.12 * k
      this.legs(J, 1, [0.2, -0.95, 0.42], [0.03, -0.95, -0.36], 0.75 * k); this.legs(J, -1, [-0.2, -0.95, 0.42], [-0.03, -0.95, -0.36], 0.75 * k)
      this.arms(J, [0.55, -0.75, 0.3], [0.1, -0.25, 0.95], 0.85 * k)
    }
    if (a.mood > 0 && v > 3) { const s = Math.sin(a.time * 3 + a.id); if (a.id % 3 === 0) this.arms(J, [1, 0.12 + 0.15 * s, 0.05], [1, 0.2 + 0.15 * s, 0.1], 0.9 * a.mood); else if (a.id % 3 === 1) this.arms(J, [0.55, 0.75, 0.25], [-0.1, 1, 0.1], 0.9 * a.mood, 1) }
    // ── actions ──
    const t = a.at
    const env = (i: number, o: number, end: number) => smooth(-i, 0, t + i * 0.2) * (1 - smooth(end - o, end, t))
    switch (a.act) {
      case 'pass': case 'long': case 'shot': case 'tackle': {
        const [nm, amp] = KICK[a.act], left = a.foot === 0, c = this.c(left ? nm + '_m' : nm), W = WIND[a.act] ?? 0.14
        const tt = c.c + (t - W) * (a.act === 'pass' || a.act === 'tackle' ? 1.25 : 1)
        if (tt > 0) { sample(c, (tt / c.T) * c.n, A, AH); const w = smooth(-0.22, -0.04, t - W + 0.05) * (1 - smooth(W + 0.28, W + 0.62, t)) * amp * (v > 5 ? 0.85 : 1); mix(A, AH, w); hx = H[0]; hy = H[1]; hz = H[2]; look *= 1 - 0.6 * w; headUp -= 0.25 * w }
        break
      }
      case 'header': case 'jump': case 'block': {
        const c = this.c('jump'), W = a.act === 'header' ? WIND.header! : 0.22, pk = 0.62
        const tt = pk + (t - W) * 1.15; if (tt > 0) { sample(c, (tt / c.T) * c.n, A, AH); const w = env(0.3, 0.25, 0.75); AH[1] = 0.93 + (AH[1] - 0.93) * (a.act === 'block' ? 0.35 : 1.25); mix(A, AH, w); hy = H[1]; hx = H[0]; hz = H[2]
          this.arms(J, [0.8, -0.1, -0.15], [0.45, 0.5, 0.6], 0.8 * w)
          if (a.act === 'header') { const s = smooth(W - 0.16, W - 0.03, t) - 1.7 * smooth(W - 0.03, W + 0.09, t) + 0.7 * smooth(W + 0.15, W + 0.4, t); pit += -0.26 * s * w; headUp += 0.12 * s * w; look = 0 } }
        break
      }
      case 'slide': {
        const w = smooth(0, 0.16, t) * (1 - smooth(a.ad - 0.35, a.ad, t))
        hy = lerp(hy, 0.24, w); pit -= 0.95 * w; hz = lerp(hz, -0.15, w); roll += 0.12 * w
        this.legs(J, 1, [0.1, -0.35, 0.95], [0.02, 0.3, 0.95], w); this.legs(J, -1, [-0.25, 0.25, 0.95], [-0.1, -0.95, -0.5], w)
        this.arms(J, [0.75, -0.5, -0.55], [0.5, -0.85, -0.2], w); headUp += 0.5 * w; look = 0
        break
      }
      case 'fall': case 'injured': {
        const c = this.c('fall'), end = a.ad, w = smooth(-0.05, 0.12, t) * (1 - smooth(end - 0.55, end, t))
        sample(c, clamp((t + 0.16) / c.T, 0, 1) * (c.n - 1), A, AH); mix(A, AH, w); hx = H[0]; hy = H[1]; hz = H[2]; if (t > 0.5) look *= 0.2
        if (a.act === 'injured') { const k = w * smooth(0.8, 1.6, t); this.legs(J, 1, [0.1, 0.25 + 0.06 * Math.sin(a.time * 4), 0.9], [0, -0.85, 0.1], k); this.aim(J, LARM, LFORE, 0.4, -0.3, 0.8, k); this.aim(J, LFORE, LHAND, -0.1, -0.75, 0.6, k) }
        break
      }
      case 'dive': { // ax = side (world z sign seen by a keeper facing up the pitch), ay = height of the ball, az = distance
        const s = a.ax || 1, far = clamp(a.az / 2.6, 0.2, 1), hi = clamp((a.ay - 0.3) / 1.7, 0, 1)
        const fly = smooth(0, 0.42, t), land = smooth(0.42, 0.72, t), up = smooth(a.ad - 0.42, a.ad, t), w = smooth(0, 0.18, t) * (1 - up)
        const tilt = lerp(0.5, lerp(1.5, 1.2, hi), far) * w
        hx = lerp(hx, s * lerp(0.35, 1.45, far) * fly, 1 - up); hy = lerp(lerp(0.92, lerp(0.42, 1.18, hi) , fly * w), 0.2, land * (1 - up) * (0.35 + 0.65 * far)); hz = 0.1 * w
        spin = -s * tilt
        const top: [number, number, number] = [s > 0 ? 0.25 : 0.4, 0.95, 0.25]
        this.aim(J, LARM, LFORE, top[0] * (s > 0 ? 1 : 0.4), 0.9, 0.3, w); this.aim(J, LFORE, LHAND, -0.05 + 0.1 * s, 0.98, 0.18, w)
        this.aim(J, RARM, RFORE, -(s > 0 ? 0.15 : 0.35), 0.9, 0.3, w); this.aim(J, RFORE, RHAND, 0.05 + 0.1 * s, 0.98, 0.18, w)
        this.legs(J, s > 0 ? 1 : -1, [s * 0.08, -0.97, 0.18], [0, -1, -0.12], w * 0.9); this.legs(J, s > 0 ? -1 : 1, [-s * 0.1, -0.75, 0.62], [0, -0.75, -0.65], w * 0.9)
        look = 0; headUp += 0.1
        break
      }
      case 'catch': case 'hold': case 'gkthrow': {
        const w = a.act === 'gkthrow' ? 1 - smooth(0.25, 0.7, t) : smooth(-0.15, 0.08, t) * (a.act === 'catch' ? 1 - smooth(a.ad - 0.25, a.ad, t) : 1)
        this.arms(J, [0.18, -0.78, 0.55], [-0.32, 0.25, 0.85], w); if (a.act === 'gkthrow') { const k = smooth(0, 0.22, t) * (1 - smooth(0.5, 0.85, t)), s = smooth(0.22, 0.46, t); this.aim(J, RARM, RFORE, -0.6, lerp(0.35, 0.2, s), lerp(-0.7, 0.9, s), k); this.aim(J, RFORE, RHAND, -0.25, lerp(0.8, -0.1, s), lerp(-0.35, 0.95, s), k); this.aim(J, LARM, LFORE, 0.5, 0.05, 0.8, k * 0.7) }
        break
      }
      case 'throw': {
        const w = smooth(0, 0.12, t) * (1 - smooth(0.75, 1.1, t)), s = smooth(0.32, 0.52, t)
        this.arms(J, [0.22, 0.95, lerp(-0.18, 0.55, s)], [-0.18, lerp(0.35, 0.65, s), lerp(-0.92, 0.75, s)], w); pit += lerp(-0.22, 0.24, s) * w; look = 0
        break
      }
      case 'celebrate': {
        const c = this.c(['happy', 'fistpump', 'happy2'][a.id % 3]), tt = Math.max(0, t) % c.T
        sample(c, (tt / c.T) * (c.n - 1), A, AH); mix(A, AH, smooth(-0.2, 0.3, t) * (1 - smooth(a.ad - 0.5, a.ad, t))); hx = H[0]; hy = H[1]; hz = H[2]
        break
      }
      case 'despair': { const w = smooth(0.1, 0.7, t) * (1 - smooth(a.ad - 1.2, a.ad, t)); if (a.id % 2) this.arms(J, [0.7, 0.45, 0.4], [-0.75, 0.6, -0.15], w * 0.95); else { this.arms(J, [0.5, -0.85, -0.05], [-0.25, -0.75, 0.55], w * 0.9); headUp -= 0.45 * w } pit += 0.1 * w; look *= 1 - w; break }
      case 'touch': headUp -= 0.18; break
    }
    if (a.tired > 0.45 && !a.act && v < 1.2) { const k = smooth(0.45, 0.7, a.tired) * (1 - smooth(0.6, 1.2, v)) * (a.id % 2 ? 1 : 0.4); pit += 0.42 * k; this.arms(J, [0.28, -0.8, 0.5], [-0.12, -0.92, 0.3], k); headUp += 0.2 * k }
    if (a.stand === 1) this.arms(J, [0.62, -0.76, -0.2], [-0.5, -0.62, 0.36], 1)
    else if (a.stand === 3) this.arms(J, [0.2, -0.97, 0.02], [0.04, -0.96, 0.24], 0.85)
    // ── forward kinematics ──
    const par = this.pk.h.par
    for (let b = 0; b < NB; b++) {
      const o = b * 4, p = par[b]
      if (p < 0) {
        // whole-body lean about the hips' ground point, then the captured hip rotation
        const cr = Math.cos(roll / 2), sr = Math.sin(roll / 2), cp = Math.cos(pit / 2), sp = Math.sin(pit / 2), cs = Math.cos(spin / 2), ss = Math.sin(spin / 2)
        // q = Rz(roll+spin) * Rx(pitch)
        const zc = cr * cs - sr * ss, zs = sr * cs + cr * ss
        qmul(G, 0, zc * sp - zs * 0, zs * sp, zs * cp, zc * cp, Q[0], Q[1], Q[2], Q[3])
        P[0] = hx - Math.sin(roll) * hy * (a.act === 'slide' ? 0 : 1); P[1] = hy; P[2] = hz + Math.sin(pit) * 0.05
      } else {
        qmul(G, o, G[p * 4], G[p * 4 + 1], G[p * 4 + 2], G[p * 4 + 3], Q[o], Q[o + 1], Q[o + 2], Q[o + 3])
        const w = OW[b]
        if (w > 0) { const r = b >= LUP ? HIPS : CHEST; qmul(A, 0, G[r * 4], G[r * 4 + 1], G[r * 4 + 2], G[r * 4 + 3], OV[o], OV[o + 1], OV[o + 2], OV[o + 3]); nlerp(G, o, A[0], A[1], A[2], A[3], w) }
        if (b === NECK || b === HEAD) { const y = clamp(look, -1.25, 1.25) * 0.5, u = -clamp(headUp, -0.7, 0.6) * 0.5, cy = Math.cos(y / 2), sy = Math.sin(y / 2), cx = Math.cos(u / 2), sx = Math.sin(u / 2); qmul(A, 0, 0, sy, 0, cy, G[o], G[o + 1], G[o + 2], G[o + 3]); qmul(G, o, A[0], A[1], A[2], A[3], sx, 0, 0, cx) }
        const x = J[b * 3] - J[p * 3], y = J[b * 3 + 1] - J[p * 3 + 1], z = J[b * 3 + 2] - J[p * 3 + 2], qx = G[p * 4], qy = G[p * 4 + 1], qz = G[p * 4 + 2], qw = G[p * 4 + 3]
        const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
        P[b * 3] = P[p * 3] + x + qw * tx + qy * tz - qz * ty; P[b * 3 + 1] = P[p * 3 + 1] + y + qw * ty + qz * tx - qx * tz; P[b * 3 + 2] = P[p * 3 + 2] + z + qw * tz + qx * ty - qy * tx
      }
    }
    // keep the lowest foot on the grass whatever the overrides did
    let lo = 9; for (const f of [LFOOT, RFOOT]) { const y = P[f * 3 + 1] - J[f * 3 + 1]; if (y < lo) lo = y }
    const fix = lo < 0 ? -lo : a.act === '' && a.gk ? -lo : 0
    for (let b = 0; b < NB; b++) {
      const o = b * 4, m = b * 16, x = G[o], y = G[o + 1], z = G[o + 2], w = G[o + 3], jx = J[b * 3], jy = J[b * 3 + 1], jz = J[b * 3 + 2]
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y + z * w), m2 = 2 * (x * z - y * w), m4 = 2 * (x * y - z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z + x * w), m8 = 2 * (x * z + y * w), m9 = 2 * (y * z - x * w), m10 = 1 - 2 * (x * x + y * y)
      out[m] = m0; out[m + 1] = m1; out[m + 2] = m2; out[m + 3] = 0; out[m + 4] = m4; out[m + 5] = m5; out[m + 6] = m6; out[m + 7] = 0; out[m + 8] = m8; out[m + 9] = m9; out[m + 10] = m10; out[m + 11] = 0
      out[m + 12] = P[b * 3] - (m0 * jx + m4 * jy + m8 * jz); out[m + 13] = P[b * 3 + 1] + fix - (m1 * jx + m5 * jy + m9 * jz); out[m + 14] = P[b * 3 + 2] - (m2 * jx + m6 * jy + m10 * jz); out[m + 15] = 1
    }
  }
  /** world-independent position of a joint after the last pose() */
  joint(b: number): [number, number, number] { return [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]] }
}
export const idleActor = (id: number, time = 0): Actor => ({ id, fwd: 0, side: 0, phase: 0, act: '', at: 0, ad: 0, ax: 0, ay: 0, az: 0, look: 0, lookUp: 0, lean: 0, pitch: 0, foot: 1, tired: 0, gk: false, time, mood: 0 })
