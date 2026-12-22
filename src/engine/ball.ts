/**
 * Ball physics. Stand-alone: knows about the ball, turf, goal frame and nets — nothing about players or football.
 * Units are SI (metres, seconds, radians). y is up; the pitch is centred on the origin, x along its length.
 */
export const G = 9.81
export const MASS = 0.43
export const R = 0.11
const AREA = Math.PI * R * R
const RHO = 1.2
const K = (0.5 * RHO * AREA) / MASS
export const HALF_L = 52.5
export const HALF_W = 34
export const GOAL_HALF = 3.66
export const GOAL_H = 2.44
export const POST_R = 0.06
export const NET_DEPTH = 2
/** turf */
export const RESTITUTION = 0.62
const MU_SLIDE = 0.42
const ROLL = 0.95
export const PHYS_DT = 1 / 120

export interface Ball {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  /** angular velocity (rad/s) */
  wx: number; wy: number; wz: number
}
export type Contact = '' | 'post' | 'bar' | 'net' | 'bounce'
export const makeBall = (x = 0, z = 0): Ball => ({ x, y: R, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 })

/** Drag coefficient with the drag crisis a real football shows between ~10 and 20 m/s. */
export const dragCoef = (v: number) => (v < 9 ? 0.46 : v > 19 ? 0.19 : 0.46 - (0.27 * (v - 9)) / 10)
/** Lift coefficient as a function of the spin ratio S = ωr/v. */
export const liftCoef = (s: number) => Math.min(0.36, (1.25 * s) / (1 + 1.6 * s))

/** Air + gravity + turf, no goal frame. Returns impact speed if it bounced this step. */
export function stepFree(b: Ball, dt: number, wet = 0): number {
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
  let ax = 0, ay = -G, az = 0
  if (v > 0.05) {
    const d = K * dragCoef(v) * v
    ax -= d * b.vx; ay -= d * b.vy; az -= d * b.vz
    const w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz)
    if (w > 0.5 && b.y > R + 0.02) {
      const l = (K * liftCoef((w * R) / v) * v) / w
      ax += l * (b.wy * b.vz - b.wz * b.vy)
      ay += l * (b.wz * b.vx - b.wx * b.vz)
      az += l * (b.wx * b.vy - b.wy * b.vx)
    }
  }
  const grounded = b.y <= R + 1e-4 && Math.abs(b.vy) < 0.35
  let hit = 0
  if (grounded) {
    b.y = R; b.vy = 0
    // slip velocity at the contact point: v + ω × (-R ŷ)
    const sx = b.vx + b.wz * R, sz = b.vz - b.wx * R
    const slip = Math.sqrt(sx * sx + sz * sz)
    const sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz)
    b.vx += ax * dt; b.vz += az * dt
    if (slip > 0.12) {
      const f = Math.min(MU_SLIDE * (1 - 0.35 * wet) * G * dt, slip * 0.28)
      const fx = (-sx / slip) * f, fz = (-sz / slip) * f
      b.vx += fx; b.vz += fz
      // torque: thin shell I = 2/3 m r²
      b.wz += (fx * 1.5) / R; b.wx -= (fz * 1.5) / R
    } else {
      const roll = (ROLL * (1 - 0.3 * wet) + 0.045 * sp) * dt
      if (sp <= roll) { b.vx = b.vz = 0; b.wx = b.wz = 0 }
      else { const k = 1 - roll / sp; b.vx *= k; b.vz *= k; b.wz = -b.vx / R; b.wx = b.vz / R }
    }
    b.wy *= 1 - 1.6 * dt
  } else {
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt
    const s = 1 - 0.12 * dt; b.wx *= s; b.wy *= s; b.wz *= s
  }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
  if (b.y < R) {
    hit = -b.vy
    b.y = R
    if (hit > 0.6) {
      const e = RESTITUTION * (1 - 0.1 * wet) * (1 - Math.min(0.18, hit * 0.012))
      b.vy = hit * e
      const jn = (1 + e) * hit
      const sx = b.vx + b.wz * R, sz = b.vz - b.wx * R
      const slip = Math.sqrt(sx * sx + sz * sz)
      if (slip > 1e-3) {
        const f = Math.min(0.5 * (1 - 0.4 * wet) * jn, slip * 0.4)
        const fx = (-sx / slip) * f, fz = (-sz / slip) * f
        b.vx += fx; b.vz += fz
        b.wz += (fx * 1.5) / R; b.wx -= (fz * 1.5) / R
      }
    } else { b.vy = 0; hit = 0 }
  }
  return hit
}

