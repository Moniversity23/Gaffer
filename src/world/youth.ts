import { clamp } from '../core/math'
import { chance, gauss, hash, makeRng, rnd, type RngState, shuffle, weighted } from '../core/rng'
import type { Pos } from '../engine/types'
import { FORMATIONS } from '../engine/tactics'
import { nextFx } from './game'
import { mail, news } from './mail'
import { eur, nm } from './market'
import { youthWage } from './books'
import { youthEnd } from './deals'
import { makePlayer } from './gen'
import { at } from './ratings'
import { vex } from './foe'
import { eff, fit, injure, pickXI, sortTable, squad, tally } from './season'
import { type Club, NATS, type Player, type World, type YGame, type Youth, type YStat } from './types'

/**
 * The youth team. Its own coach picks it, trains it and plays it in an under-20 league of eight: fourteen rounds and a final.
 * Everything here rolls its own dice, so the rest of the world goes on as it would without it.
 */
export const LEAGUE = 'Under-20 League', ROUNDS = 14, FINAL = 230
export const roundDay = (rd: number) => (rd < ROUNDS ? 19 + rd * 15 : FINAL)
/** the oldest a player may be in it */
export const TOP_AGE = 20
export const WAYS: [Youth['way'], string, string][] = [['best', 'Talent first', 'The boys who can go furthest play most, and so they grow most.'], ['all', 'Everybody plays', 'Minutes are shared. All of them grow, nobody races ahead, and you lose a few more games.'], ['win', 'The strongest team', 'The best on the day play. More wins and better form, but the others hardly get on.']]
export const youthCoach = (w: World) => w.staff.filter(s => s.kind === 'youth').sort((a, b) => b.skill - a.skill)[0]

