import { describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { healAges, meanAge } from '../src/world/age'
import { END_DAY, squad } from '../src/world/season'
import { career, until } from '../tools/season'

describe('ages', () => {
  it('go up by exactly one for every player when a new season begins, and never in between', () => {
    const w = career(5), yr = w.yr, was = new Map(w.P.filter(Boolean).map(p => [p.id, p.age])); let early = 0
    until(w, () => false, undefined, () => { if (w.yr === yr && w.day % 40 === 0) for (const [id, a] of was) if (w.P[id] && w.P[id].age !== a) early++ })
    expect(early).toBe(0); expect(w.yr).toBe(yr + 1)
    const now = [...was].filter(([id]) => w.P[id] && w.P[id].club !== -2); expect(now.length).toBeGreaterThan(3000); expect(now.filter(([id, a]) => w.P[id].age !== a + 1)).toEqual([])
    const m = w.msg.find(m => m.k === 'year'); expect(m?.title).toBe('Everybody is a year older'); expect(m!.body).toContain(meanAge(squad(w, w.user).filter(p => p.sq !== 2)).toFixed(1)); expect(m!.body).not.toMatch(/undefined|NaN/)
  }, 90000)
  it('are put right once in a career from before, and only for those who missed their birthdays', () => {
    const w = career(5), start = w.yr; w.yr = start + 3; delete w.ages; const last = w.P.filter(Boolean).at(-1)!; last.hist = [{ yr: start, club: last.club, ap: 1, g: 0, as: 0, av: 6.8, ovr: last.ovr }]; const was = w.P.map(p => p?.age), late = w.P.filter(p => p && (p.bd === 0 || p.bd > END_DAY)), rest = w.P.filter(p => p && p.bd > 0 && p.bd <= END_DAY); expect(late.length).toBeGreaterThan(300)
    healAges(w); expect(late.every(p => p.age === was[p.id]! + 3)).toBe(true); expect(rest.every(p => p.age === was[p.id])).toBe(true); const n = w.msg.length
    migrate(w); migrate(JSON.parse(JSON.stringify(w))); expect(late.every(p => p.age === was[p.id]! + 3)).toBe(true); expect(w.msg.length).toBe(n)
  })
})
