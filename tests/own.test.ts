import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { Match } from '../src/engine/match'
import * as db from '../src/state/db'
import { advance, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import { makeWorld } from '../src/world/gen'
import { contracts } from '../src/world/market'
import { check, ownClub, type OwnClub } from '../src/world/own'
import { squad } from '../src/world/season'
import type { World } from '../src/world/types'

const MINE: OwnClub = { name: 'Lawanson Rovers', code: 'lar', ground: 'Lawanson Oval', a: '#0a7a3b', b: '#ffffff', c: '#f2b705', pat: 1, a2: '#ffffff', b2: '#14213d', crest: [3, 2] }
const start = (seed = 21, o: Partial<Parameters<typeof newCareer>[0]> = {}) => newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 812345, age: 44, shape: '4-4-2', club: 0, diff: 3, style: 'counter', seed, own: MINE, ...o })
/** let a season pass, settling your own games by `score` so the road up can be walked quickly */
function season(w: World, score: (home: boolean) => [number, number], each?: () => void) {
  const yr = w.yr; let n = 0
  while (w.yr === yr && n++ < 500) { const f = today(w); if (f) { fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); const [a, b] = score(f.h === w.user); m.s.tm[0].score = a; m.s.tm[1].score = b; if (f.ko && a === b) m.s.tm[1].score = b + 1; finishMatch(w, f, m) } each?.(); if (advance(w) === 'sacked') return false }
  return true
}
const win = (h: boolean): [number, number] => (h ? [2, 0] : [0, 2]), sizes = (w: World) => w.comps.filter(c => c.k === 'league').every(c => c.teams.length === 16)

