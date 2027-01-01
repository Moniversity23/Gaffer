import { clamp } from '../core/math'
import { chance, hash, int, pick, rnd } from '../core/rng'
import { Match } from '../engine/match'
import type { MatchPlayer, MatchSetup, MatchTeam, Pos, Tactics } from '../engine/types'
import { clash, makePlayer, makeStaff, makeWorld } from './gen'
import { mail, news } from './mail'
import { aiMarket, contracts, endLoan, eur, loanOut, movePlayer, nice, nm, wantWage } from './market'
import { dealsDay, youthTerms } from './deals'
import { deadlineDay, morning, onNow, openDay, run } from './deadline'
import { foeAfter, foeDay, foeOut, foeSeason, foeSummer, keen } from './foe'
import { helpDay, helpTeam, planOver, usualPlan } from './help'
import { answer, carryBuild, grown, intake, lapse, ord, position, prospect, weekly } from './life'
import { at, attrs, fairWage, value } from './ratings'
import { advanceComp, book, callups, compLabel, dateStr, eff, END_DAY, fit, fxAdd, initRanks, injure, intlBreak, intlWeek, money, nationsCup, natOrder, newSeasonComps, pickXI, played, qualify, quick, rosters, SAT, seasonName, sortTable, squad, strength, trophy, usual, windowOpen, winner } from './season'
import { bizNew, bizSeason, signDeal, startBiz, winBonus, youthPay } from './biz'
import { nameOf, outlook } from './books'
import { does } from './build'
import { inExtra, TIRED } from './extra'
import { ordersSeason, ordersWeek, pickFor, wishes } from './orders'
import { bookYouth, youth, youthDay } from './youth'
import { CROWN, crownNight, line, LISTED, LISTED_Y, may, merit, NIGHT, NIGHT_Y, promise, seenNight, shortlist, skip, YOUNG } from './press'
import { review } from './review'
import { older, yearLetter } from './age'
import { loadOf, mend, ok, sick } from './heal'
import { BOTTOM, growth, type OwnClub, ownClub } from './own'
import { type Club, type Comp, COUNTRY, type Fixture, NATS, type Player, type World } from './types'

export interface NewCareer { name: string; nat: string; grp: string; look: number; club: number; diff: number; style: string; seed: number; age?: number; shape?: string; own?: OwnClub }
export const DIFF = ['Sunday League', 'Challenger', 'Professional', 'World Class', 'Legendary']
export const DIFF_NOTE = ['Opposing managers rarely adapt and the board is patient.', 'Opponents make basic changes during games.', 'Opponents read your tactics and rotate. The fair test.', 'Rivals recruit harder and prepare for you specifically.', 'Every elite club is run by an elite coach. Same players, same rules, no mercy.']

export function newCareer(o: NewCareer, pre?: World): World {
  const w = pre ?? makeWorld(o.seed), c = o.own ? ownClub(w, o.own) : w.C[o.club]; w.user = c.id; w.ages = w.shapes = 1
  w.me = { name: o.name, nat: o.nat, grp: o.grp, seed: o.look, age: o.age ?? 38, rep: clamp(Math.round(c.rep * 0.55), 8, 60), xp: 0, style: o.style, career: [], tro: [], w: 0, d: 0, l: 0, gf: 0, ga: 0, ach: [], diff: o.diff, sacked: 0, start: w.yr, streak: 0, best: 0 }
  // difficulty is who is in the other dugout, never what is on the team sheet
  for (const x of w.C) if (x.id !== c.id) x.mgr.lvl = clamp(x.mgr.lvl + (o.diff - 3), 1, 5)
  if (!w.comps.length) { for (const x of w.C) x.str = clubStr(w, x); newSeasonComps(w); initRanks(w) }
  c.mgr = { name: o.name, lvl: 0, rep: w.me.rep, since: w.yr, seed: o.look, grp: o.grp }
  const ST: Record<string, Partial<Tactics>> = { possession: { passing: 0, tempo: 0, width: 2, press: 1, counter: 0 }, press: { press: 2, line: 2, tempo: 2, mentality: 1 }, counter: { counter: 1, line: 0, passing: 2, tempo: 2, press: 0 }, direct: { passing: 2, tempo: 2, focus: 1, width: 2 } }; c.tac = { ...c.tac, mentality: 0, press: 1, tempo: 1, line: 1, passing: 1, width: 1, focus: 0, counter: 0, ...ST[o.style] }
  // start in the shape that suits both your idea and the squad you inherit
  const FS: Record<string, string[]> = { possession: ['4-3-3', '4-2-3-1', '3-4-3'], press: ['4-3-3', '4-2-3-1', '3-4-3'], counter: ['4-4-2', '4-4-1-1', '4-2-3-1', '5-3-2'], direct: ['4-4-2', '3-5-2', '4-4-1-1'] }, sq = squad(w, c.id), sc = (f: string) => { const s = strength(w, pickXI(sq, f).xi, f); return s.att + s.def }; c.tac.formation = (FS[o.style] ?? ['4-3-3', '4-2-3-1', '4-4-2', '4-1-4-1', '3-5-2']).sort((a, b) => sc(b) - sc(a))[0]; if (o.shape && FORMATIONS[o.shape]) c.tac.formation = o.shape
  joinClub(w, c, true); youth(w); return w
}
export const clubStr = (w: World, c: Club) => { const l = squad(w, c.id, 0).sort((a, b) => b.ovr - a.ovr).slice(0, 14); return l.reduce((s, p) => s + p.ovr, 0) / Math.max(1, l.length) }
function joinClub(w: World, c: Club, first: boolean) {
  const r = w.rng; w.user = c.id; w.over = 0; w.offers = []; w.bids = []; w.terms = 1; youthTerms(w)
  w.staff = (c.own ? (['assistant', 'coach', 'scout', 'youth'] as const) : (['assistant', 'coach', 'coach', 'scout', 'scout', 'physio', 'analyst', 'youth'] as const)).map((k, i) => makeStaff(r, w.mid++ + i, k, 28 + c.rep * 0.5, c.nat, w.yr)); pool(w)
  w.acad = first ? { home: clamp(Math.round(c.fac.youth / 3), 1, 4), waf: 0, sam: 0, eur: 0, eas: 0 } : { ...w.acad, home: Math.max(1, Math.round(c.fac.youth / 3)) }
  c.board = 62; c.tac = { ...c.tac, formation: c.tac.formation }; const s = pickXI(squad(w, c.id), c.tac.formation); c.xi = s.xi; c.bench = s.bench
  if (first) { for (let i = 0; i < 3; i++) { const wk = 1 + i, o = pick(r, w.C.filter(x => x.id !== c.id && Math.abs(x.rep - c.rep) < 22)); let f = w.comps.find(x => x.k === 'friendly'); if (!f) { f = { id: w.comps.length, k: 'friendly', name: 'Friendly', nat: '', tier: 0, teams: [], rounds: [], table: [], groups: [], cur: 0, alive: [], winner: -1, days: [], prize: 0 }; w.comps.push(f) } fxAdd(w, f.id, i, SAT(wk), i % 2 ? o.id : c.id, i % 2 ? c.id : o.id) } }
  startBiz(w, c); c.red = 0; const lk = outlook(w, c), money1 = `There is ${eur(c.cash)} in the bank. It is one balance and it pays for everything: players, wages, staff and buildings. If nothing changes, the season ends with about ${eur(lk.end + lk.prize)}.`
  if (first && c.own) { mail(w, 'board', `${c.name} is born`, `This is your club, and there is not much of it yet: ${c.cap.toLocaleString()} seats at ${c.ground} and the weakest squad in the ${NATS[c.nat].l2}, the lowest division in the game. ${money1} Nobody expects more than ${c.aim}${ord(c.aim)} place. The top three go up to the ${NATS[BOTTOM].l1}, and the best clubs there play in the World Champions Cup. The road is open.`, { from: 'Supporters', club: c.id }); return }
  mail(w, 'board', `Welcome to ${c.name}`, `${money1} The board expects to finish around ${c.aim}${ord(c.aim)} in the ${c.tier === 1 ? NATS[c.nat].l1 : NATS[c.nat].l2}. ${c.rep > 80 ? 'Anything less than trophies will be a disappointment.' : c.rep > 60 ? 'A cup run would please everybody.' : 'Keep us up, bring some young players through, and the rest will follow.'}`, { from: 'Chairman', club: c.id })
}
export function pool(w: World) { const c = w.C[w.user]; w.staffPool = []; for (const k of ['assistant', 'coach', 'scout', 'physio', 'analyst', 'youth'] as const) for (let i = 0; i < 4; i++) w.staffPool.push(makeStaff(w.rng, w.mid++, k, 34 + c.rep * 0.45 + rnd(w.rng) * 22, c.nat, w.yr)) }

