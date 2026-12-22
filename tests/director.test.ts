import { describe, expect, it } from 'vitest'
import { play } from '../tools/director'

describe('match director', () => {
  it('shows the same match whichever way you watch it', () => {
    const r = (['text', 'key', 'extended'] as const).map(m => play(m, 40)), a = r[0].s.m
    for (const x of r) { expect(x.end).toBe(true); expect(x.breaks).toBeGreaterThanOrEqual(1); expect(x.s.m.s.tm.map(t => t.score)).toEqual(a.s.tm.map(t => t.score)); expect(x.s.m.ev.length).toBe(a.ev.length) }
  })
  it('announces every goal once and only goals that happened', () => { const x = play('key', 41), g = x.s.m.ev.filter(e => e.k === 'goal').length; expect(x.goalsShown).toBe(g); expect(x.s.m.s.tm[0].score + x.s.m.s.tm[1].score).toBe(g); expect(x.st.replay ?? 0).toBeGreaterThan(g ? 5 : -1) })
  it('keeps the highlights to a sitting', () => { const x = play('extended', 42); expect(x.t / 60).toBeLessThan(22); expect(x.t / 60).toBeGreaterThan(4) })
})
