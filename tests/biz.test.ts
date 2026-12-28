import { describe, expect, it } from 'vitest'
import { askMore, bizWeek, CAMPS, campBar, campCost, campFit, dealText, expect as brings, followers, openShop, passes, sellPasses, shopCost, signDeal, startCamp, tourPay, youthPay } from '../src/world/biz'
import { flows, outlook, shirtWeek } from '../src/world/books'
import { act } from '../src/world/game'
import { squad } from '../src/world/season'
import type { Slot, World } from '../src/world/types'
import { career, until, win } from '../tools/season'

const wk = (w: World, k: string) => { const c = w.C[w.user]; return flows(w, c)[k] }
describe('sponsors', () => {
  it('bring three different offers that are worth about the same on an average season', () => {
    for (const id of ['own', 100, 0] as const) { const w = career(id), c = w.C[w.user], o = c.biz!.offers.shirt!; expect(o.L.length).toBe(3); expect(new Set(o.L.map(d => d.k)).size).toBe(3); expect(new Set(o.L.map(d => d.n)).size).toBe(3); const v = o.L.map(d => brings(c, d)); expect(Math.max(...v) / Math.min(...v)).toBeLessThan(1.7); for (const d of o.L) expect(dealText(d)).toMatch(/a week/) }
  })
  it('pay from the week they sign, and the letter closes itself', () => { const w = career(100), was = wk(w, 'Sponsors'), d = w.C[100].biz!.offers.shirt!.L[0]; expect(signDeal(w, 'shirt', 0)).toContain(d.n); expect(wk(w, 'Sponsors')).toBeGreaterThan(was); expect(w.msg.some(m => m.act?.k === 'deal' && m.act.d.s === 'shirt' && !m.act.done)).toBe(false); expect(signDeal(w, 'shirt', 0)).toBe('That offer is gone.') })
  it('can be signed from the letter too', () => { const w = career(100), m = w.msg.find(m => m.act?.k === 'deal')!, s = m.act!.d.s as Slot; act(w, m.id, '1'); expect(w.C[100].biz!.deals.some(d => d.s === s)).toBe(true); expect(m.act!.done).toBeTruthy() })
  it('may pay more if you ask, or leave: one try only', () => { let yes = 0, no = 0; for (let seed = 1; seed < 13; seed++) { const w = career(200, seed), o = w.C[200].biz!.offers.shirt!, d = o.L[0], was = d.wk, r = askMore(w, 'shirt', 0); if (r.ok) { yes++; expect(d.wk).toBeGreaterThan(was) } else { no++; expect(o.L.length).toBe(2) } expect(askMore(w, 'shirt', 0).msg).toContain('already') } expect(yes).toBeGreaterThan(0); expect(no).toBeGreaterThan(0) }, 60000)
  it('sign by themselves if you forget them, so a career never stands still', () => { const w = career(100); until(w, x => x.day >= 40); expect(w.C[100].biz!.deals.some(d => d.s === 'shirt')).toBe(true) })
})
describe('marketing', () => {
  it('has a right and a wrong moment for every idea', () => { const w = career(100), c = w.C[100]; c.form = ['W', 'W', 'W', 'W', 'W']; const hot = campFit(w, 'film'); c.form = ['L', 'L', 'L', 'L', 'L']; expect(campFit(w, 'film')).toBeLessThan(hot * 0.6); c.fans = 95; const full = campFit(w, 'local'); c.fans = 30; expect(campFit(w, 'local')).toBeGreaterThan(full * 1.3) })
  it('does not get dearer because business is good', () => { for (const id of [0, 100] as const) { const w = career(id), c = w.C[id], was = Object.keys(CAMPS).map(k => campCost(w, c, k)), shop = shopCost(w, c), pay = tourPay(w, c); c.cash += 1e8; for (const s of ['shirt', 'kit', 'ground'] as const) signDeal(w, s, 0); startCamp(w, 'launch'); sellPasses(w, 1); expect(Object.keys(CAMPS).map(k => campCost(w, c, k))).toEqual(was); expect(shopCost(w, c)).toBe(shop); expect(tourPay(w, c)).toBe(pay) } })
  it('costs money, runs for a while, then brings followers', () => { const w = career(100), c = w.C[100], cost = campCost(w, c, 'launch'), was = c.cash, f = followers(c), shirts = shirtWeek(c, squad(w, 100)); expect(startCamp(w, 'launch')).toBe(''); expect(c.cash).toBe(was - cost); expect(shirtWeek(c, squad(w, 100))).toBeGreaterThan(shirts * 1.2); expect(campBar(w, 'launch')).toBe('Running now'); until(w, x => x.day >= 45); expect(c.biz!.camps.length).toBe(0); expect(followers(c)).toBeGreaterThan(f); expect(w.msg.some(m => m.title.startsWith(CAMPS.launch.name))).toBe(true) })
  it('a tour pays at once and tires the players', () => { const w = career(0), c = w.C[0], was = c.cash, legs = squad(w, 0, 0).reduce((s, p) => s + p.cond, 0), pay = tourPay(w, c); expect(startCamp(w, 'tour')).toBe(''); expect(c.cash).toBe(was + pay); expect(squad(w, 0, 0).reduce((s, p) => s + p.cond, 0)).toBeLessThan(legs) })
  it('never runs more than two at a time, and never without money', () => { const w = career(100), c = w.C[100]; startCamp(w, 'launch'); startCamp(w, 'local'); expect(startCamp(w, 'film')).toContain('Two'); c.biz!.camps = []; c.cash = 0; expect(startCamp(w, 'film')).toContain('costs') })
})
describe('the shop and season tickets', () => {
  it('grow what comes in', () => { const w = career(100), c = w.C[100], was = wk(w, 'Shirts and shop'), l = c.biz!.shop; c.cash = shopCost(w, c); expect(openShop(w)).toBe(''); expect(c.cash).toBe(0); expect(openShop(w)).toContain('already'); w.day += 28; bizWeek(w); expect(c.biz!.shop).toBe(l + 1); expect(wk(w, 'Shirts and shop')).toBeGreaterThan(was) })
  it('season tickets are money now for less at the gate', () => { const w = career(100), c = w.C[100], was = c.cash, P = passes(c), home = outlook(w, c).home; expect(P[2].n).toBeGreaterThan(P[0].n); expect(P[2].one).toBeLessThan(P[0].one); expect(sellPasses(w, 1)).toBe(''); expect(c.cash).toBe(was + P[1].got); expect(outlook(w, c).home).toBeLessThan(home); expect(sellPasses(w, 1)).toBeTruthy() })
  it('playing your own boys pays', () => { const w = career(100), c = w.C[100]; expect(youthPay(w, c).n).toBeLessThan(2); for (const p of squad(w, 100).filter(p => p.age <= 21).slice(0, 4)) p.st.min = 2700; expect(youthPay(w, c).pay).toBeGreaterThan(1000) })
  it('a new season starts with new tickets and new talks', () => { const w = career(0); sellPasses(w, 0); until(w, () => false, win); const b = w.C[0].biz!; expect(b.pass).toBeUndefined(); expect(b.deals.every(d => d.until >= w.yr)).toBe(true); expect(b.deals.length + Object.keys(b.offers).length).toBe(3) }, 60000)
})