export const comp = (w: World, f: Fixture) => w.comps[f.c]
export const nextFx = (w: World, c = w.user) => { let b: Fixture | null = null; for (const f of w.fx) if (!f.done && (f.h === c || f.a === c) && (!b || f.day < b.day)) b = f; return b }
export const myFx = (w: World, c = w.user) => w.fx.filter(f => f.h === c || f.a === c).sort((a, b) => a.day - b.day)
export const today = (w: World) => w.fx.find(f => !f.done && f.day === w.day && (f.h === w.user || f.a === w.user)) ?? null

export type Stop = 'match' | 'mail' | 'season' | 'sacked' | 'day' | 'dead'
/** let one day pass. Everybody else's football happens; yours waits for you. */
export function advance(w: World): Stop {
  if (w.over) return 'sacked'
  if (today(w)) return 'match'
  if (onNow(w)) run(w, true) // you walked away from deadline day: the rest of its hours go by without you
  playDay(w)
  if (w.day >= END_DAY) { endSeason(w); return 'season' }
  const before = w.msg.length ? w.msg[0].id : 0
  w.day++; daily(w); if (sick(w)) mend(w); if (w.over) return 'sacked'
  if (today(w)) { helpTeam(w); return 'match' }
  if (onNow(w)) return 'dead'
  return w.msg.some(m => m.id > before && ((m.act && !m.act.done) || ['board', 'scout', 'youth'].includes(m.k))) ? 'mail' : 'day'
}
export function playDay(w: World) {
  const L = w.fx.filter(f => !f.done && f.day <= w.day && f.h !== w.user && f.a !== w.user); if (!L.length) return
  const R = rosters(w); for (const f of L) { quick(w, f, R); book(w, f) } for (const c of w.comps) if (c.k !== 'league' && c.k !== 'friendly') advanceComp(w, c)
}
/** how fast one of your injured men heals: 1 is a day every day */
const heal = (w: World) => 1 + (Math.max(20, ...w.staff.filter(s => s.kind === 'physio').map(s => s.skill)) / 40 - 1) * 0.12
/** the energy a man gets back in one night */
const rest = (w: World, p: Player, med: number) => med * (0.75 + at(p, 'nat') / 220) * (p.club === w.user ? [1.18, 1, 0.8][loadOf(w)] : 1) + (p.club === w.user && w.training.focus === 'recovery' ? 2.2 : 0)
const beds = (c?: Club) => (c ? does.med(c.fac.med) : 5)
/** the player as he will be in `n` days, if he does nothing but train until then */
export function inDays(w: World, p: Player, n: number): Player {
  if (n <= 0) return p; const top = inExtra(w, p) ? TIRED : 100; let { inj, cond } = p, d = n; if (inj > 0) { const h = Math.ceil(inj / (p.club === w.user ? heal(w) : 1)); if (h > n) return p; inj = 0; cond = 74; d = n - h }
  return { ...p, inj, cond: cond > top ? Math.max(top, cond - d * 3) : Math.min(top, cond + d * rest(w, p, beds(w.C[p.club]))) }
}
function daily(w: World) {
  const med = w.C.map(beds), hl = heal(w)
  w.P.forEach(p => {
    if (!p) return; const u = p.club === w.user
    if (p.inj > 0) { p.inj -= u ? hl : 1; if (p.inj <= 0) { p.inj = 0; p.cond = 74; p.sharp = Math.min(p.sharp, 48); if (u) mail(w, 'medical', `${p.l} is fit again`, `${nm(p)} has recovered from his ${p.injN.toLowerCase()}. He needs minutes to get sharp.`, { who: p.id }); p.injN = '' } }
    else { const top = u && inExtra(w, p) ? TIRED : 100; p.cond = p.cond > top ? Math.max(top, p.cond - 3) : Math.min(top, p.cond + rest(w, p, p.club >= 0 ? med[p.club] : 5)) }
    if (p.loan && w.day >= p.loan.until) endLoan(w, p)
  })
  if (w.day % 7 === 0) { weekly(w); if (w.day % 28 === 0) for (const c of w.C) c.str = clubStr(w, c) }
  if (deadlineDay(w.day)) openDay(w); else aiMarket(w)
  if (w.day === 64 || w.day === 183) mail(w, 'transfer', 'The transfer window has closed', `${w.dd?.end && morning(w) ? morning(w) + ' ' : ''}Free agents can still sign. The next window opens ${w.day === 64 ? `on ${dateStr(147, w.yr)}` : 'in the summer'}.`, {})
  if (w.day % 7 === 2 && intlWeek(Math.floor(w.day / 7))) { const m = intlBreak(w); if (m.length) mail(w, 'intl', 'International break', `${m.length} of your players were called up: ${m.slice(0, 6).map(p => `${p.l} (${COUNTRY[p.nat][0]})`).join(', ')}${m.length > 6 ? ' and others' : ''}.`, {}) }
  if (w.day === 238) intake(w)
  lapse(w)
  if (w.room && w.room.m <= 0) w.room = null // a room you walked out of is empty the next day
  if (w.day === LISTED_Y) shortlist(w, 1); if (w.day === LISTED) shortlist(w); if (w.day === NIGHT_Y) crownNight(w, 1); if (w.day === NIGHT) crownNight(w)
  dealsDay(w)
  foeDay(w); youthDay(w); if (w.day % 7 === 0) ordersWeek(w); helpDay(w)
  w.bids = w.bids.filter(b => b.st === 'open' || (w.day >= b.day && w.day - b.day < 20))
}
export function skipTo(w: World, max = 60): Stop { let s: Stop = 'day', n = 0; while (s === 'day' && n++ < max) s = advance(w); return s }

