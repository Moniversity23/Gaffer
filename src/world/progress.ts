import { FORMATIONS } from '../engine/tactics'
import type { Tactics } from '../engine/types'
import { comp, inDays, myFx, YOUTH } from './game'
import { ord, position } from './life'
import { eur } from './market'
import { fit, pickXI, squad, strength } from './season'
import { youthPay } from './biz'
import { outlook } from './books'
import type { Club, Fixture, Player, World } from './types'

// ───────── manager level: the experience you already earn from results and achievements ─────────
/** level n to n+1 costs 100 + 50n */
export function level(xp: number) { let n = 1, need = 150, left = Math.max(0, xp); while (left >= need && n < 99) { left -= need; n++; need = 100 + 50 * n } return { n, xp: Math.round(left), need } }

// ───────── before a match ─────────
/** the two elevens as they will be on the day, and what each is worth: yours as you picked it, theirs as a coach would pick it */
export function sides(w: World, f: Fixture): { att: number; def: number; xi: number[] }[] {
  const n = f.day - w.day, see = (p: Player) => inDays(w, p, n)
  return [w.C[f.h], w.C[f.a]].map(c => { const fm = FORMATIONS[c.tac.formation] ? c.tac.formation : '4-3-3', own = c.id === w.user && c.xi.length === 11 && c.xi.every(i => w.P[i]?.club === c.id && fit(see(w.P[i]))), xi = own ? c.xi : pickXI(squad(w, c.id).map(see), fm).xi; return { ...strength(w, xi, fm, see), xi } })
}
/** chance to win, draw and lose, from the same sums the statistical matches use. Nothing here touches the world's dice. */
export function odds(w: World, f: Fixture): [number, number, number] {
  const T = sides(w, f)
  const H = w.C[f.h], A = w.C[f.a], ha = f.n ? 0 : 0.17, lv = (H.mgr.lvl - A.mgr.lvl) * 0.045, men = (H.tac.mentality + A.tac.mentality) * 0.05, cl = (x: number) => Math.max(0.08, Math.min(6.5, x))
  const lh = cl(1.3 * Math.exp(0.062 * (T[0].att - T[1].def) + ha + lv + men)), la = cl(1.3 * Math.exp(0.062 * (T[1].att - T[0].def) - ha * 0.45 - lv + men)), P = (l: number) => { const o = [Math.exp(-l)]; for (let k = 1; k < 13; k++) o.push((o[k - 1] * l) / k); return o }, h = P(lh), a = P(la)
  let win = 0, dr = 0, all = 0; h.forEach((x, i) => a.forEach((y, j) => { all += x * y; if (i > j) win += x * y; else if (i === j) dr += x * y })); win /= all; dr /= all; const pw = Math.round((f.h === w.user ? win : 1 - win - dr) * 100), pd = Math.round(dr * 100); return [pw, pd, 100 - pw - pd]
}
/** one thing to try against this opponent, by the same reasoning the opposing coaches use on you */
/** one idea against this opponent, and `x`: what it means for your instructions */
export function tip(o: Club): { see: string; so: string; x: (t: Tactics) => Partial<Tactics> } {
  const t = o.tac
  if (t.press === 2) return { see: 'They press hard.', so: 'Direct passing goes over the top of it.', x: () => ({ passing: 2 }) }
  if (t.line === 2) return { see: 'They hold a high line.', so: 'Counter-attacks can run in behind.', x: () => ({ counter: 1, passing: 2 }) }
  if (t.mentality >= 1) return { see: 'They push men forward.', so: 'Counter-attacks will find space.', x: u => ({ counter: 1, mentality: Math.min(u.mentality, 0) }) }
  if (t.line === 0 || t.mentality <= -1) return { see: 'They sit deep.', so: 'Play wide and quick to stretch them.', x: () => ({ width: 2, tempo: 2, focus: 1 }) }
  if (t.focus < 0 || t.width === 0) return { see: 'They play through the middle.', so: 'Stay narrow and make them go around.', x: () => ({ width: 0 }) }
  if (t.focus > 0 || t.width === 2) return { see: 'They attack down the wings.', so: 'Keep your full-backs at home.', x: u => ({ line: Math.min(u.line, 1), mentality: Math.min(u.mentality, 0) }) }
  if (t.passing === 2) return { see: 'They go long.', so: 'Pick centre-backs who win headers, and do not stand too high.', x: u => ({ line: Math.min(u.line, 1) }) }
  return { see: 'They play it straight.', so: 'Trust your own game.', x: () => ({}) }
}