/** how good a local boy is at a club like this one */
const local = (c: Club, age: number) => 37.5 + (age - 15) * 2.5 + c.rep * 0.06 + c.fac.youth * 0.5
/** how good a club's under-20s are, on the same scale as a player's rating: its own young players, with local boys beside them */
function level(w: World, c: Club) { const L = squad(w, c.id).filter(p => p.age <= TOP_AGE && !p.loan && (p.sq === 2 || p.ovr < c.str - 3)).map(p => p.ovr).sort((a, b) => b - a).slice(0, 11); while (L.length < 11) L.push(local(c, 17.6)); return L.reduce((a, b) => a + b, 0) / 11 }
/** a youth team needs boys for every place. Local ones fill it up to sixteen, for a small youth wage. */
const NEED: Pos[] = ['GK', 'CB', 'CB', 'LB', 'RB', 'CM', 'CM', 'DM', 'ST', 'LW', 'RW', 'ST', 'GK', 'AM', 'CB', 'CM']
function enough(w: World) {
  const c = w.C[w.user], r = makeRng(hash(w.seed, w.yr, c.id, 621)), have = squad(w, c.id, 2).filter(p => p.age <= TOP_AGE).map(p => p.pos), miss: Pos[] = []; for (const n of NEED) { const i = have.indexOf(n); if (i >= 0) have.splice(i, 1); else miss.push(n) }
  const v = { rng: r, pid: w.pid, yr: w.yr }, out: Player[] = []
  for (const pos of miss.slice(0, Math.max(0, NEED.length - squad(w, c.id, 2).length))) { const age = weighted(r, [16, 17, 18, 19], a => [3, 4, 3, 1][a - 16]), ovr = Math.round(clamp(local(c, age) + gauss(r) * 2.6, 34, 64)), pot = Math.round(clamp(ovr + (20 - age) * 1.9 + 2 + Math.abs(gauss(r)) * 5, ovr + 2, 86)), p = makePlayer(v, { grp: NATS[c.nat].grps[0][0], pos, ovr, age, club: c.id, rep: 10, pot, sq: 2 }); p.wage = youthWage(c); p.until = youthEnd(w, p); p.home = c.id; p.ac = p.lad = 1; w.P[p.id] = p; out.push(p) }
  w.pid = v.pid; return out
}
/** the seven other clubs: the ones nearest to yours in the same country, and the club of the coach who has it in for you */
function rivals(w: World) { const c = w.C[w.user], L = w.C.filter(k => k.id !== c.id).sort((a, b) => +(b.nat === c.nat) - +(a.nat === c.nat) || Math.abs(a.rep - c.rep) - Math.abs(b.rep - c.rep) || a.id - b.id), F = L.findIndex(k => k.id === w.foe?.club); return F > 6 ? [...L.slice(0, 6), L[F]] : L.slice(0, 7) }
/** who meets whom in a round: everybody plays everybody, at home and away */
export function pairs(t: number[], rd: number): [number, number][] {
  const n = t.length, k = rd % (n - 1), L = t.slice(1), R = L.map((_, i) => L[(i + k) % (n - 1)]), all = [t[0], ...R], o: [number, number][] = []
  for (let i = 0; i < n / 2; i++) { const a = all[i], b = all[n - 1 - i]; o.push((i ? i % 2 : k % 2) === 1 !== rd >= n - 1 ? [b, a] : [a, b]) } return o
}
const none = (): YStat => ({ ap: 0, g: 0, as: 0, rt: 0, min: 0, mom: 0, cs: 0, form: [], last: [] })
/** the youth team's season goes into each boy's own book. Doing it twice changes nothing. */
export function bookYouth(w: World) {
  const y = w.yt; if (!y) return
  for (const k in y.st) { const p = w.P[+k], s = y.st[k]; if (p && s.ap) p.yh = [...(p.yh ?? []).filter(x => x.yr !== y.yr), { yr: y.yr, club: y.club, ap: s.ap, g: s.g, as: s.as, av: Math.round(avg(s) * 100) / 100 }].slice(-6) }
}
/** a new season, a new job or a career from before there was a youth league */
function begin(w: World): Youth {
  bookYouth(w)
  const c = w.C[w.user], r = makeRng(hash(w.seed, w.yr, c.id, 620)), t = shuffle(r, [c, ...rivals(w)]), was = w.yt, boys = enough(w)
  if (boys.length) mail(w, 'youth', was ? `${boys.length} new boy${boys.length > 1 ? 's' : ''} in the youth team` : 'Your youth team plays in a league now', `${was ? '' : `It has its own coach, and meets the under-20s of seven other clubs, about every two weeks. `}${boys.length} local boy${boys.length > 1 ? 's' : ''} fill${boys.length > 1 ? '' : 's'} the places that were free, for ${eur(youthWage(c))} a week each. ${was ? '' : 'Whoever plays well there grows faster. You find them under Squad, then Youth, and can pick from them whenever you like.'}`.trim(), { from: youthCoach(w)?.name })
  return { club: c.id, yr: w.yr, t: t.map(x => x.id), lv: t.map(x => Math.round((level(w, x) + gauss(r) * 1.5) * 10) / 10), table: t.map(x => ({ t: x.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })), rd: 0, g: [], st: {}, way: was?.way ?? 'best' }
}
/** the youth team's season, up to date. In the middle of a season the rounds that have gone by are played at once. */
export function youth(w: World): Youth | null {
  if (!w.C[w.user]) return null
  if (!w.yt || w.yt.club !== w.user || w.yt.yr !== w.yr) { w.yt = begin(w); while (w.yt.rd < ROUNDS && roundDay(w.yt.rd) < w.day) round(w, w.yt, false); if (w.yt.rd === ROUNDS && FINAL < w.day) final(w, w.yt, false) }
  if (!w.yt.far) { w.yt.far = {}; for (const g of w.yt.g) rest(w, w.yt, g) } // a career from before the other clubs' boys had names
  return w.yt
}
/** everyone the youth coach may use: his own boys, and anyone young enough who is not needed by the first team this week */
export function lads(w: World) { const c = w.C[w.user], f = nextFx(w), busy = new Set(f && f.day - w.day < 4 ? [...c.xi, ...c.bench] : []); return squad(w, c.id).filter(p => !p.loan && p.age <= TOP_AGE && (p.sq === 2 || !busy.has(p.id))) }
const SHAPES = ['4-3-3', '4-4-2', '4-2-3-1']
/** the eleven he sends out, his bench, and how many boys on trial are needed */
export function eleven(w: World, y: Youth) {
  const n = y.rd || 1, idle = (p: Player) => { const m = y.st[p.id]?.last ?? []; return m.length > 2 && m.slice(-3).every(x => !x) ? (p.pos === 'GK' ? 9 : 4) : 0 }
  // even with talent first, a boy who has sat out three games in a row gets his turn
  const pull = (p: Player) => { const s = y.st[p.id]; return y.way === 'win' ? 0 : y.way === 'best' ? (p.pot - p.ovr) * 0.4 + idle(p) : 4 - (s ? (s.min / (n * 90)) * 14 : 0) }
  const L = lads(w).filter(p => fit(p) && p.cond > 52).map(p => ({ ...p, sq: 0 as const, ovr: p.ovr + pull(p) })), real = (id: number) => w.P[id]
  let best: { f: string; xi: number[]; bench: number[]; v: number } | null = null
  for (const f of SHAPES) { const s = pickXI(L, f), F = FORMATIONS[f], v = s.xi.reduce((n, id, i) => n + (id && eff(real(id), F[i].pos) > eff(real(id), real(id).pos) * 0.72 ? eff(L.find(p => p.id === id)!, F[i].pos) : 0), 0); if (!best || v > best.v) best = { f, ...s, v } }
  // nobody plays where he is lost: a boy on trial does it instead
  const F = FORMATIONS[best!.f], xi = best!.xi.map((id, i) => (id && eff(real(id), F[i].pos) > eff(real(id), real(id).pos) * 0.72 ? id : 0)), used = new Set(xi)
  return { f: best!.f, xi, bench: best!.bench.concat(best!.xi.filter(i => i && !used.has(i))).filter((x, i, a) => a.indexOf(x) === i).slice(0, 7), fill: xi.filter(x => !x).length }
}
const pois = (r: RngState, l: number) => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(r) } while (p > L); return k - 1 }
const AIM: Record<string, number> = { GK: 0, CB: 0.5, LB: 0.4, RB: 0.4, DM: 0.7, CM: 1.3, AM: 2.4, LM: 1.7, RM: 1.7, LW: 2.7, RW: 2.7, ST: 5 }, GIVE: Record<string, number> = { GK: 0.05, CB: 0.4, LB: 1.4, RB: 1.4, DM: 1, CM: 2, AM: 3.4, LM: 2.4, RM: 2.4, LW: 2.6, RW: 2.6, ST: 1.4 }

