import { Commentator, describe, type Booth } from '../audio/commentary'
import { sound } from '../audio/audio'
import { clamp } from '../core/math'
import { DT, Match } from '../engine/match'
import { paceIn } from '../engine/tune'
import type { MatchSetup, MatchState, MEvent, Tactics } from '../engine/types'
import type { MatchView } from '../render/view'

export type ViewMode = 'full' | 'text' | 'instant'
export const VIEWS: { k: ViewMode; name: string; note: string }[] = [{ k: 'full', name: 'Full match in 3D', note: 'Every move from the first whistle to the last, in under 5 minutes' }, { k: 'text', name: 'Tactical + text', note: 'Live 2D pitch and written commentary, in about 2 minutes' }, { k: 'instant', name: 'Instant result', note: 'No match to watch: straight to the full-time score' }]
/** careers and matches from before the whole match was shown may still ask for the highlights: they get the whole match */
export const viewOf = (v: string | undefined): ViewMode => (v === 'text' || v === 'instant' ? v : 'full')
export interface Feed { id: number; min: string; t: string; team: number; big: 0 | 1 | 2 }
/** what the speed button says, and how fast the men move for it: 1 is the pace of real life. The clock of the match runs PACE times faster than the men, so no part of it ever has to be left out */
export const SPEEDS: [string, number][] = [['1x', 1.7], ['2x', 2.9], ['3x', 3.9], ['4x', 5.2]]
/** real seconds of replays one match may have at the most, so that even eight goals fit the time a match is meant to take */
const EXTRA = 26
/** the simulation stays this far in front of the picture, so men can wind up for a header before the ball arrives */
const AHEAD = 0.42
export interface Hud { clock: string; score: [number, number]; phase: string; replay: boolean; paused: boolean; mom: number; xg: [number, number]; tag: { i: number; x: number; y: number } | null; prog: number; so: Shoot | null }
/** the shoot-out as far as you have seen it: 1 scored, 0 not, for each team, whose turn it is, who is taking it, and who has won it (-1 while it is open) */
export interface Shoot { got: [number[], number[]]; turn: number; by: number; won: number }
interface Clip { from: number; to: number; rate: number; cam: any; hold: number; goal: boolean }

/**
 * Runs the one real simulation and films it. You see all of it, at every speed: the picture never jumps ahead, and a faster speed only makes
 * the same football go by quicker. What keeps a match short is its clock, which runs PACE times faster than the men do (see engine/tune.ts).
 * A replay stops the match while it is on, and afterwards the match goes on from the very moment you left it.
 */
export class Session {
  m: Match; mode: ViewMode = 'full'; speed = SPEEDS[0][1]; paused = false; feed: Feed[] = []; com: Commentator; private fid = 1
  /** how fast the picture moves now: it glides from one pace to the next instead of jumping */
  private gear = SPEEDS[0][1]; private extra = 0
  /** how long the calm pace round a penalty lasts, and the copy of the match that plays on after the last whistle */
  private calm = 0; private coda: Match | null = null
  private done = 0; private state: 'live' | 'seek' | 'replay' | 'break' | 'end' = 'live'; private acc = 0; private evAt: number[] = []
  private shown = 0; private play = 0; private clips: Clip[] = []; private pending: { at: number; f: () => void }[] = []; private closeT = 0; private tens = 0.1; private idleT = 0
  onEvent: (e: MEvent) => void = () => {}; onBreak: () => void = () => {}; onEnd: () => void = () => {}; onSubs: () => void = () => {}
  constructor(set: MatchSetup, public view: MatchView | null, public booth: Booth, public names: (i: number) => string, private from: { st: MatchState; ev: MEvent[] } | null = null) { this.m = from ? new Match(set, from.st) : new Match(set); if (from) this.m.ev.push(...from.ev); this.com = new Commentator(this.m, booth) }
  get phase() { return this.state }
  /** the moment of film on the screen now */
  get at() { return this.play }
  private get flat() { return this.mode === 'text' || this.mode === 'instant' }
  private tick() { this.m.step(); const v = this.view; if (v) v.log.push(this.m); const n = this.m.ev.length; while (this.evAt.length < n) this.evAt.push(v ? v.log.time : this.m.s.tick * DT) }
  begin(mode: ViewMode) {
    this.mode = mode; this.m.mind = mode === 'instant'; this.gear = this.speed
    if (this.from) { this.from = null; this.flushQuiet(); if (this.m.s.phase === 'break' && mode !== 'instant') { this.sync(); if (this.view) for (let i = 0; i < 4; i++) this.view.log.push(this.m); this.halt(); return } if (this.m.s.phase === 'end') { this.finish(); return } if (this.flat) this.state = 'seek'; else this.goLive(); return }
    this.state = this.flat ? 'seek' : 'live'; if (mode !== 'instant') this.com.open(); this.sync(); for (let i = 0; i < 40; i++) this.tick(); this.play = 0.02; this.view?.cut() }
  private flushQuiet() { const f = this.onEvent; this.onEvent = () => {}; this.flush(); this.onEvent = f }
  note(t: string, team = -1) { this.feed.push({ id: this.fid++, min: minute(this.m.time(), this.m.s.half), t, team, big: 0 }) }
  /** everything needed to walk back into this match later */
  freeze() { return { st: this.m.snapshot(), ev: this.m.ev.slice() } }
  setMode(m: ViewMode) { this.mode = m; this.m.mind = m === 'instant'; if (this.state === 'break' || this.state === 'end') return; if (this.flat) { this.clips = []; this.pending = []; this.state = 'seek'; return } if (this.state === 'seek') { this.flush(); this.goLive() } }
  /** a new roll of film, from this moment of the match on */
  private goLive() { this.state = 'live'; this.clips = []; this.pending = []; this.closeT = this.calm = 0; this.gear = this.speed; const v = this.view; if (v) { this.evAt = this.m.ev.map(() => -1); this.done = this.m.ev.length; v.log.reset(); this.sync(); for (let i = 0; i < 30; i++) this.tick(); this.play = 0.02; v.special = null; v.cut() } }
  sync() { this.view?.lineup(this.m.s.p.map(p => p.ref)) }

