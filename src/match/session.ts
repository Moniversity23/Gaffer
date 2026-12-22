import { Commentator, describe, type Booth } from '../audio/commentary'
import { sound } from '../audio/audio'
import { clamp } from '../core/math'
import { DT, Match } from '../engine/match'
import type { MatchSetup, MatchState, MEvent, Tactics } from '../engine/types'
import type { MatchView } from '../render/view'

export type ViewMode = 'full' | 'extended' | 'key' | 'text' | 'instant'
export const VIEWS: { k: ViewMode; name: string; note: string }[] = [{ k: 'extended', name: 'Extended highlights', note: 'Every attack in 3D, about 8 to 12 minutes' }, { k: 'key', name: 'Key moments', note: 'Goals and big chances, about 4 minutes' }, { k: 'full', name: 'Full match', note: 'Every kick in 3D. Speed it up when you like' }, { k: 'text', name: 'Tactical + text', note: 'Live 2D pitch and written commentary' }, { k: 'instant', name: 'Instant result', note: 'Plays the same engine to the end at once' }]
export interface Feed { id: number; min: string; t: string; team: number; big: 0 | 1 | 2 }
export interface Hud { clock: string; score: [number, number]; phase: string; replay: boolean; seeking: boolean; paused: boolean; mom: number; xg: [number, number]; tag: { i: number; x: number; y: number } | null; prog: number }
interface Clip { from: number; to: number; rate: number; cam: any; hold: number }

/**
 * Runs the one real simulation and decides what you see of it. Quiet spells are played at full speed off screen; when something
 * happens, the director rewinds to a snapshot a few seconds earlier and lets the same football happen again, live and in 3D.
 * If you change tactics during it, the future changes too, because it is being simulated, not played back.
 */
export class Session {
  m: Match; mode: ViewMode = 'extended'; speed = 1; paused = false; feed: Feed[] = []; com: Commentator; private fid = 1
  private snaps: { t: number; s: MatchState }[] = []; private done = 0; private state: 'live' | 'seek' | 'replay' | 'break' | 'end' = 'live'; private until = 0; private acc = 0; private evAt: number[] = []
  private shown = 0; private play = 0; private clips: Clip[] = []; private pending: { at: number; f: () => void }[] = []; private lastShow = 0; private skipDead = true; private closeT = 0; private tens = 0.1; private idleT = 0
  onEvent: (e: MEvent) => void = () => {}; onBreak: () => void = () => {}; onEnd: () => void = () => {}; onSubs: () => void = () => {}
  constructor(set: MatchSetup, public view: MatchView | null, public booth: Booth, public names: (i: number) => string, private from: { st: MatchState; ev: MEvent[] } | null = null) { this.m = from ? new Match(set, from.st) : new Match(set); if (from) this.m.ev.push(...from.ev); this.com = new Commentator(this.m, booth) }
  get phase() { return this.state }
  private tick() { this.m.step(); const v = this.view; if (v) v.log.push(this.m); const n = this.m.ev.length; while (this.evAt.length < n) this.evAt.push(v ? v.log.time : this.m.s.tick * DT) }
  begin(mode: ViewMode) {
    this.mode = mode
    if (this.from) { this.from = null; this.flushQuiet(); if (this.m.s.phase === 'break') { this.sync(); if (this.view) { this.view.log.push(this.m); this.view.log.push(this.m); this.view.log.push(this.m); this.view.log.push(this.m) } this.halt(); return } if (this.m.s.phase === 'end') { this.finish(); return } if (mode === 'text' || mode === 'instant') this.state = 'seek'; else this.goLive(mode === 'full' ? 1e9 : 12); return }
    this.state = 'live'; this.until = this.m.s.tick + 60 * (mode === 'key' ? 9 : mode === 'full' ? 1e9 : 26); this.com.open(); if (mode === 'text' || mode === 'instant') this.state = 'seek'; this.sync(); for (let i = 0; i < 40; i++) this.tick(); this.play = this.view ? this.view.log.time - 0.4 : 0; this.view?.cut() }
  private flushQuiet() { const f = this.onEvent; this.onEvent = () => {}; this.flush(); this.onEvent = f }
  note(t: string, team = -1) { this.feed.push({ id: this.fid++, min: minute(this.m.time(), this.m.s.half), t, team, big: 0 }) }
  /** everything needed to walk back into this match later */
  freeze() { return { st: this.m.snapshot(), ev: this.m.ev.slice() } }
  setMode(m: ViewMode) { this.mode = m; if (this.state === 'break' || this.state === 'end') return; if (m === 'full') { if (this.state === 'seek') this.goLive(1e9); this.until = 1e9 } else if (m === 'text' || m === 'instant') { this.clips = []; this.state = 'seek' } else this.until = Math.min(this.until, this.m.s.tick + 60 * 8) }
  private goLive(sec: number) { this.state = 'live'; this.until = this.m.s.tick + sec * 60; const v = this.view; if (v) { this.evAt = this.m.ev.map(() => -1); this.done = this.m.ev.length; v.log.reset(); this.sync(); for (let i = 0; i < 30; i++) this.tick(); this.play = 0.02; v.special = null; v.cut() } this.lastShow = this.m.time() }
  sync() { this.view?.lineup(this.m.s.p.map(p => p.ref)) }