/** one game. `live` is false for games that were over before you looked: they count, and cost nobody energy */
function game(w: World, y: Youth, h: number, a: number, live: boolean): YGame {
  const r = makeRng(hash(w.seed, y.yr, y.rd, h * 977 + a)), me = w.user, i = y.t.indexOf(h), j = y.t.indexOf(a), G: YGame = { rd: y.rd, day: roundDay(y.rd), h, a, hg: 0, ag: 0 }
  let sh = y.lv[i], sa = y.lv[j]; const mine = h === me || a === me, T = mine ? eleven(w, y) : null, F = T ? FORMATIONS[T.f] : [], mate = youthCoach(w)?.skill ?? 25
  const base = y.lv[y.t.indexOf(me)] - 5, val = (id: number, pos: Pos) => (id ? eff(w.P[id], pos) : base)
  if (T) { const s = T.xi.reduce((n, id, k) => n + val(id, F[k].pos), 0) / 11 + (mate - 50) * 0.035; if (h === me) sh = s; else sa = s }
  const d = sh - sa + (y.rd === ROUNDS ? 0.6 : 1.4); G.hg = Math.min(8, pois(r, clamp(1.5 * Math.exp(d * 0.062), 0.2, 5))); G.ag = Math.min(8, pois(r, clamp(1.5 * Math.exp(-d * 0.062), 0.2, 5)))
  if (y.rd === ROUNDS && G.hg === G.ag) { if (chance(r, clamp(0.5 + d * 0.03, 0.2, 0.8))) G.hg++; else G.ag++ }
  if (!T) return G
  const gf = h === me ? G.hg : G.ag, ga = h === me ? G.ag : G.hg, them = h === me ? sa : sh, on: { id: number; pos: Pos; from: number; to: number; g: number; as: number }[] = T.xi.map((id, k) => ({ id, pos: F[k].pos, from: 0, to: 90, g: 0, as: 0 }))
  // changes after the hour: everyone who is good enough gets a run
  const wants = y.way === 'win' ? 3 : y.way === 'best' ? 4 : 5, had = (id: number) => (y.way === 'win' ? 0 : (y.st[id]?.min ?? 0)), B = T.bench.filter(id => w.P[id].pos !== 'GK').sort((a, b) => had(a) - had(b)).slice(0, wants); for (const id of B) { const out = on.filter(x => x.id && x.to === 90 && x.from === 0 && x.pos !== 'GK').sort((p, q) => eff(w.P[id], q.pos) - eff(w.P[id], p.pos) + (w.P[p.id].cond - w.P[q.id].cond) * 0.05)[0]; if (!out) break; const t = 46 + Math.floor(rnd(r) * 30); out.to = t; on.push({ id, pos: out.pos, from: t, to: 90, g: 0, as: 0 }) }
  for (let k = 0; k < gf; k++) { const m = 1 + Math.floor(rnd(r) * 90), now = on.filter(x => m > x.from && m <= x.to), sc = weighted(r, now, x => AIM[x.pos] * (x.id ? (at(w.P[x.id], 'fin') + 20) / 65 : 0.8)); sc.g++; if (chance(r, 0.72)) weighted(r, now.filter(x => x !== sc), x => GIVE[x.pos] * (x.id ? (at(w.P[x.id], 'pas') + 20) / 65 : 0.8)).as++ }
  const res = gf > ga ? 0.3 : gf < ga ? -0.3 : 0; let top = 0; G.pl = []; G.fill = T.fill
  for (const x of on) {
    if (!x.id) continue; const p = w.P[x.id], min = x.to - x.from, back = ['GK', 'CB', 'LB', 'RB'].includes(x.pos), rt = Math.round(clamp(6.5 + (eff(p, x.pos) - them) * 0.055 + res + x.g * 1.05 + x.as * 0.55 + (back ? (ga ? -0.13 * (ga - 1) : 0.45) : 0) + gauss(r) * 0.5, 4, 10) * 10) / 10
    G.pl.push([x.id, min, rt, x.g, x.as]); if (rt > top) { top = rt; G.mom = x.id }
    const s = (y.st[p.id] ??= none()); s.ap++; s.g += x.g; s.as += x.as; s.rt += rt; s.min += min; if (!ga && back && min > 60) s.cs++; s.form = [...s.form, rt].slice(-6)
    if (live) { p.cond = clamp(p.cond - (min / 90) * 22, 40, 100); p.sharp = clamp(p.sharp + (min / 90) * 9, 0, 100); p.mor = clamp(p.mor + (rt - 6.5) * 1.3, 0, 100); if (chance(r, 0.0045)) { const was = w.rng; w.rng = r; injure(w, p); w.rng = was; mail(w, 'medical', `${p.l} is hurt in the youth game`, `${p.injN}. He will be out for about ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}.`, { who: p.id }) } }
  }
  if (G.mom) y.st[G.mom].mom++
  const got = new Map(G.pl.map(x => [x[0], x[1]])); for (const p of squad(w, me)) if (p.age <= TOP_AGE && (y.st[p.id] || p.sq === 2)) { const s = (y.st[p.id] ??= none()); s.last = [...s.last, got.get(p.id) ?? 0].slice(-4) }
  return G
}
/** the boys of another club in one game: its own young players, with lads nobody has written down beside them */
function others(w: World, y: Youth, g: YGame, t: number) {
  const r = makeRng(hash(w.seed, y.yr, g.rd, t, 644)), c = w.C[t], F = (y.far ??= {}), lv = y.lv[y.t.indexOf(t)], gf = g.h === t ? g.hg : g.ag, ga = g.h === t ? g.ag : g.hg, first = new Set(c.xi), res = gf > ga ? 0.3 : gf < ga ? -0.3 : 0
  const L = squad(w, t).filter(p => p.age <= TOP_AGE && !p.loan && fit(p) && (p.sq === 2 || !first.has(p.id))).map(p => ({ p, v: p.ovr + rnd(r) * 9 })).sort((a, b) => b.v - a.v).map(x => x.p), gk = L.find(p => p.pos === 'GK'), xi: (Player | null)[] = L.filter(p => p.pos !== 'GK').slice(0, 10); while (xi.length < 10) xi.push(null); xi.push(gk ?? null)
  const g1 = new Map<Player, number>(), a1 = new Map<Player, number>(), on = (M: Map<Player, number>, p: Player | null) => p && M.set(p, (M.get(p) ?? 0) + 1)
  for (let k = 0; k < gf; k++) { const sc = weighted(r, xi, p => (p ? AIM[p.pos] * (at(p, 'fin') + 20) / 65 : 1.2)); on(g1, sc); if (chance(r, 0.72)) on(a1, weighted(r, xi.filter(x => x !== sc || !x), p => (p ? GIVE[p.pos] * (at(p, 'pas') + 20) / 65 : 1))) }
  for (const p of xi) { if (!p) continue; const s = (F[p.id] ??= [t, 0, 0, 0, 0, 0]), q = g1.get(p) ?? 0, z = a1.get(p) ?? 0, back = ['GK', 'CB', 'LB', 'RB'].includes(p.pos); s[1]++; s[2] += q; s[3] += z; s[4] += Math.round(clamp(6.5 + (p.ovr - lv) * 0.045 + res + q * 1.05 + z * 0.55 + (back ? (ga ? -0.13 * (ga - 1) : 0.45) : 0) + gauss(r) * 0.5, 4, 10) * 10) / 10; if (!ga && back) s[5]++ }
}
const rest = (w: World, y: Youth, g: YGame) => { for (const t of [g.h, g.a]) if (t !== y.club) others(w, y, g, t) }
/** one boy's season in the under-20 league, at your club or another */
export interface YLine { p: Player; club: number; ap: number; g: number; as: number; av: number; cs: number; mom: number; min: number; me: boolean }
/** everybody who has played in the league this season */
export function lines(w: World, y: Youth): YLine[] {
  const L: YLine[] = []; for (const k in y.st) { const p = w.P[+k], s = y.st[k]; if (p && s.ap) L.push({ p, club: y.club, ap: s.ap, g: s.g, as: s.as, av: avg(s), cs: s.cs, mom: s.mom, min: s.min, me: true }) }
  for (const k in y.far ?? {}) { const p = w.P[+k], s = y.far![k]; if (p && s[1] && !y.st[k]?.ap) L.push({ p, club: s[0], ap: s[1], g: s[2], as: s[3], av: s[4] / s[1], cs: s[5], mom: 0, min: 0, me: false }) } return L
}
/** the four youth awards: the name on the trophy, what it is for, who leads, and his number */
export const YAWARDS: { k: string; n: string; t: string; own?: 1; f: (x: YLine) => number; say: (x: YLine) => string }[] = [
  { k: 'best', n: 'Youth Team Player of the Season', t: 'The best of your own boys', own: 1, f: x => x.av + x.g * 0.03, say: x => `${x.av.toFixed(2)} average in ${x.ap} game${x.ap === 1 ? '' : 's'}` },
  { k: 'goal', n: 'Under-20 Top Scorer', t: 'Most goals in the league', f: x => x.g + x.as * 0.01 - x.ap * 0.0001, say: x => `${x.g} goal${x.g === 1 ? '' : 's'} in ${x.ap} game${x.ap === 1 ? '' : 's'}` },
  { k: 'pass', n: 'Under-20 Most Assists', t: 'The best provider in the league', f: x => x.as + x.g * 0.01 - x.ap * 0.0001, say: x => `${x.as} assist${x.as === 1 ? '' : 's'} in ${x.ap} game${x.ap === 1 ? '' : 's'}` },
  { k: 'keep', n: 'Under-20 Best Goalkeeper', t: 'Most games without a goal against', f: x => (x.p.pos === 'GK' ? x.cs + x.av * 0.01 : -1), say: x => `${x.cs} clean sheet${x.cs === 1 ? '' : 's'} in ${x.ap} game${x.ap === 1 ? '' : 's'}` },
]
/** who would win each of them today */
export function leading(w: World, y: Youth): { a: (typeof YAWARDS)[number]; x: YLine | null }[] {
  const L = lines(w, y); return YAWARDS.map(a => { const R = L.filter(x => (a.own ? x.me && x.ap >= Math.max(1, y.rd * 0.35) : a.f(x) >= 0.99)).sort((p, q) => a.f(q) - a.f(p) || p.p.id - q.p.id); return { a, x: R[0] ?? null } })
}
/** the evening after the final: four small trophies, in the same record books as the big ones */
function prizes(w: World, y: Youth) {
  const L = leading(w, y).filter(z => z.x) as { a: (typeof YAWARDS)[number]; x: YLine }[]; if (!L.length) return
  for (const { a, x } of [...L].reverse()) { w.awards.unshift({ yr: y.yr, t: a.n, pid: x.p.id, club: x.club, x: a.say(x) }); x.p.mor = clamp(x.p.mor + 8, 0, 100) }
  const own = L.filter(z => z.x.me), best = own[0] ?? L[0], n = own.length, say = ({ a, x }: { a: (typeof YAWARDS)[number]; x: YLine }) => `${a.n}: ${nm(x.p)}${x.me ? '' : ` of ${w.C[x.club]?.name}`}, ${a.say(x)}.`
  mail(w, 'youth', n > 1 ? `The youth awards: ${n} of ${L.length} stay with us` : 'The youth awards', `After the last game the league gave out its prizes, with lemonade and a great deal of noise. ${L.map(say).join(' ')}`, { who: best.x.p.id, from: youthCoach(w)?.name })
  news(w, `Youth awards: ${L.map(z => z.x.p.l).filter((x, i, a) => a.indexOf(x) === i).join(', ')}`, 'award', w.user, best.x.p.id)
}
function round(w: World, y: Youth, live: boolean) { for (const [h, a] of pairs(y.t, y.rd)) { const g = game(w, y, h, a, live); y.g.push(g); rest(w, y, g); tally(y.table, { h, a, hs: g.hg, as: g.ag } as never); if (live && g.pl) tell(w, y, g) } y.rd++ }
/** the first two meet once more, and the winner is the champion */
function final(w: World, y: Youth, live: boolean) {
  const [a, b] = sortTable(y.table), g = game(w, y, a.t, b.t, live); y.g.push(g); rest(w, y, g); y.rd++; y.win = g.hg > g.ag ? g.h : g.a; const c = w.C[w.user], pos = youthPos(w, y), won = y.win === c.id
  w.yts = [...(w.yts ?? []).filter(x => x.yr !== y.yr || x.club !== c.id), { yr: y.yr, club: c.id, pos: won ? 1 : pos, win: won ? 1 : 0 } as const].slice(-30); if (!live) return
  if (g.pl) tell(w, y, g)
  const kids = lads(w), up = (n: number) => kids.forEach(p => { p.mor = clamp(p.mor + n, 0, 100) }), who = star(w, y), S = who && y.st[who.id], line = who && S ? `${nm(who)} was the player of their season: ${S.g ? `${S.g} goal${S.g > 1 ? 's' : ''} in ` : ''}${S.ap} game${S.ap > 1 ? 's' : ''}, ${(S.rt / S.ap).toFixed(1)} on average.` : ''
  if (won) { up(12); c.fans = clamp(c.fans + 2, 0, 100); c.board = clamp(c.board + 2, 0, 100) } else if (g.pl) up(-3)
  mail(w, 'youth', won ? 'The youth team are champions' : g.pl ? 'The youth team lose the final' : `The youth team finish ${ord(pos)}`, `${g.pl ? `${w.C[g.h].name} ${g.hg}-${g.ag} ${w.C[g.a].name} in the ${LEAGUE} final. ` : `${w.C[y.win].name} are the champions of the ${LEAGUE}. `}${won ? 'The whole town is talking about them. ' : ''}${line}`.trim(), { who: who?.id ?? -1, from: youthCoach(w)?.name }); prizes(w, y)
}
const ord = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th')
export const youthPos = (w: World, y: Youth) => sortTable(y.table).findIndex(r => r.t === w.user) + 1
export const avg = (s?: YStat) => (s?.ap ? s.rt / s.ap : 0)
export const lately = (s?: YStat) => (s?.form.length ? s.form.reduce((a, b) => a + b, 0) / s.form.length : 0)
/** is he really playing well down there? Before the first games, nobody can say he is not */
export const flying = (w: World, p: Player) => { const s = w.yt?.club === w.user && w.yt.yr === w.yr ? w.yt.st[p.id] : undefined; return !w.yt?.rd || (!!s?.form.length && lately(s) >= 6.7) }
/** the best of them so far */
export function star(w: World, y: Youth): Player | null { const L = squad(w, w.user).filter(p => (y.st[p.id]?.ap ?? 0) >= Math.max(1, y.rd * 0.35)); return L.sort((a, b) => avg(y.st[b.id]) + y.st[b.id].g * 0.03 - avg(y.st[a.id]) - y.st[a.id].g * 0.03)[0] ?? null }
/** who could help the first team now, and why */
export function ready(w: World): { p: Player; why: string }[] {
  const y = youth(w), c = w.C[w.user]; if (!y) return []
  return squad(w, c.id, 2).filter(p => p.age >= 16 && !p.loan).map(p => { const s = y.st[p.id], f = lately(s); return { p, v: p.ovr - c.str + (s && s.form.length > 2 ? (f - 6.6) * 5 : 0), why: p.ovr >= c.str - 4 ? 'As good as your squad players already' : s && s.form.length > 2 && f >= 7.1 ? `${f.toFixed(1)} on average in his last ${s.form.length} youth games` : 'Good enough to learn from real games' } }).filter(x => x.v > -7).sort((a, b) => b.v - a.v).map(({ p, why }) => ({ p, why }))
}
function tell(w: World, y: Youth, g: YGame) {
  const us = g.h === w.user, d = us ? g.hg - g.ag : g.ag - g.hg, n = `${Math.max(g.hg, g.ag)}-${Math.min(g.hg, g.ag)}`; if (w.foe && w.foe.club === (us ? g.a : g.h) && d) vex(w, d > 0 ? 2 : -1, d > 0 ? `Your youth team beat his, ${n}` : `His youth team beat yours, ${n}`)
  const sc = (g.pl ?? []).filter(x => x[3] && w.P[x[0]]).map(x => `${w.P[x[0]].l}${x[3] > 1 ? ` ${x[3]}` : ''}`)
  news(w, `Youth team: ${w.C[g.h].name} ${g.hg}-${g.ag} ${w.C[g.a].name}${sc.length ? ` (${sc.join(', ')})` : ''}`, 'youth', w.user, g.mom ?? -1)
  // every few rounds the coach writes: how it goes, who is flying, and whom he would send up
  if (![3, 7, 11].includes(g.rd)) return
  const T = sortTable(y.table), row = T.find(r => r.t === w.user)!, a = star(w, y), S = a && y.st[a.id], told = (id: number) => { const m = w.msg.find(m => m.act?.k === 'kid' && m.act.d?.pid === id); return !!m && (w.yr - m.yr) * 364 + w.day - m.day < 150 }, up = ready(w).find(x => !told(x.p.id))?.p, few = squad(w, w.user, 2).filter(p => fit(p) && (y.st[p.id]?.last ?? []).reduce((n, x) => n + x, 0) === 0 && (y.st[p.id]?.last.length ?? 0) > 2), who = youthCoach(w)
  const body = `We have ${row.w} win${row.w === 1 ? '' : 's'}, ${row.d} draw${row.d === 1 ? '' : 's'} and ${row.l} defeat${row.l === 1 ? '' : 's'}.${a && S ? ` ${nm(a)} leads the way: ${S.g ? `${S.g} goal${S.g > 1 ? 's' : ''} and ` : ''}${avg(S).toFixed(1)} on average.` : ''}${few.length ? ` ${few.slice(0, 2).map(p => p.l).join(' and ')} hardly play${few.length === 1 ? 's' : ''}, so a loan might suit ${few.length === 1 ? 'him' : 'them'}.` : ''}${g.fill ? ` We are short of boys: ${g.fill} on trial had to play.` : ''}`
  mail(w, 'youth', up ? `Youth team: ${up.l} is ready for you` : `Youth team: ${ord(youthPos(w, y))} in the league`, `${body}${up ? ` I would send ${nm(up)}, ${up.age}, up to the first team now.` : ''}`, { who: (up ?? a)?.id ?? -1, from: who?.name, ...(up ? { act: { k: 'kid', d: { pid: up.id }, done: '', opts: [{ t: 'Move him up', e: 'up' }, { t: 'Not yet', e: 'wait' }] } } : {}) })
}
/** every day: is there a youth game today? */
export function youthDay(w: World) { const y = youth(w); if (!y || y.rd > ROUNDS || roundDay(y.rd) !== w.day) return; if (y.rd < ROUNDS) round(w, y, true); else final(w, y, true) }
/** the next game: whom, where and when */
export function nextYouth(w: World): { day: number; opp: Club; home: boolean; final?: boolean } | null {
  const y = youth(w); if (!y || y.rd > ROUNDS) return null
  if (y.rd === ROUNDS) { const [a, b] = sortTable(y.table); return a.t === w.user || b.t === w.user ? { day: FINAL, opp: w.C[a.t === w.user ? b.t : a.t], home: a.t === w.user, final: true } : null }
  const g = pairs(y.t, y.rd).find(x => x.includes(w.user))!; return { day: roundDay(y.rd), opp: w.C[g[0] === w.user ? g[1] : g[0]], home: g[0] === w.user }
}
/**
 * What the youth team gives a boy's growth in a week: a little for training, more for playing, most for playing well.
 * A lad who plays every week grows faster than before there was a youth league, and one who never does grows more slowly.
 */
export function schooling(w: World, p: Player): number {
  const y = w.yt; if (!y || y.club !== w.user || y.yr !== w.yr || !y.rd) return p.sq === 2 ? 0.25 : 0
  const s = y.st[p.id], share = s?.last.length ? s.last.reduce((a, b) => a + b, 0) / (90 * s.last.length) : 0
  return (p.sq === 2 ? 0.1 : 0) + 0.28 * share * clamp(1 + (lately(s) - 6.6) * 0.35, 0.7, 1.5)
}
