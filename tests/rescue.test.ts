import 'fake-indexeddb/auto'
import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import { minute, Session } from '../src/match/session'
import * as db from '../src/state/db'
import { flush, leave, S } from '../src/state/store'
import { achieve } from '../src/world/game'
import { broken } from '../src/world/heal'
import { canTry, dayNo, kindOf, open, peek, runNow, scene, settle, shareText, STAR_XP, starsFor, take, TRIES, untilNext } from '../src/world/rescue'
import { squad } from '../src/world/season'
import { career } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity|\d\.\d{4}/); return t }
const D = 20817

describe('the rescue of the day', () => {
  it('is the same match for everybody on the same day, and another one the next day', () => {
    const a = scene(D, { name: 'A', seed: 1, grp: 'nga', nat: 'NGA' }), b = scene(D, { name: 'Somebody Else', seed: 99, grp: 'eng', nat: 'ENG' }), x = open(a), y = open(b), c = scene(D + 1)
    expect([a.f.h, a.f.a, a.me, a.kind.k]).toEqual([b.f.h, b.f.a, b.me, b.kind.k]); expect(JSON.stringify(x)).toBe(JSON.stringify(y)); expect([a.f.h, a.f.a]).not.toEqual([c.f.h, c.f.a]); expect(JSON.stringify(open(a))).toBe(JSON.stringify(x)); expect(JSON.stringify(open(a, 2).st)).not.toBe(JSON.stringify(x.st))
    const p = new Match(x.set, structuredClone(x.st)).runAll(), q = new Match(y.set, structuredClone(y.st)).runAll(); expect(p.s.tm.map(t => t.score)).toEqual(q.s.tm.map(t => t.score))
  })
  it('brings all ten stories in ten days, and never the same one twice running', () => { for (let b = 2080; b < 2090; b++) expect(new Set(Array.from({ length: 10 }, (_, i) => kindOf(b * 10 + i).k)).size).toBe(10); for (let n = 20000; n < 21000; n++) expect(kindOf(n).k).not.toBe(kindOf(n + 1).k) })
  it('a new one comes at midnight where you are', () => { const t = new Date(2027, 0, 5, 23, 59, 30); expect(dayNo(new Date(2027, 0, 6, 0, 0, 5))).toBe(dayNo(t) + 1); expect(dayNo(new Date(2027, 0, 5, 0, 0, 5))).toBe(dayNo(t)); expect(untilNext(t)).toBe('1 min'); expect(untilNext(new Date(2027, 0, 5, 18, 30))).toBe('5 h 30 min') })
  it.each(Array.from({ length: 10 }, (_, i) => [kindOf(20820 + i).t, 20820 + i] as const))('%s starts as told and plays to the end', (_, n) => {
    const x = scene(n), { set, st, ev } = open(x), k = x.kind, me = x.me, T = st.tm; expect(st.phase).toBe('break'); expect(st.half).toBe(1); expect([T[me].score, T[1 - me].score]).toEqual(k.sc); expect(broken(st)).toEqual([])
    const goals = ev.filter(e => e.k === 'goal'); expect(goals.length).toBe(k.sc[0] + k.sc[1]); for (const t of [0, 1]) expect(goals.filter(e => e.team === t).length).toBe(T[t].score); for (const e of goals) { expect(e.t).toBeLessThan(k.min * 60); expect(e.p < 11 ? 0 : 1).toBe(e.team); expect(e.p % 11).not.toBe(0); expect(e.p2).not.toBe(e.p) } expect(ev.every((e, i) => !i || e.t >= ev[i - 1].t)).toBe(true)
    for (const e of goals) expect(Number(minute(e.t, e.h!))).toBeLessThanOrEqual(k.min); const ht = ev.findIndex(e => e.k === 'ht'); expect(ev.every((e, i) => (e.h === 2) === i > ht)).toBe(true) // the scorers read 58', never 45+13'
    expect(st.p.filter(p => p.team === me && p.on).length).toBe(k.red ? 10 : 11); expect(st.p.filter(p => p.team !== me && p.on).length).toBe(11)
    const s = new Session(set, null, { who: () => null, club: ['', ''], clubName: ['A', 'B'], home: 0 }, i => `man ${i}`, { st: structuredClone(st), ev: ev.slice() }); let paused = 0; s.onBreak = () => { paused++ }; s.begin('text'); expect(paused).toBe(1); expect(s.phase).toBe('break'); expect(s.feed.filter(l => l.t.startsWith('GOAL!')).length).toBe(goals.length); s.resume(); expect(s.phase).not.toBe('break'); expect(Math.floor(s.m.time() / 60)).toBe(k.min);
    const m = s.m; m.runAll(); expect(m.s.phase).toBe('end'); expect(m.time()).toBeGreaterThan(5390); const w = starsFor(k, me, m); expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(3); const d = m.s.tm[me].score - m.s.tm[1 - me].score; if (k.ko) expect(d !== 0 || (!!m.s.so && m.s.so.g[0] !== m.s.so.g[1])).toBe(true); if (!k.ko) expect(w > 0).toBe(k.need[0] === 'draw' ? d >= 0 : d > 0); s.close()
  })
  it('writes the minute you take over beside your changes and your orders, never one of the first half', () => {
    const x = scene(20820 + Array.from({ length: 10 }, (_, i) => kindOf(20820 + i).k).indexOf('hold')), { set, st, ev } = open(x), at = String(x.kind.min + 1), me = x.me, s = new Session(set, null, { who: () => null, club: ['', ''], clubName: ['A', 'B'], home: 0 }, i => `man ${i}`, { st: structuredClone(st), ev: ev.slice() }); s.begin('text')
    s.note('Sit deeper and counter', me); expect(s.feed[s.feed.length - 1].min).toBe(at); const out = me * 11 + 9; expect(s.sub(me, out, set.teams[me].players.length - 1)).toBeFalsy(); s.resume(); for (let i = 0; i < 30; i++) s.frame(1 / 30)
    const l = s.feed.filter(l => / replaces /.test(l.t) && l.team === me); expect(l.length).toBe(1); expect(l[0].min).toBe(at); expect(s.m.s.p[out].st.on).toBe(x.kind.min); s.note('Attacking', me); expect(Number(s.feed[s.feed.length - 1].min)).toBeGreaterThanOrEqual(Number(at)); s.close()
  })
  it('gives stars for what was asked, each one only on top of the one before', () => {
    const K = (k: string) => { for (let n = 20820; n < 20830; n++) if (kindOf(n).k === k) return kindOf(n); throw new Error(k) }, m = (a: number, b: number, half = 2, so: any = null) => ({ s: { half, so, tm: [{ score: a }, { score: b }] } }) as any
    expect([m(0, 1), m(1, 1), m(2, 1), m(3, 1)].map(x => starsFor(K('late'), 0, x))).toEqual([0, 1, 2, 3]); expect([m(1, 0), m(1, 1), m(1, 2), m(1, 3)].map(x => starsFor(K('late'), 1, x))).toEqual([0, 1, 2, 3])
    expect([m(1, 1), m(2, 1), m(1, 0), m(2, 0), m(3, 1)].map(x => starsFor(K('hold'), 0, x))).toEqual([0, 1, 2, 3, 1])
    expect([m(1, 1, 5, { g: [3, 4] }), m(1, 1, 5, { g: [5, 4] }), m(2, 1, 4), m(2, 1), m(3, 1)].map(x => starsFor(K('cup'), 0, x))).toEqual([0, 1, 1, 2, 3])
  })
  it('is winnable: over many days a team left alone gets one star often and three seldom', () => { let a = 0, c = 0; for (let n = 22020; n < 22032; n++) { const x = scene(n), o = open(x), s = starsFor(x.kind, x.me, new Match(o.set, o.st).runAll()); if (s) a++; if (s > 2) c++ } expect(a).toBeGreaterThan(3); expect(a).toBeLessThan(12); expect(c).toBeLessThan(6) }, 300000)
})
describe('your rescue book', () => {
  it('has three tries a day, pays only for better stars, and starts fresh the next day', () => {
    const w = career(0), xp = w.me.xp; expect([take(w, D), take(w, D), take(w, D), take(w, D)]).toEqual([1, 2, 3, 0]); expect(peek(w, D).tries).toBe(TRIES); expect(peek(w, D + 1).tries).toBe(0); expect(take(w, D + 1)).toBe(1)
    let p = settle(w, D + 1, 1, '1-1'); expect(p.xp).toBe(STAR_XP[1]); p = settle(w, D + 1, 0); expect(p.xp).toBe(0); p = settle(w, D + 1, 3); expect(p.xp).toBe(STAR_XP[3] - STAR_XP[1]); expect(w.me.xp).toBe(xp + STAR_XP[3]); expect(peek(w, D + 1).all).toBe(3); expect(peek(w, D + 1).log).toEqual([{ n: D + 1, s: 3 }]); expect(canTry(peek(w, D + 1))).toBe(false); expect(take(w, D + 1)).toBe(0); expect(achieve(w)).toContain('res3')
  })
  it('counts days in a row, and brings a talent to the academy on the seventh', () => {
    const w = career(0); for (let i = 0; i < 6; i++) { take(w, D + i); const p = settle(w, D + i, i % 3); settle(w, D + i, 1); expect(p.run).toBe(i + 1); expect(p.gift).toBe(null) } const n = squad(w, w.user, 2).length, p = settle(w, D + 6, 0); expect(p.run).toBe(7); expect(p.gift).toBeTruthy(); expect(squad(w, w.user, 2).length).toBe(n + 1); expect(w.P[p.gift!.id].club).toBe(w.user); expect(w.msg[0].title).toContain(p.gift!.name); expect(achieve(w)).toContain('res7'); expect(broken(w)).toEqual([])
    expect(runNow(w, D + 7)).toBe(7); expect(runNow(w, D + 8)).toBe(0); expect(settle(w, D + 8, 2).run).toBe(1); expect(peek(w, D + 8).top).toBe(7)
  })
  it('puts up with a career that has never seen it, or a broken book', () => { const w = career(0); expect(peek(w, D).run).toBe(0); expect(w.res).toBe(undefined); w.res = { n: NaN, tries: NaN } as any; expect(peek(w, D)).toMatchObject({ tries: 0, best: 0, run: 0, all: 0, log: [] }); expect(take(w, D)).toBe(1) })
  it('has a line for a friend, with nothing in it about you', () => { const w = career(0); expect(shareText(settle(w, D, 2, '2-1'), kindOf(D))).toMatch(/^The Gaffer, rescue of the day: .+\. ★★☆ 2-1\. Can you do better\?$/) })
})
describe('your own career', () => {
  it('waits at home during a rescue, and is what the game saves', async () => {
    const w = career(0); S.w = w; const was = JSON.stringify(w), x = scene(D, w.me, w.prefs), o = open(x); expect(JSON.stringify(w)).toBe(was); S.guest = { x, home: w }; S.w = x.w; S.match = { f: x.f, live: null, mode: 'text' }
    await flush(); let l = (await db.get<any>('saves', 'auto'))!; expect((l.w ?? l).me.name).toBe(w.me.name); expect((l.w ?? l).seed).toBe(w.seed); expect(x.w.seed).not.toBe(w.seed); new Match(o.set, o.st).runAll(); expect(JSON.stringify(w)).toBe(was)
    leave(); expect(S.w).toBe(w); expect(S.guest).toBe(null); expect(S.match).toBe(null); S.w = null
  })
  it('shows the rescue on the home page, its own page, and how it ended', async () => {
    const R = await import('../src/ui/Rescue'), H = await import('../src/ui/Home'), w = career(0), n = dayNo(), k = kindOf(n); S.w = w; S.stack = []; S.paid = null
    let t = show(H.Home, { play() {} }); expect(t).toContain('Rescue of the day'); expect(t).toContain(k.t); const x = R.sceneOf(n); t = show(R.RescuePage); expect(t).toContain(k.t); expect(t).toContain('3 of 3 tries left'); expect(t).toContain(x.w.C[x.f.h].name); expect(t).toContain(`${k.min} minutes gone`)
    take(w, n); x.f.hs = 2; x.f.as = 1; S.paid = { ...settle(w, n, 2, '2-1'), x, feed: [] }; t = show(R.RescuePage); expect(t).toContain('2 - 1'); expect(t).toContain('XP for you'); expect(t).toContain('2 of 3 tries left'); expect(t).toContain('1 day in a row'); S.paid = null; settle(w, n, 3); expect(show(R.RescueCard)).toContain('The next one comes in'); S.w = null
  })
})
