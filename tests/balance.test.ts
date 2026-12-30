import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import type { PStats, Tactics } from '../src/engine/types'
import { S } from '../src/state/store'
import { interest } from '../src/world/market'
import { growth } from '../src/world/own'
import { dayNo } from '../src/world/rescue'
import { mkTeam } from '../tools/fixture'
import { career } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const text = (C: FC<any>, p: any = {}) => renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const play = (seed: number, a: Partial<Tactics> = {}, b: Partial<Tactics> = {}) => new Match({ seed, teams: [mkTeam(74, seed, a), mkTeam(74, seed + 50, b)], wet: 0, extraTime: false, neutral: true }).runAll()

describe('the balance of a match', () => {
  it('players mind the touchline: throw-ins and own goals stay as rare as in real football', () => {
    let t = 0, o = 0, g = 0; const n = 6; for (let i = 0; i < n; i++) for (const e of play(700 + i).ev) { if (e.k === 'throw') t++; if (e.k === 'goal') { g++; if (e.v) o++ } }
    expect(t / n).toBeGreaterThan(22); expect(t / n).toBeLessThan(46); expect(o).toBeLessThanOrEqual(2); expect(g).toBeGreaterThan(4)
  }, 60000)
  it('a fast game and a hard press cost legs, a slow one spares them', () => {
    let fast = 0, slow = 0; for (let i = 0; i < 3; i++) { const m = play(720 + i, { tempo: 2, press: 2 }, { tempo: 0, press: 0 }), e = (t: number) => { const L = m.s.p.filter(p => p.team === t && p.slot > 0 && p.on && p.st.on === 0); return L.reduce((s, p) => s + p.en, 0) / L.length }; fast += e(0); slow += e(1) }
    expect(slow / 3 - fast / 3).toBeGreaterThan(0.05)
  }, 60000)
  it('says what a mark is made of, and the parts add up to it', () => {
    const m = play(731); for (const p of m.s.p) { const st = p.st as PStats, pos = p.slot ? 'CB' : 'GK', L = Match.marks(st, pos, 1), r = Match.rating(st, pos, 1, 90); expect(Math.abs(Math.max(3, Math.min(10, 6.35 + L.reduce((s, x) => s + x[2], 0))) - r)).toBeLessThan(1e-9) }
  }, 60000)
  it('a goalkeeper never has more saves than the other side had shots on target', () => {
    for (let i = 0; i < 6; i++) { const m = play(750 + i); for (const t of [0, 1]) expect(m.s.tm[t].st.sav).toBeLessThanOrEqual(m.s.tm[1 - t].st.sot) }
  }, 60000)
})
describe('a small club can grow', () => {
  it('the league helps a club you made yourself while it is small, and nobody else', () => {
    const w = career('own', 12), c = w.C[w.user]; expect(growth(c)).toBeGreaterThan(1e5); expect(growth({ ...c, cash: 2e6 })).toBe(0); expect(growth({ ...c, tier: 1 })).toBe(0); expect(growth({ ...c, own: undefined })).toBe(0)
    const p = w.P.find(p => p && p.club >= 0 && p.club !== c.id && Math.round(p.ovr) === 61 && p.age > 22 && p.age < 28)!, was = interest(w, p, c).v; c.str = 62; expect(interest(w, p, c).v).toBeGreaterThan(was)
  })
})
describe('the pages say it plainly', () => {
  let P: any; beforeAll(async () => { P = { ...(await import('../src/ui/Market')), ...(await import('../src/ui/Rescue')), ...(await import('../src/ui/Match')) } })
  it('the transfer list opens with players the club can pay for', () => { const w = career('own', 13); S.w = w; S.sub = {}; const t = text(P.Market); expect(t).toContain('I can pay for'); const L = [...t.matchAll(/· (.+?) (?:GK|CB|LB|RB|DM|CM|AM|LM|RM|LW|RW|ST) [\d-]+ €([\d.]+)([KMB]?)/g)].map(x => [x[1], +x[2] * ({ K: 1e3, M: 1e6, B: 1e9 }[x[3]] ?? 1)] as const); expect(L.length).toBeGreaterThan(20); for (const [club, v] of L) expect(v).toBeLessThanOrEqual(club === 'Free agent' ? 5e6 : 95e3) })
  it('the rescue of the day says which team is yours', () => { S.w = career(0, 14); S.paid = null; const x = P.sceneOf(dayNo()), t = text(P.RescuePage); expect(t).toContain('Your team'); expect(t).toMatch(/You take over\s+/); expect(t).toContain(x.w.C[x.w.user].name) })
  it('gives a reason with every mark', () => { const m = play(741); for (const p of m.s.p) expect(P.why(p.st, p.slot ? 'CM' : 'GK', 1)).toMatch(/\w/) }, 60000)
})
