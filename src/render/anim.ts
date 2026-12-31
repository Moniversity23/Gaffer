import type { Pack, Clip } from './assets'
import type { ActKind } from '../engine/types'
import { diveOff, diveUp, WIND } from '../engine/match'
import { newLeg, runArm, runHips, runLeg, runStride, sprintness, step, stepRate, type Step } from './gait'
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
  gala?: { sit: number; clap: number; hold: number; lift: number; talk: number } // the award night, each from 0 to 1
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
  if (!upperOnly) { HELD[0] *= 1 - w; HELD[1] *= 1 - w }
  if (!upperOnly) for (let k = 0; k < 3; k++) H[k] = H[k] * (1 - w) + h[k] * w
}
function qmul(o: Float32Array, i: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) {
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** turns a bone about the upright before its own turn */
function yawed(b: number, y: number) { qmul(A, 0, 0, Math.sin(y / 2), 0, Math.cos(y / 2), Q[b * 4], Q[b * 4 + 1], Q[b * 4 + 2], Q[b * 4 + 3]); for (let k = 0; k < 4; k++) Q[b * 4 + k] = A[k] }
/** stride length by speed: how far one full cycle carries him */
export const stride = (v: number) => (v < 1.44 ? 1.5 : v < 3.1 ? lerp(1.55, 2.4, (v - 1.44) / 1.66) : runStride(v))
/** how much of the way he moves is a side step or a step back, from the angle between where he goes and where he faces */
const stepping = (dir: number) => smooth(0.76, 0.96, Math.abs(dir))
/** cycles a second for a man going at speed v along `dir` */
export const cadence = (v: number, dir: number) => { const k = stepping(dir); return lerp(v / stride(v), k > 0 ? stepRate(v, Math.max(0, -Math.cos(dir))) * smooth(0.05, 0.5, v) : 0, k) }

const LEG = newLeg(), HELD = [0, 0], PITCH = [0, 0], AT = new Float32Array(6), FACE = [0, 0], WIDE = [0, 0], STEP: Step = { at: 0, up: 0, foot: 0 }, M = new Float32Array(8)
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
    const L = side > 0; HELD[L ? 0 : 1] *= 1 - w; this.aim(J, L ? LUP : RUP, L ? LLEG : RLEG, t[0], t[1], t[2], w); this.aim(J, L ? LLEG : RLEG, L ? LFOOT : RFOOT, s[0], s[1], s[2], w)
  }

  /** on one knee, on the way back to his feet; d is the leg in front */
  private kneel(J: Float32Array, d: 1 | -1, w: number) {
    this.legs(J, d, [d * 0.14, -0.12, 0.98], [0, -0.96, -0.28], w); this.legs(J, -d, [-d * 0.1, -0.99, 0.12], [0, -0.42, -0.9], w)
    const f: [number, number, number][] = [[0.28, -0.72, 0.62], [-0.12, -0.55, 0.82]], b: [number, number, number][] = [[0.34, -0.9, 0.28], [0.02, -0.95, 0.3]]
    this.arms(J, f[0], f[1], w, d); this.arms(J, b[0], b[1], w, -d)
  }
  /** a turn that carries bone a from its rest direction to (x,y,z), knees and elbows facing `yaw` */
  private turn(J: Float32Array, a: number, b: number, x: number, y: number, z: number, yaw: number, o: Float32Array, i: number) {
    const r = this.rd; this.rest(J, a, b, r); const c = Math.cos(yaw), s = Math.sin(yaw), rx = r[0] * c + r[2] * s, rz = r[2] * c - r[0] * s, l = 1 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l
    let cx = r[1] * z - rz * y, cy = rz * x - rx * z, cz = rx * y - r[1] * x, cw = 1 + rx * x + r[1] * y + rz * z; const n = 1 / Math.sqrt(cx * cx + cy * cy + cz * cz + cw * cw || 1); cx *= n; cy *= n; cz *= n; cw *= n
    qmul(o, i, cx, cy, cz, cw, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2))
  }
  /** sets a bone's own turn from two turns that share a frame: parent p and child c */
  private own(b: number, p: Float32Array, pi: number, c: Float32Array, ci: number, w: number) { qmul(A, b * 4, -p[pi], -p[pi + 1], -p[pi + 2], p[pi + 3], c[ci], c[ci + 1], c[ci + 2], c[ci + 3]); nlerp(Q, b * 4, A[b * 4], A[b * 4 + 1], A[b * 4 + 2], A[b * 4 + 3], w) }
  private spin(b: number, x: number, y: number, z: number, w: number) { // small turns, in the order they are given
    const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2)
    nlerp(Q, b * 4, sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz, w)
  }
  /** the run: everything above the hips and the leg in the air; the standing foot is settled once the hips are placed */
  private run(a: Actor, J: Float32Array, v: number, dir: number, w: number) {
    const p = a.phase, S = stride(v), s = sprintness(v), T = Math.PI * 2, cs = Math.cos(T * p), lead = dir * 0.5
    const tilt = lerp(0.07, 0.12, s), yaw = lead - lerp(0.1, 0.15, s) * cs, drop = 0.05 * Math.sin(T * (p + 0.12)), bend = lerp(0.06, 0.14, s)
    H[0] = lerp(H[0], 0, w); H[1] = lerp(H[1], runHips(p, v, S), w); H[2] = lerp(H[2], 0, w)
    this.spin(0, tilt, yaw, drop, w)
    const tw = (lerp(0.13, 0.2, s) * cs - yaw + dir * 0.12) / 3 // the shoulders turn against the hips
    this.spin(1, bend * 0.2, tw, -drop * 0.6, w); this.spin(2, bend * 0.4, tw, -drop * 0.4, w); this.spin(3, bend * 0.4, tw, 0, w)
    this.spin(NECK, -(tilt + bend) * 0.45, -lerp(0.06, 0.1, s) * cs, 0, w); this.spin(HEAD, -(tilt + bend) * 0.4, -lerp(0.05, 0.09, s) * cs, 0, w)
    this.spin(6, 0, 0, 0, w); this.spin(10, 0, 0, 0, w)
    for (const d of [1, -1]) {
      const L = d > 0, [up, el] = runArm(p + (L ? 0.5 : 0), v), f = up + el, k = clamp(0.5 + up, 0, 1), U = L ? LARM : RARM, F = L ? LFORE : RFORE
      this.turn(J, U, F, d * 0.24, -Math.cos(up), Math.sin(up), 0, M, 0); this.turn(J, F, L ? LHAND : RHAND, d * (0.1 - 0.42 * k), -Math.cos(f), Math.sin(f), 0, M, 4)
      nlerp(Q, U * 4, M[0], M[1], M[2], M[3], w); this.own(F, M, 0, M, 4, w); this.spin(L ? LHAND : RHAND, 0, 0, 0, w)
      runLeg(p + (L ? 0 : 0.5), v, S, LEG); const lift = tilt + a.pitch, th = LEG.thigh + lift, sh = LEG.thigh - LEG.knee + lift, ty = dir - yaw, ct = Math.cos(ty), st = Math.sin(ty), T0 = L ? LUP : RUP, K = L ? LLEG : RLEG, ft = L ? LFOOT : RFOOT
      this.turn(J, T0, K, -d * 0.05 * ct + st * Math.sin(th), -Math.cos(th), ct * Math.sin(th) + d * 0.05 * st, ty, M, 0); this.turn(J, K, ft, -d * 0.05 * ct + st * Math.sin(sh), -Math.cos(sh), ct * Math.sin(sh) + d * 0.05 * st, ty, M, 4)
      nlerp(Q, T0 * 4, M[0], M[1], M[2], M[3], w); this.own(K, M, 0, M, 4, w)
      const e = -(LEG.foot + lift) / 2, y = ty / 2; M[0] = Math.sin(e) * Math.cos(y); M[1] = Math.cos(e) * Math.sin(y); M[2] = -Math.sin(e) * Math.sin(y); M[3] = Math.cos(e) * Math.cos(y); this.own(ft, M, 4, M, 0, w); this.spin(ft + 1, clamp(-LEG.foot - 0.5, 0, 0.6) * -LEG.hold, 0, 0, w)
      const i = L ? 0 : 1; HELD[i] = LEG.hold * w; PITCH[i] = LEG.foot; AT[i * 3] = Math.sin(dir) * LEG.z; AT[i * 3 + 1] = LEG.up; AT[i * 3 + 2] = Math.cos(dir) * LEG.z; FACE[i] = dir; WIDE[i] = 0
    }
  }
  /** side steps and backing off, chest to the play: knees soft, feet put down one after the other and never crossed */
  private shuffle(a: Actor, J: Float32Array, v: number, dir: number, w: number) {
    const p = a.phase, T = Math.PI * 2, sd = Math.sin(dir), cd = Math.cos(dir), back = Math.max(0, -cd), k = clamp((v - 0.4) / 3, 0, 1), S = v / stepRate(v, back), lag = 0.5 - 0.25 * sd * (1 - back * 0.5)
    const low = lerp(0.03, 0.075, k), bob = 0.014 * k * Math.cos(T * 2 * p), yaw = 0.2 * sd * k, tilt = lerp(0.05, 0.17, k)
    H[0] = lerp(H[0], 0, w); H[1] = lerp(H[1], 0.925 - low + bob, w); H[2] = lerp(H[2], 0, w)
    this.spin(0, tilt, yaw, -0.05 * sd * k, w)
    this.spin(1, tilt * 0.3, -yaw / 3, 0.02 * sd * k, w); this.spin(2, tilt * 0.45, -yaw / 3, 0.02 * sd * k, w); this.spin(3, tilt * 0.45, -yaw / 3, 0, w)
    this.spin(NECK, -tilt * 0.9, 0, 0, w); this.spin(HEAD, -tilt * 0.8, 0, 0, w); this.spin(6, 0, 0, 0, w); this.spin(10, 0, 0, 0, w)
    for (const d of [1, -1]) {
      const L = d > 0, i = L ? 0 : 1, q = L ? p : p - lag; step(q, v, S, back, STEP)
      const c = Math.cos(T * (q + 0.5)), up = (-6 + lerp(4, 17, k) * c) * (Math.PI / 180), el = lerp(0.42, 1.25, k) + 0.12 * c * k, f = up + el, U = L ? LARM : RARM, F = L ? LFORE : RFORE
      this.turn(J, U, F, d * lerp(0.17, 0.4, k), -Math.cos(up), Math.sin(up), 0, M, 0); this.turn(J, F, L ? LHAND : RHAND, d * lerp(0.08, 0.12, k), -Math.cos(f), Math.sin(f), 0, M, 4)
      nlerp(Q, U * 4, M[0], M[1], M[2], M[3], w); this.own(F, M, 0, M, 4, w); this.spin(L ? LHAND : RHAND, 0, 0, 0, w)
      const was = HELD[i], n = 1 / Math.max(1e-4, was * (1 - w) + w), g = w * n; HELD[i] = lerp(was, 1, w); PITCH[i] = lerp(PITCH[i], STEP.foot, g)
      AT[i * 3] = lerp(AT[i * 3], sd * STEP.at, g); AT[i * 3 + 1] = lerp(AT[i * 3 + 1], STEP.up, g); AT[i * 3 + 2] = lerp(AT[i * 3 + 2], cd * STEP.at + 0.02, g); FACE[i] = lerp(FACE[i], 0, g); WIDE[i] = lerp(WIDE[i], d * lerp(0.03, 0.1, k * Math.abs(sd)), g)
    }
  }
  /** a foot on the ground stays where it is: bend the leg from the hip as it is now to that spot */
  private plant(J: Float32Array, i: number, dir: number, w: number) {
    const L = i === 0, d = L ? 1 : -1, U = L ? LUP : RUP, K = L ? LLEG : RLEG, F = L ? LFOOT : RFOOT, B = F + 1, c = Math.cos(dir), s = Math.sin(dir), f = PITCH[i]
    // the ankle over the ball of the foot, whichever part is on the grass
    const fy = J[B * 3 + 1] - J[F * 3 + 1], fz = J[B * 3 + 2] - J[F * 3 + 2], cf = Math.cos(f), sf = Math.sin(f), ry = fy * cf + fz * sf, rz = fz * cf - fy * sf
    let az = -rz, ay = J[B * 3 + 1] - ry; if (f > 0) { az = -fz; ay = J[F * 3 + 1] }
    const side = d * 0.062 + WIDE[i], tx = AT[i * 3] + az * s + side * c, tz = AT[i * 3 + 2] + az * c - side * s, ty = ay + AT[i * 3 + 1]
    const hx = P[U * 3], hy = P[U * 3 + 1], hz = P[U * 3 + 2]; let gx = lerp(P[F * 3], tx, w) - hx, gy = lerp(P[F * 3 + 1], ty, w) - hy, gz = lerp(P[F * 3 + 2], tz, w) - hz
    const l1 = Math.hypot(J[K * 3] - J[U * 3], J[K * 3 + 1] - J[U * 3 + 1], J[K * 3 + 2] - J[U * 3 + 2]), l2 = Math.hypot(J[F * 3] - J[K * 3], J[F * 3 + 1] - J[K * 3 + 1], J[F * 3 + 2] - J[K * 3 + 2]); let r = Math.hypot(gx, gy, gz); const most = (l1 + l2) * 0.997
    if (r > most) { const k = most / r; gx *= k; gy *= k; gz *= k; r = most }
    const al = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - al * al)), ux = gx / r, uy = gy / r, uz = gz / r, dot = s * ux + c * uz; let px = s - ux * dot, py = -uy * dot, pz = c - uz * dot; const n = 1 / (Math.hypot(px, py, pz) || 1); px *= n; py *= n; pz *= n
    const kx = ux * al + px * h, ky = uy * al + py * h, kz = uz * al + pz * h
    this.turn(J, U, K, kx, ky, kz, dir, G, U * 4); this.turn(J, K, F, gx - kx, gy - ky, gz - kz, dir, G, K * 4)
    P[K * 3] = hx + kx; P[K * 3 + 1] = hy + ky; P[K * 3 + 2] = hz + kz; P[F * 3] = hx + gx; P[F * 3 + 1] = hy + gy; P[F * 3 + 2] = hz + gz
    const e = -f / 2, y = dir / 2; nlerp(G, F * 4, Math.sin(e) * Math.cos(y), Math.cos(e) * Math.sin(y), -Math.sin(e) * Math.sin(y), Math.cos(e) * Math.cos(y), w)
    // toes stay flat on the grass as the heel comes up
    const o = F * 4, t = B * 4, x = J[B * 3] - J[F * 3], qx = G[o], qy = G[o + 1], qz = G[o + 2], qw = G[o + 3], a0 = 2 * (qy * fz - qz * fy), a1 = 2 * (qz * x - qx * fz), a2 = 2 * (qx * fy - qy * x)
    P[B * 3] = P[F * 3] + x + qw * a0 + qy * a2 - qz * a1; P[B * 3 + 1] = P[F * 3 + 1] + fy + qw * a1 + qz * a0 - qx * a2; P[B * 3 + 2] = P[F * 3 + 2] + fz + qw * a2 + qx * a1 - qy * a0
    const te = -Math.max(f * 0.35, f > 0 ? f : -0.25) / 2; nlerp(G, t, Math.sin(te) * Math.cos(y), Math.cos(te) * Math.sin(y), -Math.sin(te) * Math.sin(y), Math.cos(te) * Math.cos(y), w)
  }

  /** writes skinning matrices (column-major, 22×16) for one man, in his own space (metres, before height scaling) */
  pose(a: Actor, J: Float32Array, out: Float32Array) {
    OW.fill(0)
    const v = Math.hypot(a.fwd, a.side), dir = Math.atan2(a.side, a.fwd)
    // ── legs and body from captured gaits ──
    sample(this.c('idle'), ((a.time * 15 + a.id * 9.7) % this.c('idle').n), Q, H)
    const fwd = 1 - stepping(dir)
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
        // legs go where he goes, the chest stays with the play
        const y = clamp(dir, -0.9, 0.9) * go; if (Math.abs(y) > 0.01) { const c = Math.cos(y), n = Math.sin(y), x = H[0]; H[0] = x * c + H[2] * n; H[2] = H[2] * c - x * n; yawed(0, y); for (let b = 1; b < 4; b++) yawed(b, y * -0.31) }
      }
    }
    // ── from a jog upwards he runs on worked-out legs, with the foot on the ground held still ──
    let held = fwd * smooth(2.5, 3.5, v); HELD[0] = HELD[1] = 0; if (held > 0.01) this.run(a, J, v, dir, held); if (fwd < 0.99 && v > 0.12) this.shuffle(a, J, v, dir, (1 - fwd) * smooth(0.12, 0.7, v))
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
        this.legs(J, 1, [0.1, -0.87, 0.47], [0, -0.85, 0.52], w); this.legs(J, -1, [-0.42, -0.76, 0.48], [0.38, 0.66, -0.6], w) // one leg out along the grass, the other folded under him
        this.arms(J, [0.75, -0.5, -0.55], [0.5, -0.85, -0.2], w); headUp -= 0.55 * w; look = 0
        break
      }
      case 'fall': case 'injured': {
        const c = this.c('fall'), end = a.ad, u = clamp((t - end + 0.85) / 0.85, 0, 1), w = smooth(-0.05, 0.12, t) * (1 - smooth(0, 0.48, u)), kn = smooth(0.02, 0.4, u) * (1 - smooth(0.58, 1, u))
        sample(c, clamp((t + 0.16) / c.T, 0, 1) * (c.n - 1), A, AH); mix(A, AH, w); hx = H[0]; hy = H[1]; hz = H[2]; if (t > 0.5) look *= 0.2
        if (kn > 0) { hy = lerp(hy, 0.49, kn); pit += 0.42 * kn; this.kneel(J, a.id & 1 ? 1 : -1, kn) }
        if (a.act === 'injured') { const k = w * smooth(0.8, 1.6, t); this.legs(J, 1, [0.1, 0.25 + 0.06 * Math.sin(a.time * 4), 0.9], [0, -0.85, 0.1], k); this.aim(J, LARM, LFORE, 0.4, -0.3, 0.8, k); this.aim(J, LFORE, LHAND, -0.1, -0.75, 0.6, k) }
        break
      }
      case 'dive': { // ax = side (world z sign seen by a keeper facing up the pitch), ay = height of the ball, az = distance
        const s = a.ax || 1, far = clamp(a.az / 2.6, 0.2, 1), hi = clamp((a.ay - 0.3) / 1.7, 0, 1)
        const fly = smooth(0, 0.42, t), land = smooth(0.42, 0.72, t), up = diveUp(t, a.ad), u = clamp((t - a.ad + 0.72) / 0.72, 0, 1), w = smooth(0, 0.18, t) * (1 - smooth(0, 0.55, u)), kn = smooth(0.08, 0.48, u) * (1 - smooth(0.6, 1, u))
        const tilt = lerp(0.5, lerp(1.5, 1.2, hi), far) * w
        hx = lerp(hx, s * diveOff(a.az) * fly, 1 - up); hy = lerp(lerp(0.92, lerp(0.42, 1.18, hi), fly * w), 0.2, land * w * (0.35 + 0.65 * far)); hz = 0.1 * w
        spin = -s * tilt
        const top: [number, number, number] = [s > 0 ? 0.25 : 0.4, 0.95, 0.25]
        this.aim(J, LARM, LFORE, top[0] * (s > 0 ? 1 : 0.4), 0.9, 0.3, w); this.aim(J, LFORE, LHAND, -0.05 + 0.1 * s, 0.98, 0.18, w)
        this.aim(J, RARM, RFORE, -(s > 0 ? 0.15 : 0.35), 0.9, 0.3, w); this.aim(J, RFORE, RHAND, 0.05 + 0.1 * s, 0.98, 0.18, w)
        this.legs(J, s > 0 ? 1 : -1, [s * 0.08, -0.97, 0.18], [0, -1, -0.12], w * 0.9); this.legs(J, s > 0 ? -1 : 1, [-s * 0.1, -0.75, 0.62], [0, -0.75, -0.65], w * 0.9)
        if (kn > 0) { hy = lerp(hy, 0.49, kn); pit += 0.42 * kn; this.kneel(J, s > 0 ? -1 : 1, kn) }
        look = 0; headUp += 0.1 * w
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
    if (a.gala) { // on a chair, clapping, with the crown in his hands, over his head, behind the microphone
      const g = a.gala, T = a.time + a.id * 1.7
      if (g.sit > 0) { hy = lerp(hy, 0.575, g.sit); hz = lerp(hz, -0.1, g.sit); hx = lerp(hx, 0, g.sit); pit += 0.36 * Math.sin(Math.PI * g.sit) - 0.05 * g.sit; const o = 0.13 + (a.id % 4) * 0.035; this.legs(J, 1, [o, -0.1, 0.98], [0.02, -0.99, 0.05 + (a.id % 3) * 0.06], g.sit); this.legs(J, -1, [-o, -0.1, 0.98], [-0.02, -0.99, 0.1 - (a.id % 3) * 0.03], g.sit); headUp += 0.16 * g.sit; this.arms(J, [0.2, -0.86, 0.36], [-0.14, -0.4, 0.9], g.sit) }
      if (g.clap > 0) { const c = 0.5 + 0.5 * Math.sin(T * (12.5 + (a.id % 5) * 0.8)); this.arms(J, [0.24, -0.86, 0.42], [-0.44 + 0.2 * c, 0.34, 0.82], g.clap); headUp += 0.05 * Math.sin(T * 1.3) * g.clap }
      if (g.talk > 0) { const s = Math.sin(T * 1.15) * 0.5 + Math.sin(T * 2.3 + 1) * 0.3, u = smooth(-0.1, 0.6, s); this.arms(J, [0.3, -0.93, 0.05], [-0.28, -0.12, 0.95], g.talk, 1); this.arms(J, [0.26, -0.88, 0.36 + 0.06 * u], [-0.1 + 0.2 * u, -0.02 + 0.5 * u, 0.95], g.talk, -1); headUp += (0.05 * Math.sin(T * 1.9) + 0.1) * g.talk; look += 0.16 * Math.sin(T * 0.55) * g.talk }
      if (g.hold > 0) this.arms(J, [0.2, -0.9, 0.38], [-0.24, 0.08, 0.96], g.hold)
      if (g.lift > 0) { this.arms(J, [0.36, 0.88, 0.3], [-0.26, 0.96, 0.12], g.lift); headUp += 0.22 * g.lift; pit -= 0.05 * g.lift }
    }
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
    if (HELD[0] > 0.01) this.plant(J, 0, FACE[0], HELD[0]); if (HELD[1] > 0.01) this.plant(J, 1, FACE[1], HELD[1])
    let lo = 9; for (const f of [LFOOT, RFOOT]) { const y = Math.min(P[f * 3 + 1] - J[f * 3 + 1], P[f * 3 + 4] - J[f * 3 + 4] + 0.012); if (y < lo) lo = y }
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
