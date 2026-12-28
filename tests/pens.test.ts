import { describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import { SPEEDS, type ViewMode } from '../src/match/session'
import { mkTeam } from '../tools/fixture'
import { advance, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import { winner } from '../src/world/season'
import { level, shoot } from '../tools/pens'

// "After extra time, during penalty shootout, the players hang, they don't play the penalty." It happened when a hurt man still on the pitch was next to shoot.
const hurt = [[], [9, 8, 20], [5, 6, 7, 8, 9, 10, 16, 17, 18, 19, 20, 21], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]]
const views: ViewMode[] = ['full', 'extended', 'key']
describe('a penalty shoot-out you can watch to the end', () => {
  for (const [i, [label, speed]] of SPEEDS.entries()) for (const [k, h] of hurt.entries()) it(`at ${label} with ${h.length} men hurt`, () => {
    const mode = views[(i + k) % 3], from = level(i * 4 + k, h), x = shoot(from, mode, speed)
    expect(x.end).toBe(true)
    expect(x.idle).toBeLessThan(1.2) // somebody, or the ball, is always moving
    expect(x.after).toBeLessThan(1.2) // and goes on moving after the last whistle
    expect(x.shown).toBe(x.kicks); expect(x.struck).toBe(x.kicks); expect(x.dives).toBeGreaterThanOrEqual(x.kicks * 0.6); expect(x.netted).toBe(x.scored) // every kick is seen: struck, dived for, and over the line when it counts
    expect(x.t / x.kicks).toBeGreaterThan(1.8); expect(x.t / x.kicks).toBeLessThan(4.2)
    // the score on the screen, the winner, and the same shoot-out you get without watching
    expect(x.tally).toBe(x.score); const [a, b] = x.score.split('-').map(Number); expect(a).not.toBe(b); expect(x.won).toBe(a > b ? 0 : 1); expect(x.s.m.s.p[x.hero].team).toBe(x.won)
    // over exactly when the side behind can no longer catch up, and never before
    const g = [0, 0], n = [0, 0], left = (t: number) => (Math.max(n[0], n[1]) < 5 || n[t] < 5 ? 5 : Math.max(n[0], n[1])) - n[t], won = () => g[0] > g[1] + left(1) || g[1] > g[0] + left(0), K = x.s.m.ev.filter(e => e.k === 'sogoal' || e.k === 'somiss')
    K.forEach((e, j) => { expect(won()).toBe(false); const t = e.p < 11 ? 0 : 1; n[t]++; if (e.k === 'sogoal') g[t]++; if (j) expect(e.p < 11).not.toBe(K[j - 1].p < 11) }); expect(won()).toBe(true); expect(g).toEqual(x.s.m.s.so!.g)
    const m = new Match(from.set, from.st); m.ev.push(...from.ev); m.runAll(); expect(x.s.m.ev).toEqual(m.ev); expect(x.s.m.s.so!.g).toEqual(m.s.so!.g)
  })
  it('left and picked up again at any moment of it', () => {
    const from = level(3, [9, 20]), whole = shoot(from, 'full', 4); expect(whole.end).toBe(true)
    for (const at of [0.2, 1.1, 1.9, 2.4, 3.3, 7.7, 12.6]) { const a = shoot(from, 'full', 4, { leave: at }), b = shoot(a.left, 'extended', 6); expect(b.end).toBe(true); expect(b.score).toBe(whole.score); expect(b.s.m.ev).toEqual(whole.s.m.ev) }
  })
})
describe('the cup after a shoot-out', () => {
  it('carries on with the side that won it, and only that side', () => {
    const w = newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 1, club: 5, diff: 3, style: 'balanced', seed: 7 }); let n = 0
    while (!today(w)?.ko && n++ < 400) { const f = today(w); if (f) { fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); finishMatch(w, f, m) } w.C[w.user].board = 80; advance(w) }
    fixXI(w); const f = today(w)!, c = w.comps.find(c => c.id === f.c)!, x = shoot(level(0, [9, 20], setupMatch(w, f)), 'full', 4); expect(f.ko).toBeTruthy(); expect(x.end).toBe(true); finishMatch(w, f, x.s.m)
    expect(`${f.hs}-${f.as} ${f.ph}-${f.pa}`).toBe(`1-1 ${x.score}`); const won = x.won ? f.a : f.h, lost = x.won ? f.h : f.a; expect(winner(f)).toBe(won)
    expect(c.cur).toBe(f.r + 1); expect(c.alive).toContain(won); expect(c.alive).not.toContain(lost); expect(w.fx.some(g => g.c === c.id && g.r === c.cur && (g.h === won || g.a === won))).toBe(true)
  })
})
describe('a hurt man never holds the game up', () => {
  it('in a whole cup tie that goes to penalties with no changes left', () => {
    const m = new Match({ seed: 57, teams: [mkTeam(75, 28, {}, 3), mkTeam(75, 91, {}, 3)] as any, wet: 0.1, extraTime: true }); let n = 0, late = false
    // extra time starts with every change used, and a forward of each side gets hurt and stays on
    while (m.s.phase !== 'end' && n++ < 700000) { if (m.s.phase === 'break') m.resume(); m.step(); if (!late && m.s.half === 3) { late = true; for (const t of m.s.tm) t.subs = 5; for (const i of [9, 16]) m.injure(m.s.p[i]) } }
    expect(m.s.phase).toBe('end'); expect(m.s.so).not.toBeNull(); expect(m.s.p.some(p => p.on && p.inj)).toBe(true)
  })
  for (const kind of ['goalkick', 'kickoff', 'throw', 'corner', 'freekick', 'penalty'] as const) it(`at a ${kind}`, () => {
    for (const men of [[0], [0, 1, 3, 5, 6, 8, 10]]) {
      const m = new Match({ seed: 11, teams: [mkTeam(75, 1), mkTeam(75, 2)] as any, wet: 0, extraTime: false }); for (let i = 0; i < 60 * 30; i++) m.step()
      const s = m.s, d = s.tm[0].dir, [x, z] = { goalkick: [-47, 5], kickoff: [0, 0], throw: [10, 34], corner: [52.3, 33.8], freekick: [12, 8], penalty: [41.5, 0] }[kind]; for (const t of s.tm) t.subs = 5; for (const i of men) s.p[i].inj = 1
      s.phase = 'play'; s.shot = s.plan = null; s.owner = -1; (m as any).setDead(kind, 0, x * d, z); let n = 0; while (s.dead?.kind === kind && n++ < 60 * 90) m.step(); expect(n).toBeLessThan(60 * 90)
    }
  })
})
