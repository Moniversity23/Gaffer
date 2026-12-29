import type { Match } from '../engine/match'
import { DT } from '../engine/match'
import type { ActKind } from '../engine/types'
import { cadence } from './anim'
import { angDiff, clamp, lerp } from '../core/math'

/** Everything the renderer draws comes from this log, live or in replay, so a replay is the same football from another angle. */
const ACTS: ActKind[] = ['', 'pass', 'long', 'shot', 'header', 'touch', 'tackle', 'slide', 'fall', 'throw', 'dive', 'catch', 'gkthrow', 'celebrate', 'despair', 'jump', 'injured', 'block', 'hold']
export const NA = 23, PER = 16, HEAD = 9, SIZE = HEAD + NA * PER
const SOON = new Set(['header', 'jump', 'dive', 'catch', 'block'])
export interface ASample { x: number; z: number; vx: number; vz: number; yaw: number; act: ActKind; at: number; ad: number; ax: number; ay: number; az: number; on: number; en: number; phase: number; lean: number; pitch: number }
export class FrameLog {
  buf: Float32Array; n = 0; private cap: number
  private ph = new Float32Array(NA); private q = [0, 0, 0, 1]; private lean = new Float32Array(NA); private pit = new Float32Array(NA); private pv = new Float32Array(NA * 2)
  constructor(seconds = 16) { this.cap = Math.ceil(seconds / DT); this.buf = new Float32Array(this.cap * SIZE); for (let i = 0; i < NA; i++) this.ph[i] = (i * 0.37) % 1 }
  get time() { return this.n * DT }
  get first() { return Math.max(0, this.n - this.cap + 1) * DT }
  reset() { this.n = 0; this.pv.fill(0) }
  push(m: Match) {
    const s = m.s, o = (this.n % this.cap) * SIZE, B = this.buf, b = s.ball
    // ball orientation from its real spin
    const wx = b.wx, wy = b.wy, wz = b.wz, w = Math.sqrt(wx * wx + wy * wy + wz * wz), q = this.q
    if (w > 0.05) { const h = (w * DT) / 2, sn = Math.sin(h) / w, cx = wx * sn, cy = wy * sn, cz = wz * sn, cw = Math.cos(h), [x, y, z, k] = q; q[0] = cw * x + cx * k + cy * z - cz * y; q[1] = cw * y - cx * z + cy * k + cz * x; q[2] = cw * z + cx * y - cy * x + cz * k; q[3] = cw * k - cx * x - cy * y - cz * z; const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] /= l }
    B[o] = b.x; B[o + 1] = b.y; B[o + 2] = b.z; B[o + 3] = q[0]; B[o + 4] = q[1]; B[o + 5] = q[2]; B[o + 6] = q[3]; B[o + 7] = s.owner; B[o + 8] = s.phase === 'goal' ? 1 : 0
    for (let i = 0; i < NA; i++) {
      const p = i < 22 ? s.p[i] : null, r = s.ref, k = o + HEAD + i * PER
      const x = p ? p.x : r.x, z = p ? p.z : r.z, vx = p ? p.vx : r.vx, vz = p ? p.vz : r.vz, yaw = p ? p.yaw : r.yaw, v = Math.hypot(vx, vz)
      this.ph[i] = (this.ph[i] + DT * cadence(v, v > 0.05 ? angDiff(yaw, Math.atan2(vz, vx)) : 0)) % 1
      const ax = (vx - this.pv[i * 2]) / DT, az = (vz - this.pv[i * 2 + 1]) / DT; this.pv[i * 2] = vx; this.pv[i * 2 + 1] = vz
      const c = Math.cos(yaw), sn = Math.sin(yaw), f = ax * c + az * sn, l = ax * sn - az * c // l: towards his left
      this.lean[i] += (clamp(-l * 0.028, -0.3, 0.3) - this.lean[i]) * 0.09; this.pit[i] += (clamp(f * 0.014, -0.12, 0.13) + (v > 6 ? 0.03 : 0) - this.pit[i]) * 0.07
      B[k] = x; B[k + 1] = z; B[k + 2] = vx; B[k + 3] = vz; B[k + 4] = yaw; B[k + 5] = p ? ACTS.indexOf(p.act) : 0; B[k + 6] = p ? p.at : 0; B[k + 7] = p ? p.ad : 0; B[k + 8] = p ? p.ax : 0; B[k + 9] = p ? p.ay : 0; B[k + 10] = p ? p.az : 0; B[k + 11] = p ? (p.on || (p.bye ? 1 : 0)) : 1; B[k + 12] = p ? p.en : 1; B[k + 13] = this.ph[i]; B[k + 14] = this.lean[i]; B[k + 15] = this.pit[i]
    }
    this.n++
  }
  private idx(t: number) { const f = clamp(t / DT, Math.max(0, this.n - this.cap + 1), this.n - 1.001); const a = Math.floor(f); return [a, f - a] }
  ball(t: number, out: Float32Array) { if (this.n < 2) return; const [a, f] = this.idx(t), p = (a % this.cap) * SIZE, q = ((a + 1) % this.cap) * SIZE, B = this.buf; const jump = Math.abs(B[q] - B[p]) + Math.abs(B[q + 2] - B[p + 2]) > 2 ? 0 : f; for (let i = 0; i < 7; i++) out[i] = lerp(B[p + i], B[q + i], jump); out[7] = B[p + 7]; out[8] = B[p + 8] }
  actor(t: number, i: number, o: ASample) {
    const [a, f] = this.idx(t), B = this.buf, p = (a % this.cap) * SIZE + HEAD + i * PER, q = ((a + 1) % this.cap) * SIZE + HEAD + i * PER
    const jump = Math.abs(B[q] - B[p]) + Math.abs(B[q + 1] - B[p + 1]) > 1.2, g = jump ? 0 : f
    o.x = lerp(B[p], B[q], g); o.z = lerp(B[p + 1], B[q + 1], g); o.vx = lerp(B[p + 2], B[q + 2], g); o.vz = lerp(B[p + 3], B[q + 3], g); o.yaw = B[p + 4] + angDiff(B[p + 4], B[q + 4]) * g
    let d = B[q + 13] - B[p + 13]; if (d < -0.5) d += 1; o.phase = B[p + 13] + d * g
    o.act = ACTS[B[p + 5]]; o.at = B[p + 6] + f * DT; o.ad = B[p + 7]; o.ax = B[p + 8]; o.ay = B[p + 9]; o.az = B[p + 10]; o.on = B[p + 11]; o.en = B[p + 12]; o.lean = lerp(B[p + 14], B[q + 14], g); o.pitch = lerp(B[p + 15], B[q + 15], g)
    // jumps, dives and catches need a wind-up the simulation has no reason to announce: look a third of a second ahead in the log
    if (!o.act || o.act === 'touch') for (let k = 2; k <= 20 && a + k < this.n; k += 2) { const n = ((a + k) % this.cap) * SIZE + HEAD + i * PER, act = ACTS[B[n + 5]]; if (SOON.has(act)) { const at = B[n + 6] - (k - f) * DT; if (at > -0.34) { o.act = act; o.at = at; o.ad = B[n + 7]; o.ax = B[n + 8]; o.ay = B[n + 9]; o.az = B[n + 10] } break } }
  }
}
export const newSample = (): ASample => ({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, act: '', at: 0, ad: 0, ax: 0, ay: 0, az: 0, on: 1, en: 1, phase: 0, lean: 0, pitch: 0 })
