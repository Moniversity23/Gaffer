import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { mkTeam } from '../tools/fixture'
import { career, until } from '../tools/season'
import { Match } from '../src/engine/match'
import { waysOff, waysOn } from '../src/engine/shapes'
import { ABOUT, BASES, baseOf, FORMATIONS, GROUPS, keyOf, layout, letterOf, LETTERS, settle } from '../src/engine/tactics'
import { DEFAULT_TACTICS, type Tactics } from '../src/engine/types'
import { Session } from '../src/match/session'
import { migrate } from '../src/state/db'
import { S } from '../src/state/store'
import { order, orders, outlook, place, plain, planOf, PLANS, ranks, stand, told } from '../src/world/board'
import { fixXI, setupMatch, today } from '../src/world/game'
import { squad } from '../src/world/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const T0: Tactics = DEFAULT_TACTICS, OLD = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2', '4-1-4-1', '3-4-3', '4-3-1-2', '4-5-1', '5-4-1']
const mk = (t: Partial<Tactics> = {}, seed = 5) => new Match({ seed, teams: [mkTeam(74, 1, t), mkTeam(74, 2)], wet: 0, extraTime: false, neutral: true })
const men = (m: Match) => m.s.p.filter(p => p.team === 0).sort((a, b) => a.slot - b.slot)

