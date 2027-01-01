// Keeps every number in a career a real number. One tap too many on "Train lighter" once turned a whole squad's energy into "not a number", and from
// there it ran into ratings, win chances and the pitch itself. This finds any such number, wherever it is, and puts a sensible one in its place.
import { clamp } from '../core/math'
import { hash } from '../core/rng'
import { FORMATIONS } from '../engine/tactics'
import { ATTRS, DEFAULT_TACTICS, type Tactics } from '../engine/types'
import { mail } from './mail'
import { fairWage, rate, value } from './ratings'
import { row, squad, tally, usual } from './season'
import { type Club, newSeason, type Player, type World } from './types'

export const ok = (v: unknown): v is number => typeof v === 'number' && v - v === 0
/** a number that may be missing, but never broken */
const fine = (v: unknown) => v === undefined || ok(v)
/** how hard you train: 0 light, 1 normal, 2 hard, and nothing else */
export const loadOf = (w: World): 0 | 1 | 2 => { const l = w.training?.load; return ok(l) ? (clamp(Math.round(l), 0, 2) as 0 | 1 | 2) : 1 }

/** a quick look at everything that changes from day to day: cheap enough to do before every save */
export function sick(w: World): boolean {
  const l = w.training.load; if (!(l === 0 || l === 1 || l === 2)) return true
  for (const p of w.P) if (p) { const s = p.st, x = p.cond + p.sharp + p.mor + p.ovr + p.pot + p.val + p.wage + p.age + p.inj + p.susp + s.rt + s.ap + s.g + s.min; if (x - x !== 0) return true }
  for (const c of w.C) { const x = c.cash + c.str + c.rep + c.fans + c.board + c.cap + c.ticket + c.debt; if (x - x !== 0) return true }
  for (const k of w.comps) for (const r of k.table) { const x = r.p + r.pts + r.gf + r.ga; if (x - x !== 0) return true }
  const m = w.me, x = m.rep + m.xp + m.gf + m.ga + m.w + m.d + m.l + w.day + w.yr; return x - x !== 0
}

/** every broken number in `o`, as a path. For the tests, and for finding out where one came from */
export function broken(o: unknown, max = 20): string[] {
  const out: string[] = [], go = (v: any, at: string) => { if (out.length >= max) return; if (typeof v === 'number') { if (!ok(v)) out.push(at) } else if (v && typeof v === 'object') { if (ArrayBuffer.isView(v)) { const a = v as unknown as Float64Array; for (let i = 0; i < a.length; i++) if (!ok(a[i])) { out.push(`${at}[${i}]`); return } } else for (const k in v) go(v[k], `${at}.${k}`) } }
  go(o, ''); return out
}

