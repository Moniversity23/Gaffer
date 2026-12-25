// watches whole shoot-outs the way you do, without a screen: npx tsx tools/pens.ts <mode> <speed> <n>
import { stub } from './director'
import { mkTeam } from './fixture'
import { Match } from '../src/engine/match'
import type { MatchSetup } from '../src/engine/types'
import { Session, type ViewMode } from '../src/match/session'

/** a cup tie standing level at the end of extra time, with some men hurt and no changes left */
export function level(seed: number, hurt: number[] = [], own?: MatchSetup) {
  const set: MatchSetup = own ?? { seed, teams: [mkTeam(75, seed + 1, {}, 3, true), mkTeam(74, seed + 51)] as any, wet: 0.1, extraTime: true }, m = new Match(set), s = m.s
  for (let i = 0; i < 60 * 45; i++) m.step()
  s.tm[0].score = s.tm[1].score = 1; s.half = 4; s.phase = 'break'; s.dead = s.shot = s.plan = null; s.owner = -1; for (const p of s.p) { p.act = ''; p.at = 0 } for (const t of s.tm) t.subs = 5; for (const h of hurt) s.p[h].inj = 1
  return { set, st: m.snapshot(), ev: m.ev.slice() }
}
/** how long the picture has gone without a single man, or the ball, moving */
export function pulse(v: any) {
  const a = {} as any, was = new Float32Array(23 * 3), b = new Float32Array(9); let cuts = -1, idle = 0, worst = 0
  return { get worst() { return worst }, look(dt: number) {
    if (v.log.n < 4) return; let live = v.cuts() !== cuts; cuts = v.cuts(); const t = v.at()
    for (let i = 0; i < 23; i++) { if (i < 22) v.log.actor(t, i, a); else { v.log.ball(t, b); a.x = b[0]; a.z = b[2]; a.act = ''; a.at = 0 } const k = i * 3; if (Math.hypot(a.x - was[k], a.z - was[k + 1]) > 0.2 * dt || (a.act && a.at !== was[k + 2])) live = true; was[k] = a.x; was[k + 1] = a.z; was[k + 2] = a.at }
    idle = live ? 0 : idle + dt; worst = Math.max(worst, idle) } }
}
export interface Seen { end: boolean; t: number; idle: number; after: number; kicks: number; shown: number; struck: number; dives: number; netted: number; scored: number; tally: string; score: string; won: number; hero: number }
/** everything the viewer is shown from the moment the shoot-out begins until well after the last whistle */
export function shoot(from: { set: MatchSetup; st: any; ev: any[] }, mode: ViewMode, speed: number, o: { dt?: number; most?: number; leave?: number } = {}): Seen & { s: Session; left?: any } {
  const v = stub(), dt = o.dt ?? 1 / 30, booth: any = { who: () => null, club: ['', ''], clubName: ['Home', 'Away'], home: 0 }; v.mode = 'broadcast'; let s!: Session, end = false; s = new Session(from.set, v, booth, i => (i < 0 ? '' : 'P' + s.m.s.p[i].ref), { st: from.st, ev: from.ev })
  s.speed = speed; s.onEnd = () => { end = true }; const p = pulse(v), b = v.ballPos(), r = { shown: 0, struck: 0, dives: 0, netted: 0, scored: 0 }; let fast = 0, dive = 0, due = 0
  s.onEvent = e => { if (e.k !== 'sogoal' && e.k !== 'somiss') return; r.shown++; if (fast) r.struck++; if (dive) r.dives++; if (e.k === 'sogoal') { r.scored++; due = 3 } fast = dive = 0 }
  s.begin(mode); if (s.phase === 'break') s.resume(); let t = 0, px = b[0]; const act = {} as any
  while (!end && t < (o.most ?? 200)) {
    px = b[0]; const c = v.cuts(); s.frame(dt); t += dt; p.look(dt); if (due && Math.abs(b[0]) > 52.4 && Math.abs(b[2]) < 3.7 && b[1] < 2.5) { r.netted++; due = 0 } else if (due) due--; if (v.cuts() === c && Math.abs(b[0] - px) > 8 * dt) fast = 1; for (const g of [0, 11]) { v.log.actor(v.at(), g, act); if (act.act === 'dive' || act.act === 'catch' || act.act === 'block') dive = 1 }
    if (o.leave !== undefined && t > o.leave) return { ...r, s, left: { set: from.set, ...structuredClone(s.freeze()) }, end, t, idle: p.worst, after: 0, kicks: 0, tally: '', score: '', won: -1, hero: -1 }
  }
  const idle = p.worst, T = t, so = s.m.s.so!, h = s.hud().so; if (end) for (let i = 0; i < 150; i++) { s.frame(dt); p.look(dt) }
  return { ...r, s, end, t: T, idle, after: p.worst, kicks: so.n[0] + so.n[1], tally: h ? h.got.map(g => g.filter(Boolean).length).join('-') : 'none', score: so.g.join('-'), won: h ? h.won : -1, hero: v.special?.who ?? -1 }
}
if (process.argv[1]?.includes('pens')) { const [, , mode = 'full', speed = '2', n = '4', hurt = '0'] = process.argv; for (let i = 0; i < +n; i++) { const { s: _, ...r } = shoot(level(i, [...Array(+hurt).keys()].flatMap(k => [2 + ((i * 3 + k * 4) % 9), 13 + ((i * 5 + k * 4) % 9)])), mode as ViewMode, +speed); console.log(i, JSON.stringify(r), (r.t / r.kicks).toFixed(2) + 's a kick') } }
