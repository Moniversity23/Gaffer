import { describe, expect, it } from 'vitest'
import { bill, borrow, crowdAt, loans, outlook, repay, settle as payOff, settleCost, turnover } from '../src/world/books'
import { advance, setupMatch, today } from '../src/world/game'
import { askPrice, bond, makeBid, movePlayer, wantWage, worth } from '../src/world/market'
import { makeWorld } from '../src/world/gen'
import { value } from '../src/world/ratings'
import { squad } from '../src/world/season'
import { career, draw, until, win } from '../tools/season'
import { migrate } from '../src/state/db'

const add = (x: [string, number][]) => x.reduce((s, y) => s + y[1], 0)
describe('one balance for everything', () => {
  it('has no second pot anywhere', () => { const w = career(200); for (const c of w.C) { expect('budget' in c).toBe(false); expect('wageCap' in c).toBe(false); expect(c.cash).toBeGreaterThan(0) } })
  it('shows a season ahead that adds up, and comes true', () => {
    for (const id of ['own', 200, 0] as const) {
      const w = career(id), c = w.C[w.user]; c.biz!.offers = {}; const L = outlook(w, c); expect(Math.abs(add(L.inc) - add(L.out) - L.week)).toBeLessThan(1); expect(L.end).toBeCloseTo(c.cash + L.week * L.left + L.home, 0); expect(L.safe).toBeLessThanOrEqual(c.cash); for (const x of [...L.inc, ...L.out]) expect(x[1]).toBeGreaterThanOrEqual(0)
      until(w, x => x.day >= 60); const M = outlook(w, c), t = turnover(w, c); expect(M.left).toBeLessThan(L.left); const was = c.cash, d = w.day; until(w, x => x.day >= d + 28); const now = c.cash - was, per = M.week * 4; expect(now).toBeGreaterThan(per - t * 3); expect(now).toBeLessThan(per + t * 14)
    }
  }, 60000)
  it('takes a fee, a wage and a bonus out of the same money', () => {
    const w = career(0), me = w.C[0], p = w.P.find(p => p && p.club > 40 && p.ovr < 74 && !p.loan)!, fee = Math.round(askPrice(w, p, me) * 1.4), was = me.cash = 4e8; expect(makeBid(w, p, fee).bid.st).toBe('agreed'); const b = bill(w, me); movePlayer(w, p, 0, fee, 9000, 3); expect(me.cash).toBe(was - fee); expect(bill(w, me)).toBe(b + 9000); expect(p.buy).toMatchObject({ paid: fee, yr: w.yr })
  })
  it('lends money that has to come back', () => {
    const w = career(200), c = w.C[200], was = c.cash, l = loans(w, c)[1]; expect(l.back).toBeGreaterThan(l.amt); borrow(w, l); expect(c.cash).toBe(was + l.amt); expect(c.debt).toBe(l.back); expect(repay(c)).toBeCloseTo(l.wk, -1); expect(loans(w, c).length).toBeLessThan(3); expect(loans(w, c).reduce((s, x) => s + x.amt, 0)).toBeLessThan(turnover(w, c) * 17)
    c.cash = settleCost(c) - 1; expect(payOff(w)).toContain('not enough'); c.cash = settleCost(c); expect(payOff(w)).toBe(''); expect([c.cash, c.debt]).toEqual([0, 0]); expect(loans(w, c).length).toBe(3)
  })
  it('dearer tickets empty the ground, and there is a best price', () => { for (const id of ['own', 100, 0] as const) { const w = career(id), c = w.C[w.user], T = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map(k => crowdAt(w, c, Math.max(1, Math.round(c.ticket * k)))); for (let i = 1; i < T.length; i++) expect(T[i].att).toBeLessThanOrEqual(T[i - 1].att); const best = Math.max(...T.map(x => x.net)); expect(best).toBeGreaterThan(T[0].net * 1.1); expect(best, `club ${id}: ${T.map(x => Math.round(x.net))}`).toBeGreaterThan(T[7].net * 1.02) } })
})