  /** one display frame; dt in real seconds */
  frame(dt: number) {
    dt = Math.min(dt, 0.1); if (this.paused) { this.view?.render(this.play, 0.0001); return }
    sound.tick(); const M = this.m, v = this.view
    if (this.state === 'end') { if (v && v.log.n > 5) { this.play = Math.min(v.log.time - 0.05, this.play + dt); v.render(this.play, dt) } return }
    if (this.state === 'break') { v?.render(this.play, dt); return }
    if (this.state === 'replay') { this.replay(dt); return }
    if (this.state === 'seek') { this.seek(this.mode === 'instant' ? 30 : this.mode === 'text' ? 0 : 11, dt); return }
    // live
    const sp = this.speed; this.acc += dt * sp; let n = 0; while (this.acc >= DT && n++ < 60) { this.acc -= DT; this.tick(); if (M.s.tick % 120 === 0) this.keep(); if (M.s.phase === 'break' || M.s.phase === 'end') break }
    if (v) { const tail = v.log.time - 0.4 * sp; this.play += dt * sp; if (tail - this.play > 0.5 || this.play > tail) this.play += (tail - this.play) * Math.min(1, dt * 6); this.play = Math.min(this.play, v.log.time - 0.05) } else this.play = M.s.tick * DT
    this.dispatch(this.play); for (const p of this.pending.filter(p => p.at <= this.play)) p.f(); this.pending = this.pending.filter(p => p.at > this.play)
    this.idleT += dt; if (this.idleT > 0.5) { this.com.idle(this.idleT); this.idleT = 0; this.mood() }
    if (v) { if (this.closeT > 0) { this.closeT -= dt; if (this.closeT <= 0) { v.special = null; v.cut() } } v.render(this.play, dt) }
    if (M.s.phase === 'break') { if (!v || this.play > v.log.time - 0.6) this.halt(); return } if (M.s.phase === 'end') { this.finish(); return }
    // trim the walking-about between restarts
    const d = M.s.dead; if (d && this.state === 'live' && !this.clips.length && d.t > 2.6 && d.min - d.t > 3.4 && d.kind !== 'penalty' && !M.s.so) { while (M.s.dead === d && d.min - d.t > 2.7) { M.step(); if (M.s.phase !== 'dead') break } this.relog() }
    if (M.s.phase === 'goal' && M.s.pt > 13 && !this.clips.length && this.closeT <= 0) { while (M.s.phase === 'goal') M.step(); while (M.s.dead && M.s.dead.min - M.s.dead.t > 2.4) M.step(); this.relog() }
    if (this.clips.length && this.clips[0].to < v!.log.time - 0.5 && this.play > this.clips[0].to + this.clips[0].hold) this.startReplay()
    else if (M.s.tick > this.until && this.mode !== 'full' && !this.clips.length && M.s.phase !== 'goal' && M.s.phase !== 'var' && !M.s.shot && !(M.s.dead && ['penalty', 'corner'].includes(M.s.dead.kind)) && !M.s.so) { this.snaps = []; this.keep(); this.state = 'seek' }
  }
  private relog() { const v = this.view, n = this.m.ev.length; this.flush(); if (!v) return; v.log.reset(); this.sync(); this.evAt = Array(n).fill(-1); for (let i = 0; i < 30; i++) this.tick(); this.play = 0.02; this.done = n; v.special = null; v.cut(); this.pending = [] }
  private keep() { this.snaps.push({ t: this.m.s.tick, s: this.m.snapshot() }); if (this.snaps.length > 12) this.snaps.shift() }
  private flush() { while (this.done < this.m.ev.length) this.emit(this.m.ev[this.done++]) }
  private dispatch(t: number) { while (this.done < this.m.ev.length && this.evAt[this.done] <= t + 0.02) { const e = this.m.ev[this.done++]; this.emit(e); this.react(e) } }
  private emit(e: MEvent) {
    const d = describe(e, i => this.names(i), t => this.booth.clubName[t as 0 | 1], this.m.s.tm[Math.max(0, e.team)].dir); if (d) { this.feed.push({ id: this.fid++, min: minute(e.t, this.m.s.half), t: d.t, team: e.team, big: d.big }); if (this.feed.length > 260) this.feed.shift() }
    if (e.k === 'sub') { const T = this.m.set.teams[e.team]; this.feed.push({ id: this.fid++, min: minute(e.t, this.m.s.half), t: `${this.names(e.p)} replaces ${T.players[e.p2]?.name ?? ''}`, team: e.team, big: 1 }); this.sync(); this.onSubs() } if (e.k === 'red') this.sync(); this.onEvent(e)
  }
  /** what the stadium, the camera and the voices do about an event you are watching */
  private react(e: MEvent) {
    const v = this.view, S = v?.stadium, home = this.booth.home, h: 0 | 1 = e.team === home ? 0 : 1; this.com.on(e); const pan = clamp(e.x / 60, -0.7, 0.7)
    switch (e.k) {
      case 'kick': sound.play(e.v > 15 ? 'kick' : 'tap', clamp(e.v / 30, 0.12, 0.95), 0.92 + Math.random() * 0.16, 'fx', pan); break
      case 'shot': if (h === 0) { S?.excite(0, 0.35); this.tens = Math.max(this.tens, 0.7) } break
      case 'save': case 'miss': case 'post': { if (e.k === 'post') sound.play('post', 0.9, 1, 'fx', pan); const t = e.k === 'save' ? 1 - e.team : e.team; if (e.v > 0.05 && sound.once('ooh', 2)) sound.play('ooh', t === home ? 0.85 : 0.4, 0.95 + Math.random() * 0.1, 'crowd'); if (e.v > 0.12 && this.mode !== 'key') this.queueReplay(e, 1); else if (e.v > 0.2) this.queueReplay(e, 1); if (e.v > 0.1 && v && !this.clips.length) this.pending.push({ at: this.play + 1.7, f: () => { if (!this.clips.length && this.m.s.phase === 'dead') { v.special = { kind: 'close', who: e.k === 'save' ? e.p2 : e.p, t: 0 }; v.cut(); this.closeT = 2.2 } } }); break }
      case 'goal': case 'goal?': { const big = h === 0; sound.play('net', 0.8, 1, 'fx', pan); sound.play('goal', big ? 1 : 0.42, big ? 1 : 1.04, 'crowd'); S?.excite(h, 1); if (!big) S?.excite(0, 0.02); if (big) S?.flare(1); S?.goals[e.x > 0 ? 1 : 0].strike(Math.max(0.3, this.view!.ballPos()[1]), e.z, 22); this.tens = big ? 1 : 0.35; if (e.k === 'goal') { const who = e.p; if (v) this.pending.push({ at: this.play + 2.4, f: () => { v.special = { kind: 'close', who, t: 0 }; v.cut(); this.closeT = 4.2 } }); this.queueReplay(e, 2) } S?.drawScreen(this.m.s.tm[0].score, this.m.s.tm[1].score, '', '', '', 'GOAL!'); break }
      case 'varyes': sound.play('goal', h === 0 ? 0.9 : 0.4, 1, 'crowd'); S?.excite(h, 1); break; case 'varno': sound.play('boo', h === 0 ? 0.9 : 0.3, 1, 'crowd'); break
      case 'foul': case 'offside': sound.play('whistle', 0.6); if (e.team !== home && sound.once('boo', 9)) sound.play('boo', 0.4, 1, 'crowd'); break
      case 'penalty': sound.play('whistle', 0.7); S?.excite(h, 0.8); this.tens = 0.85; break
      case 'red': sound.play(h === 0 ? 'boo' : 'ooh', 0.9, 1, 'crowd'); if (v) { v.special = { kind: 'close', who: e.p2 >= 0 ? e.p2 : e.p, t: 0 }; void 0; v.special = null } break
      case 'ht': case 'ft': sound.play('whistle3', 0.7); if (e.k === 'ft') { const d = this.m.s.tm[home].score - this.m.s.tm[1 - home].score; if (d > 0) { sound.play('goal', 0.7, 0.98, 'crowd'); S?.excite(0, 0.9) } else if (d < 0) S?.excite(1, 0.9) } break
      case 'restart': if (e.v === 0) sound.play('whistle', 0.5); break
      case 'tackle': if (Math.abs(e.x) > 30 && sound.once('ooh2', 6)) sound.play('ooh', 0.25, 1.05, 'crowd'); break
    }
  }
  private queueReplay(e: MEvent, n: number) {
    if (!this.view) return; const t = this.view.log.time, i = this.m.ev.lastIndexOf(e), at = this.evAt[i] > 0 ? this.evAt[i] : t, side = e.x > 0 ? 1 : -1, sh = [...this.m.ev.keys()].filter(k => k <= i && this.m.ev[k].k === 'shot').pop(), s0 = sh !== undefined && this.evAt[sh] > 0 ? this.evAt[sh] : at - 1
    const a: Clip = { from: Math.max(0.1, s0 - 3.6), to: at + 1.1, rate: 0.62, hold: n > 1 ? 5.6 : 2.6, cam: { kind: n > 1 ? 'behind' : 'low', side, t: 0 } }, b: Clip = { from: Math.max(0.1, s0 - 0.9), to: at + 0.9, rate: 0.34, hold: 0, cam: { kind: ['goalcam', 'low', 'reverse'][this.fid % 3], side, t: 0 } }
    this.clips = n > 1 ? [a, b] : [{ ...a, from: Math.max(0.1, s0 - 1.6), rate: 0.5, cam: { kind: ['low', 'goalcam', 'high'][this.fid % 3], side, t: 0 } }]
  }
  private hold = 0
  private startReplay() { const v = this.view!; if (this.clips[0].from < v.log.first + 0.1) { this.clips = []; return } this.state = 'replay'; this.hold = this.play; this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut(); this.closeT = 0 }
  private replay(dt: number) { const v = this.view!, c = this.clips[0]; if (!c) { this.endReplay(); return } this.play += dt * c.rate * Math.max(1, this.speed); if (this.play >= c.to) { this.clips.shift(); if (!this.clips.length) { this.endReplay(); return } this.play = this.clips[0].from; v.special = { ...this.clips[0].cam }; v.cut() } v.render(this.play, dt) }
  skipReplay() { if (this.state === 'replay') { this.clips = []; this.endReplay() } }
  private endReplay() { this.state = 'live'; this.play = this.hold; const v = this.view!; v.special = null; v.cut(); const M = this.m; if (M.s.phase === 'goal') { while (M.s.phase === 'goal') M.step(); while (M.s.dead && M.s.dead.min - M.s.dead.t > 2.4) M.step(); this.relog(); if (this.mode !== 'full') this.until = M.s.tick + 60 * 4 } }

