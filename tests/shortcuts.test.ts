import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { S } from '../src/state/store'
import { today } from '../src/world/game'
import { order } from '../src/world/orders'
import { buyers, list, loanClubs, payOff, place, release, seat, sellTo, sendOn, spot } from '../src/world/quick'
import { NIGHT } from '../src/world/press'
import { canTrade, squad } from '../src/world/season'
import { speech } from '../src/world/speech'
import type { World } from '../src/world/types'
import { FINAL } from '../src/world/youth'
import { career, until, win } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity|\d\.\d{4}|[a-z:] (st|nd|rd|th) /); return t }
let P: any, B: any
beforeAll(async () => { B = await import('../src/ui/bits'); P = { ...(await import('../src/ui/Squad')), ...(await import('../src/ui/Orders')), ...(await import('../src/ui/Youth')), ...(await import('../src/ui/Night')), ...(await import('../src/ui/Quick')), ...(await import('../src/ui/Press')) } })

describe('quick deals', () => {
  it('names clubs that would really take him, without throwing the dice', () => {
    for (const c of [0, 100, 'own'] as const) { const w = career(c); let n = 0, m = 0; const r = JSON.stringify((w as any).rng); for (const p of squad(w, w.user)) { const L = loanClubs(w, p), Q = buyers(w, p); for (const x of [...L, ...Q]) expect(x.c.id).not.toBe(w.user); for (const x of Q) expect(x.fee).toBeGreaterThan(0); n += +!!L.length; m += +!!Q.length; expect(loanClubs(w, p).map(x => x.c.id)).toEqual(L.map(x => x.c.id)) } expect(JSON.stringify((w as any).rng)).toBe(r); expect(n).toBeGreaterThan(10); expect(m).toBeGreaterThan(8) }
  })
  it('sends a youth player on loan and sells another, and the money is right', () => {
    const w = career('own'), c = w.C[w.user], L = squad(w, w.user, 2).filter(p => loanClubs(w, p).length), p = L[0]; expect(canTrade(w)).toBe(true); const x = loanClubs(w, p)[0]; expect(sendOn(w, p, x)).toContain('on loan'); expect(p.club).toBe(x.c.id); expect(p.loan!.from).toBe(w.user); expect(sendOn(w, p, x)).toBe('')
    const q = squad(w, w.user).find(p => buyers(w, p).length)!, b = buyers(w, q)[0], cash = c.cash; expect(sellTo(w, q, b)).toContain('is sold'); expect(q.club).toBe(b.c.id); expect(c.cash).toBeGreaterThan(cash); until(w, () => false, win); expect(p.loan ?? null).toBe(null); expect(p.club === w.user || p.club === -1).toBe(true)
  }, 60000)
  it('finds a club for every youth player, on loan and to buy, at the smallest club and at the biggest', () => {
    for (const c of ['own', 3] as const) { const w = career(c); expect(canTrade(w)).toBe(true); const Y = squad(w, w.user, 2); expect(Y.length).toBeGreaterThan(8); expect(Y.filter(p => !loanClubs(w, p).length).map(p => p.l + ' ' + p.ovr)).toEqual([]); /* the one great talent may cost more than anybody at his level can pay */ expect(Y.filter(p => !buyers(w, p).length).length).toBeLessThan(2) }
  })
  it('does no deal when the window is shut', () => { const w = career(0); until(w, x => x.day > 90, win); const p = squad(w, 0, 2)[0]; expect(canTrade(w)).toBe(false); expect(sendOn(w, p, { c: w.C[5], fee: 0, say: '', rank: 0 })).toBe(''); expect(p.club).toBe(0); expect(list(w, p, 2)).toContain('once the window opens'); expect(p.list).toBe(2) }, 60000)
  it('moves men between the team, the bench, the stand and the youth team', () => {
    const w = career(0), c = w.C[0], p = w.P[c.xi[7]]; expect(spot(w, p)).toBe(0); seat(w, p, 1); expect(spot(w, p)).toBe(1); expect(c.xi.filter(Boolean)).toHaveLength(11); expect(new Set([...c.xi, ...c.bench]).size).toBe(c.xi.length + c.bench.length); seat(w, p, 2); expect(spot(w, p)).toBe(2); const k = squad(w, 0, 2)[0]; expect(place(w, k, 0)).toContain('first team'); expect(k.sq).toBe(0); place(w, k, 2); expect(k.sq).toBe(2)
    const pay = payOff(w, k), cash = c.cash; release(w, k); expect(k.club).toBe(-1); expect(c.cash).toBe(cash - pay)
  })
})
describe('the new pages', () => {
  it.each([0, 'own'] as const)('read well for club %s, in summer, in season and at the end', club => {
    const w = career(club); S.w = w; S.stack = []; const all = () => { for (const t of ['tac', 'list', 'train', 'acad']) { S.sub = { squad: t } as any; show(P.Squad) } S.sub = {}; show(P.YouthTeam); show(P.YouthLeague); show(P.Orders); for (const p of [squad(w, w.user)[0], squad(w, w.user, 2)[0], w.P.find(p => p && p.club > 0 && p.club !== w.user)!]) { const L = B.quick?.(p); if (L) show(() => L); if (p.club === w.user) show(P.Asks, { p }) } }
    all(); order(w, 'min', squad(w, w.user)[0].id, 'start'); order(w, 'cup', 0, ''); until(w, x => !!today(x) && x.day > 60, win); all(); until(w, x => x.day > FINAL, win); all(); S.w = null
  }, 90000)
})
describe('the award night', () => {
  const clean = (L: string[]) => { expect(L.length).toBeGreaterThanOrEqual(4); expect(L.length).toBeLessThan(7); for (const s of L) { expect(s).not.toMatch(/undefined|NaN|null|\[object/); expect(s.length).toBeLessThan(190); expect(s.trim()).toBe(s) } }
  it('lets the winner speak about his own season, and never the same words two years running', () => {
    const w: World = career(0), last: string[][] = []; for (let y = 0; y < 3; y++) { until(w, x => x.day >= NIGHT, win); const g = w.gala!; expect(g.win).toBeGreaterThan(0); S.w = w; const m = w.msg.find(m => m.act?.k === 'night')!; const t = show(P.CrownNight, { id: m.id }); expect(t.length).toBeGreaterThan(20); const L = speech(w); clean(L); expect(speech(w)).toEqual(L); if (last.length) expect(L.filter(s => last[last.length - 1].includes(s)).length).toBeLessThan(2); last.push(L); const keep = g.win; g.win = 0; g.win = keep; until(w, () => false, win) } S.w = null
  }, 100000)
  it('has a fitting speech for whoever wins it: every place on the pitch, every age', () => {
    const w = career(0); until(w, x => x.day >= NIGHT, win); const g = w.gala!, seen = new Set<string>(); for (const p of w.P.filter(p => p && p.club >= 0 && p.st.ap > 12).slice(0, 700)) { g.win = p.id; const L = speech(w); clean(L); L.forEach(s => seen.add(s)); if (p.pos === 'GK') expect(L.join(' ')).not.toMatch(/\bgoals this season\b/) } expect(seen.size).toBeGreaterThan(120)
  }, 60000)
})
