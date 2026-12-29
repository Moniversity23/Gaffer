import type { Pack } from './assets'

/** Tailoring: the same small moves for every man, worked out once from the bare pattern and then added to each body.
 *  The shirt comes in to the waist and hips, sleeves follow the arm, shorts the thigh, socks the calf, and hands relax. */
const sst = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** where the shirt ends round the neck: high at the back, lower at the throat */
export const neckline = (z: number) => 1.504 - 0.041 * sst(-0.03, 0.068, z)

// the left hand's own axes in the rest pose: along the fingers, across the palm, out of the back of the hand
const FL = [0.3347, -0.5606, 0.7575], FS = [0.6434, -0.4513, -0.6183], FN = [0.6884, 0.6943, 0.2096]
const done = new WeakMap<Pack, Float32Array>()
export function tailor(pk: Pack): Float32Array {
  const old = done.get(pk); if (old) return old
  const q = pk.pos, n = pk.h.n, o = new Float32Array(n * 3), J = pk.h.joints, uv = pk.shared.uv
  const line = (a: number, b: number) => { const A = J[a], B = J[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(d[0], d[1], d[2]); return { A, l, u: d.map(v => v / l) } }
  const arm = line(7, 8), shin = line(15, 16), W = J[9], si = pk.shared.si.array as Uint8Array, sw = pk.shared.sw.array as Uint8Array
  for (let i = 0; i < n; i++) {
    const a = i * 3, x = q[a], y = q[a + 1], z = q[a + 2], id = pk.pid[i], s = x < 0 ? -1 : 1, ax = Math.abs(x)
    let nx = ax, ny = y, nz = z
    if (id === 0) {
      if (y > 1.38 && y < 1.53 && ax < 0.13) { const k = sst(-0.006, 0.014, neckline(z) - y) * 0.017, l = Math.hypot(ax, z - 0.012) || 1; nx -= (ax / l) * k; nz -= ((z - 0.012) / l) * k } // the neck tucks in under the collar
      let hand = 0; for (let k = 0; k < 4; k++) if (si[i * 4 + k] === (s > 0 ? 9 : 13)) hand = sw[i * 4 + k] / 255
      if (hand > 0.5) { // fingers curl in and close up, the thumb comes to rest beside them
        const p = [ax - W[0], y - W[1], z - W[2]]; let L = p[0] * FL[0] + p[1] * FL[1] + p[2] * FL[2], S = p[0] * FS[0] + p[1] * FS[1] + p[2] * FS[2], N = p[0] * FN[0] + p[1] * FN[1] + p[2] * FN[2]
        if (S < -0.05 + Math.max(0, 0.11 - L) * 0.05 && L < 0.125) { const k = sst(0.045, 0.115, L); S += 0.022 * k; N -= 0.012 * k }
        else if (L > 0.1) { const k = 8 + (S + 0.045) * 70, t = L - 0.1, th = k * t, h = N + 0.006; S -= S * 0.22 * sst(0, 0.09, t); L = 0.1 + Math.sin(th) / k + h * Math.sin(th) * 1; N = -(1 - Math.cos(th)) / k + h * Math.cos(th) - 0.006 }
        nx = W[0] + L * FL[0] + S * FS[0] + N * FN[0]; ny = W[1] + L * FL[1] + S * FS[1] + N * FN[1]; nz = W[2] + L * FL[2] + S * FS[2] + N * FN[2]
      }
    } else if (id === 1) {
      const slv = uv.getX(i) > 0.02 && ax > 0.15 && y > 1.1
      if (slv) { // sleeves: slimmer towards the hem, and they stop above the elbow
        const { A, l, u } = arm, p = [ax - A[0], y - A[1], z - A[2]], t = (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / l, k = 1 - 0.18 * sst(-0.2, 0.45, t), t2 = t < 0.25 ? t : 0.25 + (t - 0.25) * 0.82
        nx = A[0] + u[0] * t2 * l + (p[0] - u[0] * t * l) * k; ny = A[1] + u[1] * t2 * l + (p[1] - u[1] * t * l) * k; nz = A[2] + u[2] * t2 * l + (p[2] - u[2] * t * l) * k
      } else {
        const k = 1 - 0.105 * sst(1.24, 0.98, y), zc = 0.022; nx *= k; nz = zc + (z - zc) * (k - 0.02 * sst(1.24, 1.05, y))
        if (y > 1.42 && ax < 0.13) { const e = sst(0.045, 0, neckline(z) - y), l = Math.hypot(ax, z - 0.012) || 1, r = -0.004 * sst(-0.004, 0.012, y - neckline(z)); nx += (ax / l) * e * (0.002 + r); nz += ((z - 0.012) / l) * e * (0.002 + r) } // the collar lies against the neck
      }
    } else if (id === 2) { // trim over the hips, then legs that follow the thigh
      const up = sst(0.72, 0.86, y), l = Math.hypot(ax, z - 0.02) || 1; nx -= (ax / l) * up * 0.032; nz -= ((z - 0.02) / l) * up * 0.028
      const k = 0.24 * (1 - sst(0.7, 0.86, y)); nx += (0.132 - ax) * k; nz += (0.022 - z) * k * 1.1
    } else if (id === 3) { // the top of the sock grips under the knee
      const { A, l, u } = shin, p = [ax - A[0], y - A[1], z - A[2] + 0.02], t = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], k = 0.07 * sst(0.3, 0.42, y) + 0.03; nx -= (p[0] - u[0] * t) * k; nz -= (p[2] - u[2] * t) * k; void l
    } else { const m = 0.196 + z * 0.045; nx -= (ax - m) * 0.1 } // a football boot, not a shoe
    o[a] = (nx - ax) * s; o[a + 1] = ny - y; o[a + 2] = nz - z
  }
  done.set(pk, o); return o
}
/** marks the ribbed collar in the shirt's spare texture coordinate, so the cloth can colour it in one clean band */
export function markCollar(pk: Pack, uv: Uint16Array): Uint16Array {
  const q = pk.pos; for (let i = 0; i < pk.h.n; i++) if (pk.pid[i] === 1) { const y = q[i * 3 + 1], z = q[i * 3 + 2]; uv[i * 2 + 1] = y > 1.44 && Math.hypot(q[i * 3], z - 0.012) < 0.0915 && y - neckline(z) > -0.0075 ? 65535 : 0 }
  return uv
}
/** below the waist the shirt moves with the shorts it hangs over, so a raised thigh lifts the cloth and never comes through it */
export function drapeWeights(pk: Pack, wi: Uint8Array, ww: Uint8Array) {
  const q = pk.pos, n = pk.h.n, sh: number[] = []; for (let i = 0; i < n; i++) if (pk.pid[i] === 2 && q[i * 3 + 1] > 0.74) sh.push(i)
  const w = new Float64Array(22)
  for (let i = 0; i < n; i++) {
    if (pk.pid[i] !== 1 || q[i * 3 + 1] > 1.06 || Math.abs(q[i * 3]) > 0.24) continue
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], k = sst(1.06, 0.9, y); w.fill(0); let sum = 0
    for (const j of sh) { const d = (q[j * 3] - x) ** 2 + ((q[j * 3 + 1] - y) * 1.4) ** 2 + (q[j * 3 + 2] - z) ** 2, f = Math.exp(-d / 0.0022); if (f < 1e-5) continue; sum += f; for (let c = 0; c < 4; c++) w[wi[j * 4 + c]] += (f * ww[j * 4 + c]) / 255 }
    if (sum > 0) for (let b = 0; b < 22; b++) w[b] = (w[b] / sum) * k; else w[0] = k
    for (let c = 0; c < 4; c++) w[wi[i * 4 + c]] += (ww[i * 4 + c] / 255) * (1 - k)
    const top = Array.from(w, (v, b) => [v, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), tot = top.reduce((a, b) => a + b[0], 0) || 1; let left = 255
    top.forEach((t, c) => { const v = c === 3 ? left : Math.min(left, Math.round((t[0] / tot) * 255)); wi[i * 4 + c] = t[1]; ww[i * 4 + c] = v; left -= v }); ww[i * 4] += 0
  }
}
