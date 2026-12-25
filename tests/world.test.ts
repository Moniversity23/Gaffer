import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import NAMES from '../src/data/names.json'
import * as db from '../src/state/db'
import { act, advance, autoXI, endSeason, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import { makeWorld } from '../src/world/gen'
import { known, seen } from '../src/world/life'
import { askPrice, eur, makeBid, movePlayer, offerTerms, wantWage } from '../src/world/market'
import { END_DAY, sortTable, squad, winner } from '../src/world/season'
import type { World } from '../src/world/types'

const fresh = (seed = 7, club = 5, diff = 3) => newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 1, club, diff, style: 'balanced', seed })
const quickMatch = (w: World) => { fixXI(w); const f = today(w)!, m = new Match(setupMatch(w, f)); m.runAll(); return finishMatch(w, f, m) }

describe('career', () => {
  it('builds the same world from the same seed', () => { const a = makeWorld(3), b = makeWorld(3); expect(JSON.stringify(a)).toBe(JSON.stringify(b)); expect(a.C.length).toBe(256) })
  it('gives every club a legal team and every league 30 rounds', () => {
    const w = fresh(); for (const c of w.C) { const s = squad(w, c.id); expect(s.length).toBeGreaterThanOrEqual(18); expect(s.filter(p => p.pos === 'GK').length).toBeGreaterThanOrEqual(2) }
    for (const c of w.comps.filter(c => c.k === 'league')) { const L = w.fx.filter(f => f.c === c.id); expect(L.length).toBe(240); for (const t of c.teams) expect(L.filter(f => f.h === t).length).toBe(15) }
  })
  it('has thousands of names, none of them a pair that spells a real footballer, and knows which ones are recorded', () => {
    const all = new Set<string>(); let rec = 0, n = 0
    for (const seed of [31, 32]) for (const p of makeWorld(seed).P) { if (!p) continue; const N = (NAMES as any)[p.grp], f = N.first.indexOf(p.f), row = N.not.split(';').find((x: string) => x.startsWith(f + ':')) as string | undefined; expect(N.last[p.li]).toBe(p.l); expect(row?.split(':')[1].split(',').includes('' + p.li) ?? false, p.f + ' ' + p.l).toBe(false); all.add(p.f + p.l); n++; if (p.li < N.rec) rec++ }
    expect(all.size).toBeGreaterThan(10000); expect(rec / n).toBeGreaterThan(0.45)
  })
  it('never makes one club play twice on a day', () => { const w = fresh(), seen = new Set<string>(); for (const f of w.fx) for (const t of [f.h, f.a]) { const k = f.day + ':' + t; expect(seen.has(k)).toBe(false); seen.add(k) } })
  it('difficulty changes the coaches and never the players', () => { const a = fresh(9, 5, 1), b = fresh(9, 5, 5); expect(a.P.map(p => p?.ovr)).toEqual(b.P.map(p => p?.ovr)); const lv = (w: World) => w.C.reduce((s, c) => s + c.mgr.lvl, 0); expect(lv(b)).toBeGreaterThan(lv(a)) })
  it('plays a whole season and starts the next one', () => {
    const w = fresh(11, 3); let n = 0, played = 0, champ = -1
    while (w.yr === 2026 && n++ < 500) { if (today(w)) { if (played++ < 3) quickMatch(w); else { const f = today(w)!, m = new Match(setupMatch(w, f)); m.finish(); if (f.ko) { m.s.tm[0].score = 1 } finishMatch(w, f, m) } } w.C[w.user].board = 80; if (w.day === END_DAY - 1) champ = sortTable(w.comps.find(c => c.k === 'league' && c.nat === 'ENG' && c.tier === 1)!.table)[0].t; const r = advance(w); expect(r).not.toBe('sacked') }
    expect(w.yr).toBe(2027); expect(w.day).toBeLessThan(5); expect(w.past.some(p => p.yr === 2026 && p.w === champ)).toBe(true); expect(w.me.career.length).toBe(1); expect(w.awards.length).toBeGreaterThan(2)
    for (const c of w.comps.filter(c => c.k === 'league')) expect(c.teams.length).toBe(16)
    for (const c of w.C) expect(squad(w, c.id).length).toBeGreaterThanOrEqual(16)
  })
  it('settles knockout ties', () => { const f: any = { h: 1, a: 2, hs: 1, as: 1, ph: 3, pa: 4 }; expect(winner(f)).toBe(2); expect(winner({ ...f, hs: 2 })).toBe(1) })
})
describe('transfers', () => {
  it('sells for a fair price, refuses an insult, and moves the money', () => {
    const w = fresh(13, 0), me = w.C[0]; me.budget = 5e8; me.cash = 5e8; const p = w.P.filter(p => p && p.club > 200 && p.ovr < 72 && p.ovr > 66 && !p.loan)[0], from = p.club, cash = w.C[from].cash
    expect(makeBid(w, p, 1000).bid.st).toBe('open'); const fee = Math.round(askPrice(w, p, me) * 1.3), r = makeBid(w, p, fee); expect(r.bid.st).toBe('agreed'); movePlayer(w, p, 0, fee, 5000, 3); expect(p.club).toBe(0); expect(me.cash).toBe(5e8 - fee); expect(w.C[from].cash).toBe(cash + fee)
  })
  it('lets players say no', () => { const w = fresh(14, 250), star = w.P.filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0]; expect(offerTerms(w, star, { wage: 1e6, yrs: 5, clause: 0, bonus: 0, role: 2 }, false).ok).toBe(false); const own = squad(w, 250)[0]; own.mor = 80; expect(offerTerms(w, own, { wage: wantWage(own, w.C[250]) * 1.6, yrs: 3, clause: 0, bonus: 0, role: 2 }, true).ok).toBe(true) })
  it('hides what your scouts have not seen', () => { const w = fresh(15, 40), p = w.P.filter(p => p && p.club > 200 && p.ovr < 68)[0]; expect(known(w, p)).toBeLessThan(92); const [a, b] = seen(w, p, 90, p.ovr); expect(b).toBeGreaterThan(a); w.know[p.id] = 100; expect(seen(w, p, 90, p.ovr)).toEqual([p.ovr, p.ovr]) })
  it('writes money the way people read it', () => { expect(eur(1250000)).toBe('€1.3M'); expect(eur(-43000)).toBe('-€43K') })
})
describe('team sheet', () => {
  it('replaces the injured and keeps the rest', () => { const w = fresh(16, 8), c = w.C[8]; autoXI(w); const was = [...c.xi]; w.P[was[4]].inj = 20; fixXI(w); expect(c.xi).not.toContain(was[4]); expect(c.xi.filter(x => was.includes(x)).length).toBe(10); expect(new Set(c.xi).size).toBe(11) })
})
describe('saves', () => {
  it('stores and reopens a career exactly', async () => { const w = fresh(17, 9); for (let i = 0; i < 9 && !today(w); i++) advance(w); await db.save('auto', w, null); const r = await db.load('auto'); expect(JSON.stringify(r!.w.P.filter(Boolean))).toBe(JSON.stringify(w.P.filter(Boolean))); expect(r!.w.rng).toEqual(w.rng); expect((await db.slots())[0].club).toBe(w.C[9].name) })
  it('keeps the last good save when a write dies halfway', async () => { const w = fresh(18, 9); await db.save('auto', w, null); const bad: any = { ...w, boom: () => 1 }; await expect(db.save('auto', bad, null)).rejects.toBeTruthy(); const r = await db.load('auto'); expect(r!.w.seed).toBe(18) })
  it('exports and imports', async () => { const w = fresh(19, 9), r = await db.importJson(await db.exportJson(w)); expect(r.C.length).toBe(256); expect(r.P[w.C[9].xi[0]].l).toBe(w.P[w.C[9].xi[0]].l); await expect(db.importJson(new Blob(['{"a":1}']))).rejects.toThrow('not a Gaffer career') })
  it('continues a match from a stored snapshot to the same result', async () => { const w = fresh(20, 9); while (!today(w)) advance(w); const set = setupMatch(w, today(w)!), a = new Match(set); for (let i = 0; i < 60 * 700; i++) a.step(); await db.saveLive({ fx: 1, set, st: a.snapshot(), ev: a.ev.slice(), mode: 'key', at: 0 }); a.runAll(); const l = (await db.get<db.Live>('kv', 'live'))!, b = new Match(l.set, l.st); b.ev.push(...l.ev); b.runAll(); expect(b.s.tm.map(t => t.score)).toEqual(a.s.tm.map(t => t.score)); expect(b.ev.length).toBe(a.ev.length) })
})
void act; void endSeason
