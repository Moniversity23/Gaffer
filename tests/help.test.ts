import { describe, expect, it } from 'vitest'
import { FORMATIONS } from '../src/engine/tactics'
import { counsel, follow, helpDay, mate, planFor, planOver, surprise, swaps, takers, targets, trade, usualPlan, view, weakSpot } from '../src/world/help'
import { outlook } from '../src/world/books'
import { advance, inDays, nextFx } from '../src/world/game'
import { worth } from '../src/world/market'
import { squad } from '../src/world/season'
import { career, until, win } from '../tools/season'

const with_ = (club: number | 'own' = 0, seed = 7, skill = 80) => { const w = career(club, seed); mate(w)!.skill = skill; mate(w)!.until = 99999; return w }
describe('picking the team', () => {
  it('offers only men who can play there, best first, and trades cleanly', () => {
    const w = with_(), c = w.C[0], F = FORMATIONS[c.tac.formation]; F.forEach((s, i) => { const T = takers(w, i); expect(T.length).toBeGreaterThan(0); for (const x of T) { expect(c.xi.includes(x.p.id)).toBe(false); expect(x.p.pos === 'GK').toBe(s.pos === 'GK') } for (let j = 1; j < T.length; j++) expect(T[j].v).toBeLessThanOrEqual(T[j - 1].v) })
    const i = F.findIndex(s => s.pos !== 'GK'), on = takers(w, i).find(x => x.bench)!.p.id, off = c.xi[i], n = c.bench.length; trade(w, i, on); expect(c.xi[i]).toBe(on); expect(c.bench).toContain(off); expect(c.bench).not.toContain(on); expect(c.bench.length).toBe(n); expect(new Set([...c.xi, ...c.bench]).size).toBe(11 + n)
    const far = squad(w, 0).find(p => !c.xi.includes(p.id) && !c.bench.includes(p.id) && p.pos !== 'GK')!; trade(w, i, far.id); expect(c.xi[i]).toBe(far.id); expect(new Set(c.xi).size).toBe(11)
  })
  it('sees who is hurt first, and one tap puts it right', () => {
    const w = with_(), c = w.C[0], p = w.P[c.xi[9]]; p.inj = 20; const X = swaps(w), s = X.find(x => x.i === 9)!; expect(s.why).toBe('out'); expect(X[0].i).toBe(9); until(w, x => { const f = nextFx(x); return !!f && f.day - x.day < 5 }, win); p.inj = 20; c.xi[9] = p.id; const t = counsel(w).find(t => t.act?.k === 'swap' || t.act?.k === 'best')!; expect(t).toBeTruthy(); follow(w, t); expect(c.xi.includes(p.id)).toBe(false); expect(new Set(c.xi).size).toBe(11)
  })
  it('thinks of the day of the match, not of today', () => {
    const w = with_(0, 9); until(w, x => { const f = nextFx(x); return !!f && f.day - x.day >= 5 && x.day > 30 }, win); const c = w.C[0], f = nextFx(w)!, n = f.day - w.day
    for (const id of c.xi) w.P[id].cond = 64; const hurt = w.P[c.xi[9]]; hurt.inj = 2; hurt.injN = 'knock'; const then = c.xi.map(id => inDays(w, w.P[id], n)), was = [...c.xi]
    expect(then.every(p => p.inj === 0 && p.cond > 74)).toBe(true); expect(swaps(w).some(x => x.why === 'tired')).toBe(false); expect(swaps(w).some(x => x.off?.id === hurt.id && x.why === 'out')).toBe(false)
    while (w.day < f.day) advance(w); was.forEach((id, i) => { const p = w.P[id]; if (p.inj <= 0 && p.club === 0) expect(Math.abs(p.cond - then[i].cond)).toBeLessThan(1.5) })
  })
  it('puts a new man where he helps most, and is quiet once the best team is picked', () => {
    for (const id of [0, 100, 200] as const) { const w = with_(id, 11, 95), c = w.C[id]; c.xi = [...c.xi].reverse(); const X = swaps(w); for (let i = 1; i < X.length; i++) expect(X[i].now - X[i].was).toBeLessThanOrEqual(X[i - 1].now - X[i - 1].was + 1e-9); expect(new Set(X.map(x => x.on.id)).size).toBe(X.length); follow(w, { act: { n: '', k: 'best' } } as any); expect(swaps(w).length).toBeLessThan(2) }
  })
})
describe('the plan for one match', () => {
  it('goes away after the match, and keeps what you changed yourself', () => {
    const w = with_(), c = w.C[0], was = { ...c.tac }; planFor(w, { press: was.press === 2 ? 0 : 2, line: was.line === 0 ? 1 : 0 } as any); expect(c.tac).not.toEqual(was); planFor(w, { line: was.line } as any); planOver(w); expect(c.tac).toEqual(was); expect(w.once).toBeUndefined()
    planFor(w, { press: was.press === 2 ? 0 : 2 } as any); c.tac = { ...c.tac, tempo: (was.tempo === 2 ? 0 : 2) as any }; planOver(w); expect(c.tac.press).toBe(was.press); expect(c.tac.tempo).not.toBe(was.tempo)
  })
  it('the others learn how you play, and a new shape takes them by surprise', () => { const w = with_(); until(w, x => (x.habit?.length ?? 0) >= 4, win); expect(surprise(w)).toBe(false); const c = w.C[0], f = usualPlan(w).formation; expect(f).toBe(c.tac.formation); c.tac = { ...c.tac, formation: (Object.keys(FORMATIONS) as any[]).find(k => k !== f) }; expect(surprise(w)).toBe(true) }, 60000)
})
describe('what the assistant says', () => {
  it('without one, the only advice is to get one', () => { const w = career('own'); w.staff = w.staff.filter(s => s.kind !== 'assistant'); const T = counsel(w); expect(T.length).toBe(1); expect(T[0].k).toBe('hire'); expect(view(w, w.msg[0])).toBe(null) })
  it('has something sensible to say all season, the most pressing thing first', () => {
    for (const id of [0, 100, 'own'] as const) { const w = with_(id), seen = new Set<string>(); until(w, () => false, win, () => { if (w.day % 5) return; const T = counsel(w); expect(T.length).toBeGreaterThan(0); expect(T.length).toBeLessThanOrEqual(8); T.forEach((t, i) => { seen.add(t.k.replace(/\d+$/, '')); expect(`${t.t} ${t.b}`).not.toMatch(/undefined|NaN|null|Infinity/); if (i) expect(t.n).toBeLessThanOrEqual(T[i - 1].n) }) }); expect(seen.size, [...seen].join()).toBeGreaterThan(5) }
  }, 120000)
  it('takes the cheaper of two men who are just as good', () => {
    const w = with_(0), L = targets(w, 'CM', 70, 3); expect(L.length).toBe(3); const best = L[0].p, twin = { ...best, id: w.P.length, f: 'Twin', club: -1, until: w.yr, val: best.val }; w.P.push(twin as any); const T = targets(w, 'CM', 70, 3); if (best.club >= 0) expect(T.findIndex(x => x.p === (twin as any))).toBeLessThan(T.findIndex(x => x.p === best) < 0 ? 3 : T.findIndex(x => x.p === best))
  })
  it('names men you can really pay for, in the place you need', () => { const w = with_(100), c = w.C[100], s = weakSpot(w); if (s) for (const t of targets(w, s.pos, s.best, 5)) { expect(t.ask).toBeLessThan(c.cash); expect(t.p.ovr).toBeGreaterThan(s.best); expect(outlook(w, c).left * t.wage).toBeLessThan(c.cash + 1e9) } for (const p of ['ST', 'CB', 'LB', 'RM'] as const) expect(targets(w, p, 50, 3).length).toBeGreaterThan(0) })
  it('judges an offer by what the man is worth', () => {
    const w = with_(), p = squad(w, 0, 0).sort((a, b) => a.ovr - b.ovr)[2]; p.list = 1; p.age = 28; p.want = '' as any; const m = (fee: number) => ({ id: 1, act: { k: 'bid', d: { pid: p.id, fee }, done: '', opts: [{ t: '', e: 'yes' }, { t: '', e: 'more' }, { t: '', e: 'no' }] } }) as any, v = worth(w, p); expect(view(w, m(v * 1.4))!.e).toBe('yes'); expect(view(w, m(v * 0.4))!.e).not.toBe('yes')
  })
  it('does the jobs you hand over, and nothing you kept', () => {
    const w = with_(0, 8, 90), c = w.C[0]; w.help = { train: 1, renew: 1, mail: 1 } as any; const n0 = squad(w, 0).length; for (const p of squad(w, 0)) p.tr = ''; w.day = 7 * Math.ceil(w.day / 7); helpDay(w); expect(squad(w, 0).filter(p => p.age < 23).every(p => !!p.tr)).toBe(true)
    const w2 = with_(0, 8, 90); w2.help = undefined; for (const p of squad(w2, 0)) p.tr = ''; helpDay(w2); expect(squad(w2, 0).every(p => !p.tr)).toBe(true); const was = c.cash; for (let i = 0; i < 90; i++) if (advance(w) === 'season') break; expect(squad(w, 0).length).toBeGreaterThan(n0 - 6); expect(c.cash).toBeGreaterThan(was * 0.4); expect(mate(w)).toBeTruthy()
  }, 60000)
})
