import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { mkTeam } from '../tools/fixture'
import { Match } from '../src/engine/match'
import * as db from '../src/state/db'
import { advance, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import { broken, mend, sick } from '../src/world/heal'
import { counsel, follow } from '../src/world/help'
import { order } from '../src/world/orders'
import { odds } from '../src/world/progress'
import { squad } from '../src/world/season'
import type { World } from '../src/world/types'

const MINE = { name: 'Promzy', code: 'PRO', ground: 'Promzy Oval', a: '#0a7a3b', b: '#ffffff', c: '#f2b705', pat: 1, a2: '#ffffff', b2: '#14213d', crest: [3, 2] as [number, number] }
const own = (seed: number, shape = '4-2-3-1 D') => newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 7, club: 0, diff: 3, style: 'counter', seed, shape, own: MINE })
const until = (w: World) => { for (let i = 0; i < 40 && !today(w); i++) advance(w); return today(w)! }
const loadTip = (w: World) => counsel(w).find(t => t.act?.k === 'load')

describe('the fault that broke a career', () => {
  it('the advice to train lighter goes away once you have taken it, and can never push training below light', () => {
    const w = own(31), id = w.user; until(w); for (const p of squad(w, id)) p.cond = 55
    const t = loadTip(w)!; expect(t).toBeTruthy(); follow(w, t); expect(w.training.load).toBe(0); expect(loadTip(w)).toBeUndefined()
    for (let i = 0; i < 4; i++) follow(w, t); expect(w.training.load).toBe(0)
  })
  it('a night after a broken training load leaves everybody with real energy', () => {
    for (const bad of [-1, -2, 3, NaN, undefined, null, Infinity]) { const w = own(32), id = w.user; for (const p of squad(w, id)) p.cond = 60; (w.training as any).load = bad; advance(w); expect(broken(w), String(bad)).toEqual([]); expect(squad(w, id).every(p => p.cond > 60 && p.cond <= 100)).toBe(true); expect([0, 1, 2]).toContain(w.training.load) }
  })
})

/** a career in the state the photos showed: training below zero and the whole squad without energy */
const hurt = (seed = 33) => { const w = own(seed), id = w.user; until(w); w.training.load = -1; for (const p of squad(w, id)) p.cond = NaN; return w }

