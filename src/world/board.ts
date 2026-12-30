import { clamp } from '../core/math'
import { BASES, FORMATIONS, familiarity, farOut, farUp, keyOf, layout, type Letter, lineTarget, type Move, pressHeight, shape, type Slot } from '../engine/tactics'
import type { Tactics } from '../engine/types'
import { at } from './ratings'
import { eff, pickXI } from './season'
import type { Player } from './types'

// the thinking behind the tactics page: where everybody stands, what an order means, and what a coach would say about it

// ───────── where they stand ─────────
/** your team drawn the way the match plays it: places in metres from the middle of the pitch, the same with nobody's orders, the height of the back line, and where you start to chase */
export interface Stand { at: [number, number][]; home: [number, number][]; line: number; press: number }
const NIL: Move = [0, 0, 0, 0, 0]
/** where the ball is in the two drawings: they are building from the back, or you are past the halfway line */
export const BALL = [14, 20]
const spot = (s: Slot, t: Tactics, ball: boolean, line: number): [number, number] => { const o: [number, number] = [0, 0]; shape(s, t, BALL[+ball], 0, +ball, line, o); return o }
const bare = (s: Slot): Slot => ({ pos: s.pos, x: s.x, z: s.z })
export function stand(t: Tactics, ball: boolean): Stand {
  const L = layout(t), line = lineTarget(t, BALL[+ball], +ball), gk: [number, number] = [ball ? -34 : -42, 0]
  return { at: L.map((s, i) => (i ? spot(s, t, ball, line) : gk)), home: L.map((s, i) => (i ? spot(bare(s), t, ball, line) : gk)), line, press: pressHeight(t) }
}

// ───────── orders ─────────
/** what he has been told, by you or by the version of the shape */
export const told = (t: Tactics, i: number): Move => layout(t)[i].mv ?? NIL
/** the tactics after one man gets other orders. Nothing old is changed in place, so the usual tactics and today's can never mix. Without orders he goes back to what the version asks of him. */
export function order(t: Tactics, i: number, mv: Move | null): Pick<Tactics, 'moves'> {
  const was = FORMATIONS[t.formation]?.[i]?.mv ?? NIL, all = { ...t.moves }, mine = { ...all[t.formation] }
  if (!i || !mv || mv.every((v, k) => Math.abs(v - was[k]) < 0.005)) delete mine[i]; else mine[i] = mv.map(v => Math.round(v * 1000) / 1000) as unknown as Move
  if (Object.keys(mine).length) all[t.formation] = mine; else delete all[t.formation]
  return { moves: Object.keys(all).length ? all : undefined }
}
/** nobody has orders of his own any more in this version of the shape */
export const plain = (t: Tactics): Pick<Tactics, 'moves'> => { const all = { ...t.moves }; delete all[t.formation]; return { moves: Object.keys(all).length ? all : undefined } }
/** how many men play to orders of yours */
export const orders = (t: Tactics) => Object.keys(t.moves?.[t.formation] ?? {}).length
/** you put him down at this spot on the pitch: the orders that bring him there */
export function place(t: Tactics, i: number, ball: boolean, X: number, Z: number): Move {
  const s = layout(t)[i], line = lineTarget(t, BALL[+ball], +ball), e = 0.06, u = s.z > 0 ? -1 : 1, go = (n: number) => spot({ ...bare(s), mv: ball ? [-e * n, u * e * n, 0, 0, 0] : [0, 0, -e * n, u * e * n, 0] }, t, ball, line)
  const a = go(1), b = go(2), kx = (a[0] - b[0]) / e, kz = (b[1] - a[1]) / (u * e), x0 = a[0] + kx * e, z0 = a[1] - kz * u * e // measured a little towards the middle, where the touchlines cannot bend the answer
  let x = clamp((X - x0) / kx, -0.5, 0.5), z = clamp((Z - z0) / kz, -1, 1); x = clamp(s.x + x, -0.08, ball ? 1.12 : 1.45) - s.x; z = clamp(s.z + z, ball ? -1 : -1.5, ball ? 1 : 1.5) - s.z; if (Math.abs(x) < 0.03) x = 0; if (Math.abs(z) < 0.05) z = 0
  const m = told(t, i); return ball ? [x, z, m[2], m[3], m[4]] : [m[0], m[1], x, z, m[4]]
}

