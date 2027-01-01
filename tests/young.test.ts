import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { S } from '../src/state/store'
import { myTrophies } from '../src/world/honours'
import { bonus, CROWN, enter, fxText, LISTED_Y, NIGHT_Y, onward, say, skip, UNDER, YOUNG } from '../src/world/press'
import { speech } from '../src/world/speech'
import type { World } from '../src/world/types'
import { FINAL, leading, lines, YAWARDS, youth } from '../src/world/youth'
import { career, until, win } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity|\d\.\d{4}/); return t }
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/YouthStats')), ...(await import('../src/ui/Night')), ...(await import('../src/ui/Press')), ...(await import('../src/ui/Player')), ...(await import('../src/ui/Club')) } })
const kept: Record<string, string> = {}, at = (day: number, club: number | 'own' = 'own') => { const k = club + '-' + day; if (!kept[k]) { const w = until(career(club, 5), x => x.day >= day, win); kept[k] = JSON.stringify({ ...w, P: w.P.filter(Boolean) }) } return migrate(JSON.parse(kept[k])) }
const letter = (w: World, k: string, y = 1) => w.msg.find(m => m.act?.k === k && !m.act.done && (m.act.d?.y ?? 0) === y)!
const talk = (w: World, n = 0) => { let q = 0; while (w.room && q++ < 9) { expect(w.room.L[w.room.i].a.length).toBeGreaterThan(1); expect(say(w, n)).toBe(true); if (!onward(w)) break } return q }

describe('the youth team’s numbers', () => {
  it('start empty and count every goal, for your boys and for the whole league', () => {
    const w = career('own', 5); expect(lines(w, youth(w)!).some(l => l.ap)).toBe(false); S.w = w; expect(show(P.YouthStats)).toContain('The first game is on')
    const v = at(FINAL - 30), y = youth(v)!, L = lines(v, y), us = L.filter(l => l.me), them = L.filter(l => !l.me); expect(us.length).toBeGreaterThan(10); expect(new Set(them.map(l => l.club)).size).toBe(7); expect(them.every(l => l.p.age <= 20 && l.p.club >= 0)).toBe(true)
    // no club's boys score more than the club did
    for (const c of new Set(L.map(l => l.club))) { const r = y.table.find(x => x.t === c)!; expect(L.filter(l => l.club === c).reduce((s, l) => s + l.g, 0)).toBeLessThanOrEqual(r.gf); expect(Math.max(...L.filter(l => l.club === c).map(l => l.ap))).toBeLessThanOrEqual(r.p) }
    const D = leading(v, y); expect(D.map(d => d.a.n)).toEqual(YAWARDS.map(a => a.n)); expect(D.every(d => !!d.x)).toBe(true); expect(D[0].x!.me).toBe(true); expect(D[1].x!.g).toBe(Math.max(...L.map(l => l.g)))
    S.w = v; const t = show(P.YouthStats); for (const s of ['Goals', 'Assists', 'Average rating', 'Who leads now', 'Every boy this season']) expect(t).toContain(s); expect(JSON.stringify(v)).toBe(JSON.stringify(S.w))
  }, 90000)
  it('give four small prizes once, after the final, and boys remember their season', () => {
    const w = at(FINAL + 1), A = () => w.awards.filter(a => a.yr === w.yr && YAWARDS.some(z => z.n === a.t)); expect(A()).toHaveLength(4); expect(w.msg.filter(m => /youth awards/i.test(m.title))).toHaveLength(1); S.w = w; expect(show(P.YouthStats)).toContain('Winners')
    const best = A().find(a => a.t === YAWARDS[0].n)!, yr = w.yr; expect(w.P[best.pid!].home).toBe(w.user); until(w, () => false, win); expect(w.awards.filter(a => a.yr === yr && YAWARDS.some(z => z.n === a.t))).toHaveLength(4)
    const p = w.P[best.pid!]; expect(p.yh?.some(h => h.yr === yr && h.ap > 0)).toBe(true); expect(show(P.Player, { id: p.id })).toContain('With the youth team'); expect(w.rev!.kids!.best).toBe(p.id)
    const c = { ...w, yts: [{ yr, club: w.user, pos: 1, win: w.user }] } as World; expect(myTrophies(c).some(t => /Under-20/.test(t.n))).toBe(true); expect(myTrophies({ ...w, yts: [] } as World).some(t => /Under-20/.test(t.n))).toBe(false)
  }, 90000)
})
describe('the Young Player of the Year', () => {
  it('has five names of 21 or younger, a vote and questions of its own', () => {
    const w = at(LISTED_Y), m = letter(w, 'crown'), L = w.young!.L; expect(L).toHaveLength(5); expect(L.every(x => w.P[x.id].age <= UNDER)).toBe(true); expect(w.young!.win).toBe(0)
    enter(w, m.id); expect(w.room!.L[0].vote).toBe(1); expect(w.room!.L[0].a).toHaveLength(5); for (const x of w.room!.L) for (const a of x.a) for (const f of a.fx) expect(fxText(w, f).t).toBeTruthy(); const who = w.room!.L[0].a[2].who; say(w, 2); expect(w.young!.vote).toBe(who); expect(w.gala?.vote).not.toBe(who); onward(w); talk(w); expect(w.room).toBe(null)
  }, 90000)
  it('holds its own night once, with a speech, and your club is paid when your boy wins', () => {
    const w = at(LISTED_Y); skip(w, letter(w, 'crown').id); const boy = w.P.filter(p => p && p.club === w.user && p.age <= UNDER && !p.loan).sort((a, b) => b.ovr - a.ovr)[0]; until(w, x => x.day >= NIGHT_Y - 1, win); boy.st.ap = 30; boy.st.rt = 30 * 9.9; boy.st.g = 60; w.young!.L[0].id = boy.id; until(w, x => x.day >= NIGHT_Y, win)
    const n = letter(w, 'night'); expect(w.young!.win).toBe(boy.id); S.w = w; const t = show(P.CrownNight, { id: n.id }); expect(t).toContain(YOUNG); expect(t).not.toContain(CROWN); const L = speech(w, 1); expect(L.length).toBeGreaterThan(3); expect(L.join(' ')).not.toMatch(/undefined|NaN/)
    const c = w.C[w.user], cash = c.cash; skip(w, n.id); skip(w, n.id); expect(c.cash - cash).toBe(bonus(c, 1)); expect(bonus(c, 1)).toBeLessThan(bonus(c)); const yr = w.yr; expect(w.awards.filter(a => a.t === YOUNG && a.yr === yr)).toHaveLength(1); enter(w, n.id); talk(w, 1)
    until(w, () => false, win); expect(w.awards.filter(a => a.t === YOUNG && a.yr === yr)).toHaveLength(1); expect(w.awards.filter(a => a.t === CROWN && a.yr === yr)).toHaveLength(1); expect(w.rev!.young).toBe(boy.id); S.w = w; expect(show(P.SeasonReview)).toContain(YOUNG)
  }, 90000)
  it('goes on without you when nobody opens the letters', () => { const w = at(LISTED_Y), yr = w.yr; until(w, () => false, win); expect(w.awards.filter(a => a.t === YOUNG && a.yr === yr)).toHaveLength(1); expect(w.msg.some(m => (m.act?.k === 'night' || m.act?.k === 'crown') && !m.act.done)).toBe(false); expect(w.room ?? null).toBe(null) }, 90000)
})