  /** one display frame; dt in real seconds */
  frame(dt: number) {
    dt = Math.min(dt, 0.1); const M = this.m, v = this.view; if (this.state === 'live' && !this.paused) this.gear += (this.flow() - this.gear) * (1 - Math.exp(-dt * 10)); if (v) v.rate = this.state === 'live' && !this.paused ? this.gear : 1; if (this.paused) { v?.render(this.play, 0.0001); return }
    sound.tick()
    if (this.state === 'end') { this.after(dt); return }
    if (this.state === 'break') { v?.render(this.play, dt); return }
    if (this.state === 'replay') { this.extra += dt; this.replay(dt); return }
    if (this.state === 'seek') { this.seek(this.mode === 'instant' ? 80 : 0, dt); return }
    // live
    const over = () => M.s.phase === 'break' || M.s.phase === 'end'; let n = 0
    if (v) { // the picture sets the pace and the simulation keeps in front of it, so it can slow down on a poor phone but never wait
      this.play += dt * this.gear; const need = this.play + AHEAD; while (v.log.time < need && n++ < 90 && !over()) this.tick(); this.play = Math.min(this.play, v.log.time - 0.05)
    } else { this.acc += dt * this.gear; while (this.acc >= DT && n++ < 90 && !over()) { this.acc -= DT; this.tick() } this.play = M.s.tick * DT }
    this.dispatch(this.play); if (this.pending.length) { const q = this.pending.filter(p => p.at <= this.play); if (q.length) { this.pending = this.pending.filter(p => p.at > this.play); for (const p of q) p.f() } }
    this.idleT += dt; if (this.idleT > 0.5) { this.com.idle(this.idleT); this.idleT = 0; this.mood() }
    if (v) { if (this.closeT > 0 && ((this.closeT -= dt) <= 0 || this.busy())) { this.closeT = 0; if (v.special?.kind === 'close') { v.special = null; v.cut() } } this.spot(); v.render(this.play, dt) }
    if (over()) { if (!v || this.play > v.log.time - 0.1) { if (M.s.phase === 'break') this.halt(); else this.finish() } return }
    const c = this.clips[0]; if (c && c.to < v!.log.time - 0.3 && this.play > c.to + c.hold) { if (c.goal || (M.s.phase === 'dead' && !this.busy())) this.startReplay(); else if (this.play > c.to + c.hold + 2) this.clips = [] }
  }
  /** the ball is in play, or about to be: no time for a close-up */
  private busy() { const s = this.m.s; return s.phase === 'play' || (s.phase === 'dead' && s.dead!.min - s.dead!.t < 0.9) }
  /** the camera behind the man taking a penalty, for as long as it lasts. The other cameras stay where you put them */
  private spot() {
    const v = this.view!, s = this.m.s, d = s.dead, now = v.special?.kind === 'pen'
    if (!v.special && v.mode === 'broadcast' && (s.so || (d?.kind === 'penalty' && d.min - d.t < 2.7))) { v.special = { kind: 'pen', t: 0 }; v.cut() }
    else if (now && !s.so && s.phase !== 'goal' && s.phase !== 'var' && (d ? d.kind !== 'penalty' && d.t > 1 : s.pt > 2.2)) { v.special = null; v.cut() }
  }
  /** how fast the men should move right now: what the button says, easing off for a shot, a goal and a penalty when that is fast */
  private flow() {
    const sp = this.speed, M = this.m.s, d = M.dead, v = this.view; if (!v) return sp
    // a penalty is worth watching at any speed: the breath, the run-up, the dive
    if (M.so || (d?.kind === 'penalty' && d.min - d.t < 2.7) || M.shot?.kind === 5) this.calm = v.log.time + 0.35
    if (this.play < this.calm) return Math.min(sp, M.so && M.phase === 'dead' && d!.ready < 2 && this.m.soFar() > 1.2 ? 1.9 + sp * 0.5 : 1.2 + sp * 0.23)
    return M.shot || M.phase === 'var' || (M.phase === 'goal' && M.pt < 3) ? Math.min(sp, 1.5 + sp * 0.2) : sp
  }
  /** the match is over or left */
  close() { this.clips = []; this.pending = [] }
  /** something broke in a frame: drop the film, keep the match, and carry on from here */
  rescue() { if (this.state === 'break' || this.state === 'end') return; this.goLive(); if (this.flat) this.state = 'seek' }
  private flush() { while (this.done < this.m.ev.length) this.emit(this.m.ev[this.done++]) }
  private dispatch(t: number) { while (this.done < this.m.ev.length && this.evAt[this.done] <= t + 0.02) { const e = this.m.ev[this.done++]; this.emit(e); this.react(e) } }
  private emit(e: MEvent) {
    const d = describe(e, i => this.names(i), t => this.booth.clubName[t as 0 | 1], this.m.s.tm[Math.max(0, e.team)].dir); if (d) { this.feed.push({ id: this.fid++, min: minute(e.t, e.h ?? this.m.s.half), t: d.t, team: e.team, big: d.big }); if (this.feed.length > 260) this.feed.splice(Math.max(0, this.feed.findIndex(x => !x.big)), 1) } // the oldest small line goes, never a goal: the full-time page lists the scorers from here
    if (e.k === 'sub') { const T = this.m.set.teams[e.team]; this.feed.push({ id: this.fid++, min: minute(e.t, e.h ?? this.m.s.half), t: `${this.names(e.p)} replaces ${T.players[e.p2]?.name ?? ''}`, team: e.team, big: 1 }); this.sync(); this.onSubs() } if (e.k === 'red') this.sync(); this.onEvent(e)
  }
  /** what the stadium, the camera and the voices do about an event you are watching */
  private react(e: MEvent) {
    const v = this.view, S = v?.stadium, home = this.booth.home, h: 0 | 1 = e.team === home ? 0 : 1; this.com.on(e); const pan = clamp(e.x / 60, -0.7, 0.7)
    switch (e.k) {
      case 'kick': sound.play(e.v > 15 ? 'kick' : 'tap', clamp(e.v / 30, 0.12, 0.95), 0.92 + Math.random() * 0.16, 'fx', pan); break
      case 'shot': if (h === 0) { S?.excite(0, 0.35); this.tens = Math.max(this.tens, 0.7) } break
      case 'sogoal': sound.play('net', 0.8, 1, 'fx', pan); sound.play('goal', h === 0 ? 0.85 : 0.4, 1, 'crowd'); S?.excite(h, 1); S?.goals[e.x > 0 ? 1 : 0].strike(Math.max(0.3, v!.ballPos()[1]), e.z, 22); this.tens = 0.8; break
      case 'somiss': sound.play(h === 0 ? 'ooh' : 'goal', h === 0 ? 0.95 : 0.6, 1, 'crowd'); S?.excite((1 - h) as 0 | 1, 0.9); this.tens = 0.8; break
      case 'save': case 'miss': case 'post': { if (e.k === 'post') sound.play('post', 0.9, 1, 'fx', pan); if (this.m.s.so) break; const t = e.k === 'save' ? 1 - e.team : e.team; if (e.v > 0.05 && sound.once('ooh', 2)) sound.play('ooh', t === home ? 0.85 : 0.4, 0.95 + Math.random() * 0.1, 'crowd'); if (e.v > 0.3 && this.extra < EXTRA * 0.4 && this.speed < 3) this.queueReplay(e, 1); if (e.v > 0.1 && v && !this.clips.length) this.pending.push({ at: this.play + 1.3, f: () => { if (!this.clips.length && this.m.s.phase === 'dead' && this.m.s.dead!.min - this.m.s.dead!.t > 1.6) { v.special = { kind: 'close', who: e.k === 'save' ? e.p2 : e.p, t: 0 }; v.cut(); this.closeT = this.beat(2.2) } } }); break }
      case 'goal': case 'goal?': { const big = h === 0; sound.play('net', 0.8, 1, 'fx', pan); sound.play('goal', big ? 1 : 0.42, big ? 1 : 1.04, 'crowd'); S?.excite(h, 1); if (!big) S?.excite(0, 0.02); if (big) S?.flare(1); S?.goals[e.x > 0 ? 1 : 0].strike(Math.max(0.3, this.view!.ballPos()[1]), e.z, 22); this.tens = big ? 1 : 0.35; if (e.k === 'goal') { const who = e.p; if (v) this.pending.push({ at: this.play + 2.2, f: () => { v.special = { kind: 'close', who, t: 0 }; v.cut(); this.closeT = this.beat(4.2) } }); this.queueReplay(e, this.extra < EXTRA * 0.4 && this.speed < 2 ? 2 : 1, true) } S?.drawScreen(this.m.s.tm[0].score, this.m.s.tm[1].score, '', '', '', 'GOAL!'); break }
      case 'varyes': sound.play('goal', h === 0 ? 0.9 : 0.4, 1, 'crowd'); S?.excite(h, 1); break; case 'varno': sound.play('boo', h === 0 ? 0.9 : 0.3, 1, 'crowd'); break
      case 'foul': case 'offside': sound.play('whistle', 0.6); if (e.team !== home && sound.once('boo', 9)) sound.play('boo', 0.4, 1, 'crowd'); break
      case 'penalty': sound.play('whistle', 0.7); S?.excite(h, 0.8); this.tens = 0.85; break
      case 'red': sound.play(h === 0 ? 'boo' : 'ooh', 0.9, 1, 'crowd'); if (v) { v.special = { kind: 'close', who: e.p2 >= 0 ? e.p2 : e.p, t: 0 }; void 0; v.special = null } break
      case 'ht': case 'ft': sound.play('whistle3', 0.7); if (e.k === 'ft') { const w = this.m.s.so ? this.m.soWon() : -1, d = w >= 0 ? (w === home ? 1 : -1) : this.m.s.tm[home].score - this.m.s.tm[1 - home].score; if (d > 0) { sound.play('goal', 0.7, 0.98, 'crowd'); S?.excite(0, 0.9) } else if (d < 0) S?.excite(1, 0.9) } break
      case 'restart': if (e.v === 0) sound.play('whistle', 0.5); break
      case 'tackle': if (Math.abs(e.x) > 30 && sound.once('ooh2', 6)) sound.play('ooh', 0.25, 1.05, 'crowd'); break
    }
  }
  private queueReplay(e: MEvent, n: number, goal = false) {
    if (!this.view || this.extra > EXTRA) return; const t = this.view.log.time, i = this.m.ev.lastIndexOf(e), at = this.evAt[i] > 0 ? this.evAt[i] : t, side = e.x > 0 ? 1 : -1, sh = [...this.m.ev.keys()].filter(k => k <= i && this.m.ev[k].k === 'shot').pop(), s0 = sh !== undefined && this.evAt[sh] > 0 ? this.evAt[sh] : at - 1
    const a: Clip = { from: Math.max(0.1, s0 - 2.7), to: at + 1, rate: 0.62, hold: goal ? 4.6 : 0.8, cam: { kind: goal ? 'behind' : 'low', side, t: 0 }, goal }, b: Clip = { from: Math.max(0.1, s0 - 0.8), to: at + 0.8, rate: 0.36, hold: 0, cam: { kind: ['goalcam', 'low', 'reverse'][this.fid % 3], side, t: 0 }, goal }
    this.clips = n > 1 ? [a, b] : goal ? [a] : [{ ...a, from: Math.max(0.1, s0 - 1.3), to: at + 0.8, rate: 0.5, cam: { kind: ['low', 'goalcam', 'high'][this.fid % 3], side, t: 0 } }]
  }
  private hold = 0
  /** seconds a close-up stays up: shorter when you are watching fast */
  private beat(s: number) { return s * Math.sqrt(2 / Math.max(2, this.speed)) }
  private startReplay() { const v = this.view!; if (this.clips[0].from < v.log.first + 0.1) { this.clips = []; return } this.state = 'replay'; this.hold = this.play; this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut(); this.closeT = 0 }
  private replay(dt: number) { const v = this.view!, c = this.clips[0]; if (!c) { this.endReplay(); return } this.play += dt * c.rate * (1.4 + this.speed * 0.36); if (this.play >= c.to) { this.clips.shift(); if (!this.clips.length) { this.endReplay(); return } this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut() } v.render(this.play, dt) }
  skipReplay() { if (this.state === 'replay') { this.clips = []; this.endReplay() } }
  private endReplay() { this.state = 'live'; this.play = this.hold; const v = this.view!; v.special = null; v.cut() }

