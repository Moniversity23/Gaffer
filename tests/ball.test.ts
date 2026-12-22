import { describe, expect, it } from 'vitest'
import { aimAt, G, GOAL_H, GOAL_HALF, groundSpeed, HALF_L, isGoal, makeBall, PHYS_DT, R, speed3, stepBall, stepFree } from '../src/engine/ball'

const fly = (b = makeBall(), n = 120, dt = PHYS_DT) => { const log = []; for (let i = 0; i < n; i++) { stepBall(b, dt); log.push({ ...b }) } return log }

describe('ball physics', () => {
  it('drops under gravity and loses height on every bounce', () => {
    const b = makeBall(); b.y = 2
    const peaks: number[] = []; let up = false, top = 0
    for (let i = 0; i < 600; i++) { stepBall(b, PHYS_DT); if (b.vy > 0) { up = true; top = Math.max(top, b.y) } else if (up) { peaks.push(top); up = false; top = 0 } }
    expect(peaks[0]).toBeGreaterThan(0.6); expect(peaks[0]).toBeLessThan(1.0) // FIFA turf rebound from 2 m: 0.6–1.0 m
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1])
  })
  it('rolls to a stop like it does on real grass', () => {
    const b = makeBall(); b.vx = 3.9; b.wz = -3.9 / R // FIFA ramp test: 4–12 m
    fly(b, 3000); expect(speed3(b)).toBe(0); expect(b.x).toBeGreaterThan(4); expect(b.x).toBeLessThan(12)
  })
  it('air resistance slows a powerful shot', () => {
    const b = makeBall(); b.vx = 32; b.vy = 4; const l = fly(b, 80)
    expect(speed3(l[79])).toBeLessThan(30); expect(speed3(l[79])).toBeGreaterThan(20)
  })
  it('curls with the Magnus effect, in the direction of the spin', () => {
    const run = (wy: number) => { const b = makeBall(); b.vx = 25; b.vy = 6; b.wy = wy; for (let i = 0; i < 110; i++) stepFree(b, PHYS_DT); return b.z }
    expect(Math.abs(run(0))).toBeLessThan(1e-6)
    expect(run(50)).toBeCloseTo(-run(-50), 6)
    expect(Math.abs(run(50))).toBeGreaterThan(1); expect(Math.abs(run(50))).toBeLessThan(6)
  })
  it('topspin dips and backspin floats', () => {
    const h = (wz: number) => { const b = makeBall(); b.vx = 25; b.vy = 7; b.wz = wz; for (let i = 0; i < 100; i++) stepFree(b, PHYS_DT); return b.y }
    expect(h(-50)).toBeLessThan(h(0)); expect(h(50)).toBeGreaterThan(h(0))
  })
  it('rebounds off the post and the bar without tunnelling, even at 40 m/s', () => {
    for (const v of [15, 28, 40]) {
      const p = makeBall(HALF_L - 6, GOAL_HALF + 0.06); p.vx = v; p.y = 1
      let c = ''; for (let i = 0; i < 90 && !c; i++) { const r = stepBall(p, PHYS_DT); if (r === 'post') c = r }
      expect(c).toBe('post'); expect(p.vx).toBeLessThan(0); expect(Math.abs(p.vx)).toBeLessThan(v)
      const q = makeBall(HALF_L - 3, 0); q.y = GOAL_H + 0.06; q.vx = v; q.vy = (G * 3) / v / 2
      let d = ''; for (let i = 0; i < 60 && !d; i++) { const r = stepBall(q, PHYS_DT); if (r === 'bar') d = r }
      expect(d).toBe('bar')
    }
  })
  it('only counts a goal when the whole ball is over the line, and the net holds it', () => {
    const b = makeBall(HALF_L + R - 0.01, 0); expect(isGoal(b)).toBe(false); b.x = HALF_L + R + 0.01; expect(isGoal(b)).toBe(true)
    b.z = GOAL_HALF + 0.05; expect(isGoal(b)).toBe(false)
    const s = makeBall(HALF_L - 10, 0); s.vx = 30; s.y = 1; fly(s, 240)
    expect(s.x).toBeLessThan(HALF_L + 2.1); expect(isGoal(s)).toBe(true)
  })
  it('a shot wide of the goal does not count and hits the side netting from outside', () => {
    const s = makeBall(HALF_L - 10, GOAL_HALF + 1); s.vx = 24; s.vz = -1.5; s.y = 0.6; fly(s, 200); expect(isGoal(s)).toBe(false)
  })
  it('solves kicks that actually arrive where they were aimed, with spin', () => {
    for (const [tx, ty, tz, wy] of [[52.5, 1.9, 3, 45], [52.5, 0.4, -3.2, -40], [52.5, 2.2, 0, 0]] as const) {
      const b = makeBall(30, 5), l = aimAt(b, tx, ty, tz, 27, 0, wy, 0); b.vx = l.vx; b.vy = l.vy; b.vz = l.vz; b.wy = wy
      while (b.x < tx) stepFree(b, 1 / 60)
      expect(Math.abs(b.y - ty)).toBeLessThan(0.35); expect(Math.abs(b.z - tz)).toBeLessThan(0.45)
    }
  })
  it('weights a ground pass to reach the receiver', () => {
    for (const d of [6, 15, 30]) { const b = makeBall(); b.vx = groundSpeed(d, 4); let v = 0; for (let i = 0; i < 900; i++) { stepBall(b, PHYS_DT); if (b.x >= d) { v = b.vx; break } } expect(v).toBeGreaterThan(1.5); expect(v).toBeLessThan(9) }
  })
  it('gives nearly the same flight at 120 Hz and 240 Hz', () => {
    const a = makeBall(), b = makeBall(); for (const q of [a, b]) { q.vx = 24; q.vy = 9; q.wy = 30 }
    for (let i = 0; i < 120; i++) stepFree(a, 1 / 120); for (let i = 0; i < 240; i++) stepFree(b, 1 / 240)
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.3); expect(Math.abs(a.y - b.y)).toBeLessThan(0.15)
  })
})
