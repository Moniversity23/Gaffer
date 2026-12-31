import { describe, expect, it } from 'vitest'
import { fixXI, nextFx, setupMatch, today } from '../src/world/game'
import { swaps } from '../src/world/help'
import { ahead, mate, order, orderOn, since, TEAM, wishes, word } from '../src/world/orders'
import { squad } from '../src/world/season'
import type { Player, World } from '../src/world/types'
import { career, until, win } from '../tools/season'

const start = () => { const w = career(0, 11); if (!mate(w)) throw Error('no assistant'); return w }
const spare = (w: World) => squad(w, 0).filter(p => p.pos === 'CM' || p.pos === 'CB' || p.pos === 'ST').filter(p => !w.C[0].xi.includes(p.id) && p.sq !== 2 && p.inj <= 0).sort((a, b) => b.ovr - a.ovr)[0]
const match = (w: World) => until(w, x => !!today(x), win)
/** share of the starts over a run of matches. The quick matches of the tests last a minute, so the other 89 are added by hand. */
const starts = (w: World, p: Player, n = 14) => { let k = 0; for (let i = 0; i < n; i++) { match(w); const xi = [...w.C[0].xi], ap = p.st.ap; if (xi.includes(p.id)) k++; const d = w.day; until(w, x => x.day > d, win); if (p.st.ap > ap && xi.includes(p.id)) p.st.min += 89 } return k / n }
describe('instructions for the assistant', () => {
  it('has one order for a man at a time, and can take it back', () => { const w = start(), p = spare(w); expect(order(w, 'min', p.id, 'start')).toContain(p.l); order(w, 'easy', p.id, ''); expect(w.ord!.filter(o => o.pid === p.id)).toHaveLength(1); expect(orderOn(w, 'easy', p.id)).toBeTruthy(); order(w, 'easy', p.id, null); expect(w.ord).toHaveLength(0); for (const t of TEAM) order(w, t.k, 0, t.v?.[0][0] ?? ''); expect(w.ord).toHaveLength(TEAM.length) })
  it('puts a man you believe in into the team more often, and one you leave out never', () => {
    const f = (k: string, v = '') => { const w = start(), p = spare(w); if (k) order(w, k, p.id, v); return starts(w, p) }, no = f(''), min = f('min', 'start'), key = f('key'), out = f('out'); expect(min).toBeGreaterThan(no); expect(min).toBeLessThan(1); expect(key).toBeGreaterThanOrEqual(min); expect(out).toBe(0)
  }, 90000)
  it('sits a man on the bench and brings him on when you ask for that', () => {
    const w = start(), p = spare(w); order(w, 'min', p.id, 'sub'); match(w); expect(w.C[0].bench).toContain(p.id); const T = setupMatch(w, today(w)!).teams.find(t => t.players.some(x => x.id === p.id))!; expect(wishes(w, T)!.on.some(x => x[0] === p.id)).toBe(true)
  }, 60000)
  it('says before a match what your orders will mean, changes nothing by saying so, and never advises against them', () => {
    const w = start(), p = spare(w); expect(ahead(w)).toBe(''); order(w, 'min', p.id, 'sub'); const c = w.C[0], was = JSON.stringify([c.xi, c.bench, w.rng]); expect(ahead(w)).toMatch(new RegExp(`${p.l} .*come on after an hour`)); expect(JSON.stringify([c.xi, c.bench, w.rng])).toBe(was)
    order(w, 'key', p.id, ''); match(w); expect(c.xi).toContain(p.id); expect(swaps(w, 99).some(s => s.off?.id === p.id)).toBe(false); const q = w.P[c.bench[1]]; order(w, 'out', q.id, ''); expect(swaps(w, 99).some(s => s.why !== 'out' && s.on.id === q.id)).toBe(false)
  }, 60000)
  it('tells you how it goes, in plain words and right numbers', () => { const w = start(), p = spare(w); order(w, 'min', p.id, 'start'); until(w, x => x.day > 110, win); const o = orderOn(w, 'min', p.id)!, s = since(w, o); expect(s.g).toBeGreaterThan(5); expect(s.min).toBeGreaterThan(0); const t = word(w, o); expect(t).toContain(p.l); expect(t).toContain(`${Math.round(s.min)} minutes`); expect(t).not.toMatch(/undefined|NaN/); expect(w.msg.some(m => m.k === 'coach' && m.body.includes(p.l) && m.body.includes('minutes'))).toBe(true) }, 60000)
  it('does nothing without an assistant, and forgets men who leave', () => { const w = start(), p = spare(w); order(w, 'key', p.id, ''); w.staff = w.staff.filter(s => s.kind !== 'assistant'); expect(starts(w, p, 3)).toBeLessThan(1); const v = start(), q = spare(v); order(v, 'key', q.id, ''); q.club = 5; expect(() => { match(v); fixXI(v) }).not.toThrow(); expect(nextFx(v)).toBeTruthy() }, 60000)
})
