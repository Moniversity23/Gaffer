import { describe, expect, it } from 'vitest'
import { SPEEDS, type ViewMode } from '../src/match/session'
import { play } from './director'

// "It do stop showing actions and be doing time count." These play whole matches and look at every single frame.
export function smooth(i: number) {
  const [label, speed] = SPEEDS[i]
  describe(`the picture never stops while the clock runs, at ${label}`, () => {
    for (const mode of ['full', 'extended', 'key'] as ViewMode[]) it(mode, () => {
      const x = play(mode, 50 + speed, 1 / 30, { speed })
      expect(x.end).toBe(true)
      expect(x.st.seek ?? 0).toBe(0) // no bare clock
      expect(x.blank).toBe(0) // every frame draws the pitch
      expect(x.stall).toBeLessThan(0.15) // and the football in it moves
      expect(x.run).toBeLessThan(1.5) // the clock never runs away from what you see, except across a cut
      expect(x.goalsShown).toBe(x.s.m.ev.filter(e => e.k === 'goal').length)
    })
  })
}
