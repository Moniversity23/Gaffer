// years with a club of your own: every version of every shape, orders for the men, places traded, substitutions, buying and selling, and a look at every number of the world on the way
import { expect } from 'vitest'
import { Match } from '../src/engine/match'
import { waysOff, waysOn } from '../src/engine/shapes'
import { FORMATIONS } from '../src/engine/tactics'
import { order } from '../src/world/board'
import { advance, autoXI, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import { broken, mend } from '../src/world/heal'
import { counsel, follow, trade } from '../src/world/help'
import { movePlayer } from '../src/world/market'
import { odds } from '../src/world/progress'
import { squad } from '../src/world/season'
import { MINE } from './season'

const SH = Object.keys(FORMATIONS)
/** a quarter of the shapes, over `yrs` seasons */
export function years(part: number, yrs = 3) {
  const w = newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 7, club: 0, diff: 3, style: 'counter', seed: 50 + part, shape: '4-2-3-1 D', own: { ...MINE, name: 'Promzy', code: 'PRO' } }), id = w.user, c = w.C[id], L = SH.filter((_, i) => i % 4 === part), y = w.yr; let n = 0
  for (let d = 0; d < 1100 && w.yr < y + yrs; d++) {
    const f = today(w)
    if (f) {
      c.tac.formation = L[n % L.length]; const F = FORMATIONS[c.tac.formation]; autoXI(w)
      for (let i = 1; i < 11; i++) if ((i + n) % 3 === 0) { const a = waysOn(F[i]), b = waysOff(F[i]), u = a[n % a.length].v, v = b[n % b.length].v; Object.assign(c.tac, order(c.tac, i, [u[0], u[1], v[0], v[1], u[2]])) }
      const sp = c.bench.map(i => w.P[i]).find(p => p.pos !== 'GK'); if (sp) trade(w, 5, sp.id)
      w.training.load = (n % 3) as 0; for (const t of counsel(w)) if (t.act && t.act.k !== 'list') { follow(w, t); follow(w, t) } fixXI(w)
      expect(odds(w, f).every(x => x >= 0 && x <= 100)).toBe(true); const m = new Match(setupMatch(w, f)), me = f.h === id ? 0 : 1, T = m.s.tm
      if (n < L.length) { // the first ones are really played for twenty minutes, with changes on the way
        const go = (min: number) => { for (let i = 0; i < 3600 * min; i++) m.step() }
        go(8); m.requestSub(me, me * 11 + 6, 12); m.requestSub(me, me * 11 + 9, 13); m.setTactics(me, { formation: L[(n + 5) % L.length], mentality: 1 }); m.swap(me * 11 + 3, me * 11 + 7); go(12)
        expect(m.faults, c.tac.formation).toBe(0); expect(broken(m.s), c.tac.formation).toEqual([])
      }
      m.finish(); T[0].score = n % 4; T[1].score = n % 3; if (f.ko && T[0].score === T[1].score) T[0].score++
      finishMatch(w, f, m); n++; c.board = Math.max(c.board, 60)
      if (n % 9 === 0) { const x = squad(w, id).filter(p => p.pos !== 'GK').sort((a, b) => b.ovr - a.ovr)[3], o = w.P.find(p => p && p.club >= 0 && p.club !== id && p.pos === x.pos && Math.abs(p.ovr - x.ovr) < 4); if (o) { const to = o.club; movePlayer(w, o, id, 1e4, o.wage, 2); movePlayer(w, x, to, 1e4, x.wage, 2) } }
    }
    advance(w); if (f || d % 10 === 0) expect(broken(w), `day ${w.day} of ${w.yr}`).toEqual([])
  }
  expect(n).toBeGreaterThan(L.length); expect(w.yr).toBe(y + yrs); expect(mend(w)).toBe(0) // nothing needed repair
}