// ───────── your match ─────────
/** one of your men on the day of your next match */
const onDay = (w: World) => { const f = nextFx(w), n = f ? f.day - w.day : 0; return (p: Player) => inDays(w, p, n) }
export function autoXI(w: World) { const c = w.C[w.user], s = pickFor(w); c.xi = s.xi; c.bench = s.bench }
/** fewer than eleven men who can play: the youth coach sends lads, so a match can always start */
function callUp(w: World) {
  const c = w.C[w.user], F = squad(w, c.id).map(onDay(w)).filter(fit), got: Player[] = []
  while (F.length < 11) { const pos = FORM(c.tac.formation).map(s => s.pos as Pos).find(k => F.filter(p => p.pos === k).length < FORM(c.tac.formation).filter(s => s.pos === k).length) ?? 'CM', p = prospect(w, c.id, NATS[c.nat].grps[0][0], pos, 1, 17); F.push(p); got.push(p) }
  if (got.length) mail(w, 'youth', got.length > 1 ? `${got.length} lads are called up` : `${got[0].l} is called up`, `You do not have eleven men who can play, so the youth coach has sent ${got.map(p => p.l).join(', ')}. Find some men soon.`)
}
/** swap out anyone who cannot play, keep everything else you chose */
export function fixXI(w: World): string[] {
  callUp(w); const c = w.C[w.user], S = squad(w, c.id).map(onDay(w)), ok = new Set(S.filter(fit).map(p => p.id)), ch: string[] = []
  if (c.xi.length !== 11) { autoXI(w); return [] }
  const used = new Set<number>(), F = FORM(c.tac.formation), keep = c.xi.map(id => { if (!ok.has(id) || used.has(id)) return 0; used.add(id); return id })
  c.xi = keep.map((id, i) => { if (id) return id; const s = F[i].pos, b = S.filter(p => ok.has(p.id) && !used.has(p.id)).sort((x, y) => (x.sq === 2 ? 1 : 0) - (y.sq === 2 ? 1 : 0) || eff(y, s) - eff(x, s))[0]; if (!b) return 0; used.add(b.id); if (w.P[c.xi[i]] && !ok.has(c.xi[i])) ch.push(`${b.l} for ${w.P[c.xi[i]].l}`); return b.id })
  c.bench = c.bench.filter(id => ok.has(id) && !used.has(id)); for (const p of S.filter(p => ok.has(p.id) && !used.has(p.id) && !c.bench.includes(p.id)).sort((a, b) => (b.pos === 'GK' && !c.bench.some(i => w.P[i].pos === 'GK') ? 99 : b.ovr - (b.sq === 2 ? 50 : 0)) - (a.pos === 'GK' && !c.bench.some(i => w.P[i].pos === 'GK') ? 99 : a.ovr - (a.sq === 2 ? 50 : 0)))) { if (c.bench.length >= 9) break; if (p.pos === 'GK' && c.bench.some(i => w.P[i].pos === 'GK')) continue; c.bench.push(p.id) }
  return ch
}
import { baseOf, FORMATIONS, keyOf, letterOf } from '../engine/tactics'
const FORM = (f: string) => FORMATIONS[f]
const mp = (p: Player, i: number): MatchPlayer => ({ id: p.id, name: p.l, num: i, pos: p.pos, a: attrs(p), foot: p.foot, height: p.h, weight: p.w, cond: ok(p.cond) ? clamp(p.cond / 100, 0.35, 1) : 0.92, sharp: ok(p.sharp) ? p.sharp / 100 : 0.65, morale: ok(p.mor) ? p.mor / 100 : 0.65 })
/** shirt numbers that stay the same all season */
export function shirt(w: World, p: Player): number { const S = squad(w, p.club >= 0 ? p.club : w.user).sort((a, b) => a.joined - b.joined || b.ovr - a.ovr || a.id - b.id), want: Record<string, number[]> = { GK: [1, 13, 25], CB: [4, 5, 15, 24], LB: [3, 21], RB: [2, 22], DM: [6, 16], CM: [8, 14, 18], AM: [10, 20], LM: [11, 17], RM: [7, 19], LW: [11, 17], RW: [7, 19], ST: [9, 12, 23] }, used = new Set<number>(); for (const q of S) { let n = (want[q.pos] ?? []).find(x => !used.has(x)); if (!n) { n = 26; while (used.has(n)) n++ } used.add(n); if (q.id === p.id) return n } return 99 }
export function setupMatch(w: World, f: Fixture): MatchSetup {
  if (sick(w)) mend(w)
  const R = rosters(w), nums = (l: Player[]) => { const S = [...l].sort((a, b) => a.joined - b.joined || b.ovr - a.ovr || a.id - b.id), want: Record<string, number[]> = { GK: [1, 13, 25], CB: [4, 5, 15, 24], LB: [3, 21], RB: [2, 22], DM: [6, 16], CM: [8, 14, 18], AM: [10, 20], LM: [11, 17], RM: [7, 19], LW: [11, 17], RW: [7, 19], ST: [9, 12, 23] }, u = new Set<number>(), o = new Map<number, number>(); for (const q of S) { let n = (want[q.pos] ?? []).find(x => !u.has(x)); if (!n) { n = 26; while (u.has(n)) n++ } u.add(n); o.set(q.id, n) } return o }
  const mk = (id: number, home: boolean): MatchTeam => {
    const c = w.C[id], me = id === w.user, s = me ? { xi: c.xi, bench: c.bench } : pickXI(R[id], c.tac.formation), N = nums(R[id]); let tac: Tactics = { ...c.tac }
    const up = keen(w, id), L = me ? 0 : Math.min(5, c.mgr.lvl + (up ? 1 : 0)); if (!me && (L >= 3 || up)) tac = prepare(w, c, tac, id === f.h, up ? 5 : L)
    const pl = [...s.xi, ...s.bench].map(i => w.P[i]).filter(Boolean)
    // a club with hardly anybody left sends out whoever it has, hurt or banned, so that the match can be played
    if (pl.length < 11) for (const p of [...R[id]].sort((a, b) => +(a.inj > 0) - +(b.inj > 0) || b.ovr - a.ovr)) if (pl.length < 11 && !pl.includes(p)) pl.push(p)
    const cap = pl.slice(0, 11).reduce((b, p, i) => (at(p, 'lea') + p.age > at(pl[b], 'lea') + pl[b].age ? i : b), 0)
    const ix = (id: number | undefined) => { const i = id ? pl.findIndex(p => p.id === id) : -1; return i >= 0 && i < 11 ? i : undefined }, tk = me ? c.tk : undefined
    const T: MatchTeam = { name: c.name, players: pl.map(p => mp(p, N.get(p.id) ?? 99)), tactics: tac, ai: L, home, captain: ix(tk?.cap) ?? cap, penTaker: ix(tk?.pen), fkTaker: ix(tk?.fk), cornerTaker: ix(tk?.cor) }; if (me && w.ord?.length) T.wish = wishes(w, T); return T
  }
  return { seed: hash(w.seed, w.yr, f.id, w.me.w + w.me.d + w.me.l), teams: [mk(f.h, true), mk(f.a, false)], wet: chance(w.rng, 0.28) ? 0.3 + rnd(w.rng) * 0.6 : 0.1, extraTime: !!f.ko, neutral: !!f.n, strict: rnd(w.rng) }
}
/** the better coaches have watched your last games and prepare for the team they saw. Turn up with another plan and the work was for nothing. */
function prepare(w: World, c: Club, t: Tactics, home: boolean, L: number): Tactics {
  const u = w.C[w.user], ut = usualPlan(w), d = c.str - u.str
  if (d < -4) { t.mentality = Math.min(t.mentality, home ? 0 : -1); t.line = Math.min(t.line, 1); t.counter = 1 } else if (d > 4) t.mentality = Math.max(t.mentality, 1)
  if (ut.press === 2 && t.passing === 0) t.passing = 1; if (ut.mentality >= 1) t.counter = 1
  if (L >= 4) { if (ut.passing === 2 || ut.counter) t.line = Math.min(t.line, 1); if (ut.focus === -1 || ut.width === 0) t.width = Math.min(t.width, 1); if (ut.line === 2) { t.passing = 2; t.counter = 1 } if (ut.focus === 1 && baseOf(t.formation) === '3-4-3') t.formation = keyOf('4-4-2', letterOf(t.formation)); if (ut.mentality <= -1) { t.width = 2; t.focus = 1 } }
  if (L >= 5 && baseOf(ut.formation) === '4-3-3' && ['4-4-2', '3-5-2'].includes(baseOf(t.formation)) && d < 0) t.formation = keyOf('4-1-4-1', letterOf(t.formation))
  // much weaker: the closed version of the shape. Much stronger, and at home: the brave one
  if (d < -7) t.formation = keyOf(baseOf(t.formation), 'D'); else if (d > 7 && home && letterOf(t.formation) === 'A') t.formation = keyOf(t.formation, 'B')
  return t
}
export interface Report { f: Fixture; gate: number; mvp: number; rt: Record<number, number>; ach: string[] }
export function finishMatch(w: World, f: Fixture, m: Match): Report {
  const s = m.s, c = comp(w, f), friendly = c.k === 'friendly'; f.hs = ok(s.tm[0].score) ? s.tm[0].score : 0; f.as = ok(s.tm[1].score) ? s.tm[1].score : 0; if (s.so) { f.ph = s.so.g[0]; f.pa = s.so.g[1] } f.done = 1
  const rt: Record<number, number> = {}, mins = Math.round(m.time() / 60); let mvp = -1, mb = 0
  for (const t of [0, 1] as const) {
    const T = m.set.teams[t], ga = t ? f.hs : f.as, gf = t ? f.as : f.hs, L = [...s.p.filter(p => p.team === t).map(p => ({ ref: p.ref, st: p.st, en: p.en, yel: p.yel, inj: p.inj, red: p.on ? 0 : 1 })), ...s.out.filter(o => o.team === t).map(o => ({ ref: o.ref, st: o.st, en: o.en, yel: o.yel, inj: o.inj, red: 0 }))]
    for (const x of L) {
      for (const k in x.st) if (!ok((x.st as any)[k])) (x.st as any)[k] = 0
      const p = w.P[T.players[x.ref].id], end = x.st.off > 0 ? x.st.off : mins, min = clamp(end - x.st.on, 1, 120), won = gf > ga ? 0.15 : gf < ga ? -0.15 : 0, v = Math.round(clamp(Match.rating(x.st, p.pos, ga, min) + won - (x.red ? 1.4 : 0), 1, 10) * 10) / 10; rt[p.id] = v; if (v > mb) { mb = v; mvp = p.id }
      if (!friendly) played(w, p, v, x.st.g, x.st.as, min, ga === 0 && min > 60 && ['GK', 'CB', 'LB', 'RB'].includes(p.pos)); else p.sharp = clamp(p.sharp + 12, 0, 100)
      p.cond = ok(x.en) ? clamp(Math.round(x.en * 100) - 4, 20, 100) : 60; if (x.yel && !friendly) { p.st.yc++; if (p.st.yc % 5 === 0) { p.susp = 2; if (p.club === w.user) mail(w, 'medical', `${p.l} is suspended`, `Five yellow cards means he misses the next match.`, { who: p.id }) } } if (x.red && !friendly) { p.st.rc++; p.susp = 3 }
      if (x.inj) { injure(w, p); if (p.club === w.user) mail(w, 'medical', `${p.l}: ${p.injN.toLowerCase()}`, `The scan is back. He will be out for about ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}.`, { who: p.id }) }
    }
  }
  // a boy of the youth team in the squad for a real match: that is his first call-up
  if (!friendly) for (const t of m.set.teams) for (const x of t.players) { const p = w.P[x.id]; if (p?.club === w.user && p.sq === 2) p.cu = 1 }
  // one of your own plays his very first game: the stands, the board and the boys behind him like to see that
  if (!friendly) for (const i of Object.keys(rt).map(Number)) { const p = w.P[i], my = w.C[w.user]; if (p?.club !== w.user || p.home !== w.user || p.st.ap !== 1 || p.hist.some(h => h.club === w.user && h.ap > 0)) continue; my.fans = clamp(my.fans + 1, 0, 100); my.board = clamp(my.board + 0.5, 0, 100); p.mor = clamp(p.mor + 6, 0, 100); for (const q of squad(w, w.user)) if (q.sq === 2) q.mor = clamp(q.mor + 2, 0, 100); news(w, `${nm(p)}, ${p.age} and one of their own, plays his first game for ${my.name}`, 'record', w.user, p.id) }
  if (mvp >= 0) w.P[mvp].st.mom++
  for (const t of [f.h, f.a]) for (const p of squad(w, t)) if (p.susp > 0) p.susp--
  const g0 = w.C[f.h].cash; book(w, f); const gate = f.n ? 0 : w.C[f.h].cash - g0, me = w.me, mine = f.h === w.user ? f.hs - f.as : f.as - f.hs, opp = w.C[f.h === w.user ? f.a : f.h], my = w.C[w.user], ko = f.ko && mine === 0 ? (winner(f) === w.user ? 1 : -1) : 0
  if (!friendly) {
    me.gf += f.h === w.user ? f.hs : f.as; me.ga += f.h === w.user ? f.as : f.hs; const e = clamp((opp.rep - my.rep) * 0.03, -1, 1)
    if (mine > 0) { if (c.k === 'league') winBonus(w); me.w++; me.streak = Math.max(1, me.streak + 1); me.best = Math.max(me.best, me.streak); me.rep = clamp(me.rep + 0.28 + e * 0.3, 0, 100); me.xp += 30; my.board = clamp(my.board + 1.4 + e, 0, 100) } else if (mine < 0) { me.l++; me.streak = Math.min(0, me.streak - 1); me.rep = clamp(me.rep - 0.3 + e * 0.25, 0, 100); my.board = clamp(my.board - 1.7 + e, 0, 100) } else { me.d++; me.streak = 0; me.xp += 10 }
    foeAfter(w, f, mine || ko); if (ko > 0) my.board = clamp(my.board + 2, 0, 100); const big = Math.abs(mine); if (big >= 1) { const k = mine > 0 ? 'win' : 'loss'; if (!w.rec[k] || big > w.rec[k].v) w.rec[k] = { v: big, t: `${w.C[f.h].name} ${f.hs}-${f.as} ${w.C[f.a].name} (${seasonName(w.yr)})` } }
    for (const p of squad(w, w.user, 0)) if (!rt[p.id] && p.ovr >= my.str - 1 && !p.inj) p.mor = clamp(p.mor - 1.4 * (p.role === 2 ? 2 : 1), 0, 100)
  }
  if (!friendly) { grown(w, Object.keys(rt).map(Number).filter(id => w.P[id]?.club === w.user)); w.habit = [...(w.habit ?? []), { ...my.tac }].slice(-6) } planOver(w)
  w.lastXI = [...my.xi]; playDay(w); if (c.k !== 'league' && !friendly) advanceComp(w, c)
  news(w, `${w.C[f.h].name} ${f.hs}-${f.as} ${w.C[f.a].name}${f.ph || f.pa ? ` (${f.ph}-${f.pa} pens)` : ''}`, 'result', w.user); if (sick(w)) mend(w); return { f, gate, mvp, rt, ach: achieve(w) }
}

