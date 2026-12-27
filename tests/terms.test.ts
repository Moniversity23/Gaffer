import { describe, expect, it } from 'vitest'
import { offerTerms, wantWage } from '../src/world/market'
import { career } from '../tools/season'

const read = (m: string) => { const x = /around €([\d.]+)([KM]?) a week/.exec(m); return x ? +x[1] * (x[2] === 'M' ? 1e6 : x[2] === 'K' ? 1e3 : 1) : 0 }

describe('talking terms', () => {
  it.each([['own', 1], [0, 1], [200, 1], [0, 0]] as ['own' | number, number][])('the figure an agent names is more than you offered, and one he takes (club %s, renewal %s)', (club, renew) => {
    const w = career(club), me = w.C[w.user]; let named = 0, took = 0
    for (const p of w.P.filter(p => p && (renew ? p.club === me.id : p.club > 0 && p.club < 6))) for (const role of [0, 2]) for (const yrs of [1, 4]) {
      w.tseen = {}; const t = { wage: Math.round((wantWage(p, me) * 0.8) / 50) * 50, yrs, clause: 0, bonus: 0, role }, r = offerTerms(w, p, t, !!renew), n = read(r.msg); if (!n) continue
      named++; expect(n).toBeGreaterThan(t.wage); expect(n).toBeLessThan(t.wage * 3 + 100); if (offerTerms(w, p, { ...t, wage: n }, !!renew).ok) took++
    }
    expect(named).toBeGreaterThan(10); expect(took / named).toBeGreaterThan(0.95)
  }, 60000)
})
