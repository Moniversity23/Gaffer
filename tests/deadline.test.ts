import { describe, expect, it } from 'vitest'
import { goFor, hour, letGo, LAST, onNow, openBids, openMen, promised, reply, run, SHUTS, sum, table, total, waiting } from '../src/world/deadline'
import { advance, fixXI } from '../src/world/game'
import { outlook } from '../src/world/books'
import { bidLetter } from '../src/world/market'
import { canTrade, squad, tradeDays, windowOpen } from '../src/world/season'
import type { World } from '../src/world/types'
import { career, until, win } from '../tools/season'

const opened = (club: number | 'own', seed = 7, day = LAST[0]) => { const w = career(club, seed); until(w, x => x.day === day && onNow(x), win); return w }
const fair = (w: World) => { for (const p of w.P) if (p && p.club >= 0) expect(w.C[p.club], `${p.l} plays for nobody`).toBeTruthy(); for (const c of w.C) expect(Number.isFinite(c.cash)).toBe(true) }
describe('deadline day', () => {
  it('comes at the end of both windows, stops the calendar, and lets the season go on', () => {
    const w = career(100), seen: number[] = []; until(w, (x, r) => { if (r === 'dead') { seen.push(x.day); expect(onNow(x)).toBe(true); expect(windowOpen(x.day)).toBe(true); run(x, true); expect(onNow(x)).toBe(false) } return x.day > 200 }, win)
    expect(seen).toEqual(LAST); expect(windowOpen(w.day)).toBe(false); fair(w)
  }, 60000)
  it('plays itself to the end if you walk on without looking', () => { const w = opened(100), d = w.day; advance(w); expect(w.dd!.end).toBe(1); expect(w.dd!.h).toBe(SHUTS); expect(w.day).toBe(d + 1) }, 60000)
  it('shuts the doors at eleven: that evening nobody is bought or sold, and offers still open are gone', () => {
    const w = opened(100), p = squad(w, 100, 0)[0]; bidLetter(w, p, w.C[3], 1e6, 1e6); expect(canTrade(w)).toBe(true); expect(tradeDays(w)).toBe(1); run(w, true); while (!w.dd!.end) hour(w)
    expect(w.day).toBe(LAST[0]); expect(canTrade(w)).toBe(false); const evening = tradeDays(w); expect(evening).toBeLessThan(-80); expect(w.msg.some(m => m.act?.k === 'bid' && !m.act.done)).toBe(false)
    advance(w); expect(tradeDays(w)).toBe(evening + 1)
  }, 60000)
  it('is busy: the others do business, most of it late, and the ticker tells you', () => {
    let n = 0, early = 0; for (const s of [7, 8, 9]) { const w = opened(60, s); run(w, true); while (!w.dd!.end) hour(w); const L = w.dd!.log.filter(l => l.k === 'deal' || l.k === 'foe'); n += L.length; early += L.filter(l => l.h < 16).length; expect(L.every(l => l.t.length < 110)).toBe(true); fair(w) }
    expect(n).toBeGreaterThan(20); expect(early).toBeLessThan(n * 0.5)
  }, 60000)
  it('sells a man you put up for sale, for real money, once', () => {
    let sold = 0; for (const s of [3, 4, 5, 6]) {
      const w = opened(100, s), c = w.C[100], S = squad(w, 100, 0).filter(p => !p.loan).sort((a, b) => a.ovr - b.ovr).slice(0, 4); S.forEach(p => (p.list = 1)); while (onNow(w)) { const b = openBids(w)[0]; if (!b) { hour(w); continue }
        const p = w.P[b.pid], was = c.cash, there = w.C[b.to].cash; if (b.n === 0 && b.kind === 'buy') { const f = b.fee, t = reply(w, b.id, 'more'); if (b.st === 'no') { expect(t).toContain('hang up'); continue } expect(b.fee).toBeGreaterThan(f); expect(b.fee).toBeLessThanOrEqual(b.max); continue }
        reply(w, b.id, 'yes'); sold++; expect(p.club).toBe(b.to); expect(c.cash - was).toBeCloseTo(b.fee, 0); expect(w.C[b.to].cash).toBeLessThan(there); expect(reply(w, b.id, 'yes')).toBe(''); expect(c.xi.includes(p.id)).toBe(false) }
      expect(c.xi.filter(i => i >= 0 && w.P[i]?.club === 100).length).toBe(11); fair(w)
    } expect(sold).toBeGreaterThan(2)
  }, 60000)
  it('brings you men you can pay for, takes the money once, and never more than you have', () => {
    let into = 0, asked = 0; for (const s of [3, 4, 5, 6, 7, 8]) for (const club of [0, 'own'] as const) {
      const w = opened(club, s), c = w.C[w.user], had = c.cash; while (onNow(w)) { for (const m of openMen(w).filter(m => m.st !== 'med')) { asked++; expect(promised(w)).toBeLessThanOrEqual(c.cash); const e = goFor(w, m.pid); if (e) expect(e).toMatch(/You need|40 men/); else { expect(m.st).toBe('med'); expect(goFor(w, m.pid)).toBe('') } } hour(w); expect(c.cash).toBeGreaterThanOrEqual(0) }
      const S = sum(w); into += S.into.length; expect(had - c.cash).toBeCloseTo(S.spent - S.got, -1); for (const m of S.into) { expect(w.P[m.pid].club).toBe(w.user); expect(!!w.P[m.pid].loan).toBe(m.kind === 'loan') } expect(openMen(w).length + waiting(w)).toBe(0); fair(w)
    } expect(asked).toBeGreaterThan(15); expect(into).toBeGreaterThan(8); expect(into).toBeLessThan(asked)
  }, 90000)
  it('stops for you whenever something new is on the table', () => { const w = opened(0, 11); let n = 0; while (onNow(w) && n++ < 30) { const was = new Set(table(w)); run(w); if (onNow(w)) expect(table(w).some(k => !was.has(k))).toBe(true); for (const m of openMen(w)) letGo(w, m.pid); for (const b of openBids(w)) expect(reply(w, b.id, 'no')).toContain('no') } expect(w.dd!.end).toBe(1); fixXI(w); expect(Number.isFinite(outlook(w, w.C[0]).end)).toBe(true) }, 60000)
  it('counts the agent, and a free man costs no fee', () => { const w = opened(0, 5); while (onNow(w)) { for (const m of openMen(w)) { expect(total(w, m)).toBeGreaterThanOrEqual(m.fee); if (m.kind === 'free') expect(m.fee).toBe(0) } hour(w) } }, 60000)
})