/** put right whatever is broken, and say how many numbers that were. Healthy careers are left exactly as they are */
export function mend(w: World): number {
  let n = 0
  const set = (o: any, k: string | number, d: number) => { if (!ok(o[k])) { o[k] = d; n++ } }, some = (o: any, k: string, d: number) => { if (!fine(o[k])) { o[k] = d; n++ } }, all = (o: any, d: Record<string, number>) => { for (const k in d) set(o, k, d[k]) }
  const list = (o: any, k: string) => { const a = o[k]; if (!Array.isArray(a)) { o[k] = []; n++ } else if (a.some(v => !ok(v))) { o[k] = a.filter(ok); n++ } }, rec = (o: any, k: string, d?: number) => { const r = (o[k] ??= {}); for (const i in r) if (!ok(r[i])) { if (d === undefined) delete r[i]; else r[i] = d; n++ } }
  set(w, 'yr', w.me?.career?.at?.(-1)?.yr ?? w.me?.start ?? 2035); set(w, 'day', 0); set(w, 'seed', 1); set(w.rng, 's', w.seed); const last = (L: { id: number }[]) => L.reduce((m, x) => (x && ok(x.id) ? Math.max(m, x.id) : m), 0) + 1
  set(w, 'pid', last(w.P)); set(w, 'mid', last(w.msg)); set(w, 'fid', last(w.fx))
  if (!w.training) { w.training = { focus: 'balanced', load: 1 }; n++ } if (w.training.load !== loadOf(w)) { w.training.load = loadOf(w); n++ }

  // the men
  for (const p of w.P) if (p) man(p)
  function man(p: Player) {
    if (!Array.isArray(p.a)) { p.a = []; n++ } if (p.a.length < ATTRS.length || p.a.some(v => !ok(v))) { const g = p.a.filter(ok), m = ok(p.ovr) ? p.ovr : g.length ? g.reduce((s, v) => s + v, 0) / g.length : 55; for (let i = 0; i < ATTRS.length; i++) if (!ok(p.a[i])) { p.a[i] = Math.round(m); n++ } }
    set(p, 'age', 24); set(p, 'ovr', Math.round(rate(p.a, p.pos))); set(p, 'pot', p.ovr); set(p, 'until', w.yr + 1); const c = w.C[p.club]
    all(p, { cond: 92, sharp: 65, mor: 65, inj: 0, susp: 0, clause: 0, caps: 0, cg: 0, pers: 0, li: 0, bd: 0, h: 180, w: 75, club: -1, role: 0, joined: w.yr, paid: 0, home: -1, wage: fairWage(p.ovr, p.age, ok(c?.rep) ? c.rep : 40), val: value(p.ovr, p.age, p.pot, p.until - w.yr) })
    if (!p.st) { p.st = newSeason(); n++ } set(p.st, 'ap', 0); all(p.st, { g: 0, as: 0, yc: 0, rc: 0, cs: 0, mom: 0, rt: p.st.ap * 6.7, min: p.st.ap * 80 })
    list(p, 'form'); list(p, 'trait'); list(p, 'log'); for (const h of p.hist) all(h, { yr: w.yr - 1, club: -1, ap: 0, g: 0, as: 0, av: 6.7, ovr: p.ovr })
    if (p.loan) all(p.loan, { from: p.club, until: w.day, opt: 0, share: 0 }); if (p.buy) { all(p.buy, { v: p.val, paid: 0, yr: p.joined, ovr: p.ovr, age: p.age }); some(p.buy, 'ap', 0) }
  }

  // the clubs
  const S = w.C.map(() => [] as Player[]); for (const p of w.P) if (p && p.club >= 0) S[p.club]?.push(p); for (const c of w.C) club(c)
  function club(c: Club) {
    const top = S[c.id].filter(p => p.sq !== 2).sort((a, b) => b.ovr - a.ovr).slice(0, 14), str = top.reduce((s, p) => s + p.ovr, 0) / Math.max(1, top.length)
    if (!c.fac) { c.fac = {} as Club['fac']; n++ } all(c.fac, { train: 3, youth: 3, med: 3, stad: 3, scout: 3 }); set(c, 'rep', clamp(Math.round((str - 45) * 1.9), 8, 95)); all(c, { str, cap: 5000, seed: hash(c.id, 7), fans: 60, board: 60, aim: 8, rival: -1, debt: 0 }); set(c, 'ticket', Math.max(1, usual(c))); some(c, 'due', 0); some(c, 'red', 0)
    if (!c.fin) { c.fin = { wk: [], season: {}, last: {} }; n++ } const wk = c.fin.wk.filter(r => Array.isArray(r) && r.every(ok)); if (wk.length !== c.fin.wk.length) { c.fin.wk = wk; n++ } rec(c.fin, 'season'); rec(c.fin, 'last')
    set(c, 'cash', Math.max(9e4, Math.round(S[c.id].reduce((s, p) => s + p.wage, 0) * 20))); all(c.mgr, { lvl: c.id === w.user ? 0 : 3, rep: c.rep, since: w.yr, seed: hash(c.id, 11) })
    if (c.tac && plan(c.tac)) n++; else if (!c.tac) { c.tac = { ...DEFAULT_TACTICS }; n++ } list(c, 'xi'); list(c, 'bench'); if (c.build && !(ok(c.build.day) && fine(c.build.wk))) { c.build = { k: c.build.k, day: w.day, wk: 4 }; n++ }
    const b = c.biz; if (b) { set(b, 'pull', 1); set(b, 'shop', 0); some(b, 'shopDay', w.yr * 364 + w.day + 7); rec(b, 'last'); const good = b.deals.filter(d => [d.wk, d.x, d.t, d.yrs, d.until].every(ok)); if (good.length !== b.deals.length) { b.deals = good; n++ } for (const k in b.offers) { const o = b.offers[k as 'shirt']; if (o && broken(o, 1).length) { delete b.offers[k as 'shirt']; n++ } } const cs = b.camps.filter(x => [x.from, x.to, x.q].every(ok) && fine(x.who)); if (cs.length !== b.camps.length) { b.camps = cs; n++ } if (b.pass && broken(b.pass, 1).length) { delete b.pass; n++ } if (b.old && broken(b.old, 1).length) { delete b.old; n++ } }
    if (c.tk) for (const k in c.tk) set(c.tk, k, 0); if (c.crest && !c.crest.every(ok)) { delete c.crest; n++ } for (const h of c.hon) set(h, 'yr', w.yr - 1)
  }
  for (const t of [...(w.habit ?? []), w.once?.was, w.once?.now]) if (t && plan(t as Tactics)) n++

  // results, and the tables that are made of them
  for (const f of w.fx) {
    all(f, { r: 0, day: w.day, hs: f.done ? hash(f.id, 1) % 3 : 0, as: f.done ? hash(f.id, 2) % 2 : 0, ph: 0, pa: 0, g: -1 }) // a lost score becomes an ordinary one
    if (f.done && f.ko && f.hs === f.as && f.ph === f.pa) f.ph = f.pa + 1
  }
  for (const k of w.comps) {
    all(k, { tier: 0, cur: 0, winner: -1, prize: 0 }); list(k, 'alive'); list(k, 'days'); if (k.table.some(r => ![r.p, r.w, r.d, r.l, r.gf, r.ga, r.pts].every(ok))) { k.table = k.teams.map(row); for (const f of w.fx) if (f.c === k.id && f.done) tally(k.table, f); n++ }
  }

  // you, your staff and everybody else
  const m = w.me; if (m) { all(m, { age: 40, rep: 30, xp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, diff: 2, sacked: 0, start: w.yr, streak: 0, best: 0, seed: 1 }); some(m, 'cos', 0); if (m.coy) m.coy = m.coy.filter(x => ok(x?.yr) && ok(x?.club)); for (const x of m.career) all(x, { yr: w.yr - 1, club: w.user, pos: 8, w: 0, d: 0, l: 0 }); for (const x of m.tro) all(x, { yr: w.yr - 1, club: w.user }) }
  for (const s of [...w.staff, ...w.staffPool]) { all(s, { skill: 45, wage: 500, until: w.yr + 1 }); set(s, 'pot', s.skill); if (s.job && broken(s.job, 1).length) { s.job = null; n++ } }
  rec(w, 'know'); rec(w, 'rel'); rec(w, 'tseen'); rec(w, 'acad', 0); rec(w, 'ntr', 60); rec(w, 'coef', 10); list(w, 'short'); list(w, 'lastXI')
  if (w.dl && (broken(w.dl, 1).length || !Array.isArray(w.dl.hand) || !Array.isArray(w.dl.go) || !w.dl.no)) { delete w.dl; n++ }
  for (const k in w.rec) if (!ok(w.rec[k]?.v)) { delete w.rec[k]; n++ }
  const drop = <T,>(L: T[]) => { const g = L.filter(x => !broken(x, 1).length); if (g.length !== L.length) n += L.length - g.length; return g }
  w.bids = drop(w.bids); w.sold = drop(w.sold ?? []); w.offers = drop(w.offers); w.news = drop(w.news); w.awards = drop(w.awards); w.hof = drop(w.hof); if (w.dd && broken(w.dd, 1).length) { w.dd = null; n++ } if (w.gala && broken(w.gala, 1).length) { delete w.gala; n++ } if (w.young && broken(w.young, 1).length) { delete w.young; n++ } if (w.rev && broken(w.rev, 1).length) { delete w.rev; n++ } if (w.room && broken(w.room, 1).length) { w.room = null; n++ }
  for (const x of w.msg) { all(x, { day: w.day, yr: w.yr, who: -1, club: -1 }); if (x.act && broken(x.act, 1).length) { x.act = null; n++ } } // an offer with a broken price is not an offer
  if (w.foe) { all(w.foe, { heat: 40, yr: w.yr, day: w.day, lvl: 3, seed: 1 }); if (!w.foe.h?.every?.(ok)) { w.foe.h = [0, 0, 0]; n++ } w.foe.log = drop(w.foe.log); w.foe.said = drop(w.foe.said) }
  if (w.yt && broken(w.yt, 1).length) { delete w.yt; n++ } if (w.did && broken(w.did, 1).length) { delete w.did; n++ } if (w.xr) rec(w, 'xr') // the youth coach draws up a new season, and the assistant looks at the team again
  if (w.yts) w.yts = drop(w.yts); if (w.xt) w.xt = drop(w.xt); if (w.ord) w.ord = drop(w.ord)
  all(w.prefs, { vol: 0.8, com: 0.8, crowd: 0.8, len: 1 })

  // anything left that nobody thought of
  const rest = (o: any) => { for (const k in o) { const v = o[k]; if (typeof v === 'number') { if (!ok(v)) { o[k] = 0; n++ } } else if (v && typeof v === 'object') rest(v) } }; rest(w)
  return n
}
/** true when something in a plan had to be put right */
function plan(t: Tactics): boolean {
  let hit = false; for (const k in DEFAULT_TACTICS) { const d = (DEFAULT_TACTICS as any)[k]; if (typeof d === 'number' && k in t && !ok((t as any)[k])) { (t as any)[k] = d; hit = true } }
  if ('formation' in t && !FORMATIONS[t.formation]) { t.formation = '4-3-3'; hit = true } if (t.moves && broken(t.moves, 1).length) { delete t.moves; hit = true } return hit
}

/** a career that was damaged, opened again: put right, with a letter that says so */
export function healAll(w: World): number {
  const men = w.user >= 0 ? squad(w, w.user).filter(p => ![p.cond, p.sharp, p.mor].every(ok)).length : 0, n = mend(w); if (!n) return 0
  if (men && !w.over && w.C[w.user]) mail(w, 'medical', 'Your team is back', `A fault in the game had wiped the energy of ${men} of your players, so nobody could take the field. It is repaired: everybody is rested and ready, and your results, money and contracts are as you left them.`, { from: 'Assistant' })
  return n
}
