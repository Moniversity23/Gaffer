import { describe, expect, it } from 'vitest'
import { newCareer, nextFx } from '../src/world/game'
import { makeWorld } from '../src/world/gen'
import { aims, daily, DAILY_XP, dailyView, level, odds, points, tip } from '../src/world/progress'

const w = newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 1, club: 5, diff: 3, style: 'balanced', seed: 7 }, makeWorld(7))
describe('home page numbers', () => {
  it('turns experience into levels', () => { expect(level(0)).toEqual({ n: 1, xp: 0, need: 150 }); expect(level(149).n).toBe(1); expect(level(150)).toEqual({ n: 2, xp: 0, need: 200 }); let l = 0; for (let x = 0; x < 9000; x += 50) { const n = level(x).n; expect(n).toBeGreaterThanOrEqual(l); l = n } })
  it('gives win chances that add up and leave the career untouched', () => { const a = JSON.stringify(w), f = nextFx(w)!, o = odds(w, f); expect(o[0] + o[1] + o[2]).toBe(100); expect(Math.min(...o)).toBeGreaterThan(0); expect(tip(w.C[f.a]).so).toBeTruthy(); expect(aims(w)).toHaveLength(3); expect(points(w)).toEqual([]); expect(JSON.stringify(w)).toBe(a) })
  it('pays the daily challenge once, then sets a new one the next day', () => {
    const t = new Date(2026, 5, 1, 12), x = w.me.xp; expect(daily(w, t)).toBe(0); expect(dailyView(w)!.v).toBe(0)
    const F = w.fx.filter(f => f.h === w.user || f.a === w.user).slice(0, 3), was = F.map(f => ({ ...f })); expect(F).toHaveLength(3); for (const f of F) { const h = f.h === w.user; Object.assign(f, { done: 1, hs: h ? 2 : 0, as: h ? 0 : 2 }) }
    expect(daily(w, t)).toBe(DAILY_XP); expect(daily(w, t)).toBe(0); expect(w.me.xp).toBe(x + DAILY_XP)
    daily(w, new Date(2026, 5, 2, 12)); expect(w.daily!.done).toBe(0); expect(dailyView(w)!.v).toBe(0); F.forEach((f, i) => Object.assign(f, was[i]))
  })
})