// ───────── what the board wants ─────────
export interface Aim { t: string; s: string; v: number; ok: boolean }
export function aims(w: World): Aim[] {
  const c = w.C[w.user], lg = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, pos = position(w, c), n = lg.teams.length, pl = lg.table.find(r => r.t === c.id)!.p, end = outlook(w, c), last = end.end + end.prize, kids = youthPay(w, c).n
  return [
    { t: c.aim === 1 ? 'Win the league' : `Finish ${c.aim}${ord(c.aim)} or higher`, s: pl ? `${pos}${ord(pos)} now` : 'Not started', v: pl ? Math.max(4, Math.min(100, ((n - pos) / Math.max(1, n - c.aim)) * 100)) : 0, ok: pl > 0 && pos <= c.aim },
    { t: 'End the season with money left', s: c.cash < 0 ? `${eur(c.cash)} now` : `about ${eur(last)} in May`, v: c.cash < 0 ? 4 : last < 0 ? 35 : 100, ok: c.cash >= 0 && last >= 0 },
    { t: `Give ${YOUTH} games to young or home-grown players`, s: `${kids} so far`, v: Math.max(3, Math.min(100, (kids / YOUTH) * 100)), ok: kids >= YOUTH },
  ]
}

// ───────── how the season is going ─────────
/** league points after each match played */
export function points(w: World): number[] { let n = 0; return myFx(w).filter(f => f.done && comp(w, f).k === 'league').map(f => { const d = f.h === w.user ? f.hs - f.as : f.as - f.hs; return (n += d > 0 ? 3 : d === 0 ? 1 : 0) }) }
/** the man in form: best average over his last four matches */
export function inForm(w: World): { p: Player; av: number; n: number } | null {
  let b: { p: Player; av: number; n: number } | null = null
  for (const p of squad(w, w.user)) { const L = p.form.slice(-4); if (!p.st.ap || !L.length) continue; const n = L.length, av = L.reduce((s, x) => s + x, 0) / n, k = av - (n < 3 ? 0.4 : 0); if (!b || k > b.av - (b.n < 3 ? 0.4 : 0)) b = { p, av, n } }
  return b
}

// ───────── one small challenge a day, by the clock on your phone; works offline ─────────
export interface Daily { d: string; k: string; at: number; done: 0 | 1 }
export const DAILY_XP = 50
/** this season's finished matches as [for, against, result], friendlies too: a new career opens with three of them */
const mine = (w: World) => myFx(w).filter(f => f.done).map(f => { const h = f.h === w.user, g = h ? f.hs : f.as, a = h ? f.as : f.hs, pens = f.ph !== undefined && f.pa !== undefined ? (h ? f.ph - f.pa : f.pa - f.ph) : 0; return [g, a, Math.sign(g - a || pens)] as const })
const wins = (w: World) => mine(w).filter(m => m[2] > 0).length
const KIND: Record<string, { t: string; n: number; has: (w: World) => number }> = {
  win: { t: 'Win a match', n: 1, has: wins }, two: { t: 'Win 2 matches', n: 2, has: wins }, goals: { t: 'Score 4 goals', n: 4, has: w => mine(w).reduce((s, m) => s + m[0], 0) }, play: { t: 'Play 3 matches', n: 3, has: w => mine(w).length },
  clean: { t: 'Keep a clean sheet', n: 1, has: w => mine(w).filter(m => m[1] === 0).length }, points: { t: 'Go unbeaten in 2 matches', n: 2, has: w => mine(w).filter(m => m[2] >= 0).length },
}
const day = (t: Date) => `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`
/** starts today's challenge if there is none, and pays out when it is met. Returns what was won, once. */
export function daily(w: World, t = new Date()): number {
  const d = day(t); let q = w.daily
  if (!q || q.d !== d || !KIND[q.k]) { const K = Object.keys(KIND), k = K[Math.floor(t.getTime() / 864e5) % K.length]; q = w.daily = { d, k, at: KIND[k].has(w), done: 0 } }
  const v = KIND[q.k].has(w); if (v < q.at) q.at = v // a new season wipes some counters
  if (!q.done && v - q.at >= KIND[q.k].n) { q.done = 1; w.me.xp += DAILY_XP; return DAILY_XP } return 0
}
export function dailyView(w: World) { const q = w.daily, k = q && KIND[q.k]; return q && k ? { t: k.t, n: k.n, v: Math.min(k.n, Math.max(0, k.has(w) - q.at)), done: !!q.done } : null }