/** Reflect off a cylinder whose axis passes through (cx,cy,cz) along `axis`. */
function hitCylinder(b: Ball, cx: number, cy: number, cz: number, axis: 'y' | 'z', px: number, py: number, pz: number): boolean {
  const rr = R + POST_R
  // closest approach along the path travelled this step, in the plane perpendicular to the axis
  const ax = px - cx, au = axis === 'y' ? pz - cz : py - cy
  const bx = b.x - cx, bu = axis === 'y' ? b.z - cz : b.y - cy
  const dx = bx - ax, du = bu - au, l = dx * dx + du * du || 1e-12
  let t = -(ax * dx + au * du) / l
  t = t < 0 ? 0 : t > 1 ? 1 : t
  let nx = ax + dx * t, nu = au + du * t
  const d = Math.sqrt(nx * nx + nu * nu)
  if (d >= rr) return false
  // back up to the moment of first touch
  const vx = b.vx, vu = axis === 'y' ? b.vz : b.vy
  if (d < 1e-6) { const s = Math.sqrt(vx * vx + vu * vu) || 1; nx = -vx / s; nu = -vu / s } else {
    const need = Math.sqrt(Math.max(0, rr * rr - d * d)) / Math.sqrt(l)
    const tt = Math.max(0, t - need); nx = ax + dx * tt; nu = au + du * tt
    const n = Math.sqrt(nx * nx + nu * nu) || 1; nx /= n; nu /= n
  }
  const vn = vx * nx + vu * nu
  if (vn >= 0) return false
  const e = 0.68
  b.x = cx + nx * (rr + 1e-3)
  b.vx = vx - (1 + e) * vn * nx
  if (axis === 'y') { b.z = cz + nu * (rr + 1e-3); b.vz = vu - (1 + e) * vn * nu } else { b.y = cy + nu * (rr + 1e-3); b.vy = vu - (1 + e) * vn * nu }
  b.wx *= 0.6; b.wy *= 0.6; b.wz *= 0.6
  return true
}

/** One physics step with the goal frames and nets. */
export function stepBall(b: Ball, dt: number, wet = 0): Contact {
  const px = b.x, py = b.y, pz = b.z
  const bounced = stepFree(b, dt, wet)
  let c: Contact = bounced > 1 ? 'bounce' : ''
  const ax = Math.abs(b.x)
  if (ax < HALF_L - 1.2 || Math.abs(b.z) > GOAL_HALF + 1.5) return c
  const s = b.x > 0 ? 1 : -1, gx = s * HALF_L
  if (b.y < GOAL_H + 0.4) {
    if (hitCylinder(b, gx, 0, GOAL_HALF + POST_R, 'y', px, py, pz) || hitCylinder(b, gx, 0, -GOAL_HALF - POST_R, 'y', px, py, pz)) c = 'post'
    if (Math.abs(b.z) < GOAL_HALF + POST_R && hitCylinder(b, gx, GOAL_H + POST_R, 0, 'z', px, py, pz)) c = 'bar'
  }
  // nets: soft planes (sides, back, roof). Which side you came from decides whether you are inside or outside.
  const depth = (b.x - gx) * s, pd = (px - gx) * s
  if (depth > 0 && depth < NET_DEPTH + 0.8) {
    const inside = Math.abs(pz) < GOAL_HALF && py < GOAL_H
    const roof = GOAL_H - Math.max(0, depth - 0.9) * 0.5
    if (inside) {
      if (Math.abs(b.z) > GOAL_HALF - R) { b.z = Math.sign(b.z) * (GOAL_HALF - R); b.vz *= -0.12; b.vx *= 0.86; c = 'net' }
      if (depth > NET_DEPTH - R) { b.x = gx + s * (NET_DEPTH - R); b.vx *= -0.03; b.vz *= 0.4; b.vy *= 0.6; c = 'net' }
      if (b.y > roof - R) { b.y = roof - R; if (b.vy > 0) b.vy *= -0.15; b.vx *= 0.7; c = 'net' }
    } else if (pd > 0 || Math.abs(b.z) > GOAL_HALF || b.y > GOAL_H) {
      if (Math.abs(b.z) < GOAL_HALF + R && b.y < roof + R && depth < NET_DEPTH) {
        if (Math.abs(pz) >= GOAL_HALF) { b.z = Math.sign(pz) * (GOAL_HALF + R); b.vz *= -0.15; b.vx *= 0.8 }
        else if (py >= roof - 0.2) { b.y = roof + R; b.vy *= -0.2; b.vx *= 0.85 }
        c = 'net'
      }
    }
  }
  return c
}

export const speed3 = (b: Ball) => Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
export const isGoal = (b: Ball) => Math.abs(b.x) > HALF_L + R && Math.abs(b.x) < HALF_L + NET_DEPTH + 0.2 && Math.abs(b.z) < GOAL_HALF && b.y < GOAL_H