export const ACH: Record<string, [string, string]> = { win1: ['Off the mark', 'Win your first match'], win50: ['Fifty up', 'Win 50 matches'], win200: ['Double century', 'Win 200 matches'], str8: ['Unstoppable', 'Win 8 in a row'], league: ['Champions', 'Win a league title'], cup: ['Cup kings', 'Win a domestic cup'], world: ['Top of the world', 'Win the World Champions Cup'], treble: ['Treble winners', 'Win three trophies in one season'], rags: ['Rise from nothing', 'Win promotion to a top division'], acad: ['Our own', 'Field five home-grown players in a season squad with 20+ appearances'], wonder: ['Wonderkid factory', 'Develop an academy player to 80+'], bank: ['Rich list', 'Have €250M in the bank'], naija: ['Pride of Naija', 'Win the World Champions Cup with a Nigerian club'], globe: ['Globetrotter', 'Win the league in three countries'], crown: ['Crown maker', 'Coach the winner of the Golden Crown'], gem: ['Diamond polisher', 'Coach the Young Player of the Year'], youth: ['The next generation', 'Win the Under-20 League with your youth team'], coach: ['Coach of the season', 'Be voted the best coach in your league'], invinc: ['Invincibles', 'Finish a league season unbeaten'], legend: ['Legend', 'Reach a reputation of 95'], foe: ['Under his skin', 'Beat a rival coach five times'], peace: ['Bigger than that', 'End a feud with a rival coach in peace'], late: ['Before the clock stops', 'Sign a player in the last three hours of deadline day'], res3: ['Fire put out', 'Take three stars in a rescue of the day'], res7: ['Never off duty', 'Play the rescue of the day seven days in a row'], res50: ['Who do you call?', 'Collect 50 rescue stars'] }
export function achieve(w: World): string[] {
  const m = w.me, c = w.C[w.user], out: string[] = [], A = (k: string, ok: boolean) => { if (ok && !m.ach.includes(k)) { m.ach.push(k); m.xp += 150; out.push(k) } }, ty = m.tro.filter(t => t.yr === w.yr).length
  A('win1', m.w >= 1); A('win50', m.w >= 50); A('win200', m.w >= 200); A('str8', m.best >= 8); A('league', m.tro.some(t => Object.values(NATS).some(n => n.l1 === t.c))); A('cup', m.tro.some(t => Object.values(NATS).some(n => n.cup === t.c))); A('world', m.tro.some(t => t.c === 'World Champions Cup')); A('treble', ty >= 3); A('bank', !!c && c.cash > 2.5e8); A('naija', m.tro.some(t => t.c === 'World Champions Cup' && w.C[t.club].nat === 'NGA')); A('globe', new Set(m.tro.filter(t => Object.values(NATS).some(n => n.l1 === t.c)).map(t => w.C[t.club].nat)).size >= 3); A('legend', m.rep >= 95); A('youth', (w.yts ?? []).some(x => x.win)); A('foe', (w.foe?.h[0] ?? 0) >= 5 || (w.foes ?? []).some(f => f.h[0] >= 5)); A('peace', (w.foes ?? []).length > 0); A('res3', !!w.res?.log.some(l => l.s >= 3)); A('res7', (w.res?.top ?? 0) >= 7); A('res50', (w.res?.all ?? 0) >= 50); A('late', !!w.dd?.men.some(m => m.st === 'in' && m.h >= 20))
  if (c) { const S = squad(w, c.id); A('wonder', S.some(p => p.ac && p.ovr >= 80)); A('acad', S.filter(p => p.ac && p.st.ap >= 20).length >= 5) }
  return out
}

