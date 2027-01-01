import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { migrate } from '../src/state/db'
import { S } from '../src/state/store'
import { advice, comeHome, dealsAnswer, ending, hand, lastCall, letGo, lost, mine, moveUp, ours, settle, waiting, youthEnd, GROWN, TELL } from '../src/world/deals'
import { agentFee, loanOut } from '../src/world/market'
import { END_DAY, squad } from '../src/world/season'
import type { Player, World } from '../src/world/types'
import { career, until, win } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity|\d\.\d{4}/); return t }
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/Deals')), ...(await import('../src/ui/Home')), ...(await import('../src/ui/Shell')) } })
const next = (w: World) => until(w, () => false, win)
/** who left your club for nothing while you coached it */
const gone = (w: World, L: Player[]) => L.filter(p => p.club === -1)
const letters = (w: World, yr: number, k = /leave|contract/i) => w.msg.filter(m => m.yr === yr && k.test(m.title))

describe('contracts', () => {
  it('nobody under 20 ever leaves for nothing, and nobody goes without a letter first', () => {
    for (const c of [0, 'own'] as const) {
      const w = career(c, 11)
      for (let y = 0; y < 3; y++) {
        const yr = w.yr, L = mine(w), age = new Map(L.map(p => [p.id, p.age])), told = new Set<number>()
        until(w, () => false, win, () => { for (const m of w.msg) if (m.act?.k === 'deals') for (const id of m.act.d.ids as number[]) told.add(id) })
        const G = gone(w, L).filter(p => !w.msg.some(m => m.title.includes('retires') && m.who === p.id)); expect(w.yr).toBe(yr + 1)
        for (const p of G) { expect(age.get(p.id)! + 1, p.l).toBeGreaterThanOrEqual(GROWN); expect(told.has(p.id), `${p.l} was never named`).toBe(true) }
      }
    }
  }, 120000)
  it('a boy turning 20 is named a season ahead, and goes only if nobody does anything', () => {
    const w = career(0, 5), B = squad(w, 0, 2), [a, b, c, d] = B; for (const p of [a, b, c, d]) { p.age = 19; p.until = w.yr + 1 }; expect(ours(w, a)).toBe(true)
    until(w, w => w.day >= TELL[0] + 1, win); const m = w.msg.find(m => m.k === 'youth' && m.act?.k === 'deals')!; expect(m).toBeTruthy(); expect(m.body).toMatch(/turn(s)? 20 this summer/); expect(m.act!.d.ids).toContain(a.id)
    const say = moveUp(w, b); expect(say).toContain('first real contract'); expect(b.sq).toBe(0); expect(b.until).toBeGreaterThan(w.yr + 2); expect(settle(w, c, true)).toBe(''); expect(c.until).toBeGreaterThan(w.yr + 1); d.cu = 1
    next(w); expect(a.club).toBe(-1); expect(b.club).toBe(0); expect(c.club).toBe(0); expect(d.club).toBe(0); expect(w.msg.some(m => m.day === 0 && m.title.includes('over') && m.body.includes(a.l))).toBe(true)
    // and he can come home with no fee and no agent
    expect(lost(w)).toContain(a); const cash = w.C[0].cash; expect(comeHome(w, a)).toContain('home again'); expect(a.club).toBe(0); expect(a.ac).toBe(1); expect(w.C[0].cash).toBe(cash); expect(agentFee({ ...a, age: 20 } as Player, a.wage, 0)).toBe(0)
  }, 60000)
  it('men on loan are on the same list, can sign from there, and come back to the squad they left', () => {
    const w = career(0, 5), [boy] = squad(w, 0, 2).filter(p => p.age < 18), man = squad(w, 0, 0).sort((a, b) => b.ovr - a.ovr)[14], to = w.C[200]
    boy.until = man.until = w.yr + 1; loanOut(w, boy, to.id, 40, 0); loanOut(w, man, to.id, 40, 0); const R = ending(w); expect(R.find(r => r.p === boy)?.k).toBe('loan'); expect(R.find(r => r.p === boy)?.st).toBe('safe'); expect(R.find(r => r.p === man)?.st).toBe('open')
    hand(w, [man.id]); expect(ending(w).find(r => r.p === man)?.st).toBe('hand'); next(w); expect(boy.club).toBe(0); expect(boy.loan).toBe(null); expect(boy.sq).toBe(2); expect(boy.until).toBe(youthEnd(w, boy))
    if (man.club === 0) expect(man.until).toBeGreaterThan(w.yr); else expect(w.msg.some(m => m.act?.k === 'deals' && m.act.d.ids.includes(man.id))).toBe(true)
  }, 60000)
  it('your assistant signs those in his hands, says why not for the rest, and a deal he signs is never over the same summer', () => {
    const w = career(0, 9), L = squad(w, 0).filter(p => p.sq === 0), good = L.sort((a, b) => b.ovr - a.ovr)[3], old = L.at(-1)!; good.until = old.until = w.yr + 1; old.age = 35; old.ovr = 50; good.age = 32; good.want = ''; w.C[0].cash = 9e7
    hand(w, [good.id, old.id]); until(w, w => w.day >= 30, win); expect(good.until).toBeGreaterThanOrEqual(w.yr + 2); expect(ending(w).find(r => r.p === old)?.st).toBe('no'); expect(advice(w, old).v).toBe('go')
    const m = w.msg.find(m => m.act?.k === 'deals' && !m.act.done && m.act.d.ids.includes(old.id))!; expect(m.act!.opts.map(o => o.e)).toEqual(['sign', 'go', 'open']); dealsAnswer(w, m, 'go'); expect(ending(w).find(r => r.p === old)?.st).toBe('go')
    w.help = { renew: 1 } as any; const n = mine(w).filter(p => p.until <= w.yr + 1).length; next(w); expect(w.msg.filter(m => m.yr === w.yr - 1 && /sign/.test(m.title)).length).toBeGreaterThan(n ? 0 : -1); expect(squad(w, 0).every(p => p.until > w.yr)).toBe(true)
  }, 60000)
  it('the calendar stops once in the last week while somebody waits', () => {
    const w = career(0, 5); until(w, w => w.day >= END_DAY - 7, win); const L = squad(w, 0).filter(p => p.sq === 0).slice(0, 2); for (const p of L) p.until = w.yr + 1
    expect(lastCall(w)).toBe(true); letGo(w, ending(w).map(r => r.p.id)); expect(waiting(w)).toBe(0); expect(lastCall(w)).toBe(false)
  }, 60000)
  it('an older career gets its boys a deal until 20 and the letters that are due', () => {
    const w = career(0, 5); until(w, w => w.day >= 120, win); const B = squad(w, 0, 2); delete w.terms; delete w.dl; B.forEach((p, i) => { p.age = 16 + (i % 4); p.until = w.yr + 1; p.lad = undefined as any }); const o = migrate(JSON.parse(JSON.stringify(w)))
    for (const p of squad(o, 0, 2)) if (p.age < GROWN) expect(p.until, `${p.age}`).toBe(youthEnd(o, p)); const n = letters(o, o.yr).length; until(o, w => w.day >= 121, win); expect(letters(o, o.yr).length).toBeGreaterThan(n); expect(migrate(JSON.parse(JSON.stringify(o))).terms).toBe(1)
  }, 60000)
  it('draws every part of the page, the box on the first page and the letters', () => {
    const w = career('own', 7); S.w = w; S.stack = []; S.sheet = null as any; until(w, w => w.day >= 20, win); const L = squad(w, w.user), a = L.find(p => p.sq === 2)!; for (const p of L.slice(0, 5)) p.until = w.yr + 1; a.age = 19; a.until = w.yr + 1; loanOut(w, L[6], 200, 30, 0); L[6].until = w.yr + 1; hand(w, [L[1].id]); letGo(w, [L[2].id])
    const t = show(P.Contracts); for (const x of ['Needs you', 'You let them go', 'New deal', 'Move him up', 'looks after every contract', 'On loan (1)']) expect(t).toContain(x); expect(show(P.DealsBox)).toContain('this summer'); expect(P.post().end).toBe(waiting(w)); expect(renderToString(h(P.Bells))).toContain('Contracts, ')
    w.staff = w.staff.filter(s => s.kind !== 'assistant'); expect(show(P.Contracts)).toContain('no assistant'); S.w = null as any
  }, 60000)
})
