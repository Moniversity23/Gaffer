import { describe, expect, it } from 'vitest'
import { foeAnswer, foeClub, foeOut, HANDS, hear, keen, meet, mood, nextFoe, vex } from '../src/world/foe'
import { nextFx } from '../src/world/game'
import type { World } from '../src/world/types'
import { career, draw, until, win } from '../tools/season'

const start = (club: number | 'own', seed = 7) => { const w = career(club, seed); until(w, x => !!x.foe, win); return w }
const lose = (h: boolean): [number, number] => (h ? [0, 1] : [1, 0])
describe('the coach who has it in for you', () => {
  it('turns up in every career, from your own league, with a reason', () => { for (const id of [0, 100, 'own'] as const) { const w = start(id), F = w.foe!, c = foeClub(w)!; expect(F, `club ${id}`).toBeTruthy(); expect(c.nat).toBe(w.C[w.user].nat); expect(c.tier).toBe(w.C[w.user].tier); expect(c.mgr.name).toBe(F.name); expect(F.log[0].t.length).toBeGreaterThan(10); expect(w.msg.some(m => m.k === 'foe' && m.from === F.name)).toBe(true) } }, 90000)
  it('grows with defeats and words, and cools with good manners', () => {
    const w = start(0), F = w.foe!; F.heat = 40; vex(w, 10, 'x'); expect(F.heat).toBe(50); meet(w, 'shake'); expect(F.heat).toBe(43); meet(w, 'walk'); expect(F.heat).toBe(49); meet(w, 'word'); expect(F.heat).toBeGreaterThan(55); expect(F.said[0].t.length).toBeGreaterThan(5); hear(w, F.club, 3, 'He is good'); expect(F.heat).toBeLessThan(55); hear(w, F.club + 1, -9, 'nothing to do with him'); expect(F.said.length).toBe(1); vex(w, 500); expect(F.heat).toBe(100); expect(mood(F.heat)).toBe('Open war'); expect(HANDS.length).toBe(3)
  }, 60000)
  it('writes before you meet, and every answer has its price', () => {
    for (const e of ['hit', 'kind', 'none']) { const w = start(0, 9), F = w.foe!; F.heat = 60; const m = w.msg.find(m => m.k === 'foe' && m.act)!; m.act!.done = ''; const f0 = w.C[0].fans = 50, h = F.heat, out = foeAnswer(w, m, e); expect(out.length).toBeGreaterThan(20); if (e === 'hit') { expect(F.heat).toBeGreaterThan(h); expect(w.C[0].fans).toBeGreaterThan(f0); expect(F.said[0].t).toBe(m.act!.d.hit) } else expect(F.heat).toBeLessThan(h) }
  }, 60000)
  it('remembers for years: the tally, the words and the grudge go on', () => {
    const w = start(0, 5), F0 = w.foe!, n = F0.name; hear(w, F0.club, -3, 'He talks because his team cannot play'); let met = 0
    for (let y = 0; y < 3; y++) { until(w, () => false, y === 1 ? lose : y === 2 ? draw : win, () => { if (w.foe) w.foe.heat = Math.max(w.foe.heat, 45) }); if (w.foe) met = w.foe.h.reduce((s, v) => s + v, 0) }
    const F = w.foe!; expect(F?.name).toBe(n); expect(met).toBeGreaterThanOrEqual(4); expect(F.said.some(s => s.yr < w.yr)).toBe(true); expect(F.log.length).toBeGreaterThan(5); expect(F.log.every(l => !/undefined|NaN/.test(l.t))).toBe(true)
    until(w, x => w.msg.some(m => m.k === 'foe' && /kept your words/.test(m.title)) || x.day > 260, win, () => { if (w.foe) w.foe.heat = 90 }); if (F.club >= 0) expect(w.msg.some(m => m.k === 'foe')).toBe(true)
  }, 120000)
  it('prepares harder for you once it is personal, and comes back after the sack', () => {
    const w = start(0, 6), F = w.foe!, was = F.club; F.heat = 50; expect(keen(w, was)).toBe(true); expect(keen(w, was === 1 ? 2 : 1)).toBe(false); F.heat = 30; expect(keen(w, was)).toBe(false); F.heat = 70; foeOut(w); expect(foeClub(w)).toBe(null); expect(nextFoe(w)).toBe(undefined); expect(nextFx(w)).toBeTruthy()
    let y = 0; while (y++ < 3 && (w.foe?.club ?? 0) < 0) until(w, x => (x.foe?.club ?? 0) >= 0, win, () => { if (w.foe) w.foe.heat = Math.max(60, w.foe.heat) }); const c = foeClub(w as World); expect(c).toBeTruthy(); expect(c!.mgr.name).toBe(F.name)
  }, 120000)
  it('makes peace when the anger is gone, and another may take his place', () => { const w = start(0, 7), n = w.foe!.name; until(w, () => false, draw, () => { if (w.foe?.name === n) w.foe.heat = 5 }); expect(w.foes?.[0].name).toBe(n); expect(w.foe?.name).not.toBe(n) }, 60000)
})
