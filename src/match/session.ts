import { Commentator, describe, type Booth } from '../audio/commentary'
import { sound } from '../audio/audio'
import { clamp } from '../core/math'
import { DT, Match } from '../engine/match'
import type { MatchSetup, MatchState, MEvent, Tactics } from '../engine/types'
import type { MatchView } from '../render/view'
import { type Brief, budget, type Found, near, part, Scout, type Show } from './scout'

export type ViewMode = 'full' | 'extended' | 'key' | 'text' | 'instant'
export const VIEWS: { k: ViewMode; name: string; note: string }[] = [{ k: 'extended', name: 'Extended highlights', note: 'The best attacks and every goal in 3D, in about 3 minutes' }, { k: 'key', name: 'Key moments', note: 'Only the goals and big chances, in about 2 minutes' }, { k: 'full', name: 'Full match', note: 'The whole story in 3D, first whistle to last, in under 5 minutes' }, { k: 'text', name: 'Tactical + text', note: 'Live 2D pitch and written commentary' }, { k: 'instant', name: 'Instant result', note: 'No match to watch: straight to the full-time score' }]
export interface Feed { id: number; min: string; t: string; team: number; big: 0 | 1 | 2 }
/** the view a career or a kept match asks for, whatever version it comes from */
export const viewOf = (v: string | undefined): ViewMode => (VIEWS.some(x => x.k === v) ? (v as ViewMode) : 'extended')
/** what the speed button says, and how many seconds of football pass in one of yours */
export const SPEEDS: [string, number][] = [['1x', 2], ['2x', 4], ['3x', 6], ['4x', 8]]
/** the simulation stays this far in front of the picture, so men can wind up for a header before the ball arrives */
const AHEAD = 0.42
export interface Hud { clock: string; score: [number, number]; phase: string; replay: boolean; cuts: number; paused: boolean; mom: number; xg: [number, number]; tag: { i: number; x: number; y: number } | null; prog: number; so: Shoot | null }
/** the shoot-out as far as you have seen it: 1 scored, 0 not, for each team, whose turn it is, who is taking it, who has won it (-1 while it is open), and a number that changes with every cut to the next man */
export interface Shoot { got: [number[], number[]]; turn: number; by: number; won: number; cut: number }
interface Clip { from: number; to: number; rate: number; cam: any; hold: number }

/**
 * Runs the one real simulation and decides what you see of it. While you watch one passage, a second copy of the match (the scout) runs on
 * ahead, on a thread of its own where the device has one, and looks for the next passage that fits the time this match is meant to take.
 * When yours is over the picture cuts straight to it. If the scout has not found anything yet, you simply keep watching: the 3D picture
 * never stops while the clock runs. The engine is exact, so both copies play the same football.
 * If you change tactics, the copy is thrown away and starts again from what you see now, because the future has changed.
 */
