import { chance, hash, int, makeRng, pick, range, weighted } from '../core/rng'
import { clamp } from '../core/math'
import { FORMATIONS } from '../engine/tactics'
import { Match } from '../engine/match'
import type { MatchSetup, MatchState, MEvent } from '../engine/types'
import { clubStr, newCareer, setupMatch } from './game'
import { makeWorld } from './gen'
import { NATS, type Fixture, type Rescue, type World, YROOM } from './types'
import { prospect } from './life'
import { mail } from './mail'
import { squad } from './season'

/**
 * The rescue of the day. Somebody's match is going wrong, and you take over for the last half hour. It is the same match for everybody who plays
 * that day, so friends can compare. It never touches your own club, but the experience counts, and seven days in a row bring a young talent.
 */
type Need = 'draw' | 'win' | 'two' | 'shut' | 'thru' | 'ninety'
interface Kind { k: string; t: string; s: (a: string, b: string) => string; min: number; sc: [number, number]; gap: number; need: [Need, Need, Need]; ko?: 1; red?: 1; legs?: number }
export const NEED: Record<Need, string> = { draw: 'Do not lose', win: 'Win the match', two: 'Win by two goals or more', shut: 'Win without letting in another goal', thru: 'Go through, on penalties if you must', ninety: 'Win it in normal time' }
const KINDS: Kind[] = [
  { k: 'late', t: 'One goal to find', s: (a, b) => `${b} have just scored and the ground has gone quiet. The coach of ${a} has walked out. You have half an hour.`, min: 58, sc: [0, 1], gap: 7, need: ['draw', 'win', 'two'] },
  { k: 'hold', t: 'Hold the line', s: (a, b) => `${a} have gone in front against a much better side, and now ${b} are coming with everything. Keep them out.`, min: 57, sc: [1, 0], gap: -7, need: ['win', 'shut', 'two'] },
  { k: 'ten', t: 'Ten men', s: (a, b) => `A red card has left ${a} a man short, and ${b} smell blood. It is still level.`, min: 58, sc: [1, 1], gap: 0, need: ['draw', 'win', 'two'], red: 1 },
  { k: 'cup', t: 'Cup night', s: (a, b) => `${a} against ${b}, one match, one place in the next round. If it stays level there is extra time, and then penalties.`, min: 68, sc: [1, 1], gap: 2, need: ['thru', 'ninety', 'two'], ko: 1 },
  { k: 'giant', t: 'Little against large', s: (a, b) => `Nobody gave ${a} a chance against ${b}, and at the break it is still goalless. Make it a night to remember.`, min: 46, sc: [0, 0], gap: -3, need: ['draw', 'win', 'two'] },
  { k: 'two', t: 'Two behind', s: (a, b) => `${a} were the favourites. ${b} have scored twice, and the changing room is silent. A whole half is left to turn it around.`, min: 46, sc: [0, 2], gap: 14, need: ['draw', 'win', 'two'] },
  { k: 'wild', t: 'Six goals already', s: (a, b) => `Nobody can defend tonight. ${a} and ${b} have three each, and the next one could settle it.`, min: 62, sc: [3, 3], gap: 4, need: ['draw', 'win', 'two'] },
  { k: 'legs', t: 'Empty legs', s: (a, b) => `${a} lead ${b}, but they have run themselves into the ground. Use your changes well.`, min: 60, sc: [2, 1], gap: -3, need: ['win', 'shut', 'two'], legs: 0.6 },
  { k: 'derby', t: 'The whole town is watching', s: (a, b) => `${b} have just gone in front again, and their fans are singing. ${a} cannot lose this one.`, min: 60, sc: [1, 2], gap: 8, need: ['draw', 'win', 'two'] },
  { k: 'final', t: 'A final slipping away', s: (a, b) => `The ribbons on the cup already have the colours of ${b}. ${a} need a goal just to stay alive.`, min: 62, sc: [0, 1], gap: 8, need: ['thru', 'ninety', 'two'], ko: 1 },
]
/** how many times you may try each day, and what one, two and three stars are worth */
export const TRIES = 3, STAR_XP = [0, 25, 50, 80], WEEK = 7
/** days are counted by the calendar on your device, so a new rescue is there from midnight */
export const dayNo = (t = new Date()) => Math.floor((t.getTime() - t.getTimezoneOffset() * 60000) / 864e5)
/** hours and minutes until the next one */
export const untilNext = (t = new Date()) => { const e = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime(), m = Math.max(1, Math.ceil((e - t.getTime()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min` }
/** ten kinds take turns in a new order every ten days, and none comes twice running */
export function kindOf(n: number): Kind {
  const order = (b: number) => KINDS.map((_, i) => i).sort((x, y) => hash(b, x, 91) - hash(b, y, 91)), L = KINDS.length, b = Math.floor(n / L), o = order(b)
  if (o[0] === order(b - 1)[L - 1]) [o[0], o[1]] = [o[1], o[0]]
  return KINDS[o[((n % L) + L) % L]]
}

// ───────── the match itself ─────────
export interface Scene { n: number; w: World; f: Fixture; me: 0 | 1; kind: Kind }
/** a small world of its own, the same on every device. Your settings are lent to it, so sound and picture stay as you like them. */
const SEED = 20270101
/** kinder on a Monday, hardest on a Sunday */
const EASE = [3, 2, 1, 0, 0, -1, -2], dow = (n: number) => (((n + 3) % 7) + 7) % 7
export function scene(n: number, me?: { name: string; seed: number; grp: string; nat: World['me']['nat'] }, prefs?: World['prefs']): Scene {
  const w = makeWorld(SEED), kind = kindOf(n), r = makeRng(hash(n, 77)), nat = kindNat(n), gap = kind.gap + EASE[dow(n)]
  // two clubs of one country whose strength is as far apart as the story asks
  const L = w.C.filter(c => c.nat === nat && c.tier === 1 && !c.own).map(c => ({ c, v: clubStr(w, c) })), pairs = L.flatMap(a => L.filter(b => b !== a).map(b => ({ a: a.c, b: b.c, d: Math.abs(a.v - b.v - gap) }))).sort((x, y) => x.d - y.d), { a: you, b: them } = pick(r, pairs.slice(0, 5))
  newCareer({ name: me?.name ?? 'The Gaffer', nat: me?.nat ?? 'NGA', grp: me?.grp ?? 'nga', look: me?.seed ?? 1, club: you.id, diff: 3, style: 'balanced', seed: SEED }, w); if (prefs) w.prefs = prefs
  const home = chance(r, kind.gap < 0 ? 0.3 : 0.6), c = w.comps.find(c => c.k === (kind.ko ? 'cup' : 'league') && c.teams.includes(you.id) && c.teams.includes(them.id))!, end = kind.k === 'final'
  const f: Fixture = { id: w.fid++, c: c.id, r: kind.ko ? c.rounds.length - (end ? 1 : 2) : int(r, 4, 20), day: w.day, h: home ? you.id : them.id, a: home ? them.id : you.id, hs: 0, as: 0, done: 0, ko: kind.ko ?? 0, n: end ? 1 : 0, ph: 0, pa: 0, g: -1 }
  return { n, w, f, me: home ? 0 : 1, kind }
}
const kindNat = (n: number) => { const L = Object.keys(NATS) as (keyof typeof NATS)[], at = (b: number) => hash(b, 13) % L.length; return L[(at(Math.floor(n / L.length)) + (n % L.length) * 3) % L.length] }
/** what the first two thirds left behind: as many passes and shots again, twice over, and legs as tired as they would be */
function full(m: Match, legs: number[]) {
  const up = (o: object) => { const q = o as Record<string, number>; for (const k in q) if (!['g', 'as', 'yel', 'red', 'conc', 'on', 'off'].includes(k)) q[k] *= THIRDS }
  for (const T of m.s.tm) { T.poss *= THIRDS; up(T.st) } m.s.p.forEach((p, i) => { up(p.st); p.en = clamp(p.en - (THIRDS - 1) * Math.max(0, legs[i] - p.en), 0.2, 1) })
}
/** the last third of the first half is really played, quickly enough for a slow tablet, and the first two went the same way. Then the goals, the red card and the minute of the story are put in. */
const FROM = 30 * 60, THIRDS = 3
export function open(x: Scene, go = 1): { set: MatchSetup; st: MatchState; ev: MEvent[] } {
  const { kind, me, n } = x, them = 1 - me; let m!: Match, set!: MatchSetup; x.w.rng = makeRng(hash(SEED, n))
  for (let i = 0; i < 6; i++) { // a story of its own: no first half that already lost a man
    set = setupMatch(x.w, x.f); set.seed = hash(SEED, n, go, i); m = new Match(set); m.s.clock = FROM; const legs = m.s.p.map(p => p.en); while (m.s.phase !== 'break' && m.s.phase !== 'end') m.step(); full(m, legs); if (m.s.p.every(p => p.on && !p.inj) && !m.s.out.length) break
  }
  const s = m.s, r = makeRng(hash(n, go, 5)), at = kind.min * 60, sc: [number, number] = me ? [kind.sc[1], kind.sc[0]] : [...kind.sc]
  m.ev = m.ev.filter(e => !['goal', 'goal?', 'varno', 'var'].includes(e.k)); for (const p of s.p) { p.st.g = 0; p.st.as = 0; p.act = ''; p.at = 0 }
  if (kind.red) { const L = s.p.filter(p => p.team === me && p.slot > 0 && ['CM', 'DM', 'CB'].includes(FORMATIONS[s.tm[me].tac.formation][p.slot].pos)); s.clock = 41 * 60; m.sendOff(pick(r, L.length ? L : s.p.filter(p => p.team === me && p.slot > 4)), false); s.clock = 45 * 60 }
  // the last goal is the one that has just gone in: the other side kicks off
  const last = kind.sc[0] > kind.sc[1] ? me : kind.sc[1] > kind.sc[0] ? them : kind.k === 'wild' ? me : them, T = [...Array(sc[0]).fill(0), ...Array(sc[1]).fill(1)] as (0 | 1)[], tail = T.lastIndexOf(last as 0 | 1); if (tail >= 0) T.push(...T.splice(tail, 1))
  const when = T.map(() => range(r, 6, kind.min - 4)).sort((a, b) => a - b); if (T.length && kind.min > 46) when[T.length - 1] = kind.min - 0.6
  const head = T.slice(0, -1).sort(() => (pick(r, [0, 1]) ? 1 : -1)); [...head, ...T.slice(-1)].forEach((t, i) => {
    const L = s.p.filter(p => p.team === t && p.on && p.slot > 0), pos = (p: (typeof L)[0]) => FORMATIONS[s.tm[t].tac.formation][p.slot].pos, by = weighted(r, L, p => (/ST|W/.test(pos(p)) ? 6 : /AM|CM|LM|RM/.test(pos(p)) ? 2.5 : 0.6)), to = pick(r, L.filter(p => p !== by)), set1 = chance(r, 0.66) ? to.i : -1
    by.st.g++; by.st.sho++; by.st.sot++; if (set1 >= 0) { to.st.as++; to.st.key++ } const a = s.tm[t].st; a.sho++; a.sot++; a.xg += 0.31; m.ev.push({ t: when[i] * 60, k: 'goal', team: t, p: by.i, p2: set1, x: s.tm[t].dir * 52, z: 0, v: 0, h: when[i] < 45 ? 1 : 2 })
  })
  m.ev.sort((a, b) => (a.h ?? 1) - (b.h ?? 1) || a.t - b.t); s.tm[0].score = sc[0]; s.tm[1].score = sc[1]; s.tm[last].mom = 0.35; s.tm[1 - last].mom = -0.2
  s.kickTeam = last as 0 | 1; s.jump = Math.max(0, at - 45 * 60); for (const p of s.p) p.en = clamp(p.en * (p.team === me && kind.legs ? kind.legs : 1) - (kind.min - 45) * 0.004, 0.2, 1)
  return { set, st: m.snapshot(), ev: m.ev.slice() }
}
/** which of the three aims were met when the whistle went */
export function starsFor(kind: Kind, me: 0 | 1, m: Match): number {
  const s = m.s, d = s.tm[me].score - s.tm[1 - me].score, so = s.so ? Math.sign(s.so.g[me] - s.so.g[1 - me]) : 0, in90 = s.half <= 2, more = s.tm[1 - me].score - kind.sc[1]
  const ok: Record<Need, boolean> = { draw: d >= 0, win: d > 0, two: d >= 2, shut: d > 0 && more <= 0, thru: d > 0 || so > 0, ninety: d > 0 && in90 }
  let n = 0; for (const k of kind.need) { if (!ok[k]) break; n++ } return n
}

// ───────── what it leaves in your career ─────────
export interface Paid { n: number; stars: number; was: number; xp: number; run: number; fresh: boolean; gift: { id: number; name: string } | null; score: string; left: number }
const blank = (n: number): Rescue => ({ n, tries: 0, best: 0, last: -9, run: 0, top: 0, all: 0, days: 0, log: [] })
/** today's page of your rescue book, only to look at */
export function peek(w: World, n = dayNo()): Rescue { const b: Rescue = { ...blank(n), ...w.res, log: [...(w.res?.log ?? [])] }; for (const k of ['n', 'tries', 'best', 'last', 'run', 'top', 'all', 'days'] as const) if (!Number.isFinite(b[k])) b[k] = 0; if (b.n !== n) { b.n = n; b.tries = 0; b.best = 0 } return b }
const book = (w: World, n: number) => (w.res = peek(w, n))
/** the row is alive if you played yesterday or today */
export const runNow = (w: World, n = dayNo()) => { const b = peek(w, n); return b.last >= n - 1 ? b.run : 0 }
/** can you have a go today? */
export const canTry = (b: Rescue) => b.tries < TRIES && b.best < 3
/** you walk out: this try counts from now on, also if you leave. Answers which try it is, or 0 */
export function take(w: World, n = dayNo()): number { const b = book(w, n); return canTry(b) ? ++b.tries : 0 }
/** the whistle has gone: stars, experience, the row of days, and every seventh day a talent for your academy */
export function settle(w: World, n: number, stars: number, score = ''): Paid {
  const b = book(w, n), was = b.best, up = Math.max(0, stars - was), xp = Math.max(0, STAR_XP[stars] - STAR_XP[Math.min(was, stars)]), fresh = n > b.last; b.best = Math.max(was, stars); b.all += up; w.me.xp += xp
  if (fresh) { b.run = n === b.last + 1 ? b.run + 1 : 1; b.last = n; b.days++; b.top = Math.max(b.top, b.run) }
  const day = b.log.find(l => l.n === n); if (day) day.s = Math.max(day.s, stars); else b.log = [...b.log, { n, s: stars }].slice(-28)
  let gift: Paid['gift'] = null
  if (fresh && b.run % WEEK === 0) {
    const c = w.C[w.user]
    if (c && !w.over && squad(w, c.id, 2).length < YROOM) { const p = prospect(w, c.id, NATS[c.nat].grps[0][0], pick(w.rng, ['ST', 'LW', 'RW', 'AM', 'CM', 'CB'] as const), Math.min(5, (w.acad.home ?? 1) + 2), 16); gift = { id: p.id, name: `${p.f} ${p.l}` }; mail(w, 'youth', `${p.f} ${p.l} wants to play for you`, `He is 16, and he has watched your rescues ${b.run} days in a row. He asked your youth coach for a trial, and the coach did not let him go home. He has joined your youth team.`, { who: p.id }) }
    else w.me.xp += 200
  }
  return { n, stars, was, xp, run: b.run, fresh, gift, score, left: canTry(b) ? TRIES - b.tries : 0 }
}
/** a line to send to a friend */
export const shareText = (p: Paid, kind: Kind) => `The Gaffer, rescue of the day: ${kind.t}. ${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)} ${p.score}${p.run > 1 ? `, ${p.run} days in a row` : ''}. Can you do better?`
