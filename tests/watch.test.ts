import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SPEEDS } from '../src/match/session'
import { Sharp } from '../src/render/sharp'
import { play } from '../tools/director'

describe('watching', () => {
  it('holds up on a phone that drops frames, at top speed', () => { const x = play('extended', 61, 1 / 14, { speed: 8 }); expect(x.end).toBe(true); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.3) })
  it('starts at the old double speed and doubles from there', () => expect(SPEEDS).toEqual([['1x', 2], ['2x', 4], ['4x', 8]]))
})

describe('sharpness', () => {
  const run = (s: Sharp, cost: (px: number) => number, sec: number) => { let t = 0, n = 0, slow = 0; while (t < sec) { const dt = cost(s.px); t += dt; if (dt > 0.03) slow += dt; s.frame(dt, ++n % 200 === 0) } return slow }
  it('climbs to the top on a fast phone', () => { const s = new Sharp(0.9, 2.6, 1.75); run(s, () => 1 / 60, 90); expect(s.px).toBeCloseTo(2.6, 1) })
  it('steps down quickly on a slow phone and stays smooth', () => { const s = new Sharp(0.9, 2.6, 1.75), slow = run(s, p => Math.max(1 / 60, 0.011 * p * p), 120); expect(s.px).toBeLessThan(1.45); expect(slow).toBeLessThan(6) })
  it('keeps its sharpness when the phone itself is held to 30 frames', () => { const s = new Sharp(0.9, 2.6, 1.75); run(s, () => 1 / 30, 60); expect(s.px).toBeGreaterThan(1.7) })
})

describe('changes from the touchline', () => {
  it('never write to the tactics you set for the club', () => { const src = readFileSync('src/ui/Match.tsx', 'utf8') + readFileSync('src/match/session.ts', 'utf8'); expect(src).not.toMatch(/\.tac\s*=[^=]/); expect(src).not.toMatch(/Object\.assign\([^)]*C\[[^)]*tac/) })
})

describe('the full-time page', () => {
  it('knows every goal, however long the commentary ran', () => { for (const seed of [40, 41, 42, 43]) { const { s } = play('instant', seed), T = s.m.s.tm, L = s.feed.filter(x => x.big && /^(GOAL!|Own goal)/.test(x.t)); expect(L.length, `seed ${seed}`).toBe(T[0].score + T[1].score); expect(s.feed.length).toBeLessThan(300) } })
})
