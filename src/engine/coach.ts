import { clamp } from '../core/math'
import { chance, rnd } from '../core/rng'
import type { Match } from './match'
import { baseOf, familiarity, farUp, FORMATIONS, keyOf, layout, letterOf, settle, type Letter } from './tactics'

/**
 * The opposing manager. It only ever reads what a person in the dugout could see — score, clock, shape, tired legs —
 * and only ever changes tactics and personnel. It never touches ratings or luck. Better coaches look more often and read more.
 */
export function coachThink(m: Match, team: 0 | 1) {
  const s = m.s, T = s.tm[team], O = s.tm[1 - team], me = m.set.teams[team], lvl = me.ai
  const auto = lvl > 0
  const min = m.time() / 60
  // forced changes happen for everyone: an injured player is replaced even if the user is away from the phone
  for (const p of s.p) if (p.team === team && p.on && p.inj) { const r = bestSub(m, team, p.slot); if (r >= 0 && T.subs < 5) m.requestSub(team, p.i, r) }
  const diff = T.score - O.score
  if (!auto) { if (m.mind) rest(m, team, diff, min); return }
  const base = me.tactics
  const t = { ...T.tac }
  const down = s.p.filter(p => p.team === team && p.on).length < 11
  // chase or protect, sooner and more sensibly with a better coach
  let men = base.mentality
  if (min > 86 && diff < 0) men = 2
  else if (min > 68 && diff < 0) men = clamp(base.mentality + 1 + (diff < -1 ? 1 : 0), -2, 2)
  else if (min > 80 && diff === 1) men = clamp(base.mentality - 1, -2, 1)
  else if (min > 60 && diff > 2) men = clamp(base.mentality - 1, -1, 1)
  if (down && diff >= 0) men = Math.min(men, -1)
  t.mentality = men
  t.timewaste = min > 82 && diff > 0 ? 1 : 0
  t.tempo = min > 75 && diff < 0 ? 2 : base.tempo
  if (lvl >= 2) { // react to the shape of the game
    const wide = O.tac.focus > 0 || O.tac.width === 2
    if (lvl >= 3 && wide && baseOf(T.tac.formation) === '3-4-3' && diff >= 0) t.formation = '4-4-1-1'
    t.width = O.tac.focus < 0 || O.tac.width === 0 ? Math.min(base.width, 1) : base.width
    // they press high: go over them. they sit deep: move it quicker and wider.
    if (O.tac.press === 2 && T.st.pas > 40 && T.st.pasC / T.st.pas < 0.76) t.passing = 2
    else t.passing = base.passing
    if (O.tac.mentality <= -1 && min > 25) { t.width = 2; t.tempo = Math.max(t.tempo, 1); t.focus = 1 }
  }
  if (lvl >= 3) {
    // a high line behind an attacking user is space: hit it early
    t.counter = O.tac.line === 2 || O.tac.mentality >= 1 ? 1 : base.counter
    // losing the chance count: get closer to people or drop off, depending on legs
    const legs = avgEnergy(m, team)
    if (O.st.xg > T.st.xg + 0.7) { t.press = legs > 0.62 ? 2 : 0; t.line = legs > 0.62 ? base.line : 0 } else t.press = legs < 0.5 ? Math.min(base.press, 1) : base.press
    if (lvl >= 4 && O.tac.line === 2 && legs > 0.5) t.line = Math.min(base.line, 1)
  }
  if (lvl >= 4 && min > 55 && diff < 0 && chance(s.rng, 0.35)) {
    const now = baseOf(T.tac.formation), alt = ['4-2-3-1', '4-3-3', '3-4-3', '4-2-4', '4-3-1-2'].find(f => f !== now && fits(m, team, f))
    if (alt && now === baseOf(base.formation)) t.formation = keyOf(alt, letterOf(t.formation))
  }
  if (lvl >= 4 && min > 84 && diff === 1 && fits(m, team, '5-4-1')) t.formation = '5-4-1'
  // the same shape has a braver and a safer version: forward when he must score, back when he has something to keep
  if (lvl >= 2) t.formation = keyOf(baseOf(t.formation), (min > 64 && diff < 0 ? 'B' : (min > 76 && diff > 0) || (down && diff >= 0) ? 'D' : letterOf(base.formation)) as Letter)
  const changed = t.mentality !== T.tac.mentality || t.formation !== T.tac.formation || t.press !== T.tac.press
  m.setTactics(team, t)
  if (changed) m.emit('tactic', team, -1, -1, t.mentality)
  rest(m, team, diff, min)
}
/** tired legs come off in the last half hour */
/** the change that was asked for and is due now, if there is one */
export function asked(m: Match, team: 0 | 1, diff: number, min: number): { out: number; inn: number; id: number; k: 'on' | 'off' | 'kid' | 'card' } | null {
  const s = m.s, T = s.tm[team], S = m.set.teams[team], W = S.wish; if (!W || T.subs + s.subQ.filter(q => q.team === team).length >= 5) return null
  const id = (r: number) => S.players[r].id, F = layout(T.tac), on = s.p.filter(p => p.team === team && p.on && p.slot > 0 && !s.subQ.some(q => q.out === p.i)), free = (r: number) => r >= 11 && !T.used.includes(r) && !s.subQ.some(q => q.team === team && q.inn === r), came = new Set([...W.on.map(x => x[0]), ...W.kids])
  // the man he comes on for: from a place he can play, tired rather than fresh, and never one who was asked for himself
  const spot = (r: number) => { let b = -1, bv = 0.55; for (const p of on) { if (came.has(id(p.ref)) || p.st.on > 0) continue; const f = familiarity(S.players[r].pos, F[p.slot].pos); if (f < 0.8) continue; const v = f + (1 - p.en) * 0.6 - (p.st.g ? 0.1 : 0) + (p.yel ? 0.08 : 0); if (v > bv) { bv = v; b = p.i } } return b }
  for (const [k, from] of W.on) { const r = S.players.findIndex(p => p.id === k); if (min < from + (diff < 0 ? 5 : 0) || !free(r)) continue; const o = spot(r); if (o >= 0) return { out: o, inn: r, id: k, k: 'on' } }
  if (min >= 60) for (const p of on) if (W.off.includes(id(p.ref))) { const r = bestSub(m, team, p.slot); if (r >= 0) return { out: p.i, inn: r, id: id(p.ref), k: 'off' } }
  if (diff >= 2 && min > 58) for (const k of W.kids) { const r = S.players.findIndex(p => p.id === k); if (!free(r)) continue; const o = spot(r); if (o >= 0) return { out: o, inn: r, id: k, k: 'kid' } }
  if (W.card && diff >= 0 && min > 60) for (const p of on) if (p.yel) { const r = bestSub(m, team, p.slot); if (r >= 0) return { out: p.i, inn: r, id: id(p.ref), k: 'card' } }
  return null
}
function rest(m: Match, team: 0 | 1, diff: number, min: number) {
  const s = m.s, T = s.tm[team]
  if (min > 54) { const a = asked(m, team, diff, min); if (a && !m.requestSub(team, a.out, a.inn)) return }
  if (min > 54 && T.subs < 5) {
    const left = 5 - T.subs, eager = min > 85 ? 2 : min > 72 ? 2 : 1
    const list = s.p.filter(p => p.team === team && p.on && p.slot > 0 && !s.subQ.some(q => q.out === p.i)).map(p => ({ p, w: (0.72 - p.en) * 2.2 + (p.yel ? 0.12 : 0) + (diff < 0 && farUp(layout(T.tac)[p.slot]) < 0.35 && min > 70 ? 0.15 : 0) - (p.st.g ? 0.2 : 0) })).sort((a, b) => b.w - a.w)
    let n = 0
    for (const { p, w } of list) { if (n >= Math.min(left, eager)) break; if (w + rnd(s.rng) * 0.25 < 0.3) break; const r = bestSub(m, team, p.slot); if (r < 0) continue; if (!m.requestSub(team, p.i, r)) n++ }
  }
}
const avgEnergy = (m: Match, t: number) => { const a = m.s.p.filter(p => p.team === t && p.on && p.slot); return a.reduce((x, p) => x + p.en, 0) / Math.max(1, a.length) }
/** can these eleven play that shape, once everybody has moved to the place nearest to his own? */
export function fits(m: Match, team: 0 | 1, f: string) {
  const M = m.s.p.filter(p => p.team === team), by = new Map(M.map(p => [p.slot, m.info(p).pos])), F = FORMATIONS[f], at = settle(layout(m.s.tm[team].tac), F, (i, pos) => { const b = by.get(i); return b ? familiarity(b, pos) : 1 })
  let v = 0; for (const p of M) v += familiarity(m.info(p).pos, F[at[p.slot]].pos); return v > 9.6
}
export function bestSub(m: Match, team: 0 | 1, slot: number): number {
  const T = m.s.tm[team], P = m.set.teams[team].players, pos = layout(T.tac)[slot].pos
  let b = -1, bv = 0
  for (let k = 11; k < P.length; k++) {
    if (T.used.includes(k) || m.s.subQ.some(q => q.team === team && q.inn === k)) continue
    const q = P[k]; if ((q.pos === 'GK') !== (pos === 'GK')) continue
    const a = q.a, r = q.pos === 'GK' ? a.ref + a.gkp : (a.pas + a.dec + a.pac + a.ctl + (['CB', 'LB', 'RB', 'DM'].includes(pos) ? a.tac * 1.6 : a.fin * 1.1 + a.dri * 0.5)) / 5.6
    const v = r * familiarity(q.pos, pos) * (0.6 + 0.4 * q.cond)
    if (v > bv) { bv = v; b = k }
  }
  return b
}
