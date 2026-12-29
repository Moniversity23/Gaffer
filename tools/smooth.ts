import { describe, expect, it } from 'vitest'
import { SPEEDS } from '../src/match/session'
import { play } from './director'

// "It do stop showing actions and be doing time count." These play whole matches and look at every single frame.
export function smooth(i: number) {
  const [label, speed] = SPEEDS[i]
  describe(`the picture never stops while the clock runs, at ${label}`, () => {
    // on a good tablet, on one that manages 30 pictures a second, and on one that struggles
    for (const [name, fps] of [['at 60 pictures a second', 60], ['at 30', 30], ['at 14', 14]] as const) it(name, () => {
      const x = play('full', 50 + i * 3 + fps, 1 / fps, { speed })
      expect(x.end).toBe(true)
      expect(x.st.seek ?? 0).toBe(0) // no bare clock
      expect(x.blank).toBe(0) // every frame draws the pitch
      expect(x.stall).toBeLessThan(0.15) // and the football in it moves
      expect(x.run).toBeLessThan(2) // the clock never runs away from what you see
      expect(x.skip).toBe(0); expect(x.leap).toBeLessThan(1) // from whistle to whistle nothing is cut out, and nobody jumps from one place to another
      expect(x.goalsShown).toBe(x.s.m.ev.filter(e => e.k === 'goal').length)
    })
  })
}