// ───────── the settings, in plain words ─────────
export interface Lever { k: keyof Tactics; n: string; o: [number, string, string][] }
export const LEVERS: [string, string, Lever[]][] = [
  ['How brave you are', 'ball', [
    { k: 'mentality', n: 'Mentality', o: [[-2, 'Park the bus', 'Everybody behind the ball. You give up the attack to save the result.'], [-1, 'Defensive', 'Few men go forward, so you are hard to surprise.'], [0, 'Balanced', 'You attack and defend with the same care.'], [1, 'Attacking', 'More men go forward, and they leave space behind them.'], [2, 'Ultra attacking', 'Nearly everybody attacks. Expect goals at both ends.']] },
    { k: 'tempo', n: 'Tempo', o: [[0, 'Slow', 'You wait for the right moment, and it saves energy.'], [1, 'Normal', 'Quick when it is on, calm when it is not.'], [2, 'Fast', 'You move the ball at once. More chances, more mistakes, tired legs.']] },
  ]],
  ['With the ball', 'up', [
    { k: 'passing', n: 'Passing', o: [[0, 'Short', 'Safe balls to the nearest man. Hard to take off you.'], [1, 'Mixed', 'Whatever the moment asks for.'], [2, 'Direct', 'Early balls forward. Good against a hard press, but you lose the ball more.']] },
    { k: 'width', n: 'Width', o: [[0, 'Narrow', 'Close together: easy to combine, easy to crowd.'], [1, 'Normal', 'Wide enough to find room, close enough to help.'], [2, 'Wide', 'You use the whole pitch and pull them apart.']] },
    { k: 'focus', n: 'Attack through', o: [[-1, 'Middle', 'Straight through the centre.'], [0, 'Mixed', 'Wherever there is room.'], [1, 'Wings', 'Round the outside, then a cross.']] },
    { k: 'counter', n: 'When you win the ball', o: [[0, 'Keep it', 'You get your shape back first.'], [1, 'Counter fast', 'You run at once, before they are ready. Best against a high line.']] },
  ]],
  ['Without the ball', 'off', [
    { k: 'press', n: 'Pressing', o: [[0, 'Stand off', 'You drop back and keep your shape. It saves energy.'], [1, 'Balanced', 'You go after the ball around the halfway line.'], [2, 'Press hard', 'You hunt the ball near their goal. It tires the team, and a long ball flies over it.']] },
    { k: 'line', n: 'Defensive line', o: [[0, 'Deep', 'Little space behind you, but they come closer.'], [1, 'Normal', 'A safe distance from your goal.'], [2, 'High', 'You squeeze them in, and a fast striker can run behind you.']] },
    { k: 'tackling', n: 'Tackling', o: [[0, 'Stay on feet', 'Fewer fouls and cards, fewer balls won.'], [1, 'Normal', 'A tackle when it can be won.'], [2, 'Get stuck in', 'You win more balls and risk more cards.']] },
  ]],
  ['Set pieces and the last minutes', 'set', [
    { k: 'corners', n: 'Corners', o: [[0, 'Near post', 'A quick ball to the first post.'], [1, 'Mixed', 'They never know which one is coming.'], [2, 'Far post', 'A high ball for your tallest men.']] },
    { k: 'freekicks', n: 'Free kicks', o: [[0, 'Cross', 'Into the box for a header.'], [1, 'Mixed', 'It depends on how far out you are.'], [2, 'Shoot', 'Your taker goes for goal when he can.']] },
    { k: 'timewaste', n: 'Late in games', o: [[0, 'Keep playing', 'You play on as before.'], [1, 'Waste time', 'You slow it down when you are in front.']] },
  ]],
]
/** whole ways to play, one tap each */
export interface Plan { k: string; n: string; t: string; x: Partial<Tactics> }
export const PLANS: Plan[] = [
  { k: 'bal', n: 'Balanced', t: 'A bit of everything. A safe start against anyone.', x: { mentality: 0, press: 1, tempo: 1, line: 1, passing: 1, width: 1, focus: 0, counter: 0, timewaste: 0 } },
  { k: 'press', n: 'Press high', t: 'Win it back near their goal. It costs energy.', x: { mentality: 1, press: 2, tempo: 2, line: 2, passing: 1, width: 1, focus: 0, counter: 0, timewaste: 0 } },
  { k: 'keep', n: 'Keep the ball', t: 'Short and patient, until a gap opens.', x: { mentality: 0, press: 1, tempo: 0, line: 1, passing: 0, width: 2, focus: 0, counter: 0, timewaste: 0 } },
  { k: 'wing', n: 'Down the wings', t: 'Wide, quick, and plenty of crosses.', x: { mentality: 1, press: 1, tempo: 2, line: 1, passing: 1, width: 2, focus: 1, counter: 0, timewaste: 0 } },
  { k: 'break', n: 'Counter-attack', t: 'Sit back, then run at them. Good against better teams.', x: { mentality: 0, press: 0, tempo: 2, line: 0, passing: 2, width: 1, focus: 0, counter: 1, timewaste: 0 } },
  { k: 'hold', n: 'Hold the lead', t: 'Close everything and let the clock run.', x: { mentality: -1, press: 0, tempo: 0, line: 0, passing: 0, width: 0, focus: 0, counter: 1, timewaste: 1 } },
]
/** the plan these settings add up to, if you have not changed one since */
export const planOf = (t: Tactics) => PLANS.find(p => (Object.keys(p.x) as (keyof Tactics)[]).every(k => t[k] === p.x[k]))