describe('a club of your own', () => {
  it('starts at the very bottom: weakest squad, smallest ground, least money, in the lowest division', () => {
    const w = start(), c = w.C[w.user], S = (x: number) => squad(w, x).sort((a, b) => b.ovr - a.ovr).slice(0, 14).reduce((s, p) => s + p.ovr, 0) / 14
    expect([c.name, c.code, c.ground, c.nat, c.tier, c.own]).toEqual(['Lawanson Rovers', 'LAR', 'Lawanson Oval', 'NGA', 2, 1]); expect(c.kit.a).toBe(MINE.a); expect(c.kit.pat).toBe(1); expect(c.crest).toEqual([3, 2]); expect(c.tac.formation).toBe('4-4-2'); expect(w.me.age).toBe(44)
    for (const k in w.coef) expect(w.coef[k]).toBeGreaterThanOrEqual(w.coef.NGA)
    const others = w.C.filter(x => x.id !== c.id); expect(Math.min(...others.map(x => x.cap))).toBeGreaterThan(c.cap); expect(Math.min(...others.map(x => x.cash))).toBeGreaterThan(c.cash); expect(Math.min(...others.map(x => x.rep))).toBeGreaterThan(c.rep); expect(Math.min(...others.filter(x => x.nat === 'NGA').map(x => S(x.id)))).toBeGreaterThan(S(c.id)); expect(c.aim).toBe(16)
    expect(w.C.length).toBe(256); expect(new Set(w.C.map(x => x.name.toLowerCase())).size).toBe(256); expect(sizes(w)).toBe(true); expect(c.xi.filter(Boolean).length).toBe(11); expect(c.bench.length).toBeGreaterThanOrEqual(7); expect(squad(w, c.id).filter(p => !p.lad).length).toBe(25); expect(squad(w, c.id, 2).length).toBeGreaterThanOrEqual(16); expect(w.msg.some(m => m.title.includes('Lawanson Rovers'))).toBe(true)
  })
  it('leaves the usual way of starting exactly as it was', () => { const o = { name: 'A B', nat: 'NGA', grp: 'nga', look: 1, club: 9, diff: 3, style: 'balanced', seed: 5 }, w = newCareer(o), plain = makeWorld(5); expect(w.user).toBe(9); expect(w.me.age).toBe(38); expect(w.C.some(c => c.own)).toBe(false); expect(w.C.map(c => c.name)).toEqual(plain.C.map(c => c.name)) })
  it('says what is wrong with a design in plain words', () => { const w = makeWorld(5); expect(check(MINE, w)).toBe(''); expect(check({ ...MINE, name: ' x ' }, w)).toContain('name'); expect(check({ ...MINE, code: 'S' }, w)).toContain('short name'); expect(check({ ...MINE, b: MINE.a }, w)).toContain('second colour'); expect(check({ ...MINE, a2: MINE.a }, w)).toContain('away'); expect(check({ ...MINE, name: w.C[3].name }, w)).toContain('already'); ownClub(w, MINE) })
  it('can play a real match, and the league goes on around it', () => { const w = start(22); while (!today(w)) advance(w); fixXI(w); const f = today(w)!, m = new Match(setupMatch(w, f)); m.runAll(); const r = finishMatch(w, f, m); expect(f.done).toBe(1); expect(Object.keys(r.rt).length).toBeGreaterThan(21) })
  it('climbs from the bottom division to the World Champions Cup', () => {
    const w = start(23), id = w.user; let low = 1e12
    expect(season(w, win, () => { low = Math.min(low, w.C[id].cash) })).toBe(true); expect(w.C[id].tier).toBe(1); expect(sizes(w)).toBe(true); expect(w.comps.find(c => c.k === 'league' && c.nat === 'NGA' && c.tier === 1)!.teams).toContain(id); expect(w.me.ach).toContain('rags'); expect(low).toBeGreaterThan(0); expect(w.msg.some(m => m.title === 'Promoted!')).toBe(true)
    expect(season(w, win)).toBe(true); expect(w.me.tro.some(t => t.c === 'Naija Premier League')).toBe(true); expect(w.comps.find(c => c.k === 'champ')!.teams).toContain(id); expect(sizes(w)).toBe(true)
    expect(season(w, win)).toBe(true); expect(w.me.tro.some(t => t.c === 'World Champions Cup')).toBe(true)
  }, 60000)
  it('survives two lean years without going broke or being hounded out', () => { const w = start(24), id = w.user; let low = 1e12; const draw = (): [number, number] => [1, 1], y = () => { low = Math.min(low, w.C[id].cash) }; expect(season(w, draw, y)).toBe(true); expect(season(w, draw, y)).toBe(true); expect(low).toBeGreaterThan(0); expect(w.C[id].tier).toBe(2); expect(squad(w, id).length).toBeGreaterThanOrEqual(16) }, 60000)
  it('is never left without a team when every contract runs out', () => {
    const w = start(26), id = w.user; for (const p of squad(w, id)) p.until = w.yr + 1; w.yr++; contracts(w); const all = squad(w, id), S = all.filter(p => p.sq !== 2); expect(all.filter(p => p.sq === 2).every(p => p.age < 20 && p.until > w.yr)).toBe(true)
    expect(S.length).toBe(18); expect(S.some(p => p.pos === 'GK')).toBe(true); expect(S.every(p => p.until === w.yr + 1)).toBe(true); expect(w.msg.some(m => m.title.includes('one more year'))).toBe(true)
  })
  it('can always start a match, even with hardly anybody left', () => {
    const w = start(27), id = w.user; while (!today(w)) advance(w); for (const p of squad(w, id).slice(0, -7)) p.club = -1; expect(squad(w, id).length).toBe(7)
    const f = today(w)!; fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); finishMatch(w, f, m); expect(squad(w, id).length).toBeGreaterThanOrEqual(11); expect(new Set(w.C[id].xi).size).toBe(11); expect(w.C[id].xi.every(Boolean)).toBe(true)
  })
  it('saves and reopens, and careers from before still open', async () => {
    const w = start(25); await db.save('auto', w, null); const r = (await db.load('auto'))!.w; expect(r.C[r.user].crest).toEqual([3, 2]); expect(r.C[r.user].own).toBe(1); expect(r.C[r.user].name).toBe('Lawanson Rovers')
    const old: any = JSON.parse(JSON.stringify({ ...newCareer({ name: 'Old Boss', nat: 'NGA', grp: 'nga', look: 1, club: 9, diff: 3, style: 'balanced', seed: 6 }) })); expect(JSON.stringify(old.C)).not.toContain('"own"'); await db.save('old', old, null); const b = (await db.load('old'))!.w; for (let i = 0; i < 12; i++) if (today(b)) break; else advance(b); expect(b.C[b.user].name).toBe(old.C[9].name)
  })
})
