import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { S } from '../src/state/store'
import { count, fame, myAwards, myTrophies, spots, winners } from '../src/world/honours'
import { CROWN } from '../src/world/press'
import { NATS } from '../src/world/types'
import { seasonName, squad } from '../src/world/season'
import { career, until, win } from '../tools/season'

// one place for each trophy and award, how often it was won under it, and the years behind it
const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {} })) G[k] ??= v
const raw = (C: FC<any>, p: any = {}) => renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<!-- -->/g, '')
const show = (C: FC<any>, p: any = {}) => { const t = raw(C, p).replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity/); return t }
const times = (t: string, x: string) => t.split(x).length - 1
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/Cab')), ...(await import('../src/ui/Club')), ...(await import('../src/ui/Comps')), ...(await import('../src/ui/Player')), ...(await import('../src/ui/Squad')) } })

/** three leagues over two clubs, two cups, a world cup and a second division */
const decorated = () => {
  const w = career(0, 8), L = NATS[w.C[w.user].nat], a = w.user, b = w.C.find(c => c.id !== a && c.nat === w.C[a].nat)!.id
  w.me.tro = [[2027, L.l2, b], [2028, L.l1, b], [2028, L.cup, b], [2030, L.l1, a], [2031, L.cup, a], [2032, L.l1, a], [2033, 'World Champions Cup', a]].map(([yr, c, club]) => ({ yr, c, club }) as any)
  return { w, L, a, b }
}
describe('trophies and awards', () => {
  it('stand once each, the biggest first, with every year behind them', () => {
    const { w, L, a, b } = decorated(), T = myTrophies(w); expect(T.map(s => [s.n, count(s)])).toEqual([['World Champions Cup', 1], [L.l1, 3], [L.cup, 2], [L.l2, 1]])
    expect(T[1].L.map(x => [x.yr, x.club])).toEqual([[2032, a], [2030, a], [2028, b]]); expect(spots([])).toEqual([])
    const W2 = winners(spots([{ n: 'x', yr: 2030, club: 5 }, { n: 'x', yr: 2031, club: 7 }, { n: 'x', yr: 2032, club: 5 }])[0]); expect(W2.map(x => [x.club, x.yrs])).toEqual([[5, [2032, 2030]], [7, [2031]]])
  })
  it('show ×3 under the league trophy in the cabinet, not three cups', () => {
    const { w, L, a, b } = decorated(); S.w = w; S.stack = []; S.sub = { club: 'car' } as any; const t = show(P.Club), box = t.slice(t.indexOf('Trophy cabinet')); expect(times(box.split('Seasons')[0], L.l1 + ' ')).toBe(1); expect(box).toContain(`${L.l1} ×3`); expect(box).toContain(`${L.cup} ×2`); expect(box).not.toContain('×1'); expect(box).toContain('World Champions Cup 2033/34')
    const r = raw(P.Club); expect((r.match(/Show the years/g) ?? []).length).toBe(4)
    const y = show(P.Years, { s: myTrophies(w)[1] }); expect(y).toContain('Won 3 times, with 2 clubs'); for (const x of ['2032/33', '2030/31', '2028/29', w.C[a].name, w.C[b].name]) expect(y).toContain(x); S.w = null; S.sub = {}
  })
  it('say when nothing was won yet', () => { const w = career(3); S.w = w; S.sub = { club: 'car' } as any; expect(show(P.Club)).toContain('Empty for now'); S.sub = { world: 'past' } as any; S.w = null; S.sub = {} })
  it('count awards for the coach and his players, and only while they were his', () => {
    const { w, a, b } = decorated(), p = squad(w, a)[0]; w.me.career = [{ yr: 2029, club: b, lg: 'x', pos: 1, tr: [] }, { yr: 2030, club: a, lg: 'x', pos: 1, tr: [] }, { yr: 2031, club: a, lg: 'x', pos: 1, tr: [] }] as any
    w.awards = [[2031, a], [2030, a], [2029, a]].map(([yr, club]) => ({ yr, club, t: CROWN, pid: p.id, x: '30 goals' })) as any; w.hof = [...[2031, 2030, 2029].map(yr => ({ n: `${p.f} ${p.l}`, t: `${CROWN} ${seasonName(yr)}`, yr, pid: p.id })), { n: 'Old Hero', t: '610 apps, 240 goals, 88 caps', yr: 2030, pid: 999999 }]
    w.me.cos = 3; w.me.coy = [{ yr: 2031, club: a }]; const A = myAwards(w); expect(A.map(s => [s.n, count(s)])).toEqual([['Coach of the Season', 3], [CROWN, 2]]); expect(fame(w).map(x => [x.yrs, x.end])).toEqual([[[2031, 2030, 2029], undefined], [[], '610 apps, 240 goals, 88 caps']])
    S.w = w; S.stack = []; const y = show(P.Years, { s: A[0] }); expect(y).toContain('Won 3 times'); expect(y).toContain('And twice before that'); expect(y).toContain('2031/32')
    S.sub = { club: 'car' } as any; const c = show(P.Club); expect(c).toContain('Coach of the Season ×3'); expect(c).toContain(`${CROWN} ×2`); expect(times(c.slice(c.indexOf('Hall of Fame')), p.l)).toBe(1); expect(c).toContain(`${CROWN} 2031/32, 2030/31, 2029/30 ×3`); expect(c).toContain('Old Hero Retired. 610 apps, 240 goals, 88 caps')
    const pl = show(P.Player, { id: p.id }); expect(pl).toBeTruthy(); S.w = null; S.sub = {}
  })
  it('give every prize of the world one line, and a list of who won it', () => {
    const { w, L, a, b } = decorated(), p = squad(w, a)[0], q = squad(w, b)[0]; w.past = [...[2032, 2031, 2030].map((yr, i) => ({ yr, c: L.l1, w: i === 1 ? b : a, r: b, ts: '' })), { yr: 2032, c: 'Continental Shield', w: b, r: a, ts: '' }, { yr: 2032, c: Object.values(NATS).find(x => x.l1 !== L.l1)!.l1, w: 200, r: 201, ts: '' }] as any; w.awards = [[2032, p], [2031, q], [2030, p]].map(([yr, x]: any) => ({ yr, t: CROWN, pid: x.id, club: x.club, x: '20 goals' })) as any
    S.w = w; S.stack = []; const t = show(P.Past); expect(times(t, CROWN)).toBe(1); expect(times(t, L.l1)).toBe(1); expect(t).toContain(`2032/33: ${w.C[a].name} ×2`); expect(t.indexOf('Continental Shield')).toBeLessThan(t.indexOf('In other countries')); expect(times(t.split('In other countries')[1], '2032/33')).toBe(1)
    const r = show(P.Roll, { s: spots(w.past.map(x => ({ n: x.c, yr: x.yr, club: x.w }))).find(s => s.n === L.l1) }); expect(r).toContain(`${w.C[a].name} 2032/33, 2030/31 ×2`); expect(r).toContain(`${w.C[b].name} 2031/32`)
    w.C[b].hon = [{ yr: 2028, c: L.l1 }, { yr: 2030, c: L.l1 }]; expect(show(P.ClubPage, { id: b })).toContain(`${L.l1} ×2`); S.w = null
  })
  it('find the years of a coach award in an older career', () => {
    const w: any = JSON.parse(JSON.stringify(career(0))); w.v = 2; w.me.cos = 2; delete w.me.coy; w.msg.unshift({ id: 99999, day: 300, yr: 2028, k: 'award', title: 'You are the coach of the season', body: 'x', who: 0, club: 0, read: 1, act: null, from: 'x' })
    const v = migrate(w); expect(v.me.coy).toEqual([{ yr: 2028, club: v.user }]); expect(count(myAwards(v)[0])).toBe(2)
    const o: any = JSON.parse(JSON.stringify(career(0))); expect(migrate(o).me.coy).toBeUndefined()
  })
})
describe('the Hall of Fame', () => {
  it('takes a man in once when he stops, and mends an older career where he came back every summer', () => {
    const w = career(0, 8), old = w.P.filter(p => p && p.club >= 0 && p.club !== w.user).slice(0, 40); for (const p of old) { p.age = 40; p.ovr = 85; p.caps = 90 }
    for (let i = 0; i < 2; i++) until(w, () => false, win); const L = w.hof.filter(h => /^\d/.test(h.t)), one = new Set(L.map(h => h.pid)); expect(L.length).toBeGreaterThan(20); expect(L.length).toBe(one.size)
    const o: any = JSON.parse(JSON.stringify(w)); o.hof = [...L.map(h => ({ ...h, yr: h.yr + 1, t: '1 apps, 1 goals, 1 caps' })), ...w.hof]; const v = migrate(o); expect(v.hof).toEqual(w.hof)
  }, 60000)
})
describe('the academies page', () => {
  it('lists the youths you have now with their ratings, the best first', () => {
    const w = career(0, 8), L = squad(w, w.user).filter(p => p.sq === 2).sort((a, b) => b.ovr - a.ovr); expect(L.length).toBeGreaterThan(2); S.w = w; S.stack = []
    const t = show(P.Boys), at = L.map(p => t.indexOf(p.l)); expect(t).toContain('Your youths now'); expect(t).toContain(`${L.length} boys`); for (const p of L) { expect(t).toContain(p.l); expect(t).toContain(String(p.ovr)) } expect(at[0]).toBeLessThan(at[at.length - 1])
    const p = L[0], away = w.C.find(c => c.id !== w.user)!.id; p.loan = { from: w.user, wage: 0, until: 1 } as any; p.club = away; expect(show(P.Boys)).toContain(`at ${w.C[away].name}`)
    for (const x of w.P) if (x && (x.club === w.user || x.loan)) x.sq = 0; p.loan = null; expect(show(P.Boys)).toContain('No boys yet'); S.w = null
  })
})