// ───────── what a coach would say about it ─────────
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], n1 = (n: number, one: string, more: string) => `${NUM[n]} ${n === 1 ? one : more}`
/** what this set-up does well and what it gives away, the most important first. The men are in the order of the places; one who was sent off is missing. */
export function outlook(t: Tactics, men: (Player | undefined)[]): { good: string[]; risk: string[] } {
  const all = layout(t).map((s, i) => ({ s, p: men[i], i })).slice(1).filter(q => q.p), side = (s: Slot) => /^[LR][BM]$/.test(s.pos), good: [number, string][] = [], risk: [number, string][] = [], hi = t.mentality * 0.05
  const up = all.filter(({ s }) => farUp(s) + (side(s) && s.mv?.[4] !== -1 ? 0.3 : 0) + hi >= 0.56), stay = all.filter(({ s }) => farUp(s) + (side(s) && s.mv?.[4] !== -1 ? 0.3 : 0) + hi < 0.3), mid = all.filter(({ s }) => { const x = farUp(s) + (/B$/.test(s.pos) ? 0.18 : 0); return s.pos !== 'CB' ? x > 0.12 && x < 0.8 && Math.abs(farOut(s)) < 0.6 : x > 0.2 })
  const wide = (u: 1 | -1) => all.filter(({ s }) => farOut(s) * u > 0.68 && farUp(s) + (side(s) && s.mv?.[4] !== -1 ? 0.3 : 0) > 0.4).length, L = wide(-1), R = wide(1), back = all.filter(({ s }) => farUp(s, false) - (t.counter ? 0 : 0.02) < 0.64).length, run = all.filter(({ s }) => s.mv?.[4] === 1 && farUp(s) > 0.55 && !/B$/.test(s.pos)).length, lone = all.filter(({ s }) => farUp(s) + hi >= 0.8 && Math.abs(farOut(s)) < 0.6).length
  const avg = (k: 'sta' | 'pas' | 'cro' | 'hea' | 'pac', q = all) => q.reduce((a, x) => a + at(x.p!, k), 0) / Math.max(1, q.length), cbs = all.filter(q => q.s.pos === 'CB'), slow = [...cbs].sort((a, b) => at(a.p!, 'pac') - at(b.p!, 'pac'))[0], fast = all.filter(({ s }) => farUp(s) >= 0.75).sort((a, b) => at(b.p!, 'pac') - at(a.p!, 'pac'))[0], class_ = all.reduce((a, x) => a + x.p!.ovr, 0) / Math.max(1, all.length)
  if (up.length >= 6) good.push([up.length, `${NUM[up.length]} men attack at the same time.`]); if (mid.length >= 5) good.push([mid.length - 0.5, `${NUM[mid.length]} men in the middle, so there is always somebody to pass to.`]); if (back >= 8) good.push([back - 1.5, `${NUM[back]} men defend in front of your goalkeeper.`])
  const front = all.filter(({ s }) => farUp(s) >= 0.84).length, gap = all.filter(({ s }) => farUp(s) >= 0.58 && farUp(s) < 0.84 && Math.abs(farOut(s)) < 0.62).length, sts = all.filter(({ s }) => s.pos === 'ST' && farUp(s) > 0.84).length, dms = all.filter(({ s }) => s.pos === 'DM' && farUp(s) < 0.4).length
  if (gap >= 2) good.push([3.4 + gap * 0.3, `${NUM[gap]} men between their midfield and their defence, where they are hard to mark.`]); if (front >= 3) good.push([3 + front * 0.3, `${NUM[front]} forwards keep all their defenders busy.`]); else if (sts === 2) good.push([3.5, 'Two strikers, so their centre-backs have nobody to spare.'])
  if (cbs.length >= 3) good.push([3.3, 'Three centre-backs, so one is always free to help.']); if (dms) good.push([3 + dms * 0.2, `${n1(dms, 'man guards', 'men guard')} the space in front of your defence.`])
  if (L >= 2 && R >= 2) good.push([5.5, 'Two men on each side, so their full-backs are outnumbered.']); if (run >= 3) good.push([4 + (t.counter ? 2 : 0), `${NUM[run]} men run in behind, which hurts a high line.`]); if (t.counter && fast && at(fast.p!, 'pac') >= class_ + 6) good.push([6.2, `${fast.p!.l} has the pace to finish a quick break.`]); if (stay.length >= 5) good.push([4.6, `${NUM[stay.length]} men stay back when you attack, so you are safe if you lose the ball.`])
  if (t.press === 2 && avg('sta') >= class_ + 2) good.push([5, 'Your men have the legs to press all match.']); if (lone >= 2 && t.focus === 1 && L && R) good.push([4.8, 'There is somebody in the box for every cross.'])
  for (const q of all) { const f = q.p!.pos === q.s.pos || q.p!.alt.includes(q.s.pos) ? 1 : familiarity(q.p!.pos, q.s.pos); if (f < 0.88) risk.push([9 - f * 2, `${q.p!.l} is out of place at ${q.s.pos}. Usually he plays ${q.p!.pos}.`]) }
  if (stay.length <= 2 || (stay.length === 3 && up.length > 5)) risk.push([8.5 - stay.length, `${stay.length === 3 ? 'Only three men stay' : n1(stay.length, 'man stays', 'men stay')} back when you attack. A quick break can hurt.`]); if (up.length <= 2) risk.push([5.5, up.length === 1 && lone ? 'Your striker is alone up front.' : 'Very few men get near their goal.']); if (mid.length <= 2) risk.push([6, `Only ${NUM[mid.length].toLowerCase()} in the middle, so the ball is easily lost there.`])
  if (!L || !R) risk.push([L || R ? 5 : 5.6, L ? 'Nobody gives you width on the right.' : R ? 'Nobody gives you width on the left.' : 'Nobody stands wide, so they can close the middle.']); if (back <= 6) risk.push([back < 6 ? 6.5 : 4, `Only ${NUM[back].toLowerCase()} men help to defend.`])
  if (t.line === 2 && slow && at(slow.p!, 'pac') < class_ - 4) risk.push([7, `A high line needs quick defenders, and ${slow.p!.l} is slow.`]); if (t.press === 2 && avg('sta') < class_ - 2) risk.push([5.8, 'Your men will tire if they press hard all match.']); if (t.press === 2 && t.line === 0) risk.push([6.1, 'You press high but defend deep, so there is a hole in between.'])
  if (t.passing === 0 && avg('pas') < class_ - 6) risk.push([5.2, 'Short passing asks for better passers than you have.']); if (t.counter && t.tempo === 0 && !t.timewaste) risk.push([5.1, 'You want to break fast, but your tempo is slow.']); if (t.focus === 1 && !lone) risk.push([5.7, 'You cross the ball, but there is nobody in the box.'])
  const top = (a: [number, string][]) => a.sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1]); return { good: top(good), risk: top(risk) }
}
/** how good your best eleven is in every shape, best first */
export function ranks(S: Player[], l: Letter = 'A'): { b: string; v: number }[] {
  const by = new Map(S.map(p => [p.id, p])); return BASES.map(b => { const f = keyOf(b, l), F = FORMATIONS[f]; return { b, v: pickXI(S, f).xi.reduce((a, id, i) => a + (by.has(id) ? eff(by.get(id)!, F[i].pos) : 40), 0) / 11 } }).sort((a, b) => b.v - a.v)
}
