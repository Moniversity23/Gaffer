import { describe, expect, it } from 'vitest'
import { wantWage } from '../src/world/market'
import { squad } from '../src/world/season'
import { bill, limit, plan, shift, short, SLACK, WEEKS, wageLimit } from '../src/world/wages'
import { career, until, win } from '../tools/season'

describe('what the board lets you pay in wages', () => {
  it('follows the income: more money coming in or in the bank buys more wages', () => {
    for (const id of ['own', 200, 0] as const) {
      const w = career(id), c = w.C[w.user], a = wageLimit(w, c); expect(a.own).toBeGreaterThan(0); expect(limit(w, c)).toBeGreaterThanOrEqual(c.wageCap * 0.99); expect(bill(w, c)).toBeLessThanOrEqual(limit(w, c) * SLACK)
      const rich = { ...c, cash: c.cash + 200 * WEEKS * Math.max(1e3, a.v) }; expect(wageLimit(w, rich).v).toBeGreaterThan(a.v * 5)
      const seats = { ...c, cap: c.cap * 2, fans: 95, rep: c.rep + 6 }; expect(wageLimit(w, seats).own).toBeGreaterThan(a.own)
    }
  })
  it('says where the figure comes from, and the parts add up', () => { const w = career(200), L = wageLimit(w, w.C[200]), S = (x: [string, number][]) => x.reduce((s, y) => s + y[1], 0); expect(L.inc.map(x => x[0])).toContain('League home games'); expect(Math.abs(S(L.inc) - S(L.out) + L.bank - L.own)).toBeLessThan(L.own * 0.02); for (const x of [...L.inc, ...L.out]) expect(x[1]).toBeGreaterThan(0) })
  it('never drops under what was agreed in the summer, even when the bank is empty', () => { const w = career(0), c = w.C[0]; expect(limit(w, { ...c, cash: 0, budget: 0 })).toBeGreaterThanOrEqual(c.wageCap * 0.99) })
  it('lets you move transfer money into wages and back, but not money already spent on players', () => {
    const w = career(200), c = w.C[200], a = limit(w, c), b0 = c.budget, x = Math.round(c.budget / 2); expect(shift(w, c, b0 + 1)).toContain('not that much'); expect(shift(w, c, x)).toBe(''); expect(c.budget).toBe(b0 - x); const b = limit(w, c); expect(b).toBeGreaterThan(a); expect(b - a).toBeGreaterThan((x / WEEKS) * 0.9 - 6000)
    expect(shift(w, c, -x - 1)).toContain('all you moved'); const p = squad(w, 200)[0], pay = p.wage; p.wage += b * SLACK - bill(w, c) - 10; expect(shift(w, c, -x)).toContain('already being paid'); p.wage = pay; expect(shift(w, c, -x)).toBe(''); expect(c.budget).toBe(b0); expect(limit(w, c)).toBe(a)
  })
  it('knows how much has to move for a player who asks for too much', () => { const w = career(200), c = w.C[200], room = limit(w, c) * SLACK - bill(w, c); expect(short(w, c, room * 0.9)).toBe(0); const need = short(w, c, room + 20000); expect(need).toBeGreaterThan(0); expect(need).toBeLessThanOrEqual(c.budget); expect(shift(w, c, need)).toBe(''); expect(bill(w, c) + room + 20000).toBeLessThanOrEqual(limit(w, c) * SLACK + 1); expect(short(w, c, 1e9)).toBe(-1) })
  it('sets a summer plan the club can live with', () => { const w = career(0), c = w.C[0], keep = { ...c }; plan(w, c, c.wageCap); expect(c.budget).toBeLessThanOrEqual(keep.budget); expect(c.budget).toBeGreaterThanOrEqual(0); expect(c.wageCap).toBeGreaterThan(0); const poor = { ...keep, cash: 0, budget: 5e7 }; plan(w, poor, 9e6); expect(poor.budget).toBeLessThan(5e7) })
  it('grows with a small club that is run well, and the rest of the world stays solvent', () => {
    const w = career('own'), id = w.user, a = limit(w, w.C[id]); let low = 1e12; until(w, () => false, win, () => { low = Math.min(low, w.C[id].cash) }); expect(w.C[id].tier).toBe(1); expect(limit(w, w.C[id])).toBeGreaterThan(a * 2); expect(low).toBeGreaterThan(0)
    for (const c of w.C) if (c.id !== id) { expect(c.cash).toBeGreaterThan(0); expect(Number.isFinite(limit(w, c))).toBe(true) }
  }, 60000)
  it('counts what a dearer contract adds, and moved money covers it', () => { const w = career(200), c = w.C[200], p = squad(w, 200)[3], ask = wantWage(p, c); squad(w, 200)[0].wage += limit(w, c) * SLACK - bill(w, c) - 100; expect(ask).toBeGreaterThan(100); const need = short(w, c, ask); expect(need).toBeGreaterThan(0); expect(shift(w, c, need)).toBe(''); expect(short(w, c, ask)).toBe(0) })
})