  /** the 2D view: nothing to film, so the match simply runs on and the pitch, clock and words follow it. For an instant result it runs as fast as the device can, straight through the breaks */
  private seek(ms: number, dt: number) {
    const M = this.m, t0 = performance.now(); let steps = 0; const lim = ms ? 1e9 : Math.round((this.acc = Math.min(200, this.acc) + dt * 60 * 1.9 * this.speed))
    if (!ms) this.acc -= lim
    while (steps++ < lim && ((steps & 63) !== 0 || performance.now() - t0 < (ms || 22))) { M.step(); if (M.s.phase === 'break') { this.flush(); if (ms) { M.resume(); continue } this.halt(); return } if (M.s.phase === 'end') { this.flush(); this.finish(); return } }
    while (this.done < M.ev.length) { const e = M.ev[this.done++]; this.emit(e); if (this.mode === 'text' && ['goal', 'red', 'penalty', 'ht', 'ft', 'save', 'post', 'sogoal', 'somiss'].includes(e.k)) { this.com.on(e); if (e.k === 'goal' || e.k === 'sogoal') sound.play('goal', e.team === this.booth.home ? 0.9 : 0.35, 1, 'crowd') } }
    this.idleT += dt; if (this.idleT > 0.5 && !ms) { this.idleT = 0; this.mood() }
  }
  private mood() { const s = this.m.s, home = this.booth.home, T = s.tm[home], near = s.phase === 'play' && s.lastTeam === home ? clamp((s.ball.x * T.dir - 5) / 45, 0, 1) : 0, late = s.so ? 0.75 : this.m.time() > 4900 && Math.abs(s.tm[0].score - s.tm[1].score) <= 1 ? 0.22 : 0; this.tens += (0.06 + near * 0.5 + late + clamp(T.mom, 0, 1) * 0.2 - this.tens) * 0.22; sound.tension(this.state === 'seek' ? 0.12 : this.tens); this.view?.stadium.excite(0, 0.05 + near * 0.22 + late * 0.5); const v = this.view; if (v && this.shown++ % 2 === 0) v.stadium.drawScreen(s.tm[0].score, s.tm[1].score, this.clock().replace(/:\d+$/, "'"), this.hud0[0], this.hud0[1]) }
  hud0: [string, string] = ['HOM', 'AWY']
  private halt() { this.flush(); this.state = 'break'; this.clips = []; this.onBreak() }
  /** back out for the next period */
  resume() { if (this.state !== 'break') return; this.m.resume(); this.acc = 0; if (this.flat) this.state = 'seek'; else { if (this.m.s.so) { const e = this.m.ev.filter(e => e.k === 'half').pop(); this.flush(); if (e) this.com.on(e) } this.goLive() } this.flush() }
  private finish() { this.flush(); this.close(); if (this.state === 'end') return; this.state = 'end'; this.epilogue(); this.onEnd() }
  /** the men go on living after the last whistle, on a copy, so the match itself stays exactly as it finished. After a shoot-out the picture goes straight to the man who settled it */
  private epilogue() {
    const v = this.view; if (!v || this.mode === 'text' || this.mode === 'instant') return
    const c = (this.coda = new Match(this.m.set, this.m.snapshot())); c.curtain(); this.clips = []; this.pending = []; this.closeT = c.s.so || c.s.tm[0].score === c.s.tm[1].score ? 0 : 1.7
    if (c.s.so || v.log.n < 6) { v.log.reset(); this.sync(); this.film(AHEAD + 0.1); this.play = 0.02; v.special = c.s.so ? { kind: 'close', who: c.hero(), t: 0 } : null; v.cut() } else if (v.special) { v.special = null; v.cut() }
  }
  private film(to: number) { const c = this.coda!, L = this.view!.log; for (let n = 0; n < 60 && L.time < to; n++) { c.step(); L.push(c) } }
  private after(dt: number) {
    const v = this.view, c = this.coda; if (!v || !c) return
    this.film(this.play + dt + AHEAD); this.play = Math.min(v.log.time - 0.05, this.play + dt)
    if (this.closeT > 0 && (this.closeT -= dt) <= 0 && v.mode === 'broadcast') { v.special = { kind: 'close', who: c.hero(), t: 0 }; v.cut() }
    v.render(this.play, dt)
  }
  /** a change from the dugout: takes effect on the next simulated step, a sixtieth of a second away */
  tactics(team: 0 | 1, t: Partial<Tactics>) { this.m.setTactics(team, t) }
  /** two of your men trade places, by their places on the board. One of them may be empty after a red card. */
  swap(team: 0 | 1, a: number, b: number) { const M = this.m.s.p.filter(p => p.team === team), p = M.find(p => p.slot === a), q = M.find(p => p.slot === b), ok = !!p && !!q && (p.on || q.on) && this.m.swap(p.i, q.i); return ok }
  sub(team: 0 | 1, out: number, inn: number) { return this.m.requestSub(team, out, inn) }
  clock() { const s = this.m.s, v = this.view, t = v && (this.state === 'live' || this.state === 'replay') ? Math.max(0, this.m.time() - (v.log.time - (this.state === 'replay' ? this.hold : this.play)) * paceIn(s.half)) : this.m.time(); if (s.so) return 'PENS'; const cap = [0, 45, 90, 105, 120][s.half] ?? 120, mm = Math.floor(t / 60); return mm >= cap && s.added ? `${cap}+${mm - cap + 1}` : `${String(mm).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}` }
  hud(): Hud { const s = this.m.s, v = this.view, o = v && this.state === 'live' && !v.special ? v.ballPos()[7] : -1, tg = o >= 0 && v ? v.tag(o) : null, film = this.state === 'live' || this.state === 'replay'; let sc: [number, number] = [s.tm[0].score, s.tm[1].score]; if (film) for (let i = this.done; i < this.m.ev.length; i++) if (this.m.ev[i].k === 'goal') sc = sc.map((x, k) => (k === this.m.ev[i].team ? x - 1 : x)) as [number, number]; return { clock: this.clock(), score: sc, phase: s.phase, replay: this.state === 'replay', paused: this.paused, mom: s.tm[0].mom - s.tm[1].mom, xg: [s.tm[0].st.xg, s.tm[1].st.xg], tag: tg ? { i: o, x: tg[0], y: tg[1] } : null, prog: this.along(this.m.time()), so: this.shoot() } }
  private shoot(): Shoot | null { const s = this.m.s, so = s.so; if (!so) return null; const got: Shoot['got'] = [[], []]; for (let i = 0; i < this.done; i++) { const e = this.m.ev[i]; if (e.k === 'sogoal' || e.k === 'somiss') got[e.team as 0 | 1].push(e.k === 'sogoal' ? 1 : 0) } const all = got[0].length + got[1].length === so.n[0] + so.n[1]; return { got, turn: so.turn, by: s.dead ? s.dead.taker : (so.by ?? -1), won: all ? this.m.soWon() : -1 } }
  /** how far through the match a moment is, 0 to 1 */
  private along(t: number) { return clamp(t / (this.m.s.half > 2 ? 7200 : 5400), 0, 1) }
  /** the goals you have been shown so far, for the line under the score */
  goals() { const n = this.state === 'live' || this.state === 'replay' ? this.done : 1e9; return this.m.ev.filter((e, i) => e.k === 'goal' && i < n).map(e => ({ at: this.along(e.t), team: e.team })) }
}
export const minute = (t: number, half: number) => { const m = Math.floor(t / 60) + 1; return half === 1 && m > 45 ? `45+${m - 45}` : half === 2 && m > 90 ? `90+${m - 90}` : String(m) }