// ───────── the end of a season ─────────
/** full games for young and home-grown players that the board hopes to see in a season */
export const YOUTH = 40
export function endSeason(w: World) {
  const r = w.rng, u = w.C[w.user], pos = position(w, u), prev = u.tier
  // awards
  const best = (f: (p: Player) => number, q: (p: Player) => boolean = () => true) => { let b: Player | null = null, v = -1; w.P.forEach(p => { if (p && p.club >= 0 && q(p)) { const x = f(p); if (x > v) { v = x; b = p } } }); return b as Player | null }
  const avg = (p: Player) => (p.st.ap ? p.st.rt / p.st.ap : 0), aw = (t: string, p: Player | null, x: string) => { if (p) { w.awards.unshift({ yr: w.yr, t, pid: p.id, club: p.club, x }); if (p.club === w.user) mail(w, 'award', `${p.l} wins ${t}`, `${nm(p)}: ${x}.`, { who: p.id }) } }
  const done = w.gala?.yr === w.yr && w.gala.win > 0, met = w.young?.yr === w.yr && w.young.win > 0; seenNight(w); const pl = done ? w.P[w.gala!.win] : best(merit, p => p.st.ap >= 22); if (!done && pl) { aw(CROWN, pl, line(pl)); w.hof.unshift({ n: nm(pl), t: `${CROWN} ${seasonName(w.yr)}`, yr: w.yr, pid: pl.id }) }
  const gb = best(p => p.st.g + p.st.as * 0.01, p => p.st.ap > 5 && p.club >= 0 && w.C[p.club].tier === 1); aw('Golden Boot', gb, gb ? `${gb.st.g} goals` : ''); const yp = met ? w.P[w.young!.win] : best(promise, p => may(p, 1)); if (!met) aw(YOUNG, yp, yp ? `${yp.age} years old, ${line(yp)}` : '')
  const cp = best(p => avg(p) * 10 + p.st.g * 0.2, p => p.club === w.user && p.st.ap >= 12); aw(`${u.name} Player of the Season`, cp, cp ? `${cp.st.ap} appearances, ${avg(cp).toFixed(2)} average` : '')
  if (gb && (!w.rec.goals || gb.st.g > w.rec.goals.v)) w.rec.goals = { v: gb.st.g, t: `${nm(gb)}, ${gb.st.g} goals (${seasonName(w.yr)})` }
  bizSeason(w, pos); const kids = youthPay(w, u).n
  // league prizes, champions, promotion and relegation
  const up: number[] = [], dn: number[] = [], order: Record<string, number[]> = {}
  for (const c of w.comps.filter(x => x.k === 'league')) { const t = sortTable(c.table); order[c.nat + c.tier] = t.map(x => x.t); c.winner = t[0].t; t.forEach((x, i) => money(w, w.C[x.t], 'Prize money', c.prize * (0.22 + 0.78 * ((16 - i) / 16) ** 1.5))); trophyLeague(w, c, t[0].t); if (c.tier === 1) dn.push(...t.slice(-3).map(x => x.t)); else up.push(...t.slice(0, 3).map(x => x.t)); if (c.teams.includes(w.user) && t.find(x => x.t === w.user)!.l === 0 && !w.me.ach.includes('invinc')) { w.me.ach.push('invinc'); w.me.xp += 400 } }
  if (up.includes(w.user) && !w.me.ach.includes('rags')) w.me.ach.push('rags')
  foeSeason(w, order); const o = natOrder(w), fin = o.map(n => { const l = order[n + 1].filter(t => !dn.includes(t)), cup = w.comps.find(c => c.k === 'cup' && c.nat === n)!.winner; if (cup >= 0 && !l.slice(0, 5).includes(cup) && l.includes(cup)) { l.splice(l.indexOf(cup), 1); l.splice(4, 0, cup) } return l })
  const m = w.me, dW = m.w - m.career.reduce((s, x) => s + x.w, 0), dD = m.d - m.career.reduce((s, x) => s + x.d, 0), dL = m.l - m.career.reduce((s, x) => s + x.l, 0)
  w.rev = review(w, { pos, order: order[u.nat + u.tier], W: dW, D: dD, L: dL, move: up.includes(u.id) ? 'up' : dn.includes(u.id) ? 'down' : '', crown: pl?.id ?? 0, young: yp?.id ?? 0 })
  // seasons go into the record book
  w.P.forEach(p => { if (!p) return; if (p.st.ap) p.hist.push({ yr: w.yr, club: p.club, ap: p.st.ap, g: p.st.g, as: p.st.as, av: Math.round(avg(p) * 100) / 100, ovr: p.ovr }); if (p.hist.length > 16) p.hist.shift(); if (p.loan) endLoan(w, p) })
  m.career.push({ yr: w.yr, club: w.user, pos, w: dW, d: dD, l: dL, tr: m.tro.filter(t => t.yr === w.yr).map(t => t.c) })
  for (const c of w.comps) if (c.winner >= 0 && (c.k !== 'league' || c.tier === 1)) { const fi = w.fx.filter(f => f.c === c.id && f.done).pop(); w.past.unshift({ yr: w.yr, c: c.name, w: c.winner, r: c.k === 'league' ? order[c.nat + '1'][1] : fi ? (winner(fi) === fi.h ? fi.a : fi.h) : -1, top: '' }) }
  if (w.past.length > 260) w.past.length = 260
  const d = u.aim - pos; m.rep = clamp(m.rep + clamp(d * 0.9, -7, 7), 1, 100); u.board = clamp(u.board + clamp(d * 1.6, -14, 14) + (m.tro.some(t => t.yr === w.yr) ? 10 : 0) + (kids >= YOUTH ? 4 : 0) + (u.cash > 0 ? 1 : -4), 0, 100)
  const nc = nationsCup(w); w.intl.unshift({ yr: w.yr, name: 'Nations Cup', win: nc.win, run: nc.run })
  mail(w, 'board', `Season review: ${pos}${ord(pos)} place`, `${d >= 2 ? 'Better than we dared hope.' : d >= -1 ? 'About what we expected.' : 'Not good enough for this club.'} You won ${dW}, drew ${dD} and lost ${dL}. ${COUNTRY[nc.win][0]} won the Nations Cup this summer, beating ${COUNTRY[nc.run][0]} in the final.`, { from: 'Chairman' })
  if (u.board < 14) { const lost = u.name; m.sacked++; w.over = 1; mail(w, 'board', 'You have been dismissed', `Finishing ${pos}${ord(pos)} cost you the job at ${lost}.`, { from: 'Chairman' }) }
  // reputations drift towards what clubs actually achieve
  for (const c of w.C) { const l = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, p = order[c.nat + c.tier].indexOf(c.id) + 1; void l; c.rep = clamp(c.rep + (c.aim - p) * 0.28 + clamp((nameOf(c.str) - c.rep) * 0.09, -1.5, 3.5) + (up.includes(c.id) ? 4 : dn.includes(c.id) ? -5 : 0), 5, 99); if (up.includes(c.id)) c.tier = 1; if (dn.includes(c.id)) c.tier = 2; c.board = c.id === w.user ? c.board : 60; if (c.id !== w.user && c.mgr.rep < 95) c.mgr.rep += (c.aim - p) * 0.4 }
  const fund = growth(u); if (fund) { money(w, u, 'Growth fund', fund); mail(w, 'board', 'Help from the league', `Every summer the ${NATS[u.nat].l2} helps its newest clubs to catch up. ${u.name} get ${eur(fund)}, for players, wages or the ground. The help ends when you go up, or when you can stand on your own feet.`, { from: 'Chairman' }) }
  if (u.tier !== prev) mail(w, 'board', u.tier === 1 ? 'Promoted!' : 'Relegated', u.tier === 1 ? `${u.name} are going up. The town has not slept.` : `${u.name} go down. The board expects an immediate return.`, { from: 'Chairman' })
  for (const n in w.coef) w.coef[n] = w.coef[n] * 0.8 + (w.coef[n] > 70 ? 14 : 9)
  // new year
  bookYouth(w); w.yr++; w.day = 0; older(w); contracts(w); retire(w); w.P.forEach(p => { if (p) { p.cond = 100; p.susp = 0; p.sharp = Math.min(p.sharp, 58); p.form = []; if (p.sq === 2 && p.age > 19) p.sq = p.club === w.user ? 1 : 0 } })
  for (const c of w.C) { c.str = clubStr(w, c); if (c.id !== w.user) c.ticket = usual(c) }
  const q = qualify(w, fin); newSeasonComps(w, q); carryBuild(w); pool(w); foeSummer(w); w.summer = 1; achieve(w); if (!w.over) fixXI(w)
  ordersSeason(w); yearLetter(w); bizNew(w); const lk = outlook(w, u)
  mail(w, 'board', `Targets for ${seasonName(w.yr)}`, `Finish around ${u.aim}${ord(u.aim)}. There is ${eur(u.cash)} in the bank. With the squad as it is, the season would end with about ${eur(lk.end + lk.prize)}.${q.cc.includes(u.id) ? ' We are in the World Champions Cup.' : q.sh.includes(u.id) ? ' We are in the Continental Shield.' : ''}`, { from: 'Chairman' })
  void r; void windowOpen; void callups
}
function trophyLeague(w: World, c: Comp, t: number) { const cash = w.C[t].cash; trophy(w, t, c); w.C[t].cash = cash; const s = w.C[t].fin.season; s['Prize money'] = (s['Prize money'] ?? 0) - c.prize }
/** old players stop; clubs and academies replace them so the world never runs dry */
function retire(w: World) {
  const r = w.rng, n = w.C.map(() => 0), raised = (p: Player) => p.home === w.user && p.age < 24 // a boy you raised can still come home
  w.P.forEach(p => { if (!p) return; const go = p.age >= 34 && chance(r, (p.age - 33) * 0.2 + (p.club < 0 ? 0.35 : 0) + (p.pos === 'GK' ? -0.22 : 0)) || (p.club < 0 && p.age > 29 && chance(r, 0.4)); if (p.club === -2) return; /* a man stops only once */ if (go) { if (p.club === w.user) mail(w, 'contract', `${p.l} retires`, `${nm(p)} hangs up his boots at ${p.age} after ${p.hist.reduce((s, h) => s + h.ap, 0)} appearances and ${p.hist.reduce((s, h) => s + h.g, 0)} goals.`, { who: p.id }); const g = p.hist.reduce((s, h) => s + h.g, 0); if (p.ovr >= 80 || g > 150 || p.caps > 80) w.hof.unshift({ n: nm(p), t: `${p.hist.reduce((s, h) => s + h.ap, 0)} apps, ${g} goals, ${p.caps} caps`, yr: w.yr, pid: p.id }); p.club = -2; p.st.ap = 0 } else if (p.club >= 0) n[p.club]++ })
  // men no club wants for good go and do something else, the weakest first
  w.P.filter(p => p && p.club === -1 && !raised(p)).sort((a, b) => b.ovr + Math.max(0, b.pot - b.ovr) * 0.4 - a.ovr - Math.max(0, a.pot - a.ovr) * 0.4).slice(320).forEach(p => (p.club = -2))
  // forget men nobody can meet again, unless they played for you or made the hall of fame
  const keep = new Set([...w.hof.map(h => h.pid), ...w.awards.map(a => a.pid)]); w.P.forEach((p, i) => { if (p && (p.club === -2 || (p.club === -1 && p.age < 20 && p.pot < 62 && !raised(p))) && !keep.has(p.id) && !p.hist.some(h => h.club === w.user)) delete w.P[i] })
  for (const c of w.C) { if (c.id === w.user) continue; const info = NATS[c.nat], g = info.grps[0][0]; const k = Math.max(0, 27 - n[c.id]); for (let i = 0; i < Math.min(8, Math.max(3, k)); i++) { const p = prospect(w, c.id, chance(r, 0.76) ? g : pick(r, info.grps)[0], pick(r, ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'AM', 'LW', 'RW', 'ST', 'ST'] as const), clamp(c.rep / 16, 1, 6), int(r, 16, 18)); p.sq = c.str < 63 ? 0 : 2 } for (const p of squad(w, c.id, 2)) if (p.ovr > c.str - 11 || p.age > 18) p.sq = 0 }
  for (let i = 0; i < 40; i++) { const g = pick(r, ['nga', 'waf', 'por', 'spa', 'sla', 'fra', 'eng', 'ita', 'ger']); const p = makePlayer(w, { grp: g, pos: pick(r, ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as const), ovr: 54 + rnd(r) * 12, age: int(r, 19, 31), club: -1, rep: 12 }); w.P[p.id] = p }
}

