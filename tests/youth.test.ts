import { describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { gains, inExtra, places, promise, startExtra, stopExtra, extraWhy, WEEKS } from '../src/world/extra'
import { develop } from '../src/world/life'
import { makeRng } from '../src/core/rng'
import { rate } from '../src/world/ratings'
import { squad } from '../src/world/season'
import type { World } from '../src/world/types'
import { avg, eleven, FINAL, lads, nextYouth, pairs, ready, roundDay, ROUNDS, schooling, TOP_AGE, youth, youthCoach, youthPos } from '../src/world/youth'
import { career, until, win } from '../tools/season'

const copy = (w: any): World => migrate(JSON.parse(JSON.stringify({ ...w, P: w.P.filter(Boolean) })))
describe('the youth team', () => {
  it('has eight teams that all meet twice, once at home and once away', () => {
    const t = [1, 2, 3, 4, 5, 6, 7, 8], seen: Record<string, number> = {}; for (let r = 0; r < ROUNDS; r++) { const L = pairs(t, r); expect(new Set(L.flat()).size).toBe(8); for (const [a, b] of L) seen[a + '-' + b] = (seen[a + '-' + b] ?? 0) + 1 }
    expect(Object.keys(seen)).toHaveLength(56); expect(Math.max(...Object.values(seen))).toBe(1); for (let r = 1; r <= ROUNDS; r++) expect(roundDay(r)).toBeGreaterThan(roundDay(r - 1)); expect(roundDay(ROUNDS)).toBe(FINAL)
  })
  it.each([0, 100, 'own'] as const)('has a full squad, a coach’s eleven and a next match at club %s', club => {
    const w = career(club), y = youth(w)!; expect(squad(w, w.user).filter(p => p.lad).length).toBeGreaterThan(8); expect(lads(w).length).toBeGreaterThanOrEqual(11); expect(lads(w).every(p => p.age <= TOP_AGE)).toBe(true)
    const e = eleven(w, y); expect(JSON.stringify(e)).not.toMatch(/null|NaN/); expect(nextYouth(w)!.day).toBe(roundDay(0)); expect(y.table).toHaveLength(8)
  })
  it('plays its season: matches, form, marks, a place in the table, and it makes them better', () => {
    const w = career('own', 5), A = squad(w, w.user).filter(p => p.lad).map(p => ({ p, o: p.ovr })); until(w, x => x.day > FINAL, win); const y = youth(w)!
    expect(y.rd).toBeGreaterThan(ROUNDS); const me = y.table.find(r => r.t === w.user)!; expect(me.p).toBe(ROUNDS); expect(y.table.reduce((s, r) => s + r.gf - r.ga, 0)).toBe(0); expect(youthPos(w, y)).toBeGreaterThan(0); expect(youthPos(w, y)).toBeLessThan(9)
    const S = Object.values(y.st); expect(S.reduce((s, x) => s + x.g, 0)).toBeLessThanOrEqual(y.g.reduce((s, g) => s + (g.h === w.user ? g.hg : g.ag), 0)); expect(S.filter(s => s.ap >= 5).length).toBeGreaterThan(8); for (const s of S) if (s.ap) { expect(avg(s)).toBeGreaterThan(4); expect(avg(s)).toBeLessThan(10) }
    const up = A.filter(x => x.p.club === w.user).map(x => x.p.ovr - x.o); expect(up.reduce((a, b) => a + b, 0) / up.length).toBeGreaterThan(0.5); expect(ready(w).every(x => x.p.age <= TOP_AGE && !!x.why)).toBe(true)
    // playing for the youth team teaches more than not playing at all
    const L = squad(w, w.user).filter(p => p.age <= TOP_AGE && p.sq === 2), hi = L.filter(p => (y.st[p.id]?.ap ?? 0) > 9), lo = L.filter(p => (y.st[p.id]?.ap ?? 0) < 4); const m = (l: typeof L) => l.reduce((s, p) => s + schooling(w, p), 0) / Math.max(1, l.length); if (hi.length && lo.length) expect(m(hi)).toBeGreaterThan(m(lo))
    const yr = w.yr; until(w, () => false, win); expect(w.yr).toBe(yr + 1); expect(youth(w)!.yr).toBe(w.yr); expect(youth(w)!.rd).toBe(0); expect(w.yts!.length).toBe(1); expect(squad(w, w.user).some(p => p.lad && p.age > TOP_AGE && p.sq === 2)).toBe(false)
  }, 90000)
  it('makes a boy who always plays, and plays well, grow about one and a half times as fast as one who only trains, as the page says', () => {
    const w = career(0, 11); until(w, x => x.day > 120, win); const y = youth(w)!, L = squad(w, 0).filter(p => p.sq === 2 && p.pot > p.ovr + 5 && p.inj <= 0)
    const up = (plays: boolean) => L.reduce((s, p) => { const q = { ...p, a: [...p.a] }; y.st[p.id] = { ap: 9, g: 0, as: 0, rt: 65, min: 810, mom: 0, cs: 0, form: [7.3, 7.1, 7.4, 7.2], last: plays ? [90, 90, 90, 90] : [0, 0, 0, 0] }; const v = { ...w, rng: makeRng(p.id) }; for (let i = 0; i < 8; i++) develop(v, q, w.C[0]); return s + rate(q.a, q.pos) - rate(p.a, p.pos) }, 0)
    const k = up(true) / up(false); expect(L.length).toBeGreaterThan(5); expect(k).toBeGreaterThan(1.35); expect(k).toBeLessThan(1.65)
  }, 60000)
  it('starts in the middle of a season in a career from the old version, with the rounds so far', () => {
    const w = career(0); until(w, x => x.day > 100, win); for (const k of ['yt', 'yts', 'xt', 'xr', 'ord', 'did']) delete (w as any)[k]; for (const p of w.P) if (p?.lad) p.club = -1
    const v = copy(w), y = youth(v)!; expect(y.rd).toBe([...Array(ROUNDS)].filter((_, r) => roundDay(r) < v.day).length); expect(y.table.every(r => r.p === y.rd)).toBe(true); until(v, x => x.day > 140, win); expect(youth(v)!.rd).toBeGreaterThan(y.rd - 1); expect(youthCoach(v) ?? true).toBeTruthy()
  }, 60000)
})
describe('intense training', () => {
  it('lifts a man who seldom plays, costs him strength, and lets him rest after', () => {
    const run = (on: boolean) => { const w = career(0, 9), p = squad(w, 0).filter(p => p.age < 24 && p.pot > p.ovr + 6 && p.sq !== 2 && !w.C[0].xi.includes(p.id) && !w.C[0].bench.includes(p.id)).sort((a, b) => b.pot - b.ovr - a.pot + a.ovr)[0], from = p.a.map(x => Math.round(x)), sum = p.a.reduce((a, b) => a + b, 0); let low = 100; if (on) { expect(startExtra(w, p)).toBe(''); expect(inExtra(w, p)).toBe(true); expect(extraWhy(w, p)).not.toBe('') } const pr = promise(w, p); until(w, x => { low = Math.min(low, p.cond); return x.day >= (WEEKS + 1) * 7 + 1 }, win); return { w, p, up: p.a.reduce((a, b) => a + b, 0) - sum, low, from, pr } }
    const a = run(true), b = run(false); expect(a.up).toBeGreaterThan(b.up + 1); expect(a.low).toBeLessThan(b.low); expect(a.pr.on).toBeGreaterThan(a.pr.off); expect(inExtra(a.w, a.p)).toBe(false); expect(gains(a.p, a.from).length).toBeGreaterThan(0); expect(startExtra(a.w, a.p)).not.toBe(''); expect(a.w.msg.some(m => m.who === a.p.id && /intense|extra/i.test(m.title + m.body))).toBe(true)
  }, 60000)
  it('has only so many places, and can be stopped', () => {
    const w = career('own'), L = squad(w, w.user).filter(p => p.pot > p.ovr && p.inj <= 0); let n = 0; for (const p of L) if (!startExtra(w, p)) n++; expect(n).toBe(places(w)); const id = w.xt![0].pid; stopExtra(w, id); expect(w.xt!.some(x => x.pid === id)).toBe(false); expect(startExtra(w, L.find(p => !inExtra(w, p) && p.id !== id)!)).toBe('')
  })
})
