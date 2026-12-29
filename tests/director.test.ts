import { describe, expect, it } from 'vitest'
import { viewOf } from '../src/match/session'
import { play } from '../tools/director'

describe('match director', () => {
  it('shows the same match whichever way you watch it', () => {
    const r = [play('text', 40), play('full', 40), play('full', 40, 1 / 30, { speed: 5.2 })], a = r[0].s.m
    for (const x of r) { expect(x.end).toBe(true); expect(x.breaks).toBeGreaterThanOrEqual(1); expect(x.s.m.s.tm.map(t => t.score)).toEqual(a.s.tm.map(t => t.score)); expect(x.s.m.ev.length).toBe(a.ev.length) }
  })
  it('announces every goal once and only goals that happened, and shows it again', () => { for (const seed of [41, 44, 47]) { const x = play('full', seed), g = x.s.m.ev.filter(e => e.k === 'goal').length; expect(x.goalsShown).toBe(g); expect(x.s.m.s.tm[0].score + x.s.m.s.tm[1].score).toBe(g); expect(x.st.replay ?? 0).toBeGreaterThan(g ? 3 : -1) } })
  it('leaves nothing out between the whistles, and shows it all in one sitting', () => { const x = play('full', 42); expect(x.skip).toBe(0); expect(x.leap).toBeLessThan(1); expect(x.t / 60).toBeLessThan(5); expect(x.t / 60).toBeGreaterThan(3.5) })
  it('opens a career that was set to highlights on the whole match', () => { for (const v of ['key', 'extended', 'full', undefined, 'nonsense']) expect(viewOf(v as any)).toBe('full'); expect(viewOf('text')).toBe('text'); expect(viewOf('instant')).toBe('instant') })
})