describe('the book of shapes', () => {
  it('has twenty shapes with four versions each, and every one is a real team', () => {
    expect(BASES.length).toBe(20); expect(Object.keys(FORMATIONS).length).toBe(80); for (const f of OLD) expect(BASES).toContain(f)
    for (const [f, L] of Object.entries(FORMATIONS)) {
      expect(L.length, f).toBe(11); expect(L[0].pos, f).toBe('GK'); expect(L.slice(1).some(s => s.pos === 'GK'), f).toBe(false); expect(['ST', 'LW', 'RW', 'AM'], f).toContain(L[10].pos); expect(ABOUT[f].length, f).toBeGreaterThan(20)
      const back = L.filter(s => s.pos === 'CB').length; expect(back, f).toBeGreaterThanOrEqual(2); expect(back, f).toBeLessThanOrEqual(3)
      for (const b of [true, false]) { const at = stand({ ...T0, formation: f }, b).at; for (const [x, z] of at) { expect(Math.abs(x), f).toBeLessThanOrEqual(47); expect(Math.abs(z), f).toBeLessThanOrEqual(32.5) } for (let i = 1; i < 11; i++) for (let k = i + 1; k < 11; k++) expect(Math.hypot(at[i][0] - at[k][0], at[i][1] - at[k][1]), `${f} ${b} ${i} ${k}`).toBeGreaterThan(2.5) }
    }
    expect([...GROUPS.flatMap(g => g[1])].sort()).toEqual([...BASES].sort())
  })
  it('gives no two versions of a shape the same drawing', () => { for (const b of BASES) { const D = LETTERS.map(l => JSON.stringify([stand({ ...T0, formation: keyOf(b, l) }, true).at, stand({ ...T0, formation: keyOf(b, l) }, false).at])); expect(new Set(D).size, b).toBe(4) } })
  it('reads names both ways, and knows what to do with a name it has never seen', () => { for (const b of BASES) for (const l of LETTERS) { const k = keyOf(b, l); expect(baseOf(k)).toBe(b); expect(letterOf(k)).toBe(l) } expect(keyOf('4-3-3', 'A')).toBe('4-3-3'); expect(layout({ formation: '4-3-3 Z' })).toBe(FORMATIONS['4-3-3']); expect(layout({ formation: 'nonsense' }).length).toBe(11) })
  it('keeps every man on a place he can play when only the version changes', () => { for (const b of BASES) for (const l of LETTERS) { const A = FORMATIONS[b], B = FORMATIONS[keyOf(b, l)], at = settle(A, B, (i, p) => (A[i].pos === p ? 1 : 0.8)); expect([...at].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect(at[0]).toBe(0) } })
})

describe('orders for one man', () => {
  it('move him on the drawing and in the match, and leave the old tactics as they were', () => {
    const t: Tactics = { ...T0, formation: '4-3-3' }, keep = JSON.stringify(t), up = waysOn(FORMATIONS['4-3-3'][1]).find(o => o.k === 'up')!, u: Tactics = { ...t, ...order(t, 1, [up.v[0], up.v[1], 0, 0, up.v[2]]) }
    expect(JSON.stringify(t)).toBe(keep); expect(orders(t)).toBe(0); expect(orders(u)).toBe(1); expect(stand(u, true).at[1][0]).toBeGreaterThan(stand(t, true).at[1][0] + 3); expect(stand(u, false).at[1]).toEqual(stand(t, false).at[1]); expect({ ...u, ...plain(u) }.moves).toBeUndefined()
    const far = (t: Tactics) => { const m = mk(t, 9); let s = 0, n = 0; for (let i = 0; i < 60 * 420; i++) { m.step(); if (m.s.phase === 'play' && m.s.p[m.s.owner]?.team === 0 && i % 30 === 0) { const p = men(m)[1]; s += p.x * m.s.tm[0].dir; n++ } } return s / n }; expect(far(u)).toBeGreaterThan(far(t) + 1.5)
  })
  it('take him to the very spot you drag him to', () => {
    let worst = 0; for (const f of ['4-3-3', '3-5-2 B', '5-4-1 D', '4-2-4 C']) for (const ball of [true, false]) for (let i = 1; i < 11; i++) { const t = { ...T0, formation: f }, [x, z] = stand(t, ball).at[i], X = Math.min(45, x + (i % 2 || layout(t)[i].pos === 'CB' ? 4 : -4)), Z = z * 0.8, u = { ...t, ...order(t, i, place(t, i, ball, X, Z)) }, q = stand(u, ball).at[i]; worst = Math.max(worst, Math.hypot(q[0] - X, q[1] - Z)); const other = stand(u, !ball).at[i], o0 = stand(t, !ball).at[i]; expect(Math.hypot(other[0] - o0[0], other[1] - o0[1])).toBeLessThan(0.05) }
    expect(worst).toBeLessThan(1.8) // a man close to his place snaps back to it
  })
  it('belong to the version they were given in, never touch the goalkeeper, and can all be taken back', () => { const t = { ...T0, formation: '4-4-2' }, u = { ...t, ...order(t, 3, [0.1, 0, 0, 0, 1]) }; expect(orders({ ...u, formation: '4-4-2 B' })).toBe(0); expect(told(u, 3)).toEqual([0.1, 0, 0, 0, 1]); expect(order(t, 0, [0.1, 0, 0, 0, 1]).moves).toBeUndefined(); expect(order(u, 3, null).moves).toBeUndefined() })
  it('have words for every place in every shape', () => { for (const L of Object.values(FORMATIONS)) for (const s of L.slice(1)) for (const o of [...waysOn(s), ...waysOff(s)]) { expect(o.n.length).toBeGreaterThan(3); expect(o.t.endsWith('.')).toBe(true); expect(o.v.every(Number.isFinite)).toBe(true) } })
})

describe('two men trade places during a match', () => {
  it('at once, by a tap on both, and the goalkeeper stays in goal', () => {
    const m = mk(); for (let i = 0; i < 60 * 60; i++) m.step(); const L = men(m), a = L[1], b = L[10], x = [a.x, a.z]; expect(m.swap(a.i, b.i)).toBe(true); expect([a.slot, b.slot]).toEqual([10, 1]); expect([a.x, a.z]).toEqual(x); expect(m.swap(L[0].i, a.i)).toBe(false); expect(m.swap(a.i, a.i)).toBe(false); expect(m.swap(a.i, m.s.p.find(p => p.team === 1 && p.slot === 4)!.i)).toBe(false)
    let s = 0, n = 0; for (let i = 0; i < 60 * 240; i++) { m.step(); if (m.s.phase === 'play' && i % 30 === 0) { s += (a.x - b.x) * m.s.tm[0].dir; n++ } } expect(s / n).toBeGreaterThan(8)
  })
  it('through the page, also into the hole a sent-off man left, and the match goes on to the end', () => {
    const w = career(3), f = today(until(w, x => !!today(x)))!; fixXI(w); const s = new Session(setupMatch(w, f), null, { who: () => null, club: ['', ''], clubName: ['Home', 'Away'], home: 0 } as any, i => `P${i}`), t = (f.h === w.user ? 0 : 1) as 0 | 1, at = (k: number) => s.m.s.p.find(p => p.team === t && p.slot === k)!
    const [p, q] = [at(2), at(9)]; expect(s.swap(t, 2, 9)).toBe(true); expect([p.slot, q.slot]).toEqual([9, 2]); expect(s.swap(t, 0, 5)).toBe(false); const off = at(4), other = at(8); off.on = 0; expect(s.swap(t, 4, 8)).toBe(true); expect(other.slot).toBe(4); expect(off.slot).toBe(8); s.m.finish(); expect(s.m.s.phase).toBe('end')
  })
  it('and a new shape in the middle of a match keeps eleven different places', () => { const m = mk({ formation: '4-3-3' }); for (let i = 0; i < 60 * 30; i++) m.step(); for (const f of ['3-5-2 B', '4-4-2 D', '4-2-4', '5-4-1 C', '4-3-3']) { m.setTactics(0, { formation: f }); expect(men(m).map(p => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect(m.info(men(m)[0]).pos).toBe('GK'); for (let i = 0; i < 60 * 20; i++) m.step() } })
})

describe('what the coach says', () => {
  it('is always in whole sentences, for every shape and every plan', () => {
    const w = career(0), L = squad(w, w.user).filter(p => p.sq !== 2), R = ranks(L); expect(R.length).toBe(20); expect(R[0].v).toBeGreaterThanOrEqual(R[19].v)
    for (const f in FORMATIONS) for (const p of PLANS) { const o = outlook({ ...T0, ...p.x, formation: f }, w.C[w.user].xi.map(i => w.P[i])); expect(o.good.length, f).toBeGreaterThan(0); expect(o.good.length + o.risk.length).toBeLessThanOrEqual(6); for (const x of [...o.good, ...o.risk]) { expect(x).toMatch(/^[A-Z].*\.$/); expect(x).not.toMatch(/undefined|NaN|No men/) } expect(planOf({ ...T0, ...p.x })?.k).toBe(p.k) }
    expect(outlook({ ...T0, formation: '5-4-1' }, w.C[w.user].xi.map((i, k) => (k === 5 ? undefined : w.P[i]))).good).toBeTruthy()
  })
})

describe('a career from before', () => {
  it('opens with its old shape and carries on, while the other coaches learn the versions once', () => {
    const w = career(5); delete w.shapes; for (const c of w.C) c.tac = { ...c.tac, formation: OLD[c.id % 10] }; const mine = w.C[w.user].tac.formation, xi = [...w.C[w.user].xi], o = migrate(JSON.parse(JSON.stringify(w)))
    expect(o.C[o.user].tac.formation).toBe(mine); expect(o.C[o.user].xi).toEqual(xi); const L = o.C.filter(c => c.id !== o.user).map(c => letterOf(c.tac.formation)); for (const l of LETTERS) expect(L.filter(x => x === l).length, l).toBeGreaterThan(8); expect(o.C.every(c => FORMATIONS[c.tac.formation])).toBe(true)
    const now = JSON.stringify(o.C.map(c => c.tac)); migrate(o); expect(JSON.stringify(o.C.map(c => c.tac))).toBe(now); until(o, x => x.day > 40); expect(o.day).toBeGreaterThan(40)
  }, 60000)
})

describe('the tactics page', () => {
  const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)); expect(t).not.toMatch(/NaN|Infinity/); const x = t.replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(x).not.toMatch(/undefined|\[object|null|\d\.\d{4}/); return x }
  let Q: any, X: any; beforeAll(async () => { Q = await import('../src/ui/Squad'); X = await import('../src/ui/Tactics') })
  it('reads well at every step, in every version, with orders and without', () => {
    const w = career(0); S.w = w; S.stack = []; const c = w.C[w.user]
    for (const f of [...BASES.map((b, i) => keyOf(b, LETTERS[i % 4])), '4-3-3']) for (const [desk, words] of [['team', ['Formation', 'Best XI', 'What this set-up does']], ['move', ['With the ball', 'Without the ball']], ['style', ['Game plans', 'Mentality', 'Penalties']]] as const) {
      c.tac = { ...c.tac, formation: f, moves: undefined }; if (desk === 'move') c.tac = { ...c.tac, ...order(c.tac, 6, [0.2, 0.1, -0.1, 0, 1]) }; S.sub = { squad: 'tac', desk } as any; const t = show(Q.Squad); for (const x of words) expect(t, `${f} ${desk}`).toContain(x)
    }
    S.sub = {}; S.w = null
  })
  it('draws a man in every place of the drawing', () => { for (const f in FORMATIONS) expect((renderToString(h(X.Dots, { f })).match(/<circle\b/g) ?? []).length, f).toBe(10) })
})
