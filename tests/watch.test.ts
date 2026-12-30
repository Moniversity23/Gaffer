import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SPEEDS } from '../src/match/session'
import { Beat } from '../src/render/beat'
import { range, Sharp } from '../src/render/sharp'
import { play } from '../tools/director'

describe('watching', () => {
  it('holds up on a phone that drops frames, at top speed', () => { const x = play('extended', 61, 1 / 14, { speed: 8 }); expect(x.end).toBe(true); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.3) })
  it('starts at the old double speed, with a 3x between 2x and 4x', () => expect(SPEEDS).toEqual([['1x', 2], ['2x', 4], ['3x', 6], ['4x', 8]]))
  it('shows football all the way at 3x', () => { const x = play('extended', 64, 1 / 40, { speed: 6 }); expect(x.end).toBe(true); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.3) })
})

// "The 3D cracks and drags a bit on the tablet." It drew enough pictures, but unevenly: one stayed up for one beat of the screen and the next for two
describe('an even picture', () => {
  /** a device with a screen of this many refreshes a second, that needs this long for one picture. Answers how long each one stayed up, and the play that went by in it */
  const show = (hz: number, cost: (n: number) => number, sec = 40, first = 60) => {
    const b = new Beat(false, 1 / first), s = new Sharp(0.9, 2.6, 1.75, b.goal), step = 1000 / hz, up: number[] = [], went: number[] = []; let now = 1000, was = 0, n = 0, from = 0
    while (now < 1000 + sec * 1000) { const dt = b.tick(now); let use = step; if (dt >= 0) { if (was) { up.push(now - was); went.push(dt * 1000) } else from = now; was = now; n++; use = Math.max(step, Math.ceil((cost(n) * 1000 - 0.01) / step) * step); s.frame(up.length ? up[up.length - 1] / 1000 : 0); if (s.tired) s.eased(b.ease(), b.goal) } now += use }
    const late = up.slice(-300), mid = late.slice().sort((x, y) => x - y)[150]
    return { b, s, up, went, fps: 1000 / mid, odd: late.filter(x => Math.abs(x - mid) > 2).length / late.length, drift: Math.abs(went.reduce((x, y) => x + y, 0) - (was - from)) }
  }
  it('shows 60 a second on a screen of 60, and on one of 120', () => { for (const hz of [60, 120]) { const x = show(hz, () => 0.007); expect(x.fps).toBeCloseTo(60, 0); expect(x.odd).toBe(0); expect(x.drift).toBeLessThan(30) } })
  it('shows 90 on a screen of 90', () => { const x = show(90, () => 0.006, 40, 90); expect(x.fps).toBeCloseTo(90, 0); expect(x.odd).toBe(0) })
  it('settles at an even 30 on a tablet too slow for 60, instead of jumping between the two', () => { const x = show(60, n => (n % 3 ? 0.015 : 0.019), 60); expect(x.fps).toBeCloseTo(30, 0); expect(x.odd).toBeLessThan(0.02); expect(x.drift).toBeLessThan(60) })
  it('keeps the match in time with the clock on the wall, whatever the screen does', () => { for (const hz of [59.6, 60.4, 119.2, 143.8]) { const x = show(hz, () => 0.004, 60); expect(x.drift, `${hz}`).toBeLessThan(60) } })
  it('does not count the time you were in another app', () => { const b = new Beat(); let t = 0; for (let i = 0; i < 60; i++) b.tick((t += 16.67)); t += 60000; b.skip(t); expect(b.tick((t += 16.67))).toBeLessThan(0.02) })
})

describe('sharpness', () => {
  const run = (s: Sharp, cost: (px: number) => number, sec: number) => { let t = 0, n = 0, slow = 0; while (t < sec) { const dt = cost(s.px); t += dt; if (dt > 0.03) slow += dt; s.frame(dt, ++n % 200 === 0) } return slow }
  it('climbs to the top on a fast phone', () => { const s = new Sharp(0.9, 2.6, 1.75); run(s, () => 1 / 60, 90); expect(s.px).toBeCloseTo(2.6, 1) })
  it('steps down quickly on a slow phone and stays smooth', () => { const s = new Sharp(0.9, 2.6, 1.75), slow = run(s, p => Math.max(1 / 60, 0.011 * p * p), 120); expect(s.px).toBeLessThan(1.45); expect(slow).toBeLessThan(6) })
  // a tablet: the picture covers far more of the screen, and a frame has a fixed part as well as a part that goes with the pixels
  const slate = (fixed: number, perM: number, dpr = 2, w = 800, h = 1180) => { const [lo, first, hi] = range([0.9, 1.75, 2.6], dpr, w * h), s = new Sharp(lo, hi, first); let level = 0; const slow = run(s, p => { level = Math.max(level, s.level); return Math.max(1 / 60, (fixed * [1, 0.7, 0.5][s.level] + (perM * w * h * p * p) / 1e6 * [1, 0.85, 0.7][s.level]) / 1000) }, 60); return { s, slow, level } }
  it('starts a tablet with no more to draw than a phone', () => { const [, first] = range([0.9, 1.75, 2.6], 2, 800 * 1180), [, phone] = range([0.9, 1.75, 2.6], 2, 360 * 640); expect(first * first * 800 * 1180).toBeLessThan(1.35e6); expect(phone).toBe(1.75) })
  it('gives a good tablet its full sharpness', () => { const { s, slow } = slate(3, 2.5); expect(s.px).toBeGreaterThan(1.9); expect(s.level).toBe(0); expect(slow).toBeLessThan(1) })
  it('gets a slow tablet moving within seconds instead of leaving it to hang', () => { const { slow } = slate(10, 14); expect(slow).toBeLessThan(5) })
  it('eases off on a tablet so slow that every frame takes over a quarter of a second', () => { const { s, level } = slate(30, 180); expect(s.px).toBeLessThan(1); expect(level).toBe(2) })
  it('keeps its sharpness when the phone itself is held to 30 frames', () => { const s = new Sharp(0.9, 2.6, 1.75, 1 / 30); run(s, () => 1 / 30, 60); expect(s.px).toBeGreaterThan(1.7) })
})

describe('changes from the touchline', () => {
  it('never write to the tactics you set for the club', () => { const src = readFileSync('src/ui/Match.tsx', 'utf8') + readFileSync('src/match/session.ts', 'utf8'); expect(src).not.toMatch(/\.tac\s*=[^=]/); expect(src).not.toMatch(/Object\.assign\([^)]*C\[[^)]*tac/) })
})

describe('the full-time page', () => {
  it('knows every goal, however long the commentary ran', () => { for (const seed of [40, 41, 42, 43]) { const { s } = play('instant', seed), T = s.m.s.tm, L = s.feed.filter(x => x.big && /^(GOAL!|Own goal)/.test(x.t)); expect(L.length, `seed ${seed}`).toBe(T[0].score + T[1].score); expect(s.feed.length).toBeLessThan(300) } })
  it('never prints the same small line twice in a row', () => { for (const seed of [40, 41]) { const { s } = play('instant', seed); for (let i = 1; i < s.feed.length; i++) if (!s.feed[i].big) expect(s.feed[i].t).not.toBe(s.feed[i - 1].t) } })
})
