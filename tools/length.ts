import { describe, expect, it } from 'vitest'
import { SPEEDS } from '../src/match/session'
import { play } from './director'

// "Each match less than 5 minutes, and on fast mode less than 2 to 3." A whole match in full 3D, timed in real minutes, replays and stoppages included.
// "Don't skip movement, not even in fast mode, instead make it with time." So nothing is left out: the match clock simply runs faster than the men, and the speed button only makes the same play go by quicker.
// Extra time and a shoot-out come on top, because every kick is shown: another minute or so
const MOST = [5, 3, 2.5, 2.1], KICKS = [1.9, 1.3, 1.1, 0.9]
export function length(i: number) {
  const [label, speed] = SPEEDS[i]
  describe(`a full 3D match at ${label}`, () => {
    // a match with eight goals in it, and a cup tie, level at four each, that goes to extra time and penalties
    for (const [name, seed, ko] of [['with a lot of goals', 315, false], ['that goes all the way to penalties', 315, true]] as const) it(name, () => {
      const x = play('full', seed, 1 / 30, { speed, ko }), y = play('instant', seed, 1 / 30, { ko }), goals = x.s.m.ev.filter(e => e.k === 'goal').length
      expect(x.end).toBe(true); expect(x.t / 60).toBeLessThan(MOST[i] + (ko ? KICKS[i] : 0)); expect(goals).toBeGreaterThan(5); if (ko) expect(x.s.m.s.so).not.toBeNull()
      expect(x.goalsShown).toBe(goals); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.15)
      expect(x.skip).toBe(0); expect(x.leap).toBeLessThan(1) // no second of play is missing, and no man is ever suddenly somewhere else
      // shorter to watch, but the same match: every event at the same moment by the same man
      const list = (m: typeof x.s.m) => m.ev.map(e => `${e.k}${e.t}${e.p}${e.p2}`); expect(list(x.s.m)).toEqual(list(y.s.m)); expect(x.s.m.s.tm.map(t => t.score)).toEqual(y.s.m.s.tm.map(t => t.score))
    }, 240000)
  })
}
