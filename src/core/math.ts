export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const sig = (x: number) => 1 / (1 + Math.exp(-x))
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const hyp = (x: number, z: number) => Math.sqrt(x * x + z * z)
export function angDiff(a: number, b: number) { let d = (b - a) % 6.283185307179586; if (d > Math.PI) d -= 6.283185307179586; if (d < -Math.PI) d += 6.283185307179586; return d }
/** squared distance from point to segment, plus the parameter along it */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { d: number; t: number } {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1e-9
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1)
  return { d: hyp(px - ax - dx * t, pz - az - dz * t), t }
}
