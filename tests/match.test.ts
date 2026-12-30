import { describe, expect, it } from 'vitest'
import { DT, Match } from '../src/engine/match'
import { mkTeam } from '../tools/fixture'
import { ATTRS, DEFAULT_TACTICS } from '../src/engine/types'
import { FORMATIONS, lineTarget, shape } from '../src/engine/tactics'

const mk = (seed: number, a = 74, b = 74, extraTime = false) => new Match({ seed, teams: [mkTeam(a, seed), mkTeam(b, seed + 50)], wet: 0, extraTime, neutral: true })
const sig = (m: Match) => JSON.stringify([m.s.ball, m.s.p.map(p => [p.x, p.z, p.en]), m.s.tm.map(t => [t.score, t.st])])

describe('match engine', () => {
  it('is deterministic: same seed, same match, to the last decimal', () => { const a = mk(11), b = mk(11); for (let i = 0; i < 60 * 240; i++) { a.step(); b.step() } expect(sig(a)).toBe(sig(b)); const c = mk(12); for (let i = 0; i < 60 * 240; i++) c.step(); expect(sig(c)).not.toBe(sig(a)) })
  it('can be rewound: a restored snapshot replays exactly what happened', () => {
    const m = mk(21); for (let i = 0; i < 60 * 90; i++) m.step(); const s = m.snapshot(), n = m.ev.length; for (let i = 0; i < 60 * 60; i++) m.step(); const end = sig(m), evs = JSON.stringify(m.ev)
    m.restore(s); expect(m.ev.length).toBe(n); for (let i = 0; i < 60 * 60; i++) m.step(); expect(sig(m)).toBe(end); expect(JSON.stringify(m.ev)).toBe(evs)
  })
  it('rewinds exactly from any moment, not only quiet ones', () => {
    const m = mk(40); let off = 0
    for (let k = 0; k < 25; k++) { for (let i = 0; i < 700; i++) m.step(); const s = m.snapshot(); for (let i = 0; i < 600; i++) m.step(); const end = sig(m); m.restore(s); for (let i = 0; i < 600; i++) m.step(); if (sig(m) !== end) off++ }
    expect(off).toBe(0)
  })
  it('responds at once when tactics change', () => { const a = mk(31), b = mk(31); for (let i = 0; i < 60 * 60; i++) { a.step(); b.step() } b.setTactics(0, { mentality: 2, press: 2, line: 2 }); for (let i = 0; i < 60; i++) { a.step(); b.step() } expect(sig(a)).not.toBe(sig(b)) })
  it('keeps 22 players on the pitch, never teleports a man or the ball in open play', () => {
    const m = mk(41); let px = m.s.p.map(p => [p.x, p.z]), b = { ...m.s.ball }, ph = '', man = 0, ball = 0
    for (let i = 0; i < 60 * 600; i++) { m.step(); if (m.s.phase === 'play' && ph === 'play') { m.s.p.forEach((p, k) => { if (p.on) man = Math.max(man, Math.hypot(p.x - px[k][0], p.z - px[k][1])) }); if (m.s.gkHold <= 0) ball = Math.max(ball, Math.hypot(m.s.ball.x - b.x, m.s.ball.z - b.z)) } px = m.s.p.map(p => [p.x, p.z]); b = { ...m.s.ball }; ph = m.s.phase }
    expect(man).toBeLessThan(0.75); expect(ball).toBeLessThan(1.6)
    expect(m.s.p.filter(p => p.on).length).toBeGreaterThanOrEqual(20)
  })
  it('flags offside only beyond the second-last defender and the ball, never in your own half', () => {
    const m = mk(51); for (let i = 0; i < 60 * 30; i++) m.step(); const D = m.s.tm[0].dir, p = m.s.p[9]
    m.s.p.slice(11).forEach((o, i) => { o.x = (i === 0 ? 50 : 20) * D; o.on = 1 }); m.s.ball.x = 0; m.updateOffLine(0); expect(m.s.tm[0].offLine).toBe(20)
    p.x = 21 * D; expect(m.isOffside(p, 0)).toBeCloseTo(1); p.x = 19.9 * D; expect(m.isOffside(p, 0)).toBe(0); m.s.ball.x = 30 * D; p.x = 25 * D; expect(m.isOffside(p, 0)).toBe(0)
    m.s.ball.x = -20 * D; m.s.p.slice(11).forEach(o => { o.x = -10 * D }); m.updateOffLine(0); p.x = -2 * D; expect(m.isOffside(p, 0)).toBe(0)
  })
  it('plays whole matches with believable numbers', () => {
    const t = { g: 0, s: 0, p: 0, c: 0, f: 0, k: 0 }; const n = 4
    for (let i = 0; i < n; i++) { const m = mk(100 + i).runAll(); expect(m.s.phase).toBe('end'); for (const T of m.s.tm) { t.g += T.score; t.s += T.st.sho; t.p += T.st.pas; t.c += T.st.pasC; t.k += T.st.cor; t.f += T.st.foul; expect(T.st.sot).toBeLessThanOrEqual(T.st.sho); expect(T.subs).toBeLessThanOrEqual(5) } const goals = m.ev.filter(e => e.k === 'goal').length; expect(goals).toBe(m.s.tm[0].score + m.s.tm[1].score) }
    expect(t.g / n).toBeGreaterThan(0.8); expect(t.g / n).toBeLessThan(5.5); expect(t.s / n).toBeGreaterThan(12); expect(t.s / n).toBeLessThan(36); expect(t.p / n).toBeGreaterThan(700); expect(t.p / n).toBeLessThan(1400); expect(t.c / t.p).toBeGreaterThan(0.74); expect(t.c / t.p).toBeLessThan(0.92); expect(t.f / n).toBeGreaterThan(6)
  })
  it('better players win: attributes drive results', () => { let d = 0; for (let i = 0; i < 4; i++) { const m = mk(300 + i, 84, 66).runAll(); d += m.s.tm[0].score - m.s.tm[1].score } expect(d).toBeGreaterThan(3) })
  it('a sprinter really is faster than a plodder', () => { const m = mk(61); for (const k of ATTRS) m.set.teams[0].players[9].a[k] = 60; m.set.teams[0].players[9].a.pac = 97; m.set.teams[0].players[8].a.pac = 35; m.bindAll(); expect(m.top(9) - m.top(8)).toBeGreaterThan(1) })
  it('settles a level cup tie with extra time or penalties', () => { let done = 0; for (let i = 0; i < 10 && done < 1; i++) { const m = mk(700 + i, 70, 70, true).runAll(); if (m.ev.some(e => e.k === 'etbreak')) { done++; if (m.s.tm[0].score === m.s.tm[1].score) { expect(m.s.so).not.toBeNull(); expect(m.s.so!.g[0]).not.toBe(m.s.so!.g[1]) } } } expect(done).toBe(1) })
  it('runs much faster than real time', () => { const m = mk(81), t = performance.now(); for (let i = 0; i < 60 * 300; i++) m.step(); expect((300 * 1000) / (performance.now() - t)).toBeGreaterThan(60); expect(DT).toBeCloseTo(1 / 60) })
})

describe('a side that sits deep', () => {
  it('stands close to the ball and close together, instead of handing over the pitch', () => {
    const deep = { ...DEFAULT_TACTICS, line: 0 }, usual = DEFAULT_TACTICS, len = (t: typeof deep) => { const a: [number, number] = [0, 0], b: [number, number] = [0, 0]; shape(FORMATIONS['4-3-3'][2], t, -20, 0, 0, -36, a); shape(FORMATIONS['4-3-3'][9], t, -20, 0, 0, -36, b); return b[0] - a[0] }
    for (const bx of [-25, -15, -5]) expect(bx - lineTarget(deep, bx, 0)).toBeLessThan(17)
    expect(len(deep)).toBeLessThan(len(usual)); expect(len({ ...deep, counter: 1 })).toBeLessThan(len(usual)); expect(lineTarget(deep, 20, 0)).toBeLessThan(lineTarget(usual, 20, 0))
  })
})
