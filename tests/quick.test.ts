import { describe, expect, it } from 'vitest'
import { play } from '../tools/director'

describe('an instant match', () => {
  it('goes straight to the result: no half-time stop, nothing drawn, same rules', () => { let subs = 0; for (const seed of [3, 9]) { const x = play('instant', seed); expect(x.end).toBe(true); expect(x.breaks).toBe(0); expect(x.seq.some(q => /live|replay|break/.test(q))).toBe(false); subs += x.s.m.s.tm[0].subs } expect(subs).toBeGreaterThan(0) })
  it('settles a cup tie without stopping', () => { const x = play('instant', 5, 1 / 30, { ko: true }), T = x.s.m.s.tm; expect(x.end).toBe(true); expect(x.breaks).toBe(0); expect(T[0].score !== T[1].score || x.s.m.soWon() >= 0).toBe(true) })
  it('leaves the changes to you in a match you watch', () => { const x = play('text', 9); expect(x.end).toBe(true); expect(x.breaks).toBeGreaterThan(0); expect(x.s.m.mind).toBe(false) })
})
