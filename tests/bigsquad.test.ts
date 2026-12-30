import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import { S } from '../src/state/store'
import { goFor, hour, LAST, onNow, openMen } from '../src/world/deadline'
import { finishMatch, fixXI, setupMatch, today } from '../src/world/game'
import { loanOut, movePlayer } from '../src/world/market'
import { canTrade, squad } from '../src/world/season'
import type { World } from '../src/world/types'
import { career, until, win } from '../tools/season'

// only your money decides who you sign: a club may have as many men as it can pay, and nothing in the game may trip over it
const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity/); return t }
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/Squad')), ...(await import('../src/ui/Home')), ...(await import('../src/ui/Match')), ...(await import('../src/ui/Player')), ...(await import('../src/ui/Club')), ...(await import('../src/ui/Market')) } })
/** a career with as many men as you ask for, first team, reserves and youth together */
const crowd = (club: number | 'own', n: number) => { const w = career(club), c = w.C[w.user]; c.cash = 5e8; for (const p of w.P) { if (squad(w, c.id).length >= n) break; if (p && p.club >= 0 && p.club !== c.id && !p.loan && p.age > 19 && p.id % 7 === 0) movePlayer(w, p, c.id, 1000, p.wage, 3) } fixXI(w); return w }
const other = (w: World) => w.P.find(p => p && p.club >= 0 && p.club !== w.user && !p.loan && p.id % 7 === 3)!

describe('a squad of any size', () => {
  it.each([[0, 45], ['own', 90]] as ['own' | number, number][])('can still buy and borrow with %s and %s men', (club, n) => {
    const w = crowd(club, n), c = w.C[w.user]; S.w = w; expect(squad(w, c.id).length).toBeGreaterThanOrEqual(n); until(w, x => canTrade(x), win); const p = other(w), t = show(P.Bidding, { p })
    expect(t).toContain('Send the offer'); expect(t).toContain('Loan for the season'); expect(t).not.toMatch(/squad is full|Move somebody on/)
    const a = squad(w, c.id).length; movePlayer(w, p, c.id, 1000, p.wage, 3); const q = other(w); loanOut(w, q, c.id, 10, 0); expect(squad(w, c.id).length).toBe(a + 2)
    for (const s of ['tac', 'list', 'train', 'acad']) { S.sub = { squad: s }; show(P.Squad) } S.sub = {}; show(P.Home, { play() {} }); show(P.Club); show(P.Market); show(P.Player, { id: p.id }); S.w = null
  }, 60000)
  it('goes for men on deadline day with more than forty on the books, as long as the money is there', () => {
    let got = 0; for (const s of [3, 4, 5]) { const w = career(0, s), c = w.C[0]; until(w, x => x.day === LAST[0] && onNow(x), win); c.cash = 5e8; for (const p of w.P) { if (squad(w, 0).length >= 60) break; if (p && p.club > 0 && !p.loan && p.id % 7 === 0) movePlayer(w, p, 0, 1000, p.wage, 3) }
      while (onNow(w)) { for (const m of openMen(w).filter(m => m.st !== 'med')) { const e = goFor(w, m.pid); if (e) expect(e).toMatch(/You need/); else got++ } hour(w) } } expect(got).toBeGreaterThan(3)
    const w = career(0, 3), c = w.C[0]; until(w, x => x.day === LAST[0] && onNow(x), win); let no = 0; while (onNow(w)) { c.cash = 0; for (const m of openMen(w).filter(m => m.st !== 'med')) if (total1(w, m.pid) > 0) { expect(goFor(w, m.pid)).toMatch(/You need/); no++ } hour(w) } expect(no).toBeGreaterThan(0)
  }, 60000)
  it('plays its matches, changes seasons and is saved like any other', () => {
    const w = crowd(0, 80); until(w, x => !!today(x), win); const f = today(w)!; S.w = w; show(P.Pre, { f }); const set = setupMatch(w, f), m = new Match(set), us = set.teams[f.h === w.user ? 0 : 1]; expect(us.players.length).toBeLessThanOrEqual(20); expect(new Set(us.players.map(p => p.num)).size).toBe(us.players.length)
    m.runAll(); finishMatch(w, f, m); const yr = w.yr; until(w, x => x.yr > yr, win); expect(squad(w, 0).length).toBeGreaterThan(40); expect(w.C[0].xi.filter(i => w.P[i]?.club === 0).length).toBe(11); expect(JSON.parse(JSON.stringify(w)).P.length).toBe(w.P.length); show(P.Squad); S.w = null
  }, 90000)
})
const total1 = (w: World, id: number) => { const m = w.dd!.men.find(x => x.pid === id)!; return m.fee }
