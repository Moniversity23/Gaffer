import { clamp } from '../core/math'
import { chance, gauss, int, pick, rnd, shuffle, weighted } from '../core/rng'
import { FORMATIONS, familiarity } from '../engine/tactics'
import type { Pos } from '../engine/types'
import { lift } from './biz'
import { does } from './build'
import { gateNet, takings } from './books'
import { at } from './ratings'
import { type Club, type Comp, COUNTRY, type Fixture, NATS, type Nat, newSeason, type Player, type Row, type World } from './types'

export const SAT = (wk: number) => wk * 7 + 5, WED = (wk: number) => wk * 7 + 2
export const END_DAY = 45 * 7 + 1
const BREAKS = [9, 14, 30]
const LEAGUE_WK: number[] = [], CUP_WK = [8, 15, 21, 27, 44], CC_WK = [6, 8, 11, 13, 16, 18, 24, 28, 33, 43], SH_WK = [7, 12, 25, 34, 42]
for (let k = 4; LEAGUE_WK.length < 30; k++) if (!BREAKS.includes(k) && !CUP_WK.includes(k)) LEAGUE_WK.push(k)
export const intlWeek = (wk: number) => BREAKS.includes(wk)
/** the last days of the two windows: Mondays without a match, played hour by hour */
export const DEADLINE = [63, 182]
export const windowOpen = (d: number) => d <= 63 || (d >= 147 && d <= 182)
export const windowDays = (d: number) => (d <= 63 ? 64 - d : d >= 147 && d <= 182 ? 183 - d : d < 147 ? -(147 - d) : -(364 - d))
/** the doors shut at eleven on the last day, so that evening nobody can be bought or sold any more */
const shutNow = (w: World) => !!w.dd?.end && w.dd.yr === w.yr && w.dd.day === w.day
export const canTrade = (w: World) => windowOpen(w.day) && !shutNow(w)
export const tradeDays = (w: World) => (shutNow(w) ? windowDays(w.day + 1) - 1 : windowDays(w.day))
/** The first day of a season is the Monday nearest to 1 July, so the dates shown are real ones. */
const DAY = 864e5, day0 = (yr: number) => { const t = Date.UTC(yr, 6, 1), d = (new Date(t).getUTCDay() + 6) % 7; return t - (d > 3 ? d - 7 : d) * DAY }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function dateStr(d: number, yr: number, long = false) { const x = new Date(day0(yr) + d * DAY), s = `${x.getUTCDate()} ${MON[x.getUTCMonth()]}`; return long ? `${WD[x.getUTCDay()]} ${s} ${x.getUTCFullYear()}` : s }
export const yearOf = (d: number, yr: number) => new Date(day0(yr) + d * DAY).getUTCFullYear()
export const seasonName = (yr: number) => `${yr}/${String((yr + 1) % 100).padStart(2, '0')}`

export const squad = (w: World, c: number, sq?: 0 | 1 | 2) => { const o: Player[] = []; w.P.forEach(p => { if (p && p.club === c && (sq === undefined || p.sq === sq)) o.push(p) }); return o }
/** season-long index so we never scan 6,000 players for one squad */
export function rosters(w: World): Player[][] { const o: Player[][] = w.C.map(() => []); w.P.forEach(p => { if (p && p.club >= 0) o[p.club].push(p) }); return o }

export const row = (t: number): Row => ({ t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })
export const sortTable = (t: Row[]) => [...t].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.t - b.t)
export const fxAdd = (w: World, c: number, r: number, day: number, h: number, a: number, ko: 0 | 1 = 0, n: 0 | 1 = 0, g = -1) => { const f: Fixture = { id: w.fid++, c, r, day, h, a, hs: 0, as: 0, done: 0, ko, n, ph: 0, pa: 0, g }; w.fx.push(f); return f }

