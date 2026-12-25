import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SPEEDS } from '../src/match/session'
import { range, Sharp } from '../src/render/sharp'
import { play } from '../tools/director'

describe('watching', () => {
  it('holds up on a phone that drops frames, at top speed', () => { const x = play('extended', 61, 1 / 14, { speed: 8 }); expect(x.end).toBe(true); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.3) })
  it('starts at the old double speed, with a 3x between 2x and 4x', () => expect(SPEEDS).toEqual([['1x', 2], ['2x', 4], ['3x', 6], ['4x', 8]]))
  it('shows football all the way at 3x', () => { const x = play('extended', 64, 1 / 40, { speed: 6 }); expect(x.end).toBe(true); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.3) })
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
  it('keeps its sharpness when the phone itself is held to 30 frames', () => { const s = new Sharp(0.9, 2.6, 1.75); run(s, () => 1 / 30, 60); expect(s.px).toBeGreaterThan(1.7) })
})

describe('changes from the touchline', () => {
  it('never write to the tactics you set for the club', () => { const src = readFileSync('src/ui/Match.tsx', 'utf8') + readFileSync('src/match/session.ts', 'utf8'); expect(src).not.toMatch(/\.tac\s*=[^=]/); expect(src).not.toMatch(/Object\.assign\([^)]*C\[[^)]*tac/) })
})

describe('the full-time page', () => {
  it('knows every goal, however long the commentary ran', () => { for (const seed of [40, 41, 42, 43]) { const { s } = play('instant', seed), T = s.m.s.tm, L = s.feed.filter(x => x.big && /^(GOAL!|Own goal)/.test(x.t)); expect(L.length, `seed ${seed}`).toBe(T[0].score + T[1].score); expect(s.feed.length).toBeLessThan(300) } })
})