describe('no money for nothing', () => {
  it('a free player cannot be signed and sold at a profit', () => {
    let seen = 0
    for (const id of ['own', 100, 0] as const) { const w = career(id), me = w.C[w.user]; for (const p of w.P.filter(p => p && p.club < 0).sort((a, b) => b.val - a.val).slice(0, 12)) {
      const fair = p.val, wage = wantWage(p, me); movePlayer(w, p, me.id, 0, wage, 3); seen++; expect(worth(w, p)).toBeLessThan(Math.max(fair * 0.45, 3000)); expect(worth(w, p) - wage * 20).toBeLessThan(fair * 0.35)
      p.st.ap += 40; expect(worth(w, p)).toBeGreaterThan(p.val * 0.7)
    } } expect(seen).toBeGreaterThan(20)
  })
  it('a bargain is a bargain, and a full price is a full price', () => { const w = career(0), L = w.P.filter(p => p && p.club > 40 && !p.loan && p.val > 5e6); const a = L[0], b = L[1]; movePlayer(w, a, 0, a.val, 9000, 3); movePlayer(w, b, 0, Math.round(b.val * 0.3), 9000, 3); expect(worth(w, a)).toBeGreaterThan(a.val * 0.9); expect(worth(w, b)).toBeLessThan(b.val * 0.75) })
  it('the games he played for somebody else that season prove nothing about your bargain', () => {
    const w = career(0), p = w.P.find(p => p && p.club > 40 && !p.loan && p.val > 5e6)!; p.st.ap = 30; movePlayer(w, p, 0, Math.round(p.val * 0.4), 9000, 3); const a = worth(w, p); expect(a).toBeLessThan(p.val * 0.6)
    p.st.ap += 40; expect(worth(w, p)).toBeGreaterThan(a * 1.3)
  })
  it('a boy is worth more than a man who is no better', () => { expect(value(76, 18, 76, 3)).toBeGreaterThan(value(76, 25, 76, 3)); expect(value(76, 22, 78, 3)).toBeGreaterThan(value(76, 26, 78, 3)) })
  it('an academy boy has to play before anybody pays for him', () => { const w = career(0), p = squad(w, 0)[0]; p.ac = 1; p.home = 0; p.age = 17; p.log = []; delete p.buy; const zero = { ...p.st, ap: 0 }; p.st = zero; const a = worth(w, p); p.st = { ...zero, ap: 25 }; expect(worth(w, p)).toBeGreaterThan(a * 1.5); expect(worth(w, p)).toBeGreaterThan(p.val * 0.9) })
})

describe('the men you made', () => {
  it('ask for less than a stranger as good, and the more so the more you gave them', () => {
    const w = career(100), me = w.C[100], p = squad(w, 100).find(p => p.age >= 22 && p.age <= 28 && !p.loan)!; delete p.ac; delete p.buy; p.home = 7; p.wage = 100; const plain = wantWage(p, me), b0 = bond(p)
    p.ac = 1; p.home = 100; const own = wantWage(p, me); expect(own).toBeLessThan(plain * 0.9); expect(bond(p)).not.toBe(b0); const he = wantWage(p, w.C[0]); expect(he).toBeGreaterThan(own)
  })
  it('do not lose the discount because they got better with you', () => { const w = career(100), me = w.C[100], p = squad(w, 100).find(p => p.age === 21 || p.age === 20)!; p.ac = 1; p.home = 100; p.wage = 200; const a = wantWage(p, me), q = { ...p, ac: undefined, home: 7, buy: undefined, log: [] }; expect(a).toBeLessThan(wantWage(q as any, me) * 0.9) })
})

describe('careers from before', () => {
  it('come across with sensible money and everything they had', () => {
    for (const id of ['own', 200, 0] as const) {
      const w = career(id), old: any = structuredClone(w), c = old.C[old.user], cash = c.cash; old.v = 1; old.staff = old.staff.filter((s: any) => s.kind !== 'assistant'); old.staffPool = old.staffPool.filter((s: any) => s.kind !== 'assistant'); for (const x of old.C) { x.budget = Math.round(x.cash * 0.6); x.wageCap = 1e5; delete x.biz; delete x.due } old.C[old.user].moved = 100
      const n = migrate(old), m = n.C[n.user]; expect(n.v).toBe(makeWorld(3).v); expect('budget' in m).toBe(false); expect(m.cash).toBeGreaterThan(cash * 0.5); expect(m.cash).toBeLessThan(cash * 3 + 1e6); expect(m.biz!.deals.length + Object.keys(m.biz!.offers).length).toBeGreaterThanOrEqual(3); expect(outlook(n, m).week).toBeGreaterThan(-1e9)
      until(n, x => x.day >= 40, win); expect(Number.isFinite(n.C[n.user].cash)).toBe(true)
    }
  }, 60000)
})

describe('a season in the bank', () => {
  it('leaves every club solvent, and a small club that wins better off', () => {
    const w = career('own'), id = w.user, a = turnover(w, w.C[id]); let low = 1e12; until(w, () => false, win, () => { low = Math.min(low, w.C[id].cash) }); expect(w.C[id].tier).toBe(1); expect(turnover(w, w.C[id])).toBeGreaterThan(a * 1.5); expect(low).toBeGreaterThan(-a * 10); for (const c of w.C) if (c.id !== id) { expect(Number.isFinite(c.cash)).toBe(true); expect(c.cash).toBeGreaterThan(-1) }
  }, 60000)
  it('goes on when the money runs out, and says so', () => { const w = career(200), c = w.C[200]; c.cash = -5e6; until(w, x => x.day >= 25, draw); expect(w.msg.some(m => /overdrawn|bank|money/i.test(m.title + m.body))).toBe(true); expect(advance).toBeTypeOf('function'); if (today(w)) expect(setupMatch(w, today(w)!)).toBeTruthy() })
})