export class Session {
  m: Match; mode: ViewMode = 'extended'; speed = SPEEDS[0][1]; paused = false; feed: Feed[] = []; com: Commentator; private fid = 1
  private far: Scout | null = null; private next: Found | null = null; private n0 = 0; private peak = 0; private late = 0; private used = 0; private cuts = 0;
  /** how long the calm pace round a penalty lasts, and the copy of the match that plays on after the last whistle */
  private calm = 0; private kick = 0; private coda: Match | null = null
  private hand: Worker | null = null; private job = 0; private asked = 0; private done = 0; private state: 'live' | 'seek' | 'replay' | 'break' | 'end' = 'live'; private until = 0; private acc = 0; private evAt: number[] = []
  private shown = 0; private play = 0; private clips: Clip[] = []; private pending: { at: number; f: () => void }[] = []; private closeT = 0; private tens = 0.1; private idleT = 0
  onEvent: (e: MEvent) => void = () => {}; onBreak: () => void = () => {}; onEnd: () => void = () => {}; onSubs: () => void = () => {}
  constructor(set: MatchSetup, public view: MatchView | null, public booth: Booth, public names: (i: number) => string, private from: { st: MatchState; ev: MEvent[] } | null = null) { this.m = from ? new Match(set, from.st) : new Match(set); if (from) this.m.ev.push(...from.ev); this.com = new Commentator(this.m, booth) }
  get phase() { return this.state }
  /** the moment of film on the screen now */
  get at() { return this.play }
  private tick() { this.m.step(); const v = this.view; if (v) v.log.push(this.m); const n = this.m.ev.length; while (this.evAt.length < n) this.evAt.push(v ? v.log.time : this.m.s.tick * DT) }
  begin(mode: ViewMode) {
    this.mode = mode; this.m.mind = mode === 'instant'; this.used = part(this.m.s)
    if (this.from) { this.from = null; this.flushQuiet(); if (this.m.s.phase === 'break' && mode !== 'instant') { this.sync(); if (this.view) { this.view.log.push(this.m); this.view.log.push(this.m); this.view.log.push(this.m); this.view.log.push(this.m) } this.halt(); return } if (this.m.s.phase === 'end') { this.finish(); return } if (mode === 'text' || mode === 'instant') this.state = 'seek'; else this.goLive(12); return }
    this.state = 'live'; this.until = this.m.s.tick + 60 * (mode === 'key' ? 9 : Math.max(18, 4 * this.speed)); if (mode !== 'instant') this.com.open(); if (mode === 'text' || mode === 'instant') this.state = 'seek'; this.sync(); for (let i = 0; i < 40; i++) this.tick(); this.play = this.view ? this.view.log.time - AHEAD : 0; this.view?.cut() }
  private flushQuiet() { const f = this.onEvent; this.onEvent = () => {}; this.flush(); this.onEvent = f }
  note(t: string, team = -1) { const s = this.m.s; this.feed.push({ id: this.fid++, min: s.jump ? minute(45 * 60 + s.jump, 2) : minute(this.m.time(), s.half), t, team, big: 0 }) } // in a rescue the clock already stands at the minute you take over
  /** everything needed to walk back into this match later */
  freeze() { return { st: this.m.snapshot(), ev: this.m.ev.slice() } }
  setMode(m: ViewMode) { this.mode = m; this.m.mind = m === 'instant'; if (this.state === 'break' || this.state === 'end') return; this.forget(); if (m === 'text' || m === 'instant') { this.clips = []; this.pending = []; this.state = 'seek'; return } if (this.state === 'seek') { this.flush(); this.used = part(this.m.s); this.goLive(12) } else this.until = Math.min(this.until, this.m.s.tick + 60 * 8) }
  private forget() { this.far = this.next = null; this.peak = this.late = this.asked = 0; if (this.job > 0) this.hand?.postMessage({ id: ++this.job }) }
  private goLive(sec: number) { this.state = 'live'; this.forget(); this.clips = []; this.pending = []; this.closeT = this.calm = 0; this.until = this.m.s.tick + sec * 60; const v = this.view; if (v) { this.evAt = this.m.ev.map(() => -1); this.done = this.m.ev.length; v.log.reset(); this.sync(); for (let i = 0; i < 30; i++) this.tick(); this.play = 0.02; v.special = null; v.cut() } }
  sync() { this.view?.lineup(this.m.s.p.map(p => p.ref)) }

