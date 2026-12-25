import { describe, expect, it } from 'vitest'
import { SPEEDS } from '../src/match/session'
import { play } from './director'

// "Each match less than 5 minutes, and on fast mode less than 2 to 3." A whole match in full 3D, timed in real minutes, replays and stoppages included.
// A shoot-out adds about half a minute of its own, so that every kick can be watched: even then x1 stays under 5
const MOST = [5, 3, 2.5, 2.1], KICKS = [0, 0.25, 0.25, 0.25]
export function length(i: number) {
  const [label, speed] = SPEEDS[i]
  describe(`a full 3D match at ${label}`, () => {
    // a match with seven goals in it, and a cup tie with eight that goes to extra time and penalties
    for (const [name, seed, ko] of [['with a lot of goals', 224, false], ['that goes all the way to penalties', 293, true]] as const) it(name, () => {
      const x = play('full', seed, 1 / 30, { speed, ko }), y = play('instant', seed, 1 / 30, { ko }), goals = x.s.m.ev.filter(e => e.k === 'goal').length
      expect(x.end).toBe(true); expect(x.t / 60).toBeLessThan(MOST[i] + (ko ? KICKS[i] : 0)); expect(goals).toBeGreaterThan(6)
      expect(x.goalsShown).toBe(goals); expect(x.st.seek ?? 0).toBe(0); expect(x.blank).toBe(0); expect(x.stall).toBeLessThan(0.15)
      // shorter to watch, but the same match: every event at the same moment by the same man
      const list = (m: typeof x.s.m) => m.ev.map(e => `${e.k}${e.t}${e.p}${e.p2}`); expect(list(x.s.m)).toEqual(list(y.s.m)); expect(x.s.m.s.tm.map(t => t.score)).toEqual(y.s.m.s.tm.map(t => t.score))
    }, 240000)
  })
}
