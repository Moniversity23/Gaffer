import { describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { buildWeeks, startBuild, YEAR } from '../src/world/life'
import { career, until } from '../tools/season'

const copy = (w: any) => migrate(JSON.parse(JSON.stringify({ ...w, P: w.P.filter(Boolean) })))
describe('building', () => {
  it('takes less time than it used to, at every level', () => { const w = career(0), c = w.C[0]; expect(buildWeeks(c, 'cap')).toBe(15); for (let l = 1; l < 10; l++) { c.fac.train = l; expect(buildWeeks(c, 'train')).toBeLessThan(8 + l); expect(buildWeeks(c, 'train')).toBeGreaterThan(4) } })
  it('finishes on the day it promised', () => { const w = career(0), c = w.C[0], l = c.fac.youth, d = w.day; c.cash += 1e9; expect(startBuild(w, 'youth')).toBe(''); expect(startBuild(w, 'train')).toContain('already'); const wk = c.build!.wk!; until(w, () => !c.build); expect(c.fac.youth).toBe(l + 1); expect(w.day - d).toBeGreaterThanOrEqual(wk * 7); expect(w.day - d).toBeLessThan(wk * 7 + 8) })
  it('goes on through the summer instead of starting again', () => {
    const w = career(0), c = w.C[0]; c.cash += 1e9; until(w, x => x.day >= 280); const cap = c.cap, d = w.day, wk = buildWeeks(c, 'cap'); expect(startBuild(w, 'cap')).toBe(''); until(w, () => false); expect(w.yr).toBe(2027); const left = Math.ceil((c.build!.day - w.day) / 7); expect(left).toBeLessThan(wk - (316 - d) / 7 + 1); expect(left).toBeGreaterThan(0)
    const open = c.build!.day; expect(open).toBe(d + wk * 7 - YEAR); until(w, () => !c.build); expect(w.day).toBeGreaterThanOrEqual(open); expect(w.day).toBeLessThan(open + 8); expect(c.cap).toBeGreaterThan(cap)
  }, 60000)
  it('puts right a career that was saved while the work kept starting again, once', () => {
    const w = career(0), c = w.C[0], l = c.fac.train, old = 56 + l * 7
    // begun on day 290 of the season before: the old game still counts to day 290 + old, a year too late
    w.day = 20; c.build = { k: 'train', day: 290 + old } as any; c.fin.season = {}; const a = copy(w), b = a.C[0].build!; const served = 20 + YEAR - 290; expect(b.wk).toBe(buildWeeks(c, 'train')); expect(b.day - 20).toBe(Math.max(0, Math.round(((old - served) / old) * b.wk! * 7))); expect(copy(a).C[0].build).toEqual(b)
    // begun this season: the share already done is kept
    w.day = 100; c.build = { k: 'train', day: 100 + Math.round(old / 2) } as any; c.fin.season = { Facilities: -1e6 }; const d = copy(w).C[0].build!; expect(d.day - 100).toBeGreaterThan(d.wk! * 7 * 0.4); expect(d.day - 100).toBeLessThan(d.wk! * 7 * 0.6)
    // long overdue: ready within the week
    w.day = 200; c.build = { k: 'cap', day: 280 + 154 } as any; c.fin.season = {}; const e = copy(w), q = e.C[0]; expect(q.build!.day).toBe(200); const cap = q.cap; until(e, () => !q.build); expect(q.build).toBe(null); expect(e.day).toBeLessThan(209); expect(q.cap).toBeGreaterThan(cap)
    // no work going on: nothing to touch
    c.build = null; expect(copy(w).C[0].build).toBe(null)
  })
})
