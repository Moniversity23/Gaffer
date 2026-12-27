import { describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { act, advance, today } from '../src/world/game'
import { bigMatch, bonus, CROWN, enter, fxText, LISTED, merit, NIGHT, onward, say, skip } from '../src/world/press'
import type { World } from '../src/world/types'
import { career, settle, until, win } from '../tools/season'

const letter = (w: World, k: string) => w.msg.find(m => m.act?.k === k && !m.act.done)!, copy = (w: any): World => migrate(JSON.parse(JSON.stringify({ ...w, P: w.P.filter(Boolean) })))
/** sit through a room, always giving answer `n` */
const talk = (w: World, n = 0) => { let q = 0; while (w.room && q++ < 9) { expect(w.room.L[w.room.i].a.length).toBeGreaterThan(2); expect(say(w, n)).toBe(true); expect(say(w, n)).toBe(false); if (!onward(w)) break } return q }
const at = (() => { const S: Record<string, string> = {}; return (day: number, club: number | 'own' = 0) => { const k = club + '-' + day; if (!S[k]) S[k] = JSON.stringify((() => { const w = until(career(club), x => x.day >= day, win); return { ...w, P: w.P.filter(Boolean) } })()); return migrate(JSON.parse(S[k])) } })()

describe('the Golden Crown', () => {
  it('names five men late in the season and asks for your vote', () => {
    const w = at(LISTED), m = letter(w, 'crown'), g = w.gala!; expect(m).toBeTruthy(); expect(g.L).toHaveLength(5); expect(new Set(g.L.map(x => x.id)).size).toBe(5); expect(g.win).toBe(0)
    const rest = w.P.filter(p => p && p.club >= 0 && p.st.ap >= 15 && !g.L.some(x => x.id === p.id)); expect(Math.min(...g.L.map(x => merit(w.P[x.id])))).toBeGreaterThanOrEqual(Math.max(...rest.map(merit)) - 1e-9)
    enter(w, m.id); expect(w.room!.L).toHaveLength(3); const q = w.room!.L[0]; expect(q.vote).toBe(1); expect(q.a).toHaveLength(5); for (const x of w.room!.L) for (const a of x.a) { expect(a.t).toBeTruthy(); expect(a.r).toBeTruthy(); for (const f of a.fx) expect(fxText(w, f).t).toBeTruthy(); expect(a.t + a.r + a.h + x.q).not.toMatch(/undefined|NaN|\[object/) }
    expect(say(w, 1)).toBe(true); expect(w.gala!.vote).toBe(q.a[1].who); expect(w.room!.i).toBe(0)
    // the game is closed in the middle: the same room opens again
    const v = copy(w); expect(v.room).toEqual(w.room); enter(v, m.id); expect(v.room).toEqual(w.room); onward(v); talk(v); expect(v.room).toBe(null); expect(v.msg.find(x => x.id === m.id)!.act!.done).toBeTruthy(); expect(v.news.some(n => n.k === 'press')).toBe(true)
  }, 60000)
  it('holds the night once, writes the winner down once, and pays his club', () => {
    const w = at(LISTED); skip(w, letter(w, 'crown').id); const mine = w.P.find(p => p && p.club === 0 && p.st.ap > 15)!; until(w, x => x.day >= NIGHT - 1, win); mine.st.rt = mine.st.ap * 9.9; mine.st.g += 60; w.gala!.L[0].id = mine.id; until(w, x => x.day >= NIGHT, win); const g = w.gala!, m = letter(w, 'night'); expect(m).toBeTruthy(); expect(g.win).toBe(mine.id); expect(g.L[0].pts).toBeGreaterThan(g.L[1].pts); expect(g.L.reduce((s, x) => s + x.pts, 0)).toBeLessThanOrEqual(256 * 9 + 60)
    const c = w.C[0], cash = c.cash; expect(w.awards.some(a => a.t === CROWN && a.yr === w.yr)).toBe(false); skip(w, m.id); skip(w, m.id); expect(c.cash - cash).toBe(bonus(c)); expect(w.awards.filter(a => a.t === CROWN && a.yr === w.yr)).toHaveLength(1); expect(w.hof.filter(h => h.pid === mine.id && h.yr === w.yr && h.t.includes(CROWN))).toHaveLength(1); expect(w.me.ach).toContain('crown')
    enter(w, m.id); expect(w.room!.L.length).toBeGreaterThan(1); talk(w, 1); expect(w.room).toBe(null)
  }, 60000)
  it('goes on without you when the letters are never opened', () => { const w = at(NIGHT); const yr = w.yr; until(w, () => false, win); expect(w.yr).toBe(yr + 1); expect(w.awards.filter(a => a.t === CROWN && a.yr === yr)).toHaveLength(1); expect(w.msg.some(m => (m.act?.k === 'night' || m.act?.k === 'crown') && !m.act.done)).toBe(false); expect(w.room ?? null).toBe(null) }, 60000)
  it('answers every letter through the mailbox too', () => { const w = at(LISTED), m = letter(w, 'crown'), e = m.act!.opts.map(o => o.e); expect(e.length).toBeGreaterThan(1); expect(typeof act(w, m.id, 'skip')).toBe('string'); expect(m.act!.done).toBeTruthy() }, 60000)
  it('leaves an old career alone: no award data, nothing breaks', () => { const w = at(LISTED); for (const k of ['gala', 'room', 'spoke', 'rev']) delete (w as any)[k]; w.msg = w.msg.filter(m => m.act?.k !== 'crown'); const v = copy(w); until(v, x => x.day >= NIGHT, win); expect(v.gala!.win).toBeGreaterThan(0); until(v, () => false, win); expect(v.rev).toBeTruthy() }, 60000)
})

describe('the question before a big match', () => {
  it('comes a few times a season, not every week, for a big club and a tiny one', () => { for (const club of [0, 'own'] as const) { const w = career(club); let n = 0, all = 0; until(w, () => { const f = today(w); if (f) { all++; if (bigMatch(w, f)) n++ } return false }); expect(all).toBeGreaterThan(20); expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(10) } }, 90000)
  it('has one question, changes something, and is over', () => {
    const w = career(0); let f = today(w); until(w, () => { f = today(w); return !!f && !!bigMatch(w, f) }); expect(f).toBeTruthy(); enter(w, 0, f!); expect(w.room!.L).toHaveLength(1); const before = JSON.stringify([w.C, w.P, w.rel, w.me]); expect(talk(w, 0)).toBe(1); expect(w.room).toBe(null); expect(JSON.stringify([w.C, w.P, w.rel, w.me])).not.toBe(before); settle(w, win); advance(w)
  }, 60000)
})

describe('the season in review', () => {
  it('adds up, and lists each trophy once', () => {
    const w = career(0), u = w.C[0], yr = w.yr; until(w, () => false, win); const r = w.rev!; expect(r).toBeTruthy(); expect(r.yr).toBe(yr); expect(r.club).toBe(u.id); expect(r.w + r.d + r.l).toBeGreaterThan(30); expect(r.gf).toBeGreaterThan(r.ga); expect(r.pos).toBe(1); expect(r.tro.length).toBeGreaterThan(0); expect(new Set(r.tro).size).toBe(r.tro.length); expect(w.me.tro.length).toBe(new Set(w.me.tro.map(t => t.yr + t.c)).size); expect(r.win).toMatch(/\d-\d/); expect(w.P[r.best[0]]).toBeTruthy(); expect(JSON.stringify(r)).not.toMatch(/null/)
    expect(copy(w).rev).toEqual(r); expect(u.hon.length).toBe(new Set(u.hon.map(h => h.yr + h.c)).size)
    // a career from before this was put right
    const o = JSON.parse(JSON.stringify({ ...w, P: w.P.filter(Boolean) })), n = o.me.tro.length; o.me.tro.push(...o.me.tro.slice(0, 2)); expect(migrate(o).me.tro).toHaveLength(n)
  }, 60000)
})