  /** one display frame; dt in real seconds */
  frame(dt: number) {
    dt = Math.min(dt, 0.1); if (this.view) this.view.rate = this.state === 'live' && !this.paused ? this.flow() : 1; if (this.paused) { this.view?.render(this.play, 0.0001); return }
    sound.tick(); const M = this.m, v = this.view; if (v && (this.state === 'live' || this.state === 'replay')) this.used += dt / this.plan
    if (this.state === 'end') { this.after(dt); return }
    if (this.state === 'break') { v?.render(this.play, dt); return }
    if (this.state === 'replay') { this.replay(dt); if (this.state === 'replay') this.scout(dt); return }
    if (this.state === 'seek') { this.seek(this.mode === 'instant' ? 80 : 0, dt); return }
    // live
    const sp = this.flow(), over = () => M.s.phase === 'break' || M.s.phase === 'end'; let n = 0
    if (v) { // the picture sets the pace and the simulation keeps in front of it, so it can slow down on a poor phone but never wait
      this.play += dt * sp; const need = this.play + AHEAD; while (v.log.time < need && n++ < 90 && !over()) this.tick(); this.play = Math.min(this.play, v.log.time - 0.05)
    } else { this.acc += dt * sp; while (this.acc >= DT && n++ < 90 && !over()) { this.acc -= DT; this.tick() } this.play = M.s.tick * DT }
    this.dispatch(this.play); for (const p of this.pending.filter(p => p.at <= this.play)) p.f(); this.pending = this.pending.filter(p => p.at > this.play)
    this.idleT += dt; if (this.idleT > 0.5) { this.com.idle(this.idleT); this.idleT = 0; this.mood() }
    if (v) { if (this.closeT > 0) { this.closeT -= dt; if (this.closeT <= 0) { v.special = null; v.cut() } } this.spot(); v.render(this.play, dt) }
    if (over()) { if (!v || this.play > v.log.time - 0.1) { if (M.s.phase === 'break') this.halt(); else this.finish() } return }
    // trim the walking-about between restarts
    if (this.state === 'live' && !this.clips.length && this.closeT <= 0 && this.trim()) this.relog()
    if (M.s.phase === 'goal' && M.s.pt > 11 && !this.clips.length && this.closeT <= 0) { while (M.s.phase === 'goal') M.step(); while (M.s.dead && M.s.dead.min - M.s.dead.t > 2.4) M.step(); this.relog() }
    if (this.clips.length && this.clips[0].to < v!.log.time - 0.5 && this.play > this.clips[0].to + this.clips[0].hold) this.startReplay()
    else if (M.s.tick > this.until && !this.clips.length && M.s.phase !== 'goal' && M.s.phase !== 'var' && !M.s.shot && !(M.s.dead && ['penalty', 'corner'].includes(M.s.dead.kind)) && !M.s.so) { if (this.next) this.jump(); else this.scout(dt); return }
    this.scout(dt)
  }
  /** the match runs on unseen while people only walk about or wait, and says whether it did */
  private trim() {
    const M = this.m, d = M.s.dead, t0 = M.s.tick; if (!d) return false
    if (M.s.so) { if (d.t > AHEAD - 0.1) { this.walkUp(); if (M.s.tick > t0) this.kick++ } } // the last kick has been seen to the end first
    else { // for a penalty you see the whistle and the fuss, and then the last seconds before he goes
      const pen = d.kind === 'penalty', q = pen ? 2.2 * this.speed : Math.min(4.6, 1.3 * this.speed), to = pen ? 2.5 : q
      if (d.t > q && d.min - d.t > (pen ? to + 2 : q * 1.4)) while (M.s.dead === d && d.min - d.t > to) { M.step(); if (M.s.phase !== 'dead') break }
    }
    this.until += M.s.tick - t0; return M.s.tick > t0
  }
  /** in a shoot-out nobody has to watch the walk up from the halfway line: straight to the man standing over the ball */
  private walkUp() { const M = this.m; for (let n = 0; n < 60 * 26 && M.s.phase === 'dead' && M.s.dead!.ready < 2 && M.soFar() > 1.1; n++) M.step() }
  /** the camera behind the man taking a penalty, for as long as it lasts. The other cameras stay where you put them */
  private spot() {
    const v = this.view!, s = this.m.s, d = s.dead, now = v.special?.kind === 'pen'
    if (!v.special && v.mode === 'broadcast' && (s.so || (d?.kind === 'penalty' && d.min - d.t < 2.7))) { v.special = { kind: 'pen', t: 0 }; v.cut() }
    else if (now && !s.so && s.phase !== 'goal' && s.phase !== 'var' && (d ? d.kind !== 'penalty' && d.t > 1 : s.pt > 2.2)) { v.special = null; v.cut() }
  }
  /** real seconds ninety minutes should take in this view at this speed */
  private get plan() { return budget(this.show, this.speed, this.m.set.extraTime) }
  private get show(): Show { return this.mode === 'full' || this.mode === 'key' ? this.mode : 'extended' }
  /** how far behind the plan you are, as a share of it; below zero there is time in hand */
  private get owed() { return this.used - part(this.m.s) }
  /** seconds of football passing in one of yours right now: what the button says, easing off for the shot and the celebration when that is fast */
  private flow() {
    const sp = this.speed, d = this.m.s.dead; if (this.view) { // a penalty is worth watching at any speed: the breath, the run-up, the dive
      const pen = !!this.m.s.so || (d?.kind === 'penalty' && d.min - d.t < 2.7) || this.m.s.shot?.kind === 5; if (pen) { this.calm = this.view.log.time + 0.35; if (!this.m.s.so) this.until = Math.max(this.until, this.m.s.tick + 150) }
      if (this.play < this.calm) return Math.min(sp, 1 + sp * 0.2, this.m.s.so?.w ? 1.9 : 9) }
    const slow = Math.min(sp, Math.max(3 + sp * 0.08, sp * 0.55)); if (slow >= sp || !this.view) return sp
    const M = this.m.s, pic = this.view.log.time - this.play, k = M.phase === 'goal' ? 1 : this.peak ? near((M.tick - this.peak) / 60 - pic) : 0; return sp + (slow - sp) * k
  }
  /** seconds of football the scout covers in one of yours. Left at 0 it goes as fast as the device can; tests fix it, so they do not depend on the machine */
  reach = 0
  /** ask the scout for the next passage; without a second thread it gets a few milliseconds of every frame, and more when your passage is nearly over */
  private scout(dt: number) {
    const M = this.m; if (!this.view || this.next || this.until > 1e8 || M.s.so || M.s.phase === 'break' || M.s.phase === 'end') return
    if (!this.far && !this.asked) {
      const left = Math.max(0, this.until - M.s.tick) / 60 / this.speed + (this.late ? 9 : 0), b: Brief = { mode: this.show, speed: this.speed, until: this.until, used: this.used + left / this.plan, at: M.time() }; this.n0 = M.ev.length
      if (this.helper()) { this.asked = ++this.job; this.hand!.postMessage({ id: this.job, s: M.snapshot(), n0: this.n0, b }); return }
      this.far = Scout.from(M.set, M.snapshot(), this.n0, b)
    }
    if (this.far) { const soon = (this.until - M.s.tick) / 60 / this.speed < 2.5, f = this.reach ? this.far.run(1e9, Math.ceil(this.reach * dt * 60)) : this.far.run(clamp(dt * 240, 2, 4) * (soon ? 2 : 1)); if (f) { this.next = f; this.far = null } }
  }
  private helper() {
    if (this.hand || this.job < 0 || typeof Worker === 'undefined') return !!this.hand
    try {
      const w = (this.hand = new Worker(new URL('./scout.worker.ts', import.meta.url), { type: 'module' })), off = () => { if (this.hand !== w) return; w.terminate(); this.hand = null; this.job = -1; this.asked = 0 } // no second thread here: carry on within the frame
      w.onerror = off; w.onmessageerror = off; w.onmessage = e => { if (e.data.id === this.asked) { this.asked = 0; this.next = e.data.f } }; w.postMessage({ set: this.m.set, id: 0 })
    } catch { this.hand = null; this.job = -1 }
    return !!this.hand
  }
  /** the match is over or left: let the second thread go */
  close() { this.forget(); this.hand?.terminate(); this.hand = null; this.job = -1 }
  /** cut to the passage the scout found, or run straight on into it when it is only a moment away */
  private jump() {
    const x = this.next!, M = this.m; this.next = null; this.late = x.goal ? 1 : 0; if (x.t < M.s.tick + 60 * 6) { this.until = Math.max(this.until, x.end); this.peak = x.peak; return }
    M.ev.length = this.n0; M.ev.push(...x.ev); M.restore(x.s); this.flush(); this.goLive(0); this.until = x.end; this.peak = x.peak; this.late = x.goal ? 1 : 0; this.cuts++
  }
  /** something broke in a frame: drop the film, keep the match, and carry on from here */
  rescue() { if (this.state === 'break' || this.state === 'end') return; this.goLive(12); if (this.mode === 'text' || this.mode === 'instant') this.state = 'seek' }
  private relog() { const v = this.view, n = this.m.ev.length; this.flush(); if (!v) return; this.calm = 0; v.log.reset(); this.sync(); this.evAt = Array(n).fill(-1); for (let i = 0; i < 30; i++) this.tick(); this.play = 0.02; this.done = n; v.special = null; v.cut(); this.pending = [] }
  private flush() { while (this.done < this.m.ev.length) this.emit(this.m.ev[this.done++]) }
  private dispatch(t: number) { while (this.done < this.m.ev.length && this.evAt[this.done] <= t + 0.02) { const e = this.m.ev[this.done++]; this.emit(e); this.react(e) } }
  private told = -99
  private emit(e: MEvent) {
    const d = describe(e, i => this.names(i), t => this.booth.clubName[t as 0 | 1], this.m.s.tm[Math.max(0, e.team)].dir); if (d && !(d.fill && e.t - this.told < (this.view && this.mode !== 'text' ? 4 : 8)) && (d.big || this.feed[this.feed.length - 1]?.t !== d.t)) { this.told = e.t; this.feed.push({ id: this.fid++, min: minute(e.t, e.h ?? this.m.s.half), t: d.t, team: e.team, big: d.big }); if (this.feed.length > 260) this.feed.splice(Math.max(0, this.feed.findIndex(x => !x.big)), 1) } // no small line twice in a row, and the oldest small line goes, never a goal: the full-time page lists the scorers from here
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
      case 'save': case 'miss': case 'post': { if (e.k === 'post') sound.play('post', 0.9, 1, 'fx', pan); if (this.m.s.so) break; const t = e.k === 'save' ? 1 - e.team : e.team; if (e.v > 0.05 && sound.once('ooh', 2)) sound.play('ooh', t === home ? 0.85 : 0.4, 0.95 + Math.random() * 0.1, 'crowd'); const spare = this.owed < 0.01; if (e.v > (this.mode === 'key' ? 0.2 : 0.14) && spare) this.queueReplay(e, 1); if (e.v > 0.1 && spare && v && !this.clips.length) this.pending.push({ at: this.play + 1.7, f: () => { if (!this.clips.length && this.m.s.phase === 'dead') { v.special = { kind: 'close', who: e.k === 'save' ? e.p2 : e.p, t: 0 }; v.cut(); this.closeT = this.beat(2.2) } } }); break }
      case 'goal': case 'goal?': { const big = h === 0; sound.play('net', 0.8, 1, 'fx', pan); sound.play('goal', big ? 1 : 0.42, big ? 1 : 1.04, 'crowd'); S?.excite(h, 1); if (!big) S?.excite(0, 0.02); if (big) S?.flare(1); S?.goals[e.x > 0 ? 1 : 0].strike(Math.max(0.3, this.view!.ballPos()[1]), e.z, 22); this.tens = big ? 1 : 0.35; if (e.k === 'goal') { const who = e.p; if (v) this.pending.push({ at: this.play + 2.4, f: () => { v.special = { kind: 'close', who, t: 0 }; v.cut(); this.closeT = this.beat(4.2) } }); this.queueReplay(e, this.owed < 0.03 && this.m.s.tm[0].score + this.m.s.tm[1].score < 5 ? 2 : 1, true) } S?.drawScreen(this.m.s.tm[0].score, this.m.s.tm[1].score, '', '', '', 'GOAL!'); break }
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
    if (!this.view) return; const t = this.view.log.time, i = this.m.ev.lastIndexOf(e), at = this.evAt[i] > 0 ? this.evAt[i] : t, side = e.x > 0 ? 1 : -1, sh = [...this.m.ev.keys()].filter(k => k <= i && this.m.ev[k].k === 'shot').pop(), s0 = sh !== undefined && this.evAt[sh] > 0 ? this.evAt[sh] : at - 1
    const a: Clip = { from: Math.max(0.1, s0 - 2.7), to: at + 1, rate: 0.62, hold: goal ? 5.4 : 2.4, cam: { kind: goal ? 'behind' : 'low', side, t: 0 } }, b: Clip = { from: Math.max(0.1, s0 - 0.8), to: at + 0.8, rate: 0.36, hold: 0, cam: { kind: ['goalcam', 'low', 'reverse'][this.fid % 3], side, t: 0 } }
    this.clips = n > 1 ? [a, b] : goal ? [a] : [{ ...a, from: Math.max(0.1, s0 - 1.3), to: at + 0.8, rate: 0.5, cam: { kind: ['low', 'goalcam', 'high'][this.fid % 3], side, t: 0 } }]
  }
  private hold = 0
  /** seconds a close-up stays up: shorter when you are watching fast */
  private beat(s: number) { return s * Math.sqrt(2 / Math.max(2, this.speed)) }
  private startReplay() { const v = this.view!; if (this.clips[0].from < v.log.first + 0.1) { this.clips = []; return } this.state = 'replay'; this.hold = this.play; this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut(); this.closeT = 0 }
  private replay(dt: number) { const v = this.view!, c = this.clips[0]; if (!c) { this.endReplay(); return } this.play += dt * c.rate * (this.speed <= 2 ? 1.9 : this.speed <= 4 ? 2.6 : 3.3); if (this.play >= c.to) { this.clips.shift(); if (!this.clips.length) { this.endReplay(); return } this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut() } v.render(this.play, dt) }
  skipReplay() { if (this.state === 'replay') { this.clips = []; this.endReplay() } }
  private endReplay() { this.state = 'live'; this.play = this.hold; const v = this.view!; v.special = null; v.cut(); const M = this.m; if (M.s.phase === 'goal') { while (M.s.phase === 'goal') M.step(); while (M.s.dead && M.s.dead.min - M.s.dead.t > 2.4) M.step(); this.relog(); this.until = M.s.tick + 60 * (this.owed > 0.03 ? 1.5 : 4) } }