const tmp = makeBall()
/** Launch velocity that rolls along the turf and arrives at distance d still moving at `arrive` m/s. */
export function groundSpeed(d: number, arrive: number): number {
  // integrate the rolling law backwards: dv/ds = (ROLL + .045v + K·Cd·v²)/v, plus the skid loss of the first metres
  let v = Math.max(0.6, arrive), s = 0
  while (s < d) { const h = Math.min(1, d - s); v += (h * (ROLL + 0.045 * v + K * dragCoef(v) * v * v)) / v; s += h }
  return Math.min(31, v * (d > 3 ? 1.13 : 1.05))
}
export interface Launch { vx: number; vy: number; vz: number; t: number }
/**
 * Solve the kick that passes through (tx,ty,tz) at a given launch speed and spin by simulating the real flight and correcting.
 * Because it uses the same physics as the match, curl and dip are accounted for rather than faked.
 */
export function aimAt(b: Ball, tx: number, ty: number, tz: number, v: number, wx: number, wy: number, wz: number, lofted = false): Launch {
  const dx = tx - b.x, dz = tz - b.z, d = Math.sqrt(dx * dx + dz * dz) || 0.01
  let yaw = Math.atan2(dz, dx)
  const disc = v * v * v * v - G * (G * d * d + 2 * (ty - b.y) * v * v)
  let el = disc > 0 ? Math.atan((v * v + (lofted ? 1 : -1) * Math.sqrt(disc)) / (G * d)) : 0.7
  let t = d / (v * Math.cos(el))
  const ux = dx / d, uz = dz / d
  for (let it = 0; it < 4; it++) {
    const c = Math.cos(el)
    tmp.x = b.x; tmp.y = Math.max(R, b.y); tmp.z = b.z
    tmp.vx = v * c * Math.cos(yaw); tmp.vz = v * c * Math.sin(yaw); tmp.vy = v * Math.sin(el)
    tmp.wx = wx; tmp.wy = wy; tmp.wz = wz
    let along = 0, n = 0, lat = 0
    while (along < d && n < 260) {
      stepFree(tmp, 1 / 60)
      const rx = tmp.x - b.x, rz = tmp.z - b.z
      along = rx * ux + rz * uz; lat = -rx * uz + rz * ux; n++
      if (lofted && tmp.y <= R + 0.001 && n > 6) break
    }
    t = n / 60
    if (lofted) { el = Math.min(1.1, Math.max(0.15, el)); v *= Math.min(1.25, Math.max(0.8, Math.sqrt(d / Math.max(1, along)))) }
    else el += Math.atan2(ty - tmp.y, d) * 0.95
    yaw -= Math.atan2(lat, Math.max(1, along))
  }
  el = Math.min(1.2, Math.max(-0.02, el))
  const c = Math.cos(el)
  return { vx: v * c * Math.cos(yaw), vy: v * Math.sin(el), vz: v * c * Math.sin(yaw), t }
}

/** Lofted kick at a chosen launch angle: solves the speed so the ball comes down through (tx,ty,tz). */
export function loftAt(b: Ball, tx: number, ty: number, tz: number, el: number, wy: number, back: number): Launch {
  const dx = tx - b.x, dz = tz - b.z, d = Math.sqrt(dx * dx + dz * dz) || 0.01, ux = dx / d, uz = dz / d
  let v = Math.sqrt((G * d) / Math.sin(2 * el)) * (1 + d * 0.004), yaw = Math.atan2(dz, dx), t = 1
  for (let it = 0; it < 5; it++) {
    const c = v * Math.cos(el)
    tmp.x = b.x; tmp.y = Math.max(R, b.y); tmp.z = b.z; tmp.vx = c * Math.cos(yaw); tmp.vz = c * Math.sin(yaw); tmp.vy = v * Math.sin(el)
    tmp.wy = wy; tmp.wx = Math.sin(yaw) * -back; tmp.wz = Math.cos(yaw) * back
    let n = 0
    do { stepFree(tmp, 1 / 60); n++ } while (n < 300 && (tmp.vy > 0 || tmp.y > Math.max(ty, R + 0.01)))
    t = n / 60
    const rx = tmp.x - b.x, rz = tmp.z - b.z, along = Math.max(1, rx * ux + rz * uz), lat = -rx * uz + rz * ux
    v *= Math.min(1.4, Math.max(0.7, Math.pow(d / along, 0.62))); yaw -= Math.atan2(lat, along)
  }
  v = Math.min(36, v)
  const c = v * Math.cos(el)
  return { vx: c * Math.cos(yaw), vy: v * Math.sin(el), vz: c * Math.sin(yaw), t }
}