describe('a damaged career', () => {
  it('opens healed from the device, with its results, money and men as they were, and says so once', async () => {
    const w = hurt(), id = w.user, cash = w.C[id].cash, xi = [...w.C[id].xi], names = squad(w, id).map(p => p.l), f = today(w)!; const st = { x: NaN } as any
    // written the way the old version wrote it, past today's guard
    await db.put('saves', 'auto', { w, live: null }); await db.put('saves', 'auto-prev', { w, live: null }); await db.saveLive({ fx: f.id, set: st, st, ev: [], mode: 'full', at: 1 })
    const r = (await db.load('auto'))!.w; expect(broken(r)).toEqual([]); expect(r.training.load).toBe(0); expect(r.C[id].cash).toBe(cash); expect(r.C[id].xi).toEqual(xi); expect(squad(r, id).map(p => p.l)).toEqual(names); expect(squad(r, id).every(p => p.cond > 80)).toBe(true)
    const L = r.msg.filter(m => m.title === 'Your team is back'); expect(L.length).toBe(1); expect(L[0].body).toContain(`${names.length} of your players`)
    expect(odds(r, today(r)!).every(x => x >= 0 && x <= 100)).toBe(true); fixXI(r); const m = new Match(setupMatch(r, today(r)!)); m.runAll(); expect(m.faults).toBe(0); finishMatch(r, today(r)!, m); expect(broken(r)).toEqual([])
    await db.save('auto', r, null); expect((await db.load('auto'))!.w.msg.filter(m => m.title === 'Your team is back').length).toBe(1)
  })
  it('comes back from an exported file too, where a broken number is written as nothing at all', async () => {
    const w = hurt(34), r = await db.importJson(new Blob([JSON.stringify({ gaffer: 1, w })])); expect(broken(r)).toEqual([]); expect(squad(r, r.user).every(p => p.cond > 80)).toBe(true); expect(odds(r, today(r)!).every(x => x >= 0)).toBe(true)
  })
  it('is repaired wherever the damage is', () => {
    const w = own(35), id = w.user, c = w.C[id]; for (let i = 0; i < 60; i++) { const f = today(w); if (f) { fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); m.s.tm[0].score = 2; m.s.tm[1].score = 1; finishMatch(w, f, m) } advance(w) }
    const lg = w.comps.find(x => x.k === 'league' && x.teams.includes(id))!, was = JSON.stringify(lg.table), S = squad(w, id), done = w.fx.find(f => f.done && f.c === w.comps.find(x => x.k === 'cup')!.id) ?? w.fx.find(f => f.done)!
    S.forEach((p, i) => { p.cond = p.sharp = p.mor = NaN; if (i % 2) { p.a[3] = p.a[17] = NaN; p.ovr = NaN; p.val = NaN; p.wage = NaN } p.form.push(NaN); p.st.rt = NaN }); lg.table[3].pts = NaN; lg.table[5].gf = Infinity; done.hs = NaN
    c.cash = c.str = c.fans = c.board = NaN; c.fin.season['Wages'] = NaN; c.fin.wk.push([NaN, 1]); c.tac.press = NaN; c.biz!.pull = NaN; w.me.rep = NaN; w.C[9].cash = NaN; w.know[5] = NaN; w.staff[0].skill = NaN; w.mid = NaN; const lads = w.yt!.t.length; w.yt!.table[0].pts = NaN; w.xt = [{ pid: S[3].id, left: NaN, from: [], r: 60 }]; order(w, 'min', S[4].id, 'start'); w.ord![0].min = NaN
    expect(sick(w)).toBe(true); expect(mend(w)).toBeGreaterThan(80); expect(broken(w)).toEqual([]); expect(sick(w)).toBe(false); if (done.c !== lg.id) expect(JSON.stringify(lg.table)).toBe(was)
    expect(w.yt?.t.length ?? lads).toBe(lads); expect(w.xt).toEqual([]); expect(w.ord).toEqual([]); expect(S.every(p => p.ovr > 30 && p.ovr < 99 && p.val >= 10000 && p.wage >= (p.lad ? 30 : 100))).toBe(true); expect(c.cash).toBeGreaterThan(0); expect(mend(w)).toBe(0); for (let i = 0; i < 30; i++) { const f = today(w); if (f) { fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); finishMatch(w, f, m) } advance(w) } expect(broken(w)).toEqual([])
  })
  it('is never made worse on its way to the device', async () => { const w = hurt(36); await db.save('auto', w, null); const raw = await db.get<any>('saves', 'auto'); expect(broken(raw)).toEqual([]) })
  it('a healthy one is left exactly as it is', () => { const w = own(37), a = newCareer({ name: 'A B', nat: 'NGA', grp: 'nga', look: 1, club: 9, diff: 3, style: 'balanced', seed: 5 }); for (const x of [w, a]) { const t = JSON.stringify(x); expect(mend(x)).toBe(0); expect(JSON.stringify(x)).toBe(t) } })
})

const mk = (seed: number, f = '4-2-3-1 D') => new Match({ seed, teams: [mkTeam(70, 1, { formation: f }), mkTeam(70, 2)], wet: 0, extraTime: false })
describe('the match', () => {
  it('goes ahead when men come in without energy, and nobody disappears', () => { const a = mk(4); for (const p of a.set.teams[0].players) (p as any).cond = (p as any).sharp = (p as any).morale = NaN; const m = new Match(a.set); m.runAll(); expect(m.faults).toBe(0); expect(broken(m.snapshot())).toEqual([]); expect(m.time()).toBeGreaterThan(5300) })
  it('puts a man, the ball or the whole pitch back when they break in the middle of it, and plays to the end', () => {
    const m = mk(6); for (let i = 0; i < 9000; i++) m.step(); m.s.p[7].x = NaN; m.s.p[8].en = NaN; for (let i = 0; i < 200; i++) m.step(); expect(broken(m.s)).toEqual([]); m.s.ball.x = NaN; m.s.ball.vy = Infinity; for (let i = 0; i < 200; i++) m.step(); expect(broken(m.s)).toEqual([])
    for (const p of m.s.p) p.x = p.z = p.vx = p.vz = NaN; m.s.ball.z = NaN; m.runAll(); expect(broken(m.s)).toEqual([]); expect(m.s.phase).toBe('end'); expect(m.s.p.every(p => Math.abs(p.x) < 70 && Math.abs(p.z) < 50)).toBe(true); expect(m.faults).toBeGreaterThan(0)
  })
  it('always ends, even when every single moment of it goes wrong', () => { const m = mk(8); for (let i = 0; i < 600; i++) m.step(); (m as any).play = (m as any).deadStep = () => { throw new Error('test') }; const e = console.error; console.error = () => {}; m.runAll(); console.error = e; expect(m.s.phase).toBe('end') })
})