  /** play the real match off screen until something is worth showing */
  private seek(ms: number, dt: number) {
    const M = this.m, t0 = performance.now(); let n0 = M.ev.length, steps = 0; const lim = ms ? 1e9 : Math.round(dt * 60 * 34 * this.speed)
    while (steps++ < lim && (ms ? (steps & 63) !== 0 || performance.now() - t0 < ms : (steps & 63) !== 0 || performance.now() - t0 < 22)) {
      M.step(); if (M.s.tick % 120 === 0) this.keep()
      if (M.s.phase === 'break') { this.flush(); this.halt(); return } if (M.s.phase === 'end') { this.flush(); this.finish(); return }
      if (M.ev.length > n0) { for (; n0 < M.ev.length; n0++) { const e = M.ev[n0]; if (this.mode !== 'text' && this.mode !== 'instant' && this.worth(e)) { this.cue(e); return } } }
      if (this.mode === 'extended' && M.s.phase === 'play' && M.time() - this.lastShow > 330 && M.s.owner >= 0) { this.flush(); this.goLive(13); return }
      if (M.s.so && this.mode !== 'instant' && this.mode !== 'text') { this.flush(); this.goLive(1e9); return }
    }
    // events older than any possible rewind can go to the feed
    if (this.mode === 'text' || this.mode === 'instant') { while (this.done < M.ev.length) { const e = M.ev[this.done++]; this.emit(e); if (this.mode === 'text' && ['goal', 'red', 'penalty', 'ht', 'ft', 'save', 'post'].includes(e.k)) { this.com.on(e); if (e.k === 'goal') sound.play('goal', e.team === this.booth.home ? 0.9 : 0.35, 1, 'crowd') } } }
    else { const safe = M.time() - 22; while (this.done < M.ev.length && M.ev[this.done].t < safe) this.emit(M.ev[this.done++]) }
    this.idleT += dt; if (this.idleT > 0.5) { this.idleT = 0; this.mood() }
  }
  private worth(e: MEvent): boolean { const k = e.k, key = k === 'penalty' || k === 'red' || k === 'goal?' || (k === 'shot' && (e.v > 0.13 || !!this.m.s.shot?.onT && e.v > 0.05)) || k === 'goal'; if (key) return true; if (this.mode !== 'extended') return false; return k === 'shot' || (k === 'corner' && this.m.time() - this.lastShow > 70) || (k === 'through' && Math.abs(e.x) > 24 && this.m.time() - this.lastShow > 60) }
  /** rewind to where the move began and hand over to live play */
  private cue(e: MEvent) {
    const M = this.m, now = M.s.tick, lead = e.k === 'corner' ? 1 : clamp(M.s.build + 2, 5.5, this.mode === 'key' ? 10 : 13) * 60, tgt = now - lead; let b = this.snaps.filter(s => s.t <= tgt).pop() ?? this.snaps[0]; if (!b) { this.goLive(8); return }
    if (e.k === 'corner') b = this.snaps[this.snaps.length - 1]; const from = b.t; if (e.k !== 'corner') { M.restore(b.s); this.done = Math.min(this.done, M.ev.length) } while (this.done < M.ev.length) this.emit(M.ev[this.done++])
    this.goLive((now - from) / 60 + (e.k === 'corner' ? 9 : 4.5)); this.snaps = [b]
  }
  private mood() { const s = this.m.s, home = this.booth.home, T = s.tm[home], near = s.phase === 'play' && s.lastTeam === home ? clamp((s.ball.x * T.dir - 5) / 45, 0, 1) : 0, late = this.m.time() > 4900 && Math.abs(s.tm[0].score - s.tm[1].score) <= 1 ? 0.22 : 0; this.tens += (0.06 + near * 0.5 + late + clamp(T.mom, 0, 1) * 0.2 - this.tens) * 0.22; sound.tension(this.state === 'seek' ? 0.12 : this.tens); this.view?.stadium.excite(0, 0.05 + near * 0.22 + late * 0.5); const v = this.view; if (v && this.shown++ % 2 === 0) v.stadium.drawScreen(s.tm[0].score, s.tm[1].score, this.clock(), this.hud0[0], this.hud0[1]) }
  hud0: [string, string] = ['HOM', 'AWY']
  private halt() { this.flush(); this.state = 'break'; this.clips = []; this.onBreak() }
  /** back out for the next period */
  resume() { if (this.state !== 'break') return; this.m.resume(); this.snaps = []; if (this.mode === 'text' || this.mode === 'instant') this.state = 'seek'; else { for (let i = 0; i < 60 * 3; i++) this.m.step(); this.goLive(this.mode === 'full' || this.m.s.so ? 1e9 : 10) } this.flush() }
  private finish() { this.flush(); if (this.state === 'end') return; this.state = 'end'; this.onEnd() }
  /** a change from the dugout: takes effect on the next simulated step, a sixtieth of a second away */
  tactics(team: 0 | 1, t: Partial<Tactics>) { this.m.setTactics(team, t); if (this.state === 'seek') this.snaps = []; }
  sub(team: 0 | 1, out: number, inn: number) { const e = this.m.requestSub(team, out, inn); if (!e && this.state === 'seek') this.snaps = []; return e }
  clock() { const s = this.m.s, t = this.state === 'live' && this.view ? Math.max(0, this.m.time() - (this.view.log.time - this.play)) : this.m.time(); if (s.so) return 'PENS'; const cap = [0, 45, 90, 105, 120][s.half] ?? 120, mm = Math.floor(t / 60); return mm >= cap && s.added ? `${cap}+${mm - cap + 1}` : `${String(mm).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}` }
  hud(): Hud { const s = this.m.s, v = this.view, o = v && this.state === 'live' && !v.special ? v.ballPos()[7] : -1, tg = o >= 0 && v ? v.tag(o) : null, g = this.feed; void g; let sc: [number, number] = [s.tm[0].score, s.tm[1].score]; if (this.state === 'live') for (let i = this.done; i < this.m.ev.length; i++) if (this.m.ev[i].k === 'goal') sc = sc.map((x, k) => (k === this.m.ev[i].team ? x - 1 : x)) as [number, number]; return { clock: this.clock(), score: sc, phase: s.phase, replay: this.state === 'replay', seeking: this.state === 'seek', paused: this.paused, mom: s.tm[0].mom - s.tm[1].mom, xg: [s.tm[0].st.xg, s.tm[1].st.xg], tag: tg ? { i: o, x: tg[0], y: tg[1] } : null, prog: clamp(this.m.time() / 5400, 0, 1) } }
}
export const minute = (t: number, half: number) => { const m = Math.floor(t / 60) + 1; return half === 1 && m > 45 ? `45+${m - 45}` : half === 2 && m > 90 ? `90+${m - 90}` : String(m) }
