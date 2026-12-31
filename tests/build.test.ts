import { describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { buildWeeks, startBuild, YEAR } from '../src/world/life'
import { deckRows, does, gain, moreSeats } from '../src/world/build'
import { takings } from '../src/world/books'
import { injure } from '../src/world/season'
import { develop, prospect } from '../src/world/life'
import { makeRng } from '../src/core/rng'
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
  it('adds the twelve per cent it promises, at every size of ground', () => {
    const w = career(0), c = w.C[0]; for (const cap of [1500, 1680, 1900, 2000, 3400, 5000, 8100, 12000, 21000, 40000, 75000]) { c.cap = cap; const next = moreSeats(c); expect(Math.abs((next / cap - 1) * 100 - 12)).toBeLessThan(0.34); expect(Math.round((next / cap - 1) * 100)).toBe(12) }
    c.cap = 1500; c.cash = 1e9; expect(startBuild(w, 'cap')).toBe(''); const said = moreSeats(c); until(w, () => !c.build); expect(c.cap).toBe(1680); expect(c.cap).toBe(said); const m = w.msg.find(x => x.title.includes('now holds'))!; expect(m.title).toContain('1,680'); expect(m.body).toContain('180 new seats'); expect(m.body).toContain('1,500 before')
  }, 60000)
  it('never makes a ground look smaller, and shows new rows after most extensions and never twice none, at any size', () => { const sum = (n: number) => deckRows(n).reduce((a, b) => a + b, 0); let cap = 1500, rows = sum(cap), up = 0, all = 0, idle = 0; while (cap < 100000) { cap = Math.round(cap * 0.112) * 10; const n = sum(cap); expect(n).toBeGreaterThanOrEqual(rows); all++; if (n > rows) { up++; idle = 0 } else expect(++idle).toBeLessThan(2); rows = n } expect(up / all).toBeGreaterThan(0.7); expect(deckRows(21000)).toEqual([24]); expect(sum(300000)).toBe(64) })
  it('gives every level of a building the effect that the page names', () => {
    const w = career(0), c = w.C[0], num = (t: string) => +t.match(/(\d+)%/)![1]
    c.fac.stad = 4; const a = takings(c, 1000, false), t = num(gain(c, 'stad')); c.fac.stad = 5; expect(Math.round((takings(c, 1000, false) / a - 1) * 100)).toBe(t)
    // growth, measured on the same player with the same dice
    const grow = (age: number, k: 'train' | 'youth', l: number) => { let n = 0; for (let i = 0; i < 60; i++) { const p = { ...prospect(w, c.id, 'eng', 'CM', 5, age), age, pot: 88, ovr: 60 }; p.a = p.a.map(() => 55); c.fac[k] = l; w.rng = makeRng(i); develop(w, p, c); n += p.a.reduce((x, y) => x + y - 55, 0) } return n }
    for (const [k, age] of [['train', 22], ['youth', 17]] as const) { c.fac[k] = 3; const say = num(gain(c, k)), r = (grow(age, k, 4) / grow(age, k, 3) - 1) * 100; expect(Math.abs(r - say)).toBeLessThan(1.5) }
    const out = (l: number) => { let n = 0; c.fac.med = l; const p = w.P.find(x => x?.club === c.id)!; w.rng = makeRng(5); for (let i = 0; i < 3000; i++) { injure(w, p); n += p.inj } p.inj = 0; return n }
    const m3 = out(3), m8 = out(8); expect(m8 / m3).toBeCloseTo(does.hurt(8) / does.hurt(3), 1); expect(m8).toBeLessThan(m3)
  })
})
