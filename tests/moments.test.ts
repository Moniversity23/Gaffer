import { describe, expect, it } from 'vitest'
import { answer } from '../src/world/life'
import { counsel, follow, mate, view } from '../src/world/help'
import { mail } from '../src/world/mail'
import { ago, moment, MOMENTS } from '../src/world/moments'
import { orderOn } from '../src/world/orders'
import { squad } from '../src/world/season'
import { career, until } from '../tools/season'

const bad = /undefined|NaN|null|\[object/, days = (m: { yr: number; day: number }) => m.yr * 364 + m.day
describe('small moments', () => {
  const w = career('own', 21), seen = new Map<string, number>(); let r = 5
  const sc = (h: boolean): [number, number] => { void h; r = (r * 7 + 3) % 11; return ([[2, 1], [0, 0], [1, 2], [3, 1], [1, 0], [0, 1], [2, 2], [1, 1], [2, 0], [1, 3], [4, 1]] as [number, number][])[r] }
  const all: typeof w.msg = [], ids = new Set<number>()
  it('a season brings a mix of letters, and none of a kind too soon', () => {
    until(w, () => { for (const m of w.msg) if (!ids.has(m.id)) { ids.add(m.id); all.push(m) } return false }, sc)
    const by = new Map<string, number[]>(); for (const m of all) { expect(`${m.title} ${m.body}`).not.toMatch(bad); expect(`${m.title} ${m.body}`).not.toMatch(/\b(\d)\1(st|nd|rd|th)\b/); if (m.k === 'event' && m.act) by.set(m.act.k, [...(by.get(m.act.k) ?? []), days(m)]) }
    for (const [k, L] of by) L.sort((a, b) => a - b).forEach((d, i) => i && expect(d - L[i - 1], k).toBeGreaterThan(k === 'minutes' ? 20 : 50))
    const kid = all.filter(m => m.act?.k === 'kid').sort((a, b) => days(a) - days(b)); kid.forEach((m, i) => i && days(m) - days(kid[i - 1]) < 150 && expect(m.act!.d.pid).not.toBe(kid[i - 1].act!.d.pid))
    expect(by.size).toBeGreaterThan(3); expect([...by.keys()].filter(k => MOMENTS.includes(k)).length).toBeGreaterThan(1)
  }, 90000)
  it('every one of them can happen, the assistant has a view, and every answer does something', () => {
    const base = career('own', 4), x = JSON.parse(JSON.stringify(base)) as typeof base, old = x.msg.slice(); x.me.w = 6; x.me.l = 6; if (x.yt) x.yt.rd = 5
    squad(x, x.user).forEach((p, i) => { p.st.ap = i % 3 ? 9 : 0; if (i % 5 === 0) p.age = 32; if (i % 7 === 1) { p.age = 18; p.pot = Math.max(p.pot, p.ovr + 9) } p.pers = i % 8 })
    for (let day = 30; day < 250 && seen.size < MOMENTS.length; day++) for (let s = 0; s < 40 && seen.size < MOMENTS.length; s++) {
      x.day = day; x.seed = s * 77 + 1; x.msg = old.slice()
      if (!moment(x)) continue; const k = x.msg[0].act!.k; if (seen.has(k)) continue; seen.set(k, day); const now = JSON.stringify(x), v = view(x, x.msg[0])!, O = x.msg[0].act!.opts; expect(v.t.length, k).toBeGreaterThan(20); expect(O.map(o => o.e), k).toContain(v.e); expect(`${x.msg[0].title} ${x.msg[0].body} ${O.map(o => o.t)}`).not.toMatch(bad)
      const out = O.map(o => { const y = JSON.parse(now) as typeof base, dice = JSON.stringify(y.rng), t = answer(y, y.msg[0].id, o.e); expect(t.length, `${k} ${o.e}`).toBeGreaterThan(12); expect(t).not.toMatch(bad); expect(JSON.stringify(y.rng)).toBe(dice); y.msg[0].act = null; const z = JSON.parse(now); z.msg[0].act = null; expect(JSON.stringify(y), `${k} ${o.e} changes something`).not.toBe(JSON.stringify(z)); for (const p of squad(y, y.user)) { expect(p.ovr).toBeLessThanOrEqual(Math.max(p.pot, base.P[p.id].ovr)); expect(Number.isFinite(p.mor + p.cond + p.sharp)).toBe(true) } return t }); expect(new Set(out).size, k).toBe(O.length)
    }
    expect([...seen.keys()].sort()).toEqual([...MOMENTS].sort())
  }, 90000)
  it('a man who has left can no longer be part of the answer', () => { const x = career('own', 4), p = squad(x, x.user)[2]; mail(x, 'event', 'a', 'b', { act: { k: 'exam', d: { pid: p.id }, done: '', opts: [{ t: 'x', e: 'ball' }] } }); p.club = -1; expect(ago(x, 'exam', p.id)).toBe(0); expect(view(x, x.msg[0])).toBeNull(); expect(answer(x, x.msg[0].id, 'ball')).toContain('left the club') })
  it('the assistant can give a young player his minutes with one tap', () => {
    const x = career('own', 4), c = x.C[x.user]; x.day = 120; mate(x)!.skill = 95; for (const l of x.comps) for (const r of l.table) if (r.t === c.id) r.p = 14; squad(x, x.user).forEach(p => (p.st.ap = 12)); const k = squad(x, x.user).filter(p => p.sq !== 2 && !c.xi.includes(p.id) && p.pos !== 'GK')[0]; k.age = 19; k.pot = Math.max(k.ovr + 3, c.str + 12); k.st.ap = 0; k.inj = 0; k.list = 0
    const t = counsel(x).find(t => t.act?.k === 'minutes')!; expect(t.who).toBe(k.id); follow(x, t); expect(orderOn(x, 'min', k.id)).toBeTruthy(); expect(counsel(x).some(t => t.act?.k === 'minutes' && t.who === k.id)).toBe(false)
  })
})