function roundRobin(ids: number[]): [number, number][][] { const n = ids.length, a = [...ids], R: [number, number][][] = []; for (let r = 0; r < n - 1; r++) { const m: [number, number][] = []; for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; m.push((r + i) % 2 ? [x, y] : [y, x]) } R.push(m); a.splice(1, 0, a.pop()!) } return [...R, ...R.map(m => m.map(([x, y]) => [y, x] as [number, number]))] }

/** build every competition for the season from where clubs finished last time */
export function newSeasonComps(w: World, qual?: { cc: number[]; sh: number[] }) {
  const r = w.rng; w.comps = []; w.fx = []
  const add = (c: Omit<Comp, 'id' | 'table' | 'groups' | 'cur' | 'alive' | 'winner'>) => { const k: Comp = { ...c, id: w.comps.length, table: c.teams.map(row), groups: [], cur: 0, alive: [...c.teams], winner: -1 }; w.comps.push(k); return k }
  for (const nat of Object.keys(NATS) as Nat[]) for (const t of [1, 2]) {
    const teams = w.C.filter(c => c.nat === nat && c.tier === t).map(c => c.id), c = add({ k: 'league', name: t === 1 ? NATS[nat].l1 : NATS[nat].l2, nat, tier: t, teams, rounds: [], days: LEAGUE_WK.map(SAT), prize: Math.round(NATS[nat].tv * (t === 1 ? 4.2e7 : 6e6)) })
    roundRobin(shuffle(r, [...teams])).forEach((m, i) => m.forEach(([h, a]) => fxAdd(w, c.id, i, SAT(LEAGUE_WK[i]) + (i % 3 === 2 ? 1 : 0), h, a)))
  }
  for (const nat of Object.keys(NATS) as Nat[]) { const teams = w.C.filter(c => c.nat === nat).map(c => c.id), c = add({ k: 'cup', name: NATS[nat].cup, nat, tier: 0, teams, rounds: ['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'], days: CUP_WK.map(k => SAT(k) + 1), prize: Math.round(NATS[nat].tv * 6e6) }); drawKO(w, c) }
  const q = qual ?? firstQual(w)
  const cc = add({ k: 'champ', name: 'World Champions Cup', nat: '', tier: 0, teams: q.cc, rounds: ['Matchday 1', 'Matchday 2', 'Matchday 3', 'Matchday 4', 'Matchday 5', 'Matchday 6', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'], days: CC_WK.map(WED), prize: 4.5e7 })
  // seeded groups: one club from each pot, avoiding compatriots when possible
  const pots = [...q.cc].sort((a, b) => w.C[b].rep - w.C[a].rep); cc.groups = Array.from({ length: 8 }, () => [])
  for (let p = 0; p < 4; p++) for (const t of shuffle(r, pots.slice(p * 8, p * 8 + 8))) { const g = cc.groups.filter(x => x.length === p).sort((a, b) => a.filter(y => w.C[y].nat === w.C[t].nat).length - b.filter(y => w.C[y].nat === w.C[t].nat).length)[0]; g.push(t) }
  cc.groups.forEach((g, gi) => roundRobin(g).forEach((m, i) => m.forEach(([h, a]) => fxAdd(w, cc.id, i, WED(CC_WK[i]) - (gi % 2), h, a, 0, 0, gi))))
  const sh = add({ k: 'shield', name: 'Continental Shield', nat: '', tier: 0, teams: q.sh, rounds: ['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'], days: SH_WK.map(k => WED(k) + 1), prize: 1.4e7 }); drawKO(w, sh)
  for (const c of w.C) { c.form = []; c.fin.last = c.fin.season; c.fin.season = {}; const lg = w.C.filter(x => x.nat === c.nat && x.tier === c.tier).sort((a, b) => b.str - a.str); c.aim = lg.findIndex(x => x.id === c.id) + 1 }
  w.P.forEach(p => { if (p) p.st = newSeason() })
}
function firstQual(w: World) { const nats = [...(Object.keys(NATS) as Nat[])].sort((a, b) => w.coef[b] - w.coef[a]); return qualify(w, nats.map(n => w.C.filter(c => c.nat === n && c.tier === 1).sort((a, b) => b.rep - a.rep).map(c => c.id))) }
/** coefficient places: the better a country's clubs do abroad, the more of them get in */
export function qualify(w: World, order: number[][]): { cc: number[]; sh: number[] } { const cc: number[] = [], sh: number[] = [], sl = [5, 5, 4, 4, 4, 4, 3, 3], s2 = [4, 4, 4, 4, 4, 4, 4, 4]; order.forEach((o, i) => { cc.push(...o.slice(0, sl[i])); sh.push(...o.slice(sl[i], sl[i] + s2[i])) }); void w; return { cc, sh } }
export const natOrder = (w: World) => [...(Object.keys(NATS) as Nat[])].sort((a, b) => w.coef[b] - w.coef[a])

export function drawKO(w: World, c: Comp) {
  const base = c.k === 'champ' ? 6 : 0, r = c.cur, day = c.days[r]
  const t = shuffle(w.rng, [...c.alive]); if (c.k === 'cup' && r === 0) t.sort((a, b) => w.C[a].tier - w.C[b].tier)
  const n = t.length, fin = n === 2
  for (let i = 0; i < n / 2; i++) { let h = t[i], a = t[n - 1 - i]; if (c.k === 'cup' && w.C[h].tier < w.C[a].tier) [h, a] = [a, h]; fxAdd(w, c.id, r, day, h, a, 1, fin ? 1 : 0) }
  void base
}
/** move knock-out rounds along once every tie is settled */
export function advanceComp(w: World, c: Comp) {
  if (c.winner >= 0) return // the cup has been handed over
  const now = w.fx.filter(f => f.c === c.id && f.r === c.cur); if (!now.length || now.some(f => !f.done)) return
  if (c.k === 'champ' && c.cur < 6) { c.cur++; if (c.cur === 6) { c.alive = c.groups.flatMap((_, g) => groupTable(w, c, g).slice(0, 2).map(x => x.t)); drawKO(w, c) } return }
  c.alive = now.map(f => winner(f)); const lose = now.map(f => (winner(f) === f.h ? f.a : f.h))
  const share = [0.02, 0.04, 0.08, 0.16, 0.3], ri = c.k === 'champ' ? c.cur - 6 + 1 : c.cur; lose.forEach(l => money(w, w.C[l], 'Prize money', c.prize * share[ri]))
  if (c.k === 'champ' || c.k === 'shield') c.alive.forEach(t => { w.coef[w.C[t].nat] += c.k === 'champ' ? 0.6 : 0.3 })
  if (c.alive.length === 1) { c.winner = c.alive[0]; trophy(w, c.winner, c); return }
  c.cur++; drawKO(w, c)
}
export function trophy(w: World, t: number, c: Comp) {
  const cl = w.C[t]; cl.hon.push({ yr: w.yr, c: c.name }); money(w, cl, 'Prize money', c.prize); cl.rep = clamp(cl.rep + (c.k === 'champ' ? 3 : c.k === 'league' ? (c.tier === 1 ? 2 : 1) : 1), 5, 99); cl.fans = clamp(cl.fans + 10, 0, 100)
  w.news.unshift({ day: w.day, yr: w.yr, t: `${cl.name} win the ${c.name}`, k: 'trophy', c: t, p: -1 })
  if (t === w.user) { w.me.tro.push({ yr: w.yr, c: c.name, club: t }); w.me.rep = clamp(w.me.rep + (c.k === 'champ' ? 10 : c.k === 'league' && c.tier === 1 ? 7 : 4), 0, 100); w.me.xp += 400 }
}
export const winner = (f: Fixture) => (f.hs !== f.as ? (f.hs > f.as ? f.h : f.a) : f.ph > f.pa ? f.h : f.a)
export function groupTable(w: World, c: Comp, g: number): Row[] { const T = c.groups[g].map(row); for (const f of w.fx) if (f.c === c.id && f.g === g && f.done) tally(T, f); return sortTable(T) }
export function tally(T: Row[], f: Fixture) { const h = T.find(x => x.t === f.h), a = T.find(x => x.t === f.a); if (!h || !a) return; h.p++; a.p++; h.gf += f.hs; h.ga += f.as; a.gf += f.as; a.ga += f.hs; if (f.hs > f.as) { h.w++; a.l++; h.pts += 3 } else if (f.hs < f.as) { a.w++; h.l++; a.pts += 3 } else { h.d++; a.d++; h.pts++; a.pts++ } }
export const compLabel = (c: Comp, f: Fixture) => (c.k === 'league' ? `${c.name} · Matchday ${f.r + 1}` : c.k === 'friendly' ? 'Pre-season friendly' : `${c.name} · ${c.rounds[f.r] ?? ''}`)

export function money(w: World, c: Club, cat: string, amt: number) { amt = Math.round(amt); c.cash += amt; c.fin.season[cat] = (c.fin.season[cat] ?? 0) + amt }

// ───────── line-ups ─────────
export const fit = (p: Player) => p.inj <= 0 && p.susp <= 0
export const eff = (p: Player, pos: Pos) => { const f = p.pos === pos ? 1 : p.alt.includes(pos) ? Math.max(0.95, familiarity(p.pos, pos)) : familiarity(p.pos, pos); return p.ovr * (0.42 + 0.58 * f) * (0.7 + 0.3 * Math.min(1, p.cond / 88)) * (0.96 + 0.04 * (p.sharp / 100)) }
export function pickXI(list: Player[], formation: string, keep = 0): { xi: number[]; bench: number[] } {
  const slots = FORMATIONS[formation], all = list.filter(fit), av = all.filter(p => p.sq !== 2 || p.ovr > 58); if (av.length < 14) av.push(...all.filter(p => !av.includes(p)).sort((a, b) => (a.pos === 'GK' ? 1 : 0) - (b.pos === 'GK' ? 1 : 0) || b.ovr - a.ovr).slice(0, 14 - av.length)); const xi = new Array(11).fill(0), used = new Set<number>()
  const V = av.map(p => slots.map(s => eff(p, s.pos) + (keep && p.role ? 0.5 : 0)))
  for (let n = 0; n < 11; n++) { let b = -1, bi = 0, bs = 0; for (let s = 0; s < 11; s++) { if (xi[s]) continue; let m1 = -1, m2 = -1, mi = -1; for (let i = 0; i < av.length; i++) { if (used.has(i)) continue; const v = V[i][s]; if (v > m1) { m2 = m1; m1 = v; mi = i } else if (v > m2) m2 = v } if (mi < 0) continue; const reg = m1 - Math.max(0, m2) + m1 * 0.02; if (reg > b) { b = reg; bi = mi; bs = s } } if (b < 0) break; xi[bs] = av[bi].id; used.add(bi) }
  const rest = av.filter((_, i) => !used.has(i)).sort((a, b) => b.ovr * (0.6 + b.cond / 250) - a.ovr * (0.6 + a.cond / 250)), bench: number[] = []; const gk = rest.find(p => p.pos === 'GK'); if (gk) bench.push(gk.id)
  for (const p of rest) { if (bench.length >= 9) break; if (p !== gk && p.pos !== 'GK') bench.push(p.id) }
  return { xi, bench }
}
/** how strong an eleven is going forward and at the back. `see` shows the men as they will be on another day. */
export function strength(w: World, xi: number[], formation: string, see: (p: Player) => Player = p => p) {
  const slots = FORMATIONS[formation]; let at_ = 0, aw = 0, df = 0, dw = 0
  xi.forEach((id, i) => { const p = w.P[id], s = slots[i], o = p ? eff(see(p), s.pos) : 40, a = s.pos === 'GK' ? 0 : 0.12 + s.x * 0.9, d = s.pos === 'GK' ? 1.7 : 1.05 - s.x * 0.8; at_ += o * a; aw += a; df += o * d; dw += d }); return { att: at_ / aw, def: df / dw }
}

// ───────── statistical match for clubs you are not playing — tuned to give the same scorelines the full engine gives ─────────
const pois = (w: World, l: number) => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(w.rng) } while (p > L); return k - 1 }
export interface QuickOut { sc: { p: number; as: number; m: number; t: 0 | 1 }[] }
export function quick(w: World, f: Fixture, R: Player[][]): QuickOut {
  const H = w.C[f.h], A = w.C[f.a], r = w.rng, sel = [H, A].map(c => pickXI(R[c.id], c.tac.formation)), S = sel.map((s, i) => strength(w, s.xi, [H, A][i].tac.formation)), out: QuickOut = { sc: [] }
  const ha = f.n ? 0 : 0.17, lv = (H.mgr.lvl - A.mgr.lvl) * 0.045, day = gauss(r) * 0.16, men = (H.tac.mentality + A.tac.mentality) * 0.05
  const lh = clamp(1.3 * Math.exp(0.062 * (S[0].att - S[1].def) + ha + lv + day + men), 0.08, 6.5), la = clamp(1.3 * Math.exp(0.062 * (S[1].att - S[0].def) - ha * 0.45 - lv - day + men), 0.08, 6.5)
  f.hs = pois(w, lh); f.as = pois(w, la)
  if (f.ko && f.hs === f.as) { f.hs += pois(w, lh * 0.3); f.as += pois(w, la * 0.3); if (f.hs === f.as) { do { f.ph = int(r, 2, 5); f.pa = int(r, 2, 5) } while (f.ph === f.pa) } }
  f.done = 1
  sel.forEach((s, t) => {
    const g = t ? f.as : f.hs, ga = t ? f.hs : f.as, won = g > ga ? 1 : g === ga ? 0 : -1, P = s.xi.map(i => w.P[i]).filter(Boolean), subs = s.bench.slice(1, 5).map(i => w.P[i]).filter(Boolean)
    const wt = (p: Player) => ({ ST: 6.4, LW: 4.6, RW: 4.6, AM: 4, LM: 3, RM: 3, CM: 2.2, DM: 1, CB: 0.9, LB: 0.6, RB: 0.6, GK: 0.001 })[p.pos] * (at(p, 'fin') / 60) ** 2.2
    const wa = (p: Player) => ({ AM: 6, LW: 5, RW: 5, LM: 4.5, RM: 4.5, CM: 4, ST: 3, LB: 2.4, RB: 2.4, DM: 1.6, CB: 0.5, GK: 0.05 })[p.pos] * (at(p, 'vis') / 60) ** 2
    const go = new Map<number, number>(), as = new Map<number, number>()
    for (let k = 0; k < g; k++) { const p = weighted(r, P, wt), q = chance(r, 0.74) ? weighted(r, P.filter(x => x !== p), wa) : null; go.set(p.id, (go.get(p.id) ?? 0) + 1); if (q) as.set(q.id, (as.get(q.id) ?? 0) + 1); out.sc.push({ p: p.id, as: q?.id ?? -1, m: int(r, 1, 93), t: t as 0 | 1 }) }
    for (const p of P) { const G = go.get(p.id) ?? 0, a = as.get(p.id) ?? 0, back = ['GK', 'CB', 'LB', 'RB'].includes(p.pos), rt = clamp(6.55 + won * 0.3 + G * 0.95 + a * 0.6 + (back ? (ga === 0 ? 0.6 : -0.18 * (ga - 1)) : 0) + (p.ovr - 70) * 0.012 + gauss(r) * 0.42, 3.5, 10); played(w, p, rt, G, a, 90, ga === 0 && back); if (chance(r, 0.13)) { p.st.yc++; if (p.st.yc % 5 === 0) p.susp = 1 } else if (chance(r, 0.0045)) { p.st.rc++; p.susp = int(r, 1, 3) } if (chance(r, 0.0065 * (p.trait.includes(13) ? 2 : 1) * (1.25 - w.C[p.club >= 0 ? p.club : 0].fac.med * 0.05))) injure(w, p) }
    for (const p of subs) if (chance(r, 0.8)) played(w, p, clamp(6.4 + won * 0.15 + gauss(r) * 0.3, 4, 9), 0, 0, 24, false)
  })
  return out
}
export function played(w: World, p: Player, rt: number, g: number, a: number, min: number, cs: boolean) { const s = p.st; s.ap++; s.g += g; s.as += a; s.rt += rt; s.min += min; if (cs) s.cs++; p.form.push(Math.round(rt * 10) / 10); if (p.form.length > 6) p.form.shift(); p.cond = clamp(p.cond - (min / 90) * (34 - at(p, 'sta') * 0.2), 25, 100); p.sharp = clamp(p.sharp + (min / 90) * 11, 0, 100); p.mor = clamp(p.mor + (rt - 6.6) * 1.6, 0, 100); if (rt >= 9) s.mom++; void w }
const INJ: [string, number, number, number][] = [['Bruised ribs', 4, 10, 20], ['Twisted ankle', 8, 24, 22], ['Hamstring strain', 14, 38, 20], ['Groin strain', 10, 28, 12], ['Calf strain', 10, 26, 12], ['Knee ligament damage', 45, 110, 6], ['Broken foot', 50, 95, 3], ['Concussion', 6, 12, 6], ['Cruciate ligament rupture', 170, 270, 1.6]]
export function injure(w: World, p: Player) { const k = weighted(w.rng, INJ, x => x[3]), med = p.club >= 0 ? w.C[p.club].fac.med : 3; p.inj = Math.max(3, Math.round(int(w.rng, k[1], k[2]) * does.hurt(med))); p.injN = k[0] }

/** result into tables, form, gate receipts */
export function book(w: World, f: Fixture) {
  const c = w.comps[f.c], H = w.C[f.h], A = w.C[f.a]
  if (c.k === 'league') { tally(c.table, f); const big = Math.abs(H.rep - A.rep) < 8; void big }
  const s = f.hs - f.as || (f.ph - f.pa); H.form.push(s > 0 ? 'W' : s < 0 ? 'L' : 'D'); A.form.push(s < 0 ? 'W' : s > 0 ? 'L' : 'D'); if (H.form.length > 6) H.form.shift(); if (A.form.length > 6) A.form.shift()
  if (c.k !== 'friendly') for (const [x, y, d] of [[H, A, f.hs - f.as], [A, H, f.as - f.hs]] as const) x.fans = clamp(x.fans + (d > 0 ? 1.2 + (y.id === x.rival ? 4 : 0) + Math.max(0, (y.rep - x.rep) * 0.05) : d < 0 ? -1.4 - (y.id === x.rival ? 4 : 0) - Math.max(0, (x.rep - y.rep) * 0.06) : -0.1), 0, 100)
  if (!f.n) { const att = attendance(w, H, A, c.k); const lg = c.k === 'league', x = takings(H, att, lg); money(w, H, 'Gate receipts', x); money(w, H, 'Match days', gateNet(H, att, lg) - x); if (c.k === 'champ') { money(w, H, 'Prize money', 6e5); money(w, A, 'Prize money', 6e5) } }
  if ((c.k === 'champ' || c.k === 'shield') && f.hs !== f.as) w.coef[w.C[winner(f)].nat] += c.k === 'champ' ? 0.22 : 0.1
}
/** what people around here usually pay to watch a club like this */
const PRICE: Partial<Record<Nat, number>> = { NGA: 0.3, BRA: 0.55, POR: 0.75, FRA: 0.85 }
export const usual = (c: Club) => (4 + c.rep * c.rep * 0.007) * (PRICE[c.nat] ?? 1)
/** how a ticket price fills or empties the seats: cheap adds a few, dear loses more and more, and nobody pays a fortune */
export const demand = (x: number) => (x < 1.4 ? Math.min(1.15, 1.25 - 0.45 * (x - 0.55)) : 0.8675 * Math.exp(-0.85 * (x - 1.4)))
export function attendance(w: World, H: Club, A: Club, k: string) { const pr = demand(H.ticket / usual(H)); void w; return Math.round(H.cap * clamp(Math.max(0.15, 0.62 + H.fans * 0.0036 + (A.rep - 40) * 0.0022 + (A.id === H.rival ? 0.12 : 0) + (k === 'champ' ? 0.08 : k === 'cup' ? -0.12 : k === 'friendly' ? -0.4 : 0) + lift(H, A.id === H.rival)) * pr, 0, 0.995)) }

// ───────── national teams ─────────
const NTS = Object.keys(COUNTRY)
export function callups(w: World): Record<string, Player[]> { const o: Record<string, Player[]> = {}; w.P.forEach(p => { if (p && p.club >= 0 && p.ovr > 56 && p.inj <= 0) (o[p.nat] ??= []).push(p) }); for (const k in o) { o[k].sort((a, b) => b.ovr + b.sharp * 0.02 - a.ovr - a.sharp * 0.02); const gk = o[k].filter(p => p.pos === 'GK').slice(0, 2), f = o[k].filter(p => p.pos !== 'GK').slice(0, 21); o[k] = [...gk, ...f] } return o }
const ntStr = (l: Player[] | undefined) => { if (!l || l.length < 11) return 58; const t = l.slice(0, 14); return t.reduce((s, p) => s + p.ovr, 0) / t.length }
function ntMatch(w: World, a: string, b: string, C: Record<string, Player[]>, ko: boolean): [number, number, string] {
  const d = ntStr(C[a]) - ntStr(C[b]), x = pois(w, clamp(1.25 * Math.exp(0.07 * d), 0.1, 6)), y = pois(w, clamp(1.25 * Math.exp(-0.07 * d), 0.1, 6)); let win = x > y ? a : y > x ? b : ''
  if (!win && ko) win = chance(w.rng, 0.5 + d * 0.01) ? a : b
  for (const [n, g] of [[a, x], [b, y]] as const) { const l = (C[n] ?? []).slice(0, 14); for (const p of l) { p.caps++; p.cond = Math.max(40, p.cond - 9) } const s = l.filter(p => ['ST', 'LW', 'RW', 'AM', 'CM'].includes(p.pos)); for (let i = 0; i < g; i++) if (s.length) pick(w.rng, s).cg++ }
  w.ntr[a] = (w.ntr[a] ?? 1200) + (win === a ? 14 : win === b ? -10 : 1); w.ntr[b] = (w.ntr[b] ?? 1200) + (win === b ? 14 : win === a ? -10 : 1)
  return [x, y, win]
}
export function initRanks(w: World) { const C = callups(w); for (const n of NTS) w.ntr[n] = Math.round(900 + (ntStr(C[n]) - 56) * 32) }
export function intlBreak(w: World) { const C = callups(w), t = shuffle(w.rng, NTS.filter(n => C[n])); for (let i = 0; i + 1 < t.length; i += 2) { const [x, y] = ntMatch(w, t[i], t[i + 1], C, false); if (i < 6) w.news.unshift({ day: w.day, yr: w.yr, t: `${COUNTRY[t[i]][0]} ${x}-${y} ${COUNTRY[t[i + 1]][0]}`, k: 'intl', c: -1, p: -1 }) } const mine = w.P.filter(p => p && p.club === w.user && C[p.nat]?.includes(p)); return mine }
export function nationsCup(w: World): { win: string; run: string } {
  const C = callups(w), q = NTS.filter(n => C[n]).sort((a, b) => w.ntr[b] - w.ntr[a]).slice(0, 32); while (q.length < 32) q.push(NTS[q.length % NTS.length])
  let t = shuffle(w.rng, q), run = ''; while (t.length > 1) { const n: string[] = []; for (let i = 0; i < t.length; i += 2) { const [, , wn] = ntMatch(w, t[i], t[i + 1], C, true); n.push(wn); if (t.length === 2) run = wn === t[i] ? t[i + 1] : t[i] } t = n }
  return { win: t[0], run }
}