// ───────── decisions that need the whole game ─────────
export function act(w: World, id: number, e: string): string {
  const m = w.msg.find(x => x.id === id); if (!m?.act || m.act.done) return ''; const d = m.act.d, k = m.act.k
  if (k === 'bid') { const p = w.P[d.pid], t = w.C[d.to]; if (p.club !== w.user) { m.act.done = 'He has already gone.'; return m.act.done } if (e === 'yes') { movePlayer(w, p, t.id, d.fee, wantWage(p, t), 4); fixXI(w); m.act.done = `${nm(p)} is sold for ${eur(d.fee)}.` } else if (e === 'more') { const a = nice(d.fee * 1.2); d.n++; if (a <= d.max || (d.n < 2 && chance(w.rng, 0.12))) { d.fee = a; m.title = `${t.name} raise their bid to ${eur(a)} for ${p.l}`; m.act.opts = [{ t: `Accept ${eur(a)}`, e: 'yes' }, { t: 'Reject', e: 'no' }]; m.read = 0; return `They come back with ${eur(a)}.` } m.act.done = `${t.name} say that is too much and walk away.` } else { m.act.done = 'Bid rejected.'; if (p.pers === 1 && t.rep > w.C[w.user].rep + 6) { p.mor -= 14; m.act.done += ` ${p.l} wanted that move and is unhappy.` } } m.read = 1; return m.act.done }
  if (k === 'loanbid') { const p = w.P[d.pid]; if (e === 'yes' && p.club === w.user) { money(w, w.C[w.user], 'Transfers in', d.fee); loanOut(w, p, d.to, Math.max(4, Math.ceil((END_DAY - 7 - w.day) / 7)), 0); fixXI(w); m.act.done = `${p.l} joins on loan until the end of the season.` } else m.act.done = 'Offer rejected.'; m.read = 1; return m.act.done }
  if (k === 'job') { if (e === 'yes') { m.act.done = `You are the new manager of ${w.C[d.club].name}.`; changeJob(w, d.club) } else { m.act.done = 'You stay where you are.'; const c = w.C[w.user]; if (c) { c.board = clamp(c.board + 6, 0, 100); c.fans = clamp(c.fans + 4, 0, 100) } } m.read = 1; return m.act.done }
  if (k === 'crown' || k === 'night') return skip(w, id)
  if (k === 'deal') return signDeal(w, d.s, Number(e))
  return answer(w, id, e)
}
export function changeJob(w: World, to: number) { w.habit = []; delete w.once; delete w.did; if (w.dd && !w.dd.end) { w.dd.bids = []; w.dd.men = [] } if (w.foe?.club === to) foeOut(w, true); const old = w.C[w.user]; if (old) { delete old.biz; old.red = 0; for (const p of w.P) if (p?.buy) delete p.buy; for (const m of w.msg) if (m.act && !m.act.done && m.act.k !== 'job') m.act.done = 'That is for the next manager.';  old.mgr = { ...old.mgr, name: pick(w.rng, ['Carlos', 'Erik', 'Samson', 'Laurent', 'Jorge']) + ' ' + pick(w.rng, ['Mendes', 'Lindqvist', 'Achebe', 'Moreau', 'Rossi']), lvl: 3, since: w.yr } } const c = w.C[to]; c.mgr = { name: w.me.name, lvl: 0, rep: w.me.rep, since: w.yr, seed: w.me.seed, grp: w.me.grp }; joinClub(w, c, false) }
/** clubs that would take you after a dismissal */
export function vacancies(w: World): Club[] { const t = w.me.rep; return w.C.filter(c => c.id !== w.user && c.rep < t + 14 && c.rep > t - 26).sort((a, b) => ((a.id * 7919 + w.day * 31 + w.yr) % 101) - ((b.id * 7919 + w.day * 31 + w.yr) % 101)).slice(0, 5).sort((a, b) => b.rep - a.rep) }
export const table = (w: World, c: Comp) => sortTable(c.table)
export { compLabel, dateStr, fairWage }