  /** the 2D view: nothing to film, so the match simply runs on and the pitch, clock and words follow it. For an instant result it runs as fast as the device can, straight through the breaks */
  private seek(ms: number, dt: number) {
    const M = this.m, t0 = performance.now(); let steps = 0; const lim = ms ? 1e9 : Math.round(dt * 60 * (M.s.so ? 9 + this.speed * 1.5 : 34 * this.speed))
    while (steps++ < lim && ((steps & 63) !== 0 || performance.now() - t0 < (ms || 22))) { M.step(); if (M.s.phase === 'break') { this.flush(); if (ms) { M.resume(); continue } this.halt(); return } if (M.s.phase === 'end') { this.flush(); this.finish(); return } }
    while (this.done < M.ev.length) { const e = M.ev[this.done++]; this.emit(e); if (this.mode === 'text' && ['goal', 'red', 'penalty', 'ht', 'ft', 'save', 'post', 'sogoal', 'somiss'].includes(e.k)) { this.com.on(e); if (e.k === 'goal' || e.k === 'sogoal') sound.play('goal', e.team === this.booth.home ? 0.9 : 0.35, 1, 'crowd') } }
    this.idleT += dt; if (this.idleT > 0.5 && !ms) { this.idleT = 0; this.mood() }
  }
  private mood() { const s = this.m.s, home = this.booth.home, T = s.tm[home], near = s.phase === 'play' && s.lastTeam === home ? clamp((s.ball.x * T.dir - 5) / 45, 0, 1) : 0, late = s.so ? 0.75 : this.m.time() > 4900 && Math.abs(s.tm[0].score - s.tm[1].score) <= 1 ? 0.22 : 0; this.tens += (0.06 + near * 0.5 + late + clamp(T.mom, 0, 1) * 0.2 - this.tens) * 0.22; sound.tension(this.state === 'seek' ? 0.12 : this.tens); this.view?.stadium.excite(0, 0.05 + near * 0.22 + late * 0.5); const v = this.view; if (v && this.shown++ % 2 === 0) v.stadium.drawScreen(s.tm[0].score, s.tm[1].score, this.mins(), this.hud0[0], this.hud0[1]) }
  hud0: [string, string] = ['HOM', 'AWY']
  private halt() { this.flush(); this.state = 'break'; this.clips = []; this.onBreak() }
  /** back out for the next period */
  resume() { if (this.state !== 'break') return; this.m.resume(); this.forget(); if (this.mode === 'text' || this.mode === 'instant') this.state = 'seek'; else { if (this.m.s.so) { const e = this.m.ev.filter(e => e.k === 'half').pop(); this.flush(); if (e) this.com.on(e); this.walkUp() } else for (let i = 0; i < 60 * 3; i++) this.m.step(); this.goLive(this.m.s.so ? 1e9 : this.m.s.half > 2 ? 6 : 10) } this.flush() }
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
  tactics(team: 0 | 1, t: Partial<Tactics>) { this.m.setTactics(team, t); this.forget() }
  /** two of your men trade places, by their places on the board. One of them may be empty after a red card. */
  swap(team: 0 | 1, a: number, b: number) { const M = this.m.s.p.filter(p => p.team === team), p = M.find(p => p.slot === a), q = M.find(p => p.slot === b), ok = !!p && !!q && (p.on || q.on) && this.m.swap(p.i, q.i); if (ok) this.forget(); return ok }
  sub(team: 0 | 1, out: number, inn: number) { const e = this.m.requestSub(team, out, inn); if (!e) this.forget(); return e }
  clock() { const s = this.m.s, t = this.state === 'live' && this.view ? Math.max(0, this.m.time() - (this.view.log.time - this.play)) : this.m.time(); if (s.so) return 'PENS'; const cap = [0, 45, 90, 105, 120][s.half] ?? 120, mm = Math.floor(t / 60); return mm >= cap && s.added ? `${cap}+${mm - cap + 1}` : `${String(mm).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}` }
  /** the clock without its seconds: 27', 45+4' */
  mins() { const c = this.clock(); return /\d/.test(c) ? c.replace(/:\d+$/, '').replace(/^0(?=\d)/, '') + "'" : c }
  hud(): Hud { const s = this.m.s, v = this.view, o = v && this.state === 'live' && !v.special ? v.ballPos()[7] : -1, tg = o >= 0 && v ? v.tag(o) : null, g = this.feed; void g; let sc: [number, number] = [s.tm[0].score, s.tm[1].score]; if (this.state === 'live') for (let i = this.done; i < this.m.ev.length; i++) if (this.m.ev[i].k === 'goal') sc = sc.map((x, k) => (k === this.m.ev[i].team ? x - 1 : x)) as [number, number]; return { clock: this.clock(), score: sc, phase: s.phase, replay: this.state === 'replay', cuts: this.cuts, paused: this.paused, mom: s.tm[0].mom - s.tm[1].mom, xg: [s.tm[0].st.xg, s.tm[1].st.xg], tag: tg ? { i: o, x: tg[0], y: tg[1] } : null, prog: this.along(this.m.time()), so: this.shoot() } }
  private shoot(): Shoot | null { const s = this.m.s, so = s.so; if (!so) return null; const got: Shoot['got'] = [[], []]; for (let i = 0; i < this.done; i++) { const e = this.m.ev[i]; if (e.k === 'sogoal' || e.k === 'somiss') got[e.team as 0 | 1].push(e.k === 'sogoal' ? 1 : 0) } const all = got[0].length + got[1].length === so.n[0] + so.n[1]; return { got, turn: so.turn, by: s.dead ? s.dead.taker : (so.by ?? -1), won: all ? this.m.soWon() : -1, cut: this.kick } }
  /** how far through the match a moment is, 0 to 1 */
  private along(t: number) { return clamp(t / (this.m.s.half > 2 ? 7200 : 5400), 0, 1) }
  /** the goals you have been shown so far, for the line under the score */
  goals() { const n = this.state === 'live' ? this.done : 1e9; return this.m.ev.filter((e, i) => e.k === 'goal' && i < n).map(e => ({ at: this.along(e.t), team: e.team })) }
}
export const minute = (t: number, half: number) => { const m = Math.floor(t / 60) + 1; return half === 1 && m > 45 ? `45+${m - 45}` : half === 2 && m > 90 ? `90+${m - 90}` : String(m) }
