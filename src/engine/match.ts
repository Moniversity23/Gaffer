import { angDiff, clamp, hyp, lerp, segDist, sig, smooth } from '../core/math'
import { chance, gauss, makeRng, range, rnd } from '../core/rng'
import { aimAt, G, GOAL_H, GOAL_HALF, groundSpeed, HALF_L, HALF_W, isGoal, loftAt, makeBall, NET_DEPTH, PHYS_DT, R, speed3, stepBall, stepFree } from './ball'
import { T as K } from './tune'
import { coachThink } from './coach'
import { familiarity, farOut, farUp, layout, lineTarget, pressHeight, settle, shape, type Slot } from './tactics'
import { ATTRS, type ActKind, type Attrs, type Dead, type MatchSetup, type MatchState, type MEvent, type PState, type PStats, type Tactics, type TeamState, type TStats } from './types'

export const DT = 1 / 60
/** seconds between the start of an action and boot-on-ball; the renderer lines its clips up with these */
export const WIND: Partial<Record<ActKind, number>> = { pass: 0.14, long: 0.24, shot: 0.26, header: 0.16, throw: 0.5, gkthrow: 0.4 }
/** how far to the side a dive carries his hips, by the distance to the ball; and how far he is back on his feet, 0 to 1 */
export const diveOff = (d: number) => lerp(0.35, 1.45, clamp(d / 2.6, 0.2, 1))
export const diveUp = (t: number, ad: number) => smooth(ad - 0.62, ad - 0.06, t)
const ADUR: Partial<Record<ActKind, number>> = { pass: 0.5, long: 0.8, shot: 0.9, header: 0.75, throw: 1.1, gkthrow: 0.9, touch: 0.3, tackle: 0.55, slide: 1.15, fall: 1.9, dive: 1.3, catch: 0.8, celebrate: 9, despair: 6, jump: 0.7, injured: 9, block: 0.5, hold: 9 }
const HALF = 45 * 60
const N = 22
const PN = 108
const PSTEP = 1 / 30
const rpS: PStats = { pas: 0, pasC: 0, sho: 0, sot: 0, g: 0, as: 0, tac: 0, int: 0, dri: 0, foul: 0, sav: 0, key: 0, dist: 0, los: 0, xg: 0, head: 0, blk: 0, conc: 0, on: 0, off: -1 }
const tsS: TStats = { sho: 0, sot: 0, xg: 0, cor: 0, foul: 0, yel: 0, red: 0, off: 0, pas: 0, pasC: 0, tac: 0, big: 0, sav: 0, third: 0 }

/** Value of having the ball at a point, in attack coordinates — roughly the chance it leads to a goal. */
export function value(x: number, z: number): number {
  const d = hyp(HALF_L - x, z * 0.92)
  return 0.006 + K.vSlope * smooth(-46, 34, x) + K.vAmp * Math.exp(-d / 10) + 0.018 * Math.exp(-((d - 20) * (d - 20)) / 160)
}
/** Chance of a shot from a point going in, before pressure and blockers. */
export function xgAt(x: number, z: number): number {
  const dx = Math.max(0.3, HALF_L - x), d = hyp(dx, z)
  const ang = Math.abs(Math.atan2(z + GOAL_HALF, dx) - Math.atan2(z - GOAL_HALF, dx))
  return sig(-1.25 - 0.112 * d + 2.5 * ang)
}
/** Time to cover distance d starting at speed v0, limited by top speed and acceleration. */
export function tReach(d: number, v0: number, vm: number, a: number): number {
  if (d <= 0) return 0
  if (v0 > vm) v0 = vm
  const ta = (vm - v0) / a, da = v0 * ta + 0.5 * a * ta * ta
  return d < da ? (-v0 + Math.sqrt(v0 * v0 + 2 * a * d)) / a : ta + (d - da) / vm
}
const num = (v: unknown): v is number => typeof v === 'number' && v - v === 0
const cloneAny = (o: any): any => {
  if (o === null || typeof o !== 'object') return o
  if (ArrayBuffer.isView(o)) return (o as Float64Array).slice()
  if (Array.isArray(o)) { const r = new Array(o.length); for (let i = 0; i < o.length; i++) r[i] = cloneAny(o[i]); return r }
  const r: any = {}; for (const k in o) r[k] = cloneAny(o[k]); return r
}

/** how much grass a plan leaves behind its own defence: a high line, a hunt for the ball, or everybody going forward. 0 for a side that takes care. Early balls forward make the most of it */
const behind = (t: Tactics, by: Tactics) => (Math.max(0, t.line - 1) + 0.65 * Math.max(0, t.mentality) + (t.press === 2 ? 0.45 : 0)) * (by.passing === 2 ? 1.6 : by.passing === 0 ? 0.8 : 1) * (by.counter ? 1.4 : 1)

export class Match {
  s: MatchState
  ev: MEvent[] = []
  /** effective attributes 0..1 for the 22 on the pitch */
  A: Attrs[] = []
  vmax = new Float64Array(N); acc = new Float64Array(N)
  private px = new Float64Array(PN); private py = new Float64Array(PN); private pz = new Float64Array(PN)
  private predOk = false
  private pt0 = 0
  private it = new Float64Array(N); private ix = new Float64Array(N); private iz = new Float64Array(N)
  private o2: [number, number] = [0, 0]
  /** nobody is watching: the assistant may take off tired legs for a team that is run by a person */
  mind = false
  /** how often this match had to be put back on its feet. In a healthy game it stays at 0 */
  faults = 0
  constructor(public set: MatchSetup, state?: MatchState) {
    // a man who comes in with a broken number plays with an ordinary one, so that it can never spread to the ball and the others
    for (const T of set.teams) for (const p of T.players) { if (!num(p.cond)) p.cond = 0.92; if (!num(p.sharp)) p.sharp = 0.65; if (!num(p.morale)) p.morale = 0.65; for (const k of ATTRS) if (!num(p.a[k])) p.a[k] = 50 }
    this.s = state ? cloneAny(state) : this.init(); this.recall()
    // for one evening of December 2026 men jogged off by themselves. A match kept from then goes on with nobody left standing on the line
    for (const p of this.s.p) if (p.bye) { p.bye = 0; if (!p.on) { p.x = 0; p.z = -45; p.vx = p.vz = 0 } }
    this.bindAll()
  }
  /** a complete copy, including the ball forecast the players are currently acting on, so the future after a rewind is identical */
  snapshot(): MatchState { this.s.evn = this.ev.length; const c = cloneAny(this.s); c.fc = cloneAny({ ok: this.predOk, t0: this.pt0, x: this.px, y: this.py, z: this.pz, it: this.it, ix: this.ix, iz: this.iz }); return c }
  restore(st: MatchState) { this.s = cloneAny(st); this.ev.length = Math.min(this.ev.length, st.evn); this.predOk = false; this.recall(); this.bindAll() }
  private recall() { const f = this.s.fc; if (!f) return; this.predOk = f.ok; this.pt0 = f.t0; this.px.set(f.x); this.py.set(f.y); this.pz.set(f.z); this.it.set(f.it); this.ix.set(f.ix); this.iz.set(f.iz); delete this.s.fc }

  private init(): MatchState {
    const mkT = (t: 0 | 1): TeamState => ({ tac: { ...this.set.teams[t].tactics }, score: 0, poss: 0, dir: t === 0 ? 1 : -1, att: 0.5, line: -20, offLine: 20, subs: 0, subWin: 0, used: [], mom: 0, coachT: 240 + t * 30, st: { ...tsS } })
    const p: PState[] = []
    for (let t = 0; t < 2; t++) for (let k = 0; k < 11; k++) {
      const d = t === 0 ? 1 : -1, sl = layout(this.set.teams[t].tactics)[k]
      p.push({ i: p.length, team: t as 0 | 1, ref: k, slot: k, x: (-30 + sl.x * 24) * d, z: sl.z * 26 * d, vx: 0, vz: 0, yaw: d > 0 ? 0 : Math.PI, tx: 0, tz: 0, ts: 2, look: 1, en: clamp(this.set.teams[t].players[k].cond, 0.3, 1), burst: 1, act: '', at: 0, ad: 0, ax: 0, ay: 0, az: 0, react: 0, think: 0, run: 0, rx: 0, rz: 0, mark: -1, offs: 0, yel: 0, on: 1, inj: 0, cool: 0, st: { ...rpS } })
    }
    const s: MatchState = {
      tick: 0, clock: 0, half: 1, phase: 'pre', pt: 0, added: 0, stop: 0, rng: makeRng(this.set.seed), ball: makeBall(), owner: -1, last: -1, lastTeam: 0, prevPass: -1, passTo: -1, passT: 0, assist: -1, shot: null, loose: 0, dead: null, kickTeam: 0, p, tm: [mkT(0), mkT(1)],
      ref: { x: -5, z: 9, vx: 0, vz: 0, yaw: -1 }, pend: null, so: null, chase: [-1, -1], plan: null, subQ: [], build: 0, gkHold: 0, evn: 0, out: [],
    }
    s.tm[0].used = Array.from({ length: 11 }, (_, i) => i); s.tm[1].used = [...s.tm[0].used]
    s.kickTeam = chance(s.rng, 0.5) ? 0 : 1
    return s
  }
  slotOf(p: PState): Slot { return layout(this.s.tm[p.team].tac)[p.slot] }
  info(p: PState) { return this.set.teams[p.team].players[p.ref] }
  bindAll() { for (const p of this.s.p) this.bind(p) }
  bind(p: PState) {
    const m = this.info(p), fam = familiarity(m.pos, this.slotOf(p).pos)
    const f = (0.5 + 0.5 * fam) * (0.965 + 0.035 * m.sharp) * (0.98 + 0.04 * (m.morale - 0.5)) * (this.set.teams[p.team].home && !this.set.neutral ? 1.012 : 1)
    const a = {} as Attrs
    for (const k of ATTRS) {
      const phys = k === 'pac' || k === 'acc' || k === 'str' || k === 'jum' || k === 'sta' || k === 'agi' || k === 'bal' || k === 'nat'
      a[k] = clamp((m.a[k] * (phys ? 1 : f) - 22) / 74, 0.02, 1)
    }
    this.A[p.i] = a
    this.vmax[p.i] = 7.55 + 2.15 * a.pac; this.acc[p.i] = 5.2 + 3.2 * a.acc
  }

  emit(k: string, team = -1, p = -1, p2 = -1, v = 0, x = this.s.ball.x, z = this.s.ball.z) { this.ev.push({ t: this.time(), k, team, p, p2, x, z, v, h: this.s.half }) }
  /** match time in seconds, counting halves the way a scoreboard does */
  time() { const s = this.s; return s.clock + [0, 0, HALF, HALF * 2, HALF * 2 + 900, HALF * 2 + 1800][s.half] }
  halfLen() { return this.s.half > 2 ? 900 : HALF }
  top(i: number) { const p = this.s.p[i]; return this.vmax[i] * (0.8 + 0.2 * smooth(0.25, 0.8, p.en)) * (0.88 + 0.12 * p.burst) * (p.inj ? 0.6 : 1) }

  // ───────────────────────────── main step ─────────────────────────────
  /** one sixtieth of a second. Whatever goes wrong inside it, the match goes on */
  step() {
    try { this.once() } catch (e) { if (!this.faults) console.error(e); this.faults++; this.rescue() }
  }
  /** puts anything that is no longer a number back where it belongs. It uses no chance, so a healthy match is not touched by it */
  steady(): boolean {
    const s = this.s, b = s.ball; let hit = false
    const whole = (o: any) => { for (const k in o) if (typeof o[k] === 'number' && !num(o[k])) { o[k] = 0; hit = true } }
    for (const p of s.p) {
      whole(p.st); const x = p.x + p.z + p.vx + p.vz + p.yaw + p.tx + p.tz + p.ts + p.en + p.burst + p.at + p.react + p.think + p.run + p.cool + p.ax + p.ay + p.az + p.rx + p.rz + p.offs; if (x - x === 0) continue
      const T = s.tm[p.team], sl = this.slotOf(p), hx = (-30 + sl.x * 24) * T.dir, hz = sl.z * 26 * T.dir, o = p as any; hit = true
      const D: Partial<PState> = { x: hx, z: hz, vx: 0, vz: 0, yaw: T.dir > 0 ? 0 : Math.PI, tx: num(p.x) ? p.x : hx, tz: num(p.z) ? p.z : hz, ts: 2, en: 0.7, burst: 1, at: 0, react: 0, think: 0, run: 0, cool: 0, ax: 0, ay: 0, az: 0, rx: 0, rz: 0, offs: 0 }
      for (const k in D) if (!num(o[k])) o[k] = (D as any)[k]
    }
    for (const k in b) if (typeof (b as any)[k] === 'number' && !num((b as any)[k])) { (b as any)[k] = k === 'y' ? R : 0; hit = true }
    whole(s.ref); if (s.dead) whole(s.dead); if (s.plan) whole(s.plan); if (s.hit) whole(s.hit); for (const T of s.tm) { whole(T); whole(T.st) } if (!num(s.clock)) { s.clock = 0; hit = true } if (hit) this.predOk = false; return hit
  }
  /** something broke in the middle of a moment: everybody back on his feet, and the ball to the nearest man */
  private rescue() {
    const s = this.s; this.steady(); this.bindAll(); s.plan = null; s.pend = null; s.shot = null; this.predOk = false
    if (s.phase === 'end' || s.phase === 'break') return
    if (this.faults > 240) { s.phase = 'end'; s.pt = 0; s.dead = null; this.emit('ft'); return } // it will not go on: the score stands
    if (s.so || s.phase === 'pre') return
    const t = s.dead?.team ?? s.lastTeam, dir = s.tm[t].dir, b = s.ball; b.x = clamp(b.x, -HALF_L + 1, HALF_L - 1); b.z = clamp(b.z, -HALF_W + 1, HALF_W - 1); b.vx = b.vy = b.vz = 0; b.y = R
    let m: PState | null = null, d = 1e9; for (const p of s.p) if (p.on && !p.inj && p.team === t && p.slot) { const q = hyp(p.x - b.x, p.z - b.z); if (q < d) { d = q; m = p } }
    s.dead = null; s.phase = 'play'; s.pt = 0; if (m) { m.x = b.x - dir * 0.4; m.z = b.z; m.vx = m.vz = 0; m.act = ''; s.owner = m.i; s.last = m.i; s.lastTeam = t }
  }
  private once() {
    const s = this.s
    if (s.phase === 'end' || s.phase === 'break') { s.pt += DT; if (this.over) this.afterStep(); return }
    s.tick++; s.pt += DT
    if (s.phase === 'pre') { if (s.pt > 1) this.setDead('kickoff', s.kickTeam, 0, 0); return }
    s.clock += DT
    this.timers()
    if (s.phase === 'play') { if (s.so) this.soPlay(); else this.play() }
    else if (s.phase === 'dead') this.deadStep()
    else if (s.phase === 'goal' || s.phase === 'var') this.goalStep()
    this.moveAll()
    this.refMove()
    if (s.tick % 60 === 0) { if (this.steady()) this.faults++; this.second() }
  }

  private timers() {
    for (const p of this.s.p) if (p.on) {
      if (p.act) { p.at += DT; if (p.at >= p.ad) { p.act = ''; p.at = 0 } }
      if (p.cool > 0) p.cool -= DT
      if (p.react > 0) p.react -= DT
      if (p.think > 0) p.think -= DT
      if (p.run > 0) p.run -= DT
    }
  }

  private second() {
    const s = this.s
    if (s.phase === 'play') { const o = s.owner >= 0 ? s.p[s.owner].team : s.lastTeam; s.tm[o].poss++ }
    for (const t of [0, 1] as const) {
      const T = s.tm[t]; T.mom *= 0.988
      T.coachT -= 1
      if (T.coachT <= 0 && s.half < 5) { T.coachT = 55 + rnd(s.rng) * 25; coachThink(this, t) }
    }
    if (s.half < 5) {
      const len = this.halfLen()
      if (!s.added && s.clock > len - 30) { s.added = Math.round(clamp(s.stop / 60 + range(s.rng, 0.2, 1.4) + (s.half === 2 ? 1.6 : 0.3), 1, 9)) * 60; this.emit('added', -1, -1, -1, s.added / 60) }
      if (s.added && s.clock >= len + s.added && (s.phase === 'play' || s.phase === 'dead') && !(s.phase === 'dead' && (s.dead!.kind === 'penalty')) && !s.shot) {
        const danger = s.owner >= 0 && s.ball.x * s.tm[s.p[s.owner].team].dir > 26 && s.phase === 'play'
        const deadDanger = s.phase === 'dead' && (s.dead!.kind === 'corner' || (s.dead!.kind === 'freekick' && Math.abs(s.dead!.x) > 24))
        // a cross or a corner still in the air is played out before the whistle
        const air = s.owner < 0 && s.phase === 'play' && Math.abs(s.ball.x) > 26
        const over = s.clock - len - s.added
        if ((!danger && !deadDanger && !air) || over > (s.phase === 'dead' ? 25 + s.dead!.t : 50)) this.endHalf()
      }
    }
  }
  private endHalf() {
    const s = this.s
    s.plan = null; s.shot = null; s.owner = -1; s.dead = null; s.passTo = -1
    for (const p of s.p) { p.act = ''; p.at = 0; p.offs = 0; p.run = 0 }
    const level = s.tm[0].score === s.tm[1].score
    if (s.half === 1 || s.half === 3 || (this.set.extraTime && level && (s.half === 2 || s.half === 4))) { s.phase = 'break'; s.pt = 0; this.emit(s.half === 1 ? 'ht' : 'etbreak') }
    else this.finish()
  }
  finish() { this.s.phase = 'end'; this.s.pt = 0; this.emit('ft') }
  /** leave a break: called by whoever is presenting the match */
  resume() {
    const s = this.s; if (s.phase !== 'break') return
    if (!s.jump) this.applySubs()
    s.half++
    s.clock = s.jump ?? 0; if (s.jump) this.applySubs() // a rescue starts later than the 46th minute, and so do its changes
    s.added = 0; s.stop = 0; delete s.jump
    for (const p of s.p) { p.en = Math.min(1, p.en + (s.half === 2 ? 0.035 : 0.015)); p.burst = 1 }
    if (s.half === 5) { s.so = { turn: chance(s.rng, 0.5) ? 0 : 1, g: [0, 0], n: [0, 0], t: 0, res: 0 }; s.tm[0].dir = 1; s.tm[1].dir = -1; this.emit('half', -1, -1, -1, 5); this.nextKick(); return }
    s.tm[0].dir = (s.tm[0].dir * -1) as 1 | -1; s.tm[1].dir = (s.tm[1].dir * -1) as 1 | -1
    for (const p of s.p) { p.x = -p.x; p.z = -p.z }
    if (s.half === 2) s.kickTeam = (1 - s.kickTeam) as 0 | 1
    this.setDead('kickoff', s.kickTeam, 0, 0)
    this.emit('half', -1, -1, -1, s.half)
  }

  // ───────────────────────────── open play ─────────────────────────────
  private play() {
    const s = this.s, b = s.ball
    const own = s.owner
    s.build = own >= 0 ? s.build + DT : s.build
    if (own >= 0) this.ownerStep(own)
    else { s.loose += DT; if (s.plan) this.runPlan() }
    if (s.phase !== 'play') return
    if (s.tick % 6 === 0) { this.think(0); this.think(1) }
    this.keeper(0); this.keeper(1)
    if (s.owner < 0 || speed3(b) > 0.2 || b.y > R) {
      for (let k = 0; k < 2 && s.phase === 'play'; k++) {
        const pvx = b.vx, pvz = b.vz
        const c = stepBall(b, PHYS_DT, this.set.wet)
        if (c === 'post' || c === 'bar') { this.predOk = false; if (s.shot) { this.emit('post', s.p[s.shot.p].team, s.shot.p, -1, s.shot.xg); s.shot.resolved = 1 } s.loose = 0; this.surprise(0.15) }
        else if (c === 'net') this.predOk = false
        else if (c === 'bounce' && Math.abs(pvx - b.vx) + Math.abs(pvz - b.vz) > 1.5) this.predOk = false
        this.touches()
        if (s.phase !== 'play') return
        if (this.outOfPlay()) return
      }
    }
    if (s.shot) { s.shot.t += DT; if (s.shot.t > 2.6 || (s.shot.resolved && s.shot.t > 1.2)) { if (!s.shot.resolved) this.emit('miss', s.p[s.shot.p].team, s.shot.p, -1, s.shot.xg); s.shot = null } }
  }
  /** everyone needs a moment to read an unexpected change of direction */
  private surprise(t: number) { for (const p of this.s.p) p.react = Math.max(p.react, t * (1.35 - 0.8 * this.A[p.i].ant)) }

  predict() {
    if (this.predOk) return
    this.predOk = true; this.pt0 = this.s.tick
    const b = { ...this.s.ball }
    for (let i = 0; i < PN; i++) { this.px[i] = b.x; this.py[i] = b.y; this.pz[i] = b.z; stepFree(b, PSTEP / 2, this.set.wet); stepFree(b, PSTEP / 2, this.set.wet) }
  }
  /** earliest moment player i can play the ball; fills it/ix/iz */
  private intercept(i: number, maxH: number): void {
    const p = this.s.p[i], vm = this.top(i), a = this.acc[i], gk = p.slot === 0
    this.it[i] = 99; this.ix[i] = this.px[PN - 1]; this.iz[i] = this.pz[PN - 1]
    const el = (this.s.tick - this.pt0) * DT
    if (el > 2.2) { this.predOk = false; this.predict(); return this.intercept(i, maxH) }
    for (let k = Math.floor(el / PSTEP); k < PN; k += 2) {
      const t = k * PSTEP - el, x = this.px[k], z = this.pz[k]
      if (this.py[k] > maxH) continue
      if (Math.abs(x) > HALF_L + 0.5 || Math.abs(z) > HALF_W + 0.5) { this.ix[i] = clamp(x, -HALF_L, HALF_L); this.iz[i] = clamp(z, -HALF_W, HALF_W); break } // it runs out here: he goes to that spot, no further
      const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz)
      const v0 = d > 0.1 ? (p.vx * dx + p.vz * dz) / d : 0
      const need = Math.max(0, p.react) + tReach(d - (gk ? 1 : 0.6), v0, vm, a)
      if (need <= t + 0.02) { this.it[i] = t; this.ix[i] = x; this.iz[i] = z; return }
    }
    const d = hyp(this.ix[i] - p.x, this.iz[i] - p.z)
    this.it[i] = Math.max((PN - 1) * PSTEP, tReach(d, 0, vm, a))
  }
  nearestOpp(team: number, x: number, z: number): number { let m = 99; for (let i = team ? 0 : 11, e = i + 11; i < e; i++) { const o = this.s.p[i]; if (!o.on) continue; const d = hyp(o.x - x, o.z - z); if (d < m) m = d } return m }
  pressure(i: number): number {
    const p = this.s.p[i]; let v = 0
    for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) { const o = this.s.p[k]; if (!o.on || o.act === 'fall' || o.act === 'slide') continue; const d = hyp(o.x - p.x, o.z - p.z); if (d < 5) v += smooth(3.7, 0.75, d) }
    return Math.min(1.6, v)
  }

  // ── the player on the ball ──
  private ownerStep(i: number) {
    const s = this.s, p = s.p[i], b = s.ball, a = this.A[i]
    if (!p.on || p.act === 'fall') { s.owner = -1; return }
    const dx = b.x - p.x, dz = b.z - p.z, d = hyp(dx, dz)
    if (s.gkHold > 0 && p.slot === 0) { this.keeperHold(p); return }
    if (d > 2.7 || b.y > 1.3) { s.owner = -1; s.loose = 0; this.predOk = false; if (s.plan) s.plan = null; return }
    if (s.plan) { this.runPlan(); return }
    if (p.think <= 0 && d < 1.5) this.decide(i, false)
    if (s.plan || s.owner !== i) return
    if (d > 1.05) { const l = 0.25; p.tx = b.x + b.vx * l; p.tz = b.z + b.vz * l; if (hyp(p.vx, p.vz) < hyp(b.vx, b.vz) + 1.5) p.ts = Math.max(p.ts, hyp(b.vx, b.vz) + 2.5); p.look = d < 2 ? 1 : 0 }
    // dribbling: discrete touches that push the real ball ahead of the runner
    if ((p.cool <= 0 && d < 1.0) || (p.cool < 0.2 && d < 1.45 && this.going(0.32))) {
      const sp = hyp(p.vx, p.vz)
      let ux = p.tx - p.x, uz = p.tz - p.z; const l = hyp(ux, uz)
      if (l > 0.4) { ux /= l; uz /= l } else { ux = Math.cos(p.yaw); uz = Math.sin(p.yaw) }
      const open = this.nearestOpp(p.team, p.x + ux * 3, p.z + uz * 3)
      const push = sp < 1.5 ? 0.15 : lerp(0.35, 1.9, clamp(sp / 9, 0, 1)) * lerp(0.75, 1.25, smooth(3, 9, open)) * (1.25 - 0.4 * a.dri)
      let want = Math.min(sp + 0.6, p.ts + 0.4)
      if (Math.abs(b.z) > HALF_W - 11 && uz * b.z > 0) want = Math.min(want, Math.max(0, p.vx * ux + p.vz * uz) + 1.8) // towards the line he only plays it as far as he can follow
      const fx = p.x + ux * 0.5, fz = p.z + uz * 0.5
      const er = (0.05 + 0.13 * (1 - a.ctl)) * (1 + sp * 0.12) * (1 + 0.5 * this.pressure(i))
      b.vx = ux * (want + push) + (fx - b.x) * 2.4 + gauss(s.rng) * er * 2
      b.vz = uz * (want + push) + (fz - b.z) * 2.4 + gauss(s.rng) * er * 2
      this.keepIn(p)
      b.vy = 0; b.wx = b.vz / R; b.wz = -b.vx / R; b.wy = 0
      p.cool = sp < 1.5 ? 0.3 : lerp(0.34, 0.5, clamp(sp / 9, 0, 1))
      if (!p.act) { p.act = 'touch'; p.at = 0; p.ad = 0.28 }
      s.last = i; s.lastTeam = p.team; this.predOk = false
    }
  }
  /** where a man in trouble sends it: up the pitch, and from the side of it often on purpose into touch, so that everybody can get back */
  private away(p: PState) { const r = this.s.rng; return Math.abs(p.z) > 11 && chance(r, 0.75) ? Math.sign(p.z) * (HALF_W + range(r, 1, 6)) : clamp(p.z * 1.5 + gauss(r) * 10, -32, 32) }
  /** will the ball be over a touchline within so many seconds? */
  private going(t: number) { const b = this.s.ball, z = Math.abs(b.z); return z > HALF_W - 2.6 && z + b.vz * Math.sign(b.z) * t > HALF_W }
  /** he sees the touchline: a touch that would run out is played along it instead, and he bends his run with it */
  private keepIn(p: PState) {
    // nor does he ever run it over his own goal line
    { const b = this.s.ball, D = this.s.tm[p.team].dir, home = Math.abs(b.z) < 11 ? 4 : 0.9, max = clamp((HALF_L - home + b.x * D) * 0.95, -1.8, 9)
      if (-b.vx * D > max) { const v = hyp(b.vx, b.vz), k = Math.sign(Math.abs(b.z) > 1 && home > 1 ? b.z : b.vz || 1); b.vx = -max * D; b.vz = k * Math.max(Math.abs(b.vz), Math.sqrt(Math.max(0, v * v - max * max)) * 0.85); if (-p.tx * D > HALF_L - home) p.tx = -(HALF_L - home) * D } }
    const b = this.s.ball, o = Math.sign(b.z), out = b.vz * o, max = clamp((HALF_W - 0.9 - Math.abs(b.z)) * 0.95, -1.8, 9)
    if (out <= max) return
    const v = hyp(b.vx, b.vz), k = Math.sign(Math.abs(b.vx) > 0.4 ? b.vx : p.tx - p.x || this.s.tm[p.team].dir)
    b.vz = max * o; b.vx = k * Math.max(Math.abs(b.vx), Math.sqrt(Math.max(0, v * v - max * max)) * 0.85)
    if (Math.abs(p.tz) > HALF_W - 1.2) p.tz = (HALF_W - 1.2) * o
  }
  private inHands(p: PState) { // gathered in over a few hundredths of a second, never thrown from one place to another
    const b = this.s.ball, dv = p.act === 'dive' ? 1 - diveUp(p.at, p.ad) : 0, k = 0.24, r = p.ax * (diveOff(p.az) * smooth(0, 0.42, p.at) + 1.05) * dv
    b.x += (p.x + Math.cos(p.yaw) * 0.34 - b.x) * k; b.z += (p.z + r + Math.sin(p.yaw) * 0.32 - b.z) * k; b.y += (lerp(1.12, 0.26, dv) - b.y) * k; b.vx = b.vy = b.vz = 0; b.wx = b.wy = b.wz = 0 }
  private keeperHold(p: PState) {
    const s = this.s
    s.gkHold -= DT; this.inHands(p)
    if (s.plan) { this.runPlan(); return }
    p.tx = -s.tm[p.team].dir * 40; p.tz = p.z * 0.6; p.ts = 1.6; p.look = 0
    if (s.gkHold <= 0.6 && !p.act) { s.gkHold = 0.6; this.keeperDistribute(p) }
  }

  /** choose what to do with the ball */
  decide(i: number, first: boolean) {
    const s = this.s, p = s.p[i], T = s.tm[p.team], t = T.tac, D = T.dir, a = this.A[i], b = s.ball
    const X = p.x * D, Z = p.z * D, pr = this.pressure(i)
    p.think = lerp(0.55, 0.32, a.dec) * (t.tempo === 2 ? 0.8 : t.tempo === 0 ? 1.18 : 1)
    if (p.slot === 0 && X < -36) { this.keeperFeet(p, pr); return }
    const nz = () => gauss(s.rng) * (0.0014 + 0.006 * (1 - a.dec) + 0.006 * pr * (1 - a.com))
    const risk = 1.0 - 0.07 * t.mentality
    const lossAt = (x: number, z: number) => (value(-x, -z) * K.lossK + K.lossC) * risk
    const chasing = T.score < s.tm[1 - p.team].score && s.half >= 2 && s.clock > HALF * 0.75 ? 1 : 0
    const grass = behind(s.tm[1 - p.team].tac, t)
    let best = -9, kind = '', bi = -1, bx = 0, bz = 0, bl = 0
    // 1. shoot
    const dGoal = hyp(HALF_L - X, Z)
    if (dGoal < 36 && X < HALF_L - 0.4) {
      let xg = xgAt(X, Z), blk = 0
      for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) {
        const o = s.p[k]; if (!o.on || o.slot === 0) continue
        const q = segDist(o.x, o.z, p.x, p.z, HALF_L * D, Z * D * 0.25)
        if (q.t > 0.02 && q.t < 0.98 && q.d < 0.9 + q.t) blk++
      }
      xg *= Math.pow(0.66, blk) * (1 - 0.22 * Math.min(1, pr)) * (first ? 0.85 : 1)
      const skill = dGoal > 20 ? 0.45 + 0.85 * a.lon : 0.75 + 0.45 * a.fin
      const want = xg * skill * (K.shotK + 0.03 * t.mentality) + (dGoal < 28 && blk < 3 ? K.shotB + K.lonB * a.lon * smooth(29, 22, dGoal) - 0.012 * pr + Math.min(0.014, s.build * 0.0006) * (0.4 + a.lon) : -0.02) + nz()
      if (want > best) { best = want; kind = 'shot'; bl = xg }
    }
    // 2. pass
    const visN = 0.35 + 0.65 * a.vis
    for (let k = p.team * 11, e = k + 11; k < e; k++) {
      const m = s.p[k]; if (k === i || !m.on || m.act === 'fall' || m.inj) continue
      if (m.offs && this.isOffside(m, 0) > 0) continue
      const gx = m.x - p.x, gz = m.z - p.z, d = hyp(gx, gz)
      if (d < 3.5 || d > 62) continue
      const off = this.isOffside(m, 0)
      const face = Math.abs(angDiff(p.yaw, Math.atan2(gz, gx)))
      const turn = face > 1.9 ? 0.05 + (first ? 0.12 : 0) : 0
      // to feet
      if (off <= 0.15) {
        const loft = d > 31 || (d > 21 && this.lane(p, m.x, m.z, 14, k) < 0.05)
        const v = loft ? 17 : 13
        const tf = d / v + 0.15
        const lead = Math.min(1, 0.9 * tf)
        const x = clamp(m.x + m.vx * lead, -51.5, 51.5), z = clamp(m.z + m.vz * lead, -33, 33)
        const mar = loft ? this.landing(p, x, z, tf + 0.5, k) : this.lane(p, x, z, v, k)
        let pc = (loft ? sig((mar - K.loftMar) / 0.09) : sig((mar - 0.02) / 0.17)) * (loft ? 0.5 + 0.34 * a.pas - Math.max(0, d - 26) * 0.01 : 0.9 + 0.09 * a.pas - Math.max(0, d - 20) * 0.007)
        pc *= 1 - turn - 0.1 * pr * (1 - a.com)
        const Xt = x * D, Zt = z * D
        const open = clamp((this.nearestOpp(p.team, x, z) - 0.8) / 6, 0, 1)
        const fwd = Xt - X
        let u = pc * value(Xt, Zt) * (1.12 - K.openW + K.openW * open) - (1 - pc) * lossAt(Xt, Zt)
        if (loft) u -= open > 0.6 ? K.loftPen * 0.2 : K.loftPen
        u += clamp(fwd, -20, 14) * K.fwdW * (fwd > 0 ? pc * pc : 1) * (1 + 0.16 * t.mentality + 0.5 * chasing) + (t.passing === 2 ? (loft && fwd > 12 ? 0.006 : 0) : t.passing === 0 ? (d > 24 ? -0.007 : 0.0015) : 0)
        u += t.focus * (Math.abs(Zt) > 17 ? 0.0025 : -0.0015)
        if (k === s.prevPass && fwd < 4) u -= 0.0025
        if (m.slot === 0) u -= 0.004
        if (t.tempo === 0 && fwd < 3) u += 0.0015
        u = u * (0.8 + 0.2 * visN) + nz() * (1.3 - 0.6 * a.vis)
        if (u > best) { best = u; kind = loft ? 'loft' : 'pass'; bi = k; bx = x; bz = z; bl = pc }
      }
      // into space behind
      if ((m.run > 0 || farUp(this.slotOf(m)) > 0.7) && off <= 0.4 && X > -32) {
        // a side that plays long or on the break, against one that leaves grass behind it, also looks for a ball that lands further on, where only a man already running can get to it
        for (let more = 0; more <= (grass > 0.4 && (t.passing === 2 || t.counter) ? 5 : 0); more += 5) {
        const ahead = 7 + 1.4 * Math.max(0, m.vx * D) + more
        const Xt = Math.min(47, Math.max(T.offLine + 5 + more, m.x * D + ahead)), Zt = lerp(m.z * D, m.z * D * 0.72, 0.4)
        const x = Xt * D, z = Zt * D, dd = hyp(x - p.x, z - p.z)
        if (dd < 46 && dd > 7) {
          const lofted = dd > 24 || this.lane(p, x, z, 15, k) < 0
          const tb = lofted ? dd / 17 + 0.6 : dd / 13.5
          const tm = Math.max(tb, this.tTo(k, x, z))
          let to = 99
          for (let q = p.team ? 0 : 11, e2 = q + 11; q < e2; q++) if (s.p[q].on) { const o = s.p[q], turn = o.slot && (x - o.x) * D > 3 ? 0.34 + 0.08 * grass : 0; to = Math.min(to, this.tTo(q, x, z) + turn + (o.slot === 0 ? 0.1 : 0.22)) } // a defender facing play has to turn first
          let pc = sig((to - tm - K.thruM) / 0.24) * (lofted ? 0.42 + 0.35 * a.pas : 0.62 + 0.33 * a.pas) * (0.55 + 0.45 * visN)
          if (!lofted) pc *= clamp(0.35 + this.lane(p, x, z, 15, k) * 1.6, 0.1, 1)
          let u = pc * value(Xt, Zt) * K.thruK - (1 - pc) * lossAt(Xt, Zt) * 0.8
          u += ((0.002 + 0.006 * smooth(8, 2, s.build)) * t.counter + 0.002 * grass) * smooth(0.05, 0.45, to - tm) + 0.0015 * t.mentality + nz() * (1.3 - 0.6 * a.vis)
          if (u > best) { best = u; kind = lofted ? 'over' : 'through'; bi = k; bx = x; bz = z; bl = pc }
        }
        }
      }
    }
    // 3. cross
    if (X > 28 && Math.abs(Z) > 13) {
      let bc = 0, cb = -1, cx = 0, cz = 0
      for (let k = p.team * 11, e = k + 11; k < e; k++) {
        const m = s.p[k]; if (k === i || !m.on || m.x * D < 35 || Math.abs(m.z) > 15) continue
        if (this.isOffside(m, 0) > 0.1) continue
        const x = clamp(m.x + m.vx * 0.9, -49, 49), z = clamp(m.z + m.vz * 0.9, -12, 12)
        const near = this.nearestOpp(p.team, x, z)
        const q = (0.3 + 0.3 * a.cro) * (0.5 + 0.12 * Math.min(4, near)) * (0.7 + 0.5 * this.A[k].hea)
        const v = q * (0.055 + 0.42 * xgAt(x * D, z * D))
        if (v > bc) { bc = v; cb = k; cx = x; cz = z }
      }
      const u = bc * K.crossK - 0.006 + 0.004 * Math.max(0, t.focus) + nz()
      if (cb >= 0 && u > best) { best = u; kind = 'cross'; bi = cb; bx = cx; bz = cz; bl = bc }
    }
    // 4. carry
    let cBest = -9, cx = 0, cz = 0, cs = 0
    for (let q = 0; q < 9; q++) {
      const ang = (q === 0 ? 0 : (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.62), L = q === 0 ? 7 : 5.5
      const base = Math.atan2(-Z * (X > 25 ? 0.5 : 0.08), Math.max(6, 50 - X))
      const Xt = X + Math.cos(base + ang) * L, Zt = Z + Math.sin(base + ang) * L
      if (Xt > 51 || Math.abs(Zt) > 33) continue
      const x = Xt * D, z = Zt * D
      let to = 9, close = 0
      for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) {
        const o = s.p[k]; if (!o.on || o.act === 'fall' || o.act === 'slide') continue
        const g = segDist(o.x, o.z, p.x, p.z, x, z)
        const tt = tReach(Math.max(0, g.d - 0.9), 2, this.top(k), this.acc[k]) + Math.max(0, o.react) - (g.t * L) / 5.6
        if (tt < to) to = tt
        if (hyp(o.x - p.x, o.z - p.z) < 6.5) close++
      }
      const solo = close === 1 && X > 5 ? 0.16 : 0
      const duel = to < 0.35 ? 0.5 * a.dri + 0.2 * a.agi + 0.15 * a.pac : 0
      const pk = clamp(sig((to + 0.05) / 0.3) * (0.97 - 0.04 * L * (1 - a.ctl) * 0.3) + duel * (0.36 + solo), 0, 0.985)
      let u = pk * value(Xt, Zt) * (K.carryB + 0.26 * a.dri * (0.5 + solo * 4) + 0.5 * smooth(-0.15, 0.9, to)) - (1 - pk) * lossAt(X, Z) * 1.7 + (Xt - X) * (X < 5 ? K.carryW : K.carryW * 0.55) * (1 + 0.12 * t.mentality)
      if (first) u -= 0.002
      u += nz() * 0.7
      if (u > cBest) { cBest = u; cx = x; cz = z; cs = to }
    }
    const holdPen = s.build > 0 ? 0.0012 * t.tempo : 0
    if (cBest - holdPen > best) { best = cBest; kind = 'carry' }
    // 5. hoof it
    if (X < -28 && pr > 0.95 && best < 0.002 + 0.003 * (1 - a.com)) kind = 'clear'

    s.passTo = -1
    switch (kind) {
      case 'shot': this.planShot(i, bl, first ? 1 : 0); break
      case 'pass': case 'through': this.plan(i, 'pass', bi, bx, 0, bz, kind === 'through' ? groundSpeed(hyp(bx - b.x, bz - b.z), 6) : groundSpeed(hyp(bx - b.x, bz - b.z), lerp(6, 8.4, t.tempo / 2)), 0, 0, first ? 1 : 0, kind === 'through' ? 1 : 0); break
      case 'loft': case 'over': this.plan(i, 'long', bi, bx, kind === 'over' ? 0.3 : 0.8, bz, 0, 1, 0, first ? 1 : 0, kind === 'over' ? 1 : 0); break
      case 'cross': this.plan(i, 'long', bi, bx, 1.9, bz, 0, 1, (p.z > 0 ? 1 : -1) * 22, first ? 1 : 0, 2); break
      case 'clear': if (X < -41 && Math.abs(Z) > 4.5 && this.pressure(i) > 0.4 && chance(s.rng, 0.45)) { this.plan(i, 'pass', -1, (-HALF_L - 5) * D, 0, p.z + Math.sign(p.z) * 5, 14, 0, 0, 0, 3); break } // no time: out for a corner
        this.plan(i, 'long', -1, clamp(X + 45, -20, 40) * D, 0.5, this.away(p), 0, 1, 0, 1, 3); break
      default: {
        p.tx = clamp(cx, -51.8, 51.8); p.tz = clamp(cz, -33.4, 33.4); p.look = 0
        const space = clamp(cs, 0, 2)
        p.ts = lerp(3.2, this.top(i) * 0.93, smooth(0.1, 1.2, space) * (X > -15 ? 1 : 0.6) * (t.tempo === 0 ? 0.88 : 1))
        if (cs < 0.3) this.tryBeat(i)
        p.think = Math.min(p.think, 0.3)
      }
    }
  }
  private tryBeat(i: number) { // a take-on: burst past the marker
    const s = this.s, p = s.p[i], a = this.A[i]
    if (p.burst < 0.25) return
    p.ts = this.top(i); p.burst = Math.max(0, p.burst - 0.08)
    for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) {
      const o = s.p[k]; if (!o.on || o.cool > 0) continue
      const d = hyp(o.x - p.x, o.z - p.z)
      if (d < 2.6 && chance(s.rng, 0.02 + 0.11 * clamp(a.dri * 0.6 + a.agi * 0.4 - this.A[k].tac * 0.4 - this.A[k].agi * 0.25 + 0.15, 0, 1))) { o.react = Math.max(o.react, 0.75); o.cool = 0.9; if (chance(s.rng, 0.35)) { p.st.dri++; this.emit('dribble', p.team, i, k) } }
    }
  }
  tTo(i: number, x: number, z: number) { const p = this.s.p[i], dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); return Math.max(0, p.react) + tReach(d - 0.6, d > 0.1 ? (p.vx * dx + p.vz * dz) / d : 0, this.top(i), this.acc[i]) }
  /** seconds of slack before the best-placed opponent can cut out a ground pass */
  lane(p: PState, x: number, z: number, v: number, _to: number): number {
    const s = this.s, bx = s.ball.x, bz = s.ball.z, L = hyp(x - bx, z - bz)
    let m = 3
    for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) {
      const o = s.p[k]; if (!o.on || o.act === 'fall') continue
      const q = segDist(o.x, o.z, bx, bz, x, z)
      if (q.t <= 0.01 && q.d > 2) continue
      const tb = (q.t * L) / v, reach = 0.75
      const near = tReach(Math.max(0, q.d - reach), 1.2, this.top(k), this.acc[k]) + (q.d > reach ? 0.2 : 0) - tb
      const end = tReach(Math.max(0, hyp(o.x - x, o.z - z) - reach), 1.2, this.top(k), this.acc[k]) + 0.24 - L / v
      const w = Math.min(near, end + 0.12)
      if (w < m) m = w
    }
    return m
  }
  /** aerial pass: who is better placed at the landing spot when it drops? */
  landing(p: PState, x: number, z: number, tf: number, to: number): number {
    const s = this.s, late = Math.max(0, this.tTo(to, x, z) - tf), me = this.tTo(to, x, z)
    let m = 3
    for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) if (s.p[k].on) m = Math.min(m, this.tTo(k, x, z) + 0.15)
    return clamp((m - me) * 0.5, -0.6, 0.7) - late * 0.8
  }
  /** metres beyond the offside line (≤0 = onside) */
  isOffside(m: PState, margin: number): number {
    const T = this.s.tm[m.team], X = m.x * T.dir
    if (X <= 0) return 0
    return Math.max(0, X - Math.max(T.offLine, this.s.ball.x * T.dir, 0) - margin)
  }

  // ── kicks ──
  plan(i: number, k: ActKind, to: number, tx: number, ty: number, tz: number, v: number, loft: number, curl: number, first: number, kind: number) {
    const s = this.s, p = s.p[i]
    s.plan = { i, k, to, tx, ty, tz, v, loft, curl, first, kind }
    p.act = k; p.at = 0; p.ad = ADUR[k]!
    p.ax = Math.atan2(tz - s.ball.z, tx - s.ball.x)
    if (Math.abs(angDiff(p.yaw, p.ax)) > 2 && k !== 'header') p.at = -0.12
    if (first && k !== 'header') p.at = Math.max(p.at, WIND[k]! - 0.05)
    if (to >= 0 && k !== 'shot') { const m = s.p[to]; m.react = 0 }
  }
  private planShot(i: number, xg: number, first: number, kind = 0) {
    const s = this.s, p = s.p[i], D = s.tm[p.team].dir, a = this.A[i], b = s.ball
    const gk = s.p[p.team ? 0 : 11], d = hyp(HALF_L * D - b.x, b.z)
    // pick the side the keeper leaves open, then how close to the post he dares to go
    const side = gk.on && Math.abs(gk.z) > 0.25 ? -Math.sign(gk.z) : b.z * D > 0 ? (chance(s.rng, 0.62) ? -D : D) : (chance(s.rng, 0.62) ? D : -D)
    const tz = side * range(s.rng, 1.9, 3.25), low = chance(s.rng, 0.62)
    const ty = low ? range(s.rng, 0.15, 0.7) : range(s.rng, 1.1, 2.15)
    const power = clamp(lerp(20, 30, a.sho) * lerp(0.86, 1.06, smooth(9, 26, d)) + gauss(s.rng) * 1.2, 15, 34)
    const placed = d < 20 && chance(s.rng, 0.35 + 0.3 * a.com)
    this.plan(i, 'shot', -1, HALF_L * D, ty, tz, placed ? power * 0.86 : power, 0, (placed ? 34 : 14) * -Math.sign(tz - b.z || 1) * D * (0.5 + a.fin * 0.6), first, kind)
    s.plan!.to = -1
    p.az = xg
  }
  private runPlan() {
    const s = this.s, pl = s.plan!, p = s.p[pl.i], b = s.ball
    p.yaw += clamp(angDiff(p.yaw, p.ax), -9 * DT, 9 * DT)
    if (p.act !== pl.k) { s.plan = null; return }
    if (s.phase === 'play' && s.gkHold <= 0) { // stay with the ball through the backswing
      p.tx = b.x - Math.cos(p.ax) * 0.4; p.tz = b.z - Math.sin(p.ax) * 0.4; p.ts = Math.max(2.5, hyp(b.vx, b.vz) + 1)
      if (hyp(b.x - p.x, b.z - p.z) > 2.2) { s.plan = null; s.owner = -1; this.predOk = false; return }
    }
    if (p.at < WIND[pl.k]!) return
    s.plan = null
    this.strike(p, pl)
  }
  private strike(p: PState, pl: NonNullable<MatchState['plan']>) {
    const s = this.s, b = s.ball, a = this.A[p.i], T = s.tm[p.team], D = T.dir, i = p.i
    const pr = s.phase === 'play' ? this.pressure(i) : 0
    const deadBall = s.phase !== 'play'
    const tired = 1 + 0.45 * smooth(0.7, 0.35, p.en)
    const body = 1 + 0.45 * smooth(0.6, 2.4, Math.abs(angDiff(p.yaw, p.ax)))
    const mess = tired * body * (1 + 0.55 * pr * (pl.loft && T.tac.passing === 2 ? 0.45 : 1) * (1.15 - a.com)) * (pl.first ? 1.35 : 1) * (1 + 0.25 * this.set.wet)
    s.gkHold = 0
    b.y = Math.max(b.y, R)
    if (pl.k === 'throw') b.z = clamp(b.z, -HALF_W + 0.02, HALF_W - 0.02)
    const team = p.team
    this.markOffside(team, i, deadBall && s.dead !== null && ['throw', 'corner', 'goalkick'].includes(s.dead.kind))
    if (pl.k === 'shot' || (pl.k === 'header' && pl.kind === 9)) {
      const head = pl.k === 'header', d = hyp(HALF_L * D - b.x, b.z)
      const skill = head ? a.hea : pl.kind === 5 ? 0.4 * a.com + 0.6 * a.fin : pl.kind === 4 ? a.fk : d > 19 ? 0.7 * a.lon + 0.3 * a.fin : a.fin
      const er = (0.077 + 0.112 * (1 - skill)) * lerp(0.5, 1.2, smooth(6, 23, d)) * mess * (head ? 1.6 : 1) * (pl.kind === 5 ? 0.75 : pl.kind === 4 ? 0.8 : 1)
      const L = aimAt(b, pl.tx, pl.ty, pl.tz, pl.v, 0, pl.curl, 0)
      const v = Math.sqrt(L.vx * L.vx + L.vy * L.vy + L.vz * L.vz)
      const yaw = Math.atan2(L.vz, L.vx) + gauss(s.rng) * er, el = Math.asin(clamp(L.vy / v, -1, 1)) + gauss(s.rng) * er * 0.72 + er * 0.12
      b.vx = v * Math.cos(el) * Math.cos(yaw); b.vz = v * Math.cos(el) * Math.sin(yaw); b.vy = Math.max(head ? -6 : 0, v * Math.sin(el))
      b.wx = 0; b.wy = pl.curl; b.wz = 0
      // xG recorded from where it was actually struck
      let xg = pl.kind === 5 ? 0.78 : xgAt(b.x * D, b.z * D) * (head ? 0.42 : 1) * (1 - 0.25 * Math.min(1, pr))
      if (!deadBall) { let blk = 0; for (let k = team ? 0 : 11, e = k + 11; k < e; k++) { const o = s.p[k]; if (o.on && o.slot !== 0) { const q = segDist(o.x, o.z, b.x, b.z, HALF_L * D, 0); if (q.t > 0.03 && q.t < 0.97 && q.d < 1 + q.t) blk++ } } xg *= Math.pow(0.72, blk) }
      else if (pl.kind === 4) xg *= 0.75
      if (pl.kind !== 5) xg = 1 - (1 - xg) * (1 - xg) * (1 - xg * 0.1) // calibrated against 100+ simulated matches so that total xG tracks total goals
      const pd = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, wx: b.wx, wy: b.wy, wz: b.wz }
      let n = 0; while (Math.abs(pd.x) < HALF_L && n++ < 200) stepFree(pd, 1 / 60)
      const on = Math.abs(pd.z) < GOAL_HALF && pd.y < GOAL_H && Math.abs(pd.x) >= HALF_L ? 1 : 0
      s.shot = { p: i, xg, t: 0, onT: on, tx: pd.z, ty: pd.y, resolved: 0, kind: pl.kind }; s.hit = { p: i, t: this.time(), on, c: on }
      p.st.sho++; p.st.xg += xg; T.st.sho++; T.st.xg += xg; if (on) { p.st.sot++; T.st.sot++ } if (xg > 0.28) T.st.big++
      T.mom = clamp(T.mom + 0.12 + xg * 0.5, -1, 1); s.tm[1 - team].mom = clamp(s.tm[1 - team].mom - 0.08 - xg * 0.3, -1, 1)
      s.assist = s.prevPass >= 0 && s.p[s.prevPass].team === team && s.prevPass !== i ? s.prevPass : -1
      if (s.assist >= 0) s.p[s.assist].st.key++
      this.emit('shot', team, i, s.assist, xg)
      const kp = s.p[team ? 0 : 11]
      const dist = hyp(b.x - kp.x, b.z - kp.z)
      kp.react = lerp(0.31, 0.155, this.A[kp.i].ref) + (dist < 8 ? 0.05 : 0); kp.az = 0
      if (pl.kind === 5) { const right = Math.sign(pd.z - kp.z) || 1, g = chance(s.rng, 0.42 + 0.14 * this.A[kp.i].one) ? right : -right; kp.act = 'dive'; kp.at = 0.12; kp.ad = 1.3; kp.ax = g; kp.ay = pl.ty; kp.az = 2.4; kp.react = 0; kp.yaw = D > 0 ? Math.PI : 0 }
      for (let k = team ? 1 : 12, e = k + 10; k < e; k++) s.p[k].react = 0.12
    } else {
      s.hit = null
      const skill = pl.kind === 2 ? a.cro : pl.k === 'header' ? a.hea * 0.8 : a.pas
      const er = (0.012 + 0.062 * (1 - skill)) * mess * (pl.loft && T.tac.passing === 2 ? 0.9 : 1) * (T.tac.tempo === 2 ? K.hurry : T.tac.tempo === 0 ? 0.84 : 1) * (pl.k === 'header' ? 1.7 : 1) * (pl.kind === 3 ? 2.2 : 1) * (deadBall ? 0.75 : 1)
      let vx: number, vy: number, vz: number
      const dx = pl.tx - b.x, dz = pl.tz - b.z, d = hyp(dx, dz)
      if (pl.loft) {
        const el = pl.k === 'throw' ? lerp(0.35, 0.55, clamp(d / 25, 0, 1)) : pl.k === 'gkthrow' ? 0.4 : pl.k === 'header' ? 0.6 : pl.kind === 2 ? 0.44 : pl.kind === 3 ? 0.66 : lerp(0.66, 0.5, clamp((d - 14) / 36, 0, 1))
        const L = loftAt(b, pl.tx, pl.ty, pl.tz, el, pl.curl, pl.k === 'throw' || pl.k === 'header' ? 0 : 12)
        const sp = 1 + gauss(s.rng) * er * 1.1, dy = gauss(s.rng) * er, c = Math.cos(dy), q = Math.sin(dy)
        vx = (L.vx * c - L.vz * q) * sp; vz = (L.vx * q + L.vz * c) * sp; vy = L.vy * (1 + gauss(s.rng) * er * 0.9)
      } else {
        const sp = pl.v * (1 + gauss(s.rng) * er * 1.6), yaw = Math.atan2(dz, dx) + gauss(s.rng) * er
        vx = Math.cos(yaw) * sp; vz = Math.sin(yaw) * sp; vy = pl.k === 'header' ? -1.2 : sp > 14 ? 0.6 : 0
      }
      b.vx = vx; b.vy = vy; b.vz = vz; const hv = hyp(vx, vz) || 1; b.wx = pl.loft ? (vz / hv) * -12 : (vz / R) * 0.7; b.wz = pl.loft ? (vx / hv) * 12 : (vx / R) * -0.7; b.wy = pl.curl
      if (pl.k === 'throw' || pl.k === 'gkthrow') { b.y = 1.9; b.wx = b.wy = b.wz = 0 }
      s.passTo = pl.to; s.passT = 0
      if (pl.kind !== 3) { p.st.pas++; T.st.pas++ }
      if (pl.kind === 2) this.emit('cross', team, i, pl.to)
      else if (pl.kind === 1) this.emit('through', team, i, pl.to, 0, pl.tx, pl.tz)
      else if (pl.kind === 3) this.emit('clear', team, i)
      else if (pl.k !== 'throw') this.emit(pl.loft ? 'long' : 'pass', team, i, pl.to, d)
      s.prevPass = i
      // the other side reads the pass late; how late depends on anticipation
      const turn = !deadBall && (pl.kind === 1 || (pl.loft && dx * D > 18)) ? 1 + 0.6 * Math.min(2, behind(s.tm[1 - team].tac, T.tac)) : 1 // and later still when he stands high and it goes over his head
      for (let k = team ? 0 : 11, e = k + 11; k < e; k++) s.p[k].react = Math.max(s.p[k].react, lerp(K.react, K.react * 0.45, this.A[k].ant) * (k % 11 ? turn : 1))
    }
    this.emit('kick', team, i, -1, Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz))
    s.owner = -1; s.last = i; s.lastTeam = team; s.loose = 0
    p.cool = 0.55; p.think = 0
    this.predOk = false
  }
  private markOffside(team: 0 | 1, by: number, exempt: boolean) {
    const s = this.s, T = s.tm[team]
    this.updateOffLine(team)
    const line = Math.max(T.offLine, s.ball.x * T.dir, 0)
    for (let k = team * 11, e = k + 11; k < e; k++) { const m = s.p[k]; m.offs = !exempt && m.on && k !== by && m.x * T.dir > line + 0.02 ? m.x * T.dir - line : 0 }
    for (let k = team ? 0 : 11, e = k + 11; k < e; k++) s.p[k].offs = 0
  }
  updateOffLine(team: 0 | 1) { // second-last defender
    const s = this.s, D = s.tm[team].dir; let a = -99, b = -99
    for (let k = team ? 0 : 11, e = k + 11; k < e; k++) { const o = s.p[k]; if (!o.on) continue; const X = o.x * D; if (X > a) { b = a; a = X } else if (X > b) b = X }
    s.tm[team].offLine = b
  }

  // ───────────────────────────── ball meets bodies ─────────────────────────────
  private cand: number[] = []
  private touches() {
    const s = this.s, b = s.ball, sp = speed3(b)
    if (s.owner >= 0) return this.duels()
    const c = this.cand; c.length = 0
    let bestD = 9, bi = -1
    const going = this.going(0.25) && b.y < 0.6 // it is about to run out: the men who would lose it stretch for it
    for (const p of s.p) {
      if (!p.on || p.cool > 0 || p.act === 'fall' || p.act === 'injured' || p.act === 'dive') continue
      const dx = b.x - p.x, dz = b.z - p.z
      if (dx > 1.4 || dx < -1.4 || dz > 1.4 || dz < -1.4) continue
      const d = hyp(dx, dz), gk = p.slot === 0 && Math.abs(p.x) > HALF_L - 16.5 && Math.abs(p.z) < 20 && p.x * s.tm[p.team].dir < 0
      const reach = gk ? 1.05 : p.act === 'slide' ? 1.25 : going && p.team === s.lastTeam ? 1.15 : p.react > 0.02 ? (s.shot && p.team !== s.p[s.shot.p].team ? 0.52 : 0.34) : 0.72
      const top = gk ? 2.75 : 2.02 + 0.55 * this.A[p.i].jum + (this.info(p).height - 180) * 0.006
      if (d > reach || b.y > (p.react > 0.02 && !gk ? 1.8 : top)) continue
      // a shooter's own team-mates get out of the way
      if (s.shot && p.team === s.p[s.shot.p].team && s.shot.t < 0.5) { if (d > 0.3) continue }
      if (d < bestD) { bestD = d; bi = p.i }
      c.push(p.i)
    }
    if (bi < 0) return
    if (c.length > 1) { // contest
      let w = -9
      for (const k of c) {
        const p = s.p[k], a = this.A[k], air = b.y > 1.45, d = hyp(b.x - p.x, b.z - p.z)
        const gk = p.slot === 0
        const v = (air ? (gk ? 0.75 + 0.5 * a.aer : 0.42 * a.jum + 0.25 * a.hea + 0.18 * a.str + (this.info(p).height - 180) * 0.014) : 0.35 * a.ant + 0.2 * a.str + 0.2 * a.acc) - d * 0.55 + (k === s.passTo ? 0.1 : 0) + (air && !gk && p.team !== s.lastTeam && p.x * s.tm[p.team].dir < -25 ? K.headD : 0) + rnd(s.rng) * 0.55 - (p.react > 0.02 ? 0.4 : 0)
        if (v > w) { w = v; bi = k }
      }
      if (b.y > 1.5) for (const k of c) if (k !== bi && !s.p[k].act) { const q = s.p[k]; q.act = 'jump'; q.at = 0; q.ad = ADUR.jump!; q.cool = 0.45 }
    }
    this.contact(bi, sp)
  }
  private contact(i: number, sp: number) {
    const s = this.s, p = s.p[i], b = s.ball, a = this.A[i], D = s.tm[p.team].dir
    // offside player gets involved
    if (p.offs > 0 && s.lastTeam === p.team) { this.offside(p); return }
    const gk = p.slot === 0 && p.x * D < -(HALF_L - 16.5) && Math.abs(p.z) < 20.1
    if (gk && s.lastTeam !== p.team || (gk && b.y > 1)) { this.gather(p, sp); return }
    // a hard-hit ball strikes a body before he can do anything clever
    const shot = s.shot && s.p[s.shot.p].team !== p.team
    if ((p.react > 0.02 && sp > 7) || (shot && sp > 13)) { this.deflect(p, sp, !!shot); return }
    if (b.y > 1.42) { this.headerPlay(p); return }
    const rel = hyp(b.vx - p.vx, b.vz - p.vz)
    const pr = this.pressure(i)
    // first-time finish or clearance?
    const X = p.x * D, Z = p.z * D
    if (X > 33 && Math.abs(Z) < 17 && this.xgHere(p) > 0.1 - 0.03 * a.com && s.lastTeam === p.team && chance(s.rng, 0.3 + 0.45 * smooth(0.3, 1.2, pr) + 0.2 * a.ant)) { this.take(p); this.planShot(i, xgAt(X, Z), 1); return }
    if (X < -37 && Math.abs(Z) < 17 && s.lastTeam !== p.team && pr > 0.55 && chance(s.rng, 0.65 - 0.4 * a.com)) { this.take(p); if (X < -43 && Math.abs(Z) > 5 && chance(s.rng, 0.6)) { this.plan(i, 'pass', -1, (-HALF_L - 5) * D, 0, p.z + Math.sign(p.z) * 4, 14, 0, 0, 1, 3); return } this.plan(i, 'long', -1, clamp(X + 40, -10, 20) * D, 0.5, this.away(p), 0, 1, 0, 1, 3); return }
    if (s.lastTeam !== p.team && Math.abs(Z) > HALF_W - 6 && X < 25 && pr > 0.45 && chance(s.rng, 0.5 - 0.3 * a.com)) { this.take(p); this.plan(i, 'pass', -1, p.x + range(s.rng, 2, 7) * D, 0, Math.sign(p.z) * (HALF_W + 4), 13, 0, 0, 1, 3); return } // beside the line with a man on him: into touch, safety first
    const hard = Math.max(0, rel - 9) * 0.02 + (b.y > 0.35 ? 0.03 + b.y * 0.04 : 0) + 0.05 * pr
    const ok = 0.996 - hard * (1.35 - a.fir) - 0.03 * (1 - a.fir)
    if (chance(s.rng, clamp(ok, 0.2, 0.995))) {
      this.take(p)
      const kill = 1 - (0.14 + 0.18 * (1 - a.fir))
      const ux = Math.cos(p.yaw), uz = Math.sin(p.yaw)
      b.vx = p.vx * 0.7 + b.vx * (1 - kill) + ux * 0.4 + (p.x + ux * 0.45 - b.x) * 2; b.vz = p.vz * 0.7 + b.vz * (1 - kill) + uz * 0.4 + (p.z + uz * 0.45 - b.z) * 2
      this.keepIn(p)
      b.vy = b.y > 0.3 ? -1 : 0; b.wx = b.wy = b.wz = 0
      p.cool = 0.22; p.act = 'touch'; p.at = 0; p.ad = 0.3
      p.think = K.think * lerp(2.5, 1.9, a.dec) * (0.45 + 1.1 * rnd(s.rng)) * (1 - 0.6 * Math.min(1, pr)) * (s.tm[p.team].tac.tempo === 2 ? 0.75 : s.tm[p.team].tac.tempo === 0 ? 1.2 : 1)
      if (p.think < 0.17 && pr > 0.5) { this.decide(i, true) }
    } else { // heavy touch
      const ang = Math.atan2(b.vz, b.vx) + gauss(s.rng) * 0.9, v = 1.8 + rel * 0.22 + rnd(s.rng) * 1.5
      b.vx = Math.cos(ang) * v + p.vx * 0.4; b.vz = Math.sin(ang) * v + p.vz * 0.4; b.vy = b.y > 0.3 ? 1 : 0.4 * rnd(s.rng); b.wx = b.wy = b.wz = 0
      p.cool = 0.4; p.act = 'touch'; p.at = 0; p.ad = 0.35; s.last = i
      if (s.lastTeam !== p.team) this.turnover(p, false)
      s.lastTeam = p.team; s.passTo = -1; s.loose = 0; this.predOk = false
      this.emit('heavy', p.team, i)
    }
  }
  private xgHere(p: PState) { const D = this.s.tm[p.team].dir; let x = xgAt(p.x * D, p.z * D); for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) { const o = this.s.p[k]; if (o.on && o.slot !== 0) { const q = segDist(o.x, o.z, p.x, p.z, HALF_L * D, 0); if (q.t > 0.03 && q.d < 0.8 + q.t) x *= 0.72 } } return x }
  /** p becomes the man in possession */
  private take(p: PState) {
    const s = this.s
    if (s.lastTeam === p.team && s.last !== p.i && s.prevPass >= 0 && s.prevPass === s.last) { const q = s.p[s.prevPass]; if (q.team === p.team && q.i !== p.i) { q.st.pasC++; s.tm[p.team].st.pasC++; if (p.x * s.tm[p.team].dir > 17.5) s.tm[p.team].st.third++ } }
    if (s.lastTeam !== p.team) this.turnover(p, true)
    if (s.shot) { if (!s.shot.resolved) s.shot = null }
    s.owner = p.i; s.last = p.i; s.lastTeam = p.team; s.loose = 0; s.passTo = -1; s.plan = null; s.hit = null
    for (const q of s.p) q.offs = 0
    this.predOk = false
  }
  private turnover(p: PState, clean: boolean) {
    const s = this.s
    if (clean) { p.st.int++; if (s.p[s.last]) s.p[s.last].st.los++; this.emit('intercept', p.team, p.i, s.last) }
    s.build = 0; s.prevPass = -1; s.assist = -1
    for (let k = p.team ? 0 : 11, e = k + 11; k < e; k++) s.p[k].run = 0
  }
  private deflect(p: PState, sp: number, shot: boolean) {
    const s = this.s, b = s.ball
    const n = Math.atan2(b.z - p.z, b.x - p.x) + gauss(s.rng) * 0.6, keep = range(s.rng, 0.22, 0.5)
    if (shot && s.shot) { p.st.blk++; s.shot.resolved = 1; s.shot.onT = 0; if (s.hit?.c && s.hit.p === s.shot.p) { s.hit.c = 0; const q = s.p[s.shot.p]; q.st.sot--; s.tm[q.team].st.sot-- } /* it never got to the goal */ this.emit('block', p.team, p.i, s.shot.p, s.shot.xg); p.act = 'block'; p.at = 0; p.ad = ADUR.block! }
    const D = s.tm[p.team].dir, X = p.x * D
    if (X < -28 && chance(s.rng, shot ? 0.62 : 0.45)) { // skims off him and carries on towards the byline
      const g = Math.atan2(b.vz, b.vx) + (chance(s.rng, 0.5) ? 1 : -1) * range(s.rng, 0.35, 0.95)
      b.vx = Math.cos(g) * sp * keep * 1.35; b.vz = Math.sin(g) * sp * keep * 1.35; b.vy = Math.abs(b.vy) * 0.4 + rnd(s.rng) * sp * 0.24
    } else if (!shot && Math.abs(b.z) > HALF_W - 13 && chance(s.rng, 0.6)) { b.vx = Math.cos(n) * sp * keep; b.vz = Math.sign(b.z) * range(s.rng, 5, 9); b.vy = rnd(s.rng) * 3 } // blocked beside the line, it often flies out
    else { b.vx = Math.cos(n) * sp * keep; b.vz = Math.sin(n) * sp * keep; b.vy = Math.abs(b.vy) * 0.3 + rnd(s.rng) * sp * 0.16 }
    b.wx = b.wy = b.wz = 0
    p.cool = 0.35; s.last = p.i; s.lastTeam = p.team; s.passTo = -1; s.loose = 0; s.build = 0
    this.surprise(0.2); this.predOk = false
  }
  private headerPlay(p: PState) {
    const s = this.s, a = this.A[p.i], T = s.tm[p.team], D = T.dir, b = s.ball, X = p.x * D, Z = p.z * D
    p.st.head++
    const won = s.lastTeam === p.team
    if (won && s.prevPass >= 0 && s.prevPass === s.last && s.last !== p.i) { s.p[s.prevPass].st.pasC++; T.st.pasC++ }
    if (!won) { this.turnover(p, false) }
    p.cool = 0.5
    if (X > 36 && Math.abs(Z) < 12) {
      const side = chance(s.rng, 0.5) ? 1 : -1
      this.plan(p.i, 'header', -1, HALF_L * D, chance(s.rng, 0.6) ? 0.4 : 1.7, side * range(s.rng, 1.2, 3.1), lerp(11.5, 17, 0.5 * a.hea + 0.5 * a.str), 0, 0, 1, 9)
    } else if (X < -39 && !won && chance(s.rng, Math.abs(Z) < 2.5 ? 0.3 : 0.52)) this.plan(p.i, 'header', -1, -HALF_L * D, 0, Math.sign(p.z || 1) * Math.max(Math.abs(p.z) + 5, 12), 11, 0, 0, 1, 3) // behind for a corner, well wide of his own post
    else if (X < -32 && !won) this.plan(p.i, 'header', -1, clamp(X + 16, -30, 40) * D, 0, clamp(p.z + (p.z > 0 ? 1 : -1) * 5 + gauss(s.rng) * 5, -37, 37), range(s.rng, 9, 14), 1, 0, 1, 3)
    else { // nod it down to someone
      let bk = -1, bv = -9
      for (let k = p.team * 11, e = k + 11; k < e; k++) { const m = s.p[k]; if (k === p.i || !m.on || m.slot === 0) continue; const d = hyp(m.x - p.x, m.z - p.z); if (d < 3 || d > 18) continue; const v = Math.min(5, this.nearestOpp(p.team, m.x, m.z)) - d * 0.12 + (m.x * D - X) * 0.05; if (v > bv) { bv = v; bk = k } }
      if (bk < 0) bk = p.i ^ 0
      const m = s.p[bk]; this.plan(p.i, 'header', bk === p.i ? -1 : bk, m.x + m.vx * 0.5, 0, m.z + m.vz * 0.5, 8.5, 0, 0, 1, 0)
    }
    const pl = s.plan; if (!pl) return
    s.plan = null; p.at = WIND.header!; p.ad = ADUR.header!; p.yaw = lerp(p.yaw, p.yaw + angDiff(p.yaw, p.ax), 0.5)
    for (const q of s.p) q.offs = 0
    s.shot = null
    b.vx = b.vz = 0
    this.strike(p, pl)
  }
  private gather(p: PState, sp: number) {
    const s = this.s, a = this.A[p.i], b = s.ball
    const high = b.y > 1.6
    if (s.shot && s.p[s.shot.p].team !== p.team) { this.saveIt(p, sp, hyp(b.x - p.x, b.z - p.z)); return }
    if (chance(s.rng, clamp((high ? 0.8 + 0.18 * a.aer : 0.93 + 0.065 * a.han) - Math.max(0, sp - 16) * 0.02, 0.3, 0.995))) this.hold(p, 'catch')
    else { const ang = Math.atan2(-p.z, 0) + gauss(s.rng), v = range(s.rng, 4, 9); b.vx = s.tm[p.team].dir * Math.abs(Math.cos(ang)) * v; b.vz = Math.sin(ang) * v * -1; b.vy = 2.5; p.cool = 0.6; s.last = p.i; s.lastTeam = p.team; this.predOk = false; this.emit('spill', p.team, p.i) }
  }
  private hold(p: PState, act: ActKind) {
    const s = this.s
    if (s.lastTeam !== p.team) { s.build = 0; s.prevPass = -1 }
    s.owner = p.i; s.last = p.i; s.lastTeam = p.team; s.passTo = -1; s.plan = null; s.shot = null; s.hit = null; s.loose = 0
    if (p.act !== 'dive') { p.act = act; p.at = 0; p.ad = ADUR[act]! }
    s.gkHold = range(s.rng, 3.2, 6.5) * (s.tm[p.team].tac.timewaste ? 1.4 : s.tm[p.team].tac.tempo === 2 ? 0.65 : 1)
    for (const q of s.p) { q.offs = 0; q.run = 0 }
    this.emit('gather', p.team, p.i)
  }
  private saveIt(p: PState, sp: number, off: number) {
    const s = this.s, a = this.A[p.i], b = s.ball, sh = s.shot!
    const D = s.tm[p.team].dir
    if (sh.onT) { p.st.sav++; s.tm[p.team].st.sav++ } // picking up one that was blocked or going wide is no save
    sh.resolved = 1
    const clean = sp < 13 + 13 * a.han - off * 3.2
    this.emit('save', p.team, p.i, sh.p, sh.xg)
    s.tm[p.team].mom = clamp(s.tm[p.team].mom + 0.08, -1, 1)
    if (clean && chance(s.rng, 0.75 + 0.22 * a.han)) { this.hold(p, 'catch'); return }
    // parry: push it wide of the goal if the hands are strong enough
    const side = Math.abs(b.z - p.z) > 0.15 ? Math.sign(b.z - p.z) : chance(s.rng, 0.5) ? 1 : -1
    const wide = chance(s.rng, 0.45 + 0.35 * a.han), keep = range(s.rng, 0.22, 0.42)
    if (b.y > 1.75 && chance(s.rng, 0.7)) { b.vy = range(s.rng, 4.5, 7); b.vx = -D * range(s.rng, 5, 9); b.vz = side * range(s.rng, 0.5, 3); b.x = p.x - D * 0.05; b.y = Math.max(b.y, 2.2) }
    else if (wide) { b.vx = (Math.abs(b.z) > 2.2 ? -D : D) * sp * keep * 0.55; b.vz = side * sp * keep * 1.35; b.vy = range(s.rng, 0.5, 2.5) }
    else { b.vx = D * sp * keep; b.vz = side * sp * keep * 0.8 + gauss(s.rng) * 2; b.vy = range(s.rng, 0.2, 2) }
    b.wx = b.wy = b.wz = 0
    p.cool = 0.7; s.last = p.i; s.lastTeam = p.team; s.loose = 0
    this.surprise(0.16); this.predOk = false
  }

  // ── challenges on the man in possession ──
  private duels() {
    const s = this.s
    if ((s.tick & 3) !== 0 || s.gkHold > 0) return
    const o = s.p[s.owner], b = s.ball, ao = this.A[o.i]
    for (let k = o.team ? 0 : 11, e = k + 11; k < e; k++) {
      const p = s.p[k]
      if (!p.on || p.cool > 0 || p.react > 0.02 || p.act) continue
      const d = hyp(b.x - p.x, b.z - p.z)
      if (d > 2.4) continue
      const a = this.A[k], tk = s.tm[p.team].tac.tackling
      if (p.slot === 0 && p.x * s.tm[p.team].dir < -36 && d < 1.5) { // keeper smothers at feet
        if (chance(s.rng, 0.13 + 0.2 * a.one)) { if (chance(s.rng, 0.42 + 0.35 * a.one - 0.25 * ao.dri)) { this.hold(p, 'catch'); return } else { p.act = 'dive'; p.at = 0; p.ad = 1; p.ay = 0.2; p.ax = Math.sign(b.z - p.z); p.cool = 1; if (chance(s.rng, 0.12)) this.foul(p, o, 0.5, true); return } }
        continue
      }
      const own = hyp(b.x - o.x, b.z - o.z)
      if (d < 1.15) {
        const go = K.tackle * (0.0035 + 0.0045 * a.agg + 0.0035 * (tk - 1) + 0.02 * smooth(0.7, 1.6, own)) * (p.yel ? 0.7 : 1)
        if (!chance(s.rng, go)) continue
        const behind = Math.cos(angDiff(Math.atan2(o.z - p.z, o.x - p.x), o.yaw))
        const edge = 0.9 * a.tac + 0.25 * a.str + 0.2 * a.ant - 0.75 * ao.dri - 0.25 * ao.bal - 0.2 * ao.str + (own - 0.6) * 1.1 - behind * 0.35
        const win = sig(edge * 2.1 - 0.08), f = clamp(K.foul + 0.16 * (1 - a.tac) + 0.12 * a.agg + 0.08 * (tk - 1) + 0.15 * Math.max(0, behind), 0.08, 0.75)
        const r = rnd(s.rng)
        p.act = 'tackle'; p.at = 0; p.ad = ADUR.tackle!
        p.cool = 0.75
        if (r < win * (1 - f * 0.5)) { this.wonBall(p, o); return }
        if (rnd(s.rng) < f) { this.foul(p, o, 0.25 + 0.5 * rnd(s.rng) + 0.2 * Math.max(0, behind), false); return }
        p.react = 0.45
      } else if (d < 2.3 && hyp(o.vx, o.vz) > 4.5 && chance(s.rng, 0.0045 * (0.5 + a.agg) * (0.5 + 0.5 * tk) * (this.lastMan(p) ? 1.8 : 1))) {
        // slide
        p.act = 'slide'; p.at = 0; p.ad = ADUR.slide!; p.ax = Math.atan2(b.z + b.vz * 0.2 - p.z, b.x + b.vx * 0.2 - p.x); p.yaw = p.ax
        p.vx = Math.cos(p.ax) * 7; p.vz = Math.sin(p.ax) * 7; p.cool = 1.3; p.react = 1.1
        if (chance(s.rng, 0.36 + 0.34 * a.tac - 0.15 * ao.agi)) { this.wonBall(p, o, true); return }
        if (chance(s.rng, 0.42 - 0.15 * a.tac)) { this.foul(p, o, 0.45 + 0.5 * rnd(s.rng), false); return }
      }
    }
  }
  private lastMan(p: PState) { const s = this.s, D = s.tm[p.team].dir; let n = 0; for (let k = p.team * 11 + 1, e = k + 10; k < e; k++) if (s.p[k].on && s.p[k].x * D < p.x * D - 0.5) n++; return n === 0 }
  private wonBall(p: PState, o: PState, slide = false) {
    const s = this.s, b = s.ball
    p.st.tac++; s.tm[p.team].st.tac++; o.st.los++; o.react = 0.35; o.cool = 0.5
    this.emit('tackle', p.team, p.i, o.i, slide ? 1 : 0)
    s.build = 0; s.prevPass = -1; s.assist = -1; s.plan = null; s.passTo = -1; o.act = ''; s.tm[p.team].mom = clamp(s.tm[p.team].mom + 0.02, -1, 1)
    const n = Math.atan2(b.z - o.z, b.x - o.x) + gauss(s.rng) * 0.7, v = slide ? range(s.rng, 4, 9) : range(s.rng, 1.5, 4.5)
    b.vx = Math.cos(n) * v + p.vx * 0.3; b.vz = Math.sin(n) * v + p.vz * 0.3; b.vy = slide ? 1 : 0
    if (slide && chance(s.rng, 0.35)) { o.act = 'fall'; o.at = 0; o.ad = 1.3 }
    const D = s.tm[p.team].dir
    if (p.x * D < -34 && Math.abs(p.z) > 8 && chance(s.rng, 0.5)) { b.vx = -D * range(s.rng, 6, 11); b.vz = Math.sign(p.z) * range(s.rng, 1, 6) } // out for a corner, job done
    else if (chance(s.rng, 0.9 * smooth(21, 28, Math.abs(b.z)))) { b.vz = Math.sign(b.z) * range(s.rng, 5, 9); b.vx = b.vx * 0.5 + D * range(s.rng, 0, 3) } // beside the line he just gets it away from him
    s.owner = -1; s.last = p.i; s.lastTeam = p.team; s.loose = 0; p.cool = slide ? 1 : 0.18; this.predOk = false
  }
  private foul(p: PState, o: PState, sev: number, keeper: boolean) {
    const s = this.s, T = s.tm[p.team], D = T.dir
    p.st.foul++; T.st.foul++
    o.act = 'fall'; o.at = 0; o.ad = ADUR.fall!; s.stop += 6
    const x = s.ball.x, z = s.ball.z
    const pen = x * D < -(HALF_L - 16.5) && Math.abs(z) < 20.16
    this.emit('foul', p.team, p.i, o.i, sev, x, z)
    const dogso = x * D < -22 && Math.abs(z) < 16 && this.lastMan(p)
    const strict = this.set.strict ?? 0.5
    let card = 0
    if (sev > 0.93 || (dogso && !pen && chance(s.rng, 0.6))) card = chance(s.rng, dogso ? 0.8 : 0.22) ? 2 : 1
    else if (dogso || chance(s.rng, 0.03 + (sev - 0.35) * 0.42 * (0.6 + strict))) card = 1
    if (card === 1 && p.yel) card = 3
    if (card) {
      s.stop += 25
      if (card === 1) { p.yel = 1; T.st.yel++; this.emit('yellow', p.team, p.i) }
      else { T.st.red++; if (card === 3) T.st.yel++; this.sendOff(p, card === 3) }
    }
    if (sev > 0.55 && chance(s.rng, 0.035 + 0.05 * (1 - this.A[o.i].nat))) this.injure(o)
    if (pen) { this.emit('penalty', o.team, o.i, p.i); this.setDead('penalty', o.team, (HALF_L - 11) * -D, 0) } else this.setDead('freekick', o.team, x, z)
  }
  sendOff(p: PState, second: boolean) {
    const s = this.s
    p.on = 0; p.st.off = Math.floor(this.time() / 60); this.emit('red', p.team, p.i, -1, second ? 1 : 0); s.tm[p.team].mom -= 0.4
    p.x = 0; p.z = -45
    if (p.slot === 0) { // somebody has to go in goal
      const T = this.set.teams[p.team], gk = T.players.findIndex((q, k) => q.pos === 'GK' && !s.tm[p.team].used.includes(k))
      const outs = s.p.filter(q => q.team === p.team && q.on)
      const o = outs[outs.length - 1]
      if (gk >= 0 && s.tm[p.team].subs < 5) { o.on = 0; o.x = 0; o.z = -45; s.tm[p.team].subs++; s.tm[p.team].used.push(gk); p.ref = gk; p.on = 1; p.yel = 0; p.st = { ...rpS, on: Math.floor(this.time() / 60) }; p.x = -s.tm[p.team].dir * 48; p.z = 0; p.en = 1; this.bind(p); this.emit('sub', p.team, p.i, o.i) }
      else { p.ref = o.ref; p.st = o.st; p.on = 1; p.yel = o.yel; o.on = 0; o.z = -45; p.x = -s.tm[p.team].dir * 48; p.z = 0; this.bind(p) }
    }
  }
  injure(p: PState) { const s = this.s; if (p.inj) return; p.inj = 1; p.act = 'injured'; p.at = 0; p.ad = ADUR.injured!; s.stop += 45; this.emit('injury', p.team, p.i) }
  private offside(p: PState) {
    const s = this.s
    // the assistant can miss a marginal one; VAR looks again only if it ends in a goal
    if (p.offs < 0.32 && chance(s.rng, 0.45)) { s.pend = { team: p.team, p: p.i, kind: 'offside', near: p.offs }; p.offs = 0; return }
    s.tm[p.team].st.off++; this.emit('offside', p.team, p.i, s.last, p.offs)
    this.setDead('freekick', (1 - p.team) as 0 | 1, p.x, p.z)
  }

  // ───────────────────────────── goalkeepers ─────────────────────────────
  private keeper(team: 0 | 1) {
    const s = this.s, p = s.p[team * 11], b = s.ball, D = s.tm[team].dir, a = this.A[p.i]
    if (!p.on || s.owner === p.i) return
    const sh = s.shot
    if (sh && s.p[sh.p].team !== team && !(sh.resolved)) {
      if (p.act !== 'dive') {
        const toLine = (b.x - p.x) * -D * -1 // distance the ball still has to travel to the keeper's plane
        const vx = -b.vx * D
        if (p.react <= 0 && vx > 3) {
          const t = Math.max(0.02, (b.x * D - p.x * D) / vx)
          const zc = b.z + b.vz * t, yc = Math.max(R, b.y + b.vy * t - 0.5 * G * t * t)
          const lat = zc - p.z
          void toLine
          if (Math.abs(lat) > 0.75 || yc > 1.9) {
            // go when leaving it any later would be too late
            const need = Math.min(0.62, 0.16 + Math.abs(lat) * 0.17)
            if (t < need + 0.06 && Math.abs(lat) < 4.4) { p.act = 'dive'; p.at = 0; p.ad = ADUR.dive!; p.ax = Math.sign(lat); p.ay = clamp(yc, 0.15, 2.5); p.az = Math.abs(lat); p.yaw = D > 0 ? 0 : Math.PI }
            else { p.tz = p.z + clamp(lat, -1.6, 1.6); p.tx = p.x; p.ts = 4.6; p.look = 1 }
          } else { p.tz = zc; p.tx = p.x; p.ts = 5; p.look = 1 }
        }
      }
      // does a hand get there?
      const plane = (b.x - p.x) * D, prev = plane - b.vx * D * DT
      if (plane < 0.35 && prev > -0.45 && p.cool <= 0) {
        const t = p.act === 'dive' ? p.at : 0
        const span = 0.62 + (p.act === 'dive' ? smooth(0, 0.5, t) * (1.55 + 0.75 * a.div + 0.25 * a.agi + (this.info(p).height - 188) * 0.012) : 0)
        const lat = Math.abs(b.z - p.z), dirOk = p.act !== 'dive' || Math.sign(b.z - p.z) === p.ax || lat < 0.7
        const h = p.act === 'dive' ? 1.35 + 1.15 * smooth(0, 0.4, t) : 2.15
        const eff = hyp(lat / span, Math.max(0, b.y - 1) / Math.max(0.5, h - 1 + 0.25))
        const sp = speed3(b)
        if (dirOk && eff < 1 && chance(s.rng, clamp(0.975 - eff * 0.42 * (1.3 - a.ref) - Math.max(0, sp - 22) * 0.012, 0.35, 0.99))) { this.saveIt(p, sp, lat); return }
        else if (dirOk && eff < 1.1) p.cool = 0.4 // beaten: got near it but not enough
      }
      return
    }
    if (p.act === 'dive') return
    if (s.tick % 3) return
    // sweep, claim or hold the line
    const own = s.owner
    const box = -(HALF_L - 16.5)
    if (own < 0 && !(s.passTo >= 0 && s.p[s.passTo].team === team && s.lastTeam === team)) {
      this.predict(); this.intercept(p.i, 2.5)
      const mt = this.it[p.i], mx = this.ix[p.i] * D
      if (mt < 3.4 && mx < box + 9 + 8 * a.one) {
        let ot = 99; for (let k = team ? 0 : 11, e = k + 11; k < e; k++) { if (!s.p[k].on) continue; this.intercept(k, 2.1); ot = Math.min(ot, this.it[k]) }
        const box1 = mx < box && Math.abs(this.iz[p.i]) < 19
        const bold = (box1 ? 0.22 : -0.25) + 0.25 * a.dec - (1 - a.aer) * (this.py[Math.min(PN - 1, Math.round((mt + (s.tick - this.pt0) * DT) / PSTEP))] > 1.5 ? 0.3 : 0)
        if (mt < ot + bold && s.lastTeam !== team) { p.tx = this.ix[p.i]; p.tz = this.iz[p.i]; p.ts = 9; p.look = 1; return }
      }
    }
    const bx = b.x * D, bz = b.z * D
    const d = hyp(bx + HALF_L, bz)
    if (own >= 0 && s.p[own].team !== team && bx < -30 && Math.abs(bz) < 15) { // one-on-one?
      let cover = 0; for (let k = team * 11 + 1, e = k + 10; k < e; k++) { const q = s.p[k]; if (q.on && segDist(q.x, q.z, b.x, b.z, -HALF_L * D, 0).d < 2.2 && q.x * D < bx) cover++ }
      if (!cover && d < 19) { const r = clamp(d * (0.35 + 0.3 * a.one), 2, 11), u = d || 1; p.tx = (-HALF_L + ((bx + HALF_L) / u) * r) * D; p.tz = ((bz / u) * r) * D; p.ts = 6.5; p.look = 1; return }
    }
    const out = clamp(d * 0.075, 0.6, 3.4) + smooth(45, 85, d) * (6 + 5 * s.tm[team].tac.line)
    const u = d || 1
    p.tx = (-HALF_L + ((bx + HALF_L) / u) * out + 0.2) * D; p.tz = clamp((bz / u) * out * (1.02 + 0.1 * (1 - a.gkp)), -3.4, 3.4) * D + (1 - a.gkp) * 0.35 * Math.sin(s.tick * 0.013)
    p.ts = d < 35 ? 4.2 : 2.6; p.look = 1
  }
  private keeperFeet(p: PState, pr: number) {
    const s = this.s
    if (pr > 0.9) { this.plan(p.i, 'long', -1, 5 * s.tm[p.team].dir, 1, gauss(s.rng) * 16, 0, 1, 0, 1, 3); return }
    this.keeperDistribute(p, true)
  }
  private keeperDistribute(p: PState, feet = false) {
    const s = this.s, T = s.tm[p.team], D = T.dir, a = this.A[p.i], t = T.tac
    let bk = -1, bu = -9, long = 0
    for (let k = p.team * 11 + 1, e = k + 10; k < e; k++) {
      const m = s.p[k]; if (!m.on) continue
      const d = hyp(m.x - p.x, m.z - p.z), open = this.nearestOpp(p.team, m.x, m.z)
      if (d < 6) continue
      const far = d > 32 ? 1 : 0
      const u = far ? 0.12 + 0.3 * (t.passing === 2 ? 1 : 0) + open * 0.02 + this.A[k].hea * 0.3 + (m.x * D) * 0.002 + rnd(s.rng) * 0.35 - (t.passing === 0 ? 0.25 : 0) : Math.min(1, open / 9) * 0.85 + clamp(this.lane(p, m.x, m.z, 13, k), -0.5, 0.8) * 0.4 - 0.1 + rnd(s.rng) * 0.2 - (t.passing === 2 ? 0.2 : 0)
      if (u > bu) { bu = u; bk = k; long = far }
    }
    if (bk < 0) bk = p.team * 11 + 10
    const m = s.p[bk], d = hyp(m.x - p.x, m.z - p.z)
    if (long) this.plan(p.i, 'long', bk, clamp(m.x + D * 2, -50, 50), 1.6, m.z, 0, 1, 0, 0, 0)
    else if (feet || d < 16) this.plan(p.i, 'pass', bk, m.x + m.vx * 0.5, 0, m.z + m.vz * 0.5, groundSpeed(d, 7), 0, 0, 0, 0)
    else this.plan(p.i, 'gkthrow', bk, m.x + m.vx * 0.6, 0.4, m.z + m.vz * 0.6, 0, 1, 0, 0, 0)
    void a
  }

  // ───────────────────────────── off the ball ─────────────────────────────
  private marked = new Int8Array(N)
  private think(team: 0 | 1) {
    const s = this.s, T = s.tm[team], O = s.tm[1 - team], D = T.dir, b = s.ball
    const bx = clamp(b.x, -HALF_L, HALF_L) * D, bz = clamp(b.z, -HALF_W, HALF_W) * D
    const has = s.owner >= 0 ? s.p[s.owner].team === team : s.lastTeam === team
    T.att = clamp(T.att + (has ? (T.tac.passing === 2 ? 0.095 : 0.075) : -0.105 * (1 - (T.tac.mentality > 0 ? 0.27 : 0.2) * T.tac.mentality)), 0, 1) // men committed forward take longer to get back
    const want = lineTarget(T.tac, bx, T.att)
    T.line += clamp(want - T.line, -0.75, 0.5)
    this.updateOffLine(team)
    const off = team * 11
    // loose ball: work out who gets there first
    let ch = -1
    if (s.owner < 0) {
      this.predict()
      let bt = 99, second = -1, st = 99
      for (let k = off + 1; k < off + 11; k++) { const p = s.p[k]; if (!p.on || p.act === 'fall' || p.inj) continue; if (p.offs > 0 && k !== s.passTo) continue; this.intercept(k, 2.25); const v = this.it[k] - (k === s.passTo ? 0.55 : 0); if (v < bt) { second = ch; st = bt; bt = v; ch = k } else if (v < st) { st = v; second = k } }
      if (ch >= 0) { const p = s.p[ch]; p.tx = this.ix[ch]; p.tz = this.iz[ch]; const d = hyp(p.tx - p.x, p.tz - p.z); p.ts = this.it[ch] > 0.05 ? clamp((d / Math.max(0.08, this.it[ch])) * 1.25, 3.5, 11) : 10; if (s.passTo !== ch) p.ts = 11; p.look = d < 6 ? 1 : 0 }
      if (second >= 0 && !has && st < 1.6) { const p = s.p[second]; p.tx = this.ix[second] - D * 1.5; p.tz = this.iz[second]; p.ts = 9; p.look = 1; this.marked[second] = 1 } else second = -1
      s.chase[team] = ch
      if (has || T.att > 0.5) this.attack(team, bx, bz, ch); else this.defend(team, bx, bz, ch, second)
      return
    }
    s.chase[team] = -1
    if (has) this.attack(team, bx, bz, s.owner)
    else this.defend(team, bx, bz, -1, -1)
    void O
  }
  private go(p: PState, x: number, z: number, urgency: number, look: number) {
    const d = hyp(x - p.x, z - p.z)
    if (d < 1.1 && hyp(p.vx, p.vz) < 1.2) { p.ts = 1; p.look = 1; return }
    p.tx = x; p.tz = z
    p.ts = K.move * (d < 2 ? 1.3 + 0.8 * urgency : d < 6 ? 1.9 + 2 * urgency : d < 14 ? 3 + 2.6 * urgency : 4.4 + 2.9 * urgency)
    p.look = look && d < 12 ? 1 : 0
  }
  private attack(team: 0 | 1, bx: number, bz: number, skip: number) {
    const s = this.s, T = s.tm[team], t = T.tac, D = T.dir, own = s.owner >= 0 && s.p[s.owner].team === team ? s.p[s.owner] : null
    const line = Math.max(T.offLine, bx, 0)
    const slots = layout(t)
    const calm = own ? this.pressure(own.i) < 0.8 : false
    // a side that plays long, against one that runs up to press: the front men go early, into the grass the press has left
    const over = t.passing === 2 && s.tm[1 - team].tac.press === 2 ? 0.3 * smooth(22, -6, bx) : 0
    const grass = behind(s.tm[1 - team].tac, t), brk = t.counter * smooth(8, 2, s.build) * (1 + 0.2 * grass) // the seconds after winning the ball, when they are still spread out
    for (let k = team * 11 + 1, e = team * 11 + 11; k < e; k++) {
      const p = s.p[k]; if (!p.on || k === skip || p.act === 'fall' || p.inj === 2) continue
      if ((k + (s.tick / 6 | 0)) % 2) { if (p.run <= 0) continue }
      const sl = slots[p.slot], a = this.A[k]
      shape(sl, t, bx, bz, T.att, T.line, this.o2)
      let x = this.o2[0], z = this.o2[1]
      const X = p.x * D, Z = p.z * D
      // runs in behind
      if (p.run > 0) {
        const early = (s.plan !== null && s.plan.to === k) || (own !== null && own.think < 0.3 && chance(s.rng, 0.3 * (1.35 - a.ant)))
        const hold = X > line - 0.35 && s.passTo !== k && !early
        const tx = hold ? line - 0.25 + (1 - a.ant) * 0.45 * Math.sin(k * 7.1 + s.tick * 0.05) : Math.min(48, p.rx)
        p.tx = tx * D; p.tz = p.rz * D; p.ts = hold ? 4.5 : this.top(k); p.look = 0
        continue
      }
      const up = farUp(sl), out = farOut(sl), told = sl.mv ? sl.mv[4] : 0 // where his orders take him, and whether he is told to run or to stay
      const fwd = up > 0.65 || (up > (t.mentality > 1 ? 0.4 : 0.55) && t.mentality > 0)
      const wide = Math.abs(out) > 0.6
      if (own && T.att > 0.55 - 0.3 * Math.max(brk, over) && (calm || bx > 25 || brk > 0.5 || over > 0)) {
        const sup = hyp(own.x - p.x, own.z - p.z)
        let rate = fwd ? 0.022 + 0.03 * a.ant + 0.012 * a.pac : up > 0.35 || told > 0 ? 0.008 + 0.012 * a.wor : 0
        if ((sl.pos === 'LB' || sl.pos === 'RB' || sl.pos === 'LM' || sl.pos === 'RM') && wide && Math.sign(bz) === Math.sign(out) && bx > X - 4 && bx < 38) rate = 0.03 * (1 + 0.25 * t.mentality + 0.4 * Math.max(0, t.focus)) * a.sta * 1.6
        rate *= K.runs * (told > 0 ? 1.8 : told < 0 ? 0.15 : 1) * (1 + 0.1 * t.mentality + (up > 0.35 ? 1.6 * brk + over + 0.5 * grass : 0)) // the back line stays at home when the others break
        if (sup < 45 && X > line - 16 - 10 * brk && p.en > 0.3 && chance(s.rng, rate)) {
          p.run = range(s.rng, 1.6, 2.9)
          p.rx = line > 31 ? range(s.rng, 42, 48.5) : Math.min(47, line + 12 + rnd(s.rng) * 6)
          p.rz = wide && !fwd ? Math.sign(out) * 29 : wide && chance(s.rng, 0.45) ? Math.sign(out) * 24 : clamp(Z * 0.6 + range(s.rng, -7, 7), -20, 20)
          continue
        }
      }
      // box occupation when the ball is wide and high
      if (bx > 30 && Math.abs(bz) > 11 && (fwd || (up > 0.5 && t.mentality >= 0)) && Math.sign(out || -bz) !== (wide ? Math.sign(bz) : 9)) {
        const spot = sl.pos === 'ST' ? [46.5, Math.sign(bz) * 2.2] : wide ? [45.5, -Math.sign(bz) * 6] : [40.5, -Math.sign(bz) * 1]
        x = Math.min(spot[0], Math.max(line - 0.2, bx - 0.5)); z = spot[1]
        this.go(p, x * D, z * D, 1.2, 1); continue
      }
      // support: look around the shape position for a spot that is open and can be found by the passer
      const near = own ? hyp(own.x - p.x, own.z - p.z) : 99
      let bu = -9, qx = x, qz = z
      const rad = near < 25 ? 6 : 3.5
      for (let c = 0; c < 6; c++) {
        const an = c * 1.2566 + (k % 5), r = c === 5 ? 0 : rad
        const cx = clamp(x + Math.cos(an) * r, -48, Math.max(line - 0.3, -10)), cz = clamp(z + Math.sin(an) * r, -32.5, 32.5)
        const wx = cx * D, wz = cz * D
        const open = Math.min(8, this.nearestOpp(team, wx, wz))
        let u = open * 0.11 + value(cx, cz) * 5 - hyp(wx - p.x, wz - p.z) * 0.022 - r * 0.03
        if (own && near < 32) u += clamp(this.lane(own, wx, wz, 13, k), -0.4, 0.6) * 0.75
        for (let q = team * 11 + 1; q < team * 11 + 11; q++) if (q !== k && s.p[q].on) { const d = hyp(s.p[q].x - wx, s.p[q].z - wz); if (d < 8) u -= (8 - d) * 0.06 }
        if (u > bu) { bu = u; qx = cx; qz = cz }
      }
      // hysteresis keeps players from twitching between equal options
      if (hyp(p.tx - qx * D, p.tz - qz * D) < 2.2) { qx = p.tx * D; qz = p.tz * D }
      if (qx > line - 0.2) qx = line - 0.3
      this.go(p, qx * D, qz * D, clamp(0.35 + 0.3 * t.tempo + (up > 0.35 ? t.counter * smooth(5, 0, s.build) : 0) + (X < bx - 28 && fwd ? 0.6 : 0), 0, 1.4), 1)
    }
  }
  private defend(team: 0 | 1, bx: number, bz: number, skip: number, skip2: number) {
    const s = this.s, T = s.tm[team], t = T.tac, D = T.dir, slots = layout(t), off = team * 11
    const own = s.owner >= 0 ? s.p[s.owner] : null
    const oOff = team ? 0 : 11
    this.marked.fill(0)
    // who presses the ball
    let p1 = -1, p2 = -1
    if (own) {
      const ph = pressHeight(t) + clamp((s.build - 9) * 1.7, 0, 46) // nobody lets a side pass it around at the back for ever
      const fx = own.x + own.vx * 0.35, fz = own.z + own.vz * 0.35
      let a1 = 99, a2 = 99
      for (let k = off + 1; k < off + 11; k++) { const p = s.p[k]; if (!p.on || p.act === 'fall' || p.act === 'slide' || p.inj) continue; let v = this.tTo(k, fx, fz); if (p.x * D > own.x * D + 1) v += 0.35; if (k === p.mark) v -= 0.2; if (v < a1) { a2 = a1; p2 = p1; a1 = v; p1 = k } else if (v < a2) { a2 = v; p2 = k } }
      const X = own.x * D, tired = p1 >= 0 ? s.p[p1].en : 1
      const held = s.gkHold > 0, active = !held && (X < ph || X < -18 || this.pressure(own.i) > 0.3) // the ball is in the keeper's hands: nobody may go near him
      if (p1 >= 0) {
        const p = s.p[p1], gx = -HALF_L * D - fx, gz = -fz * 0.9, gl = hyp(gx, gz) || 1
        const d = hyp(own.x - p.x, own.z - p.z)
        // jockey: arrive quickly, then stand a stride off and wait for the moment
        const bite = hyp(s.ball.x - own.x, s.ball.z - own.z) > 1.15 || Math.cos(angDiff(own.yaw, Math.atan2(gz, gx))) < -0.2 || (s.tick + p1 * 37) % 200 < 26 + 22 * t.tackling + (t.press === 2 ? 32 : 24 * t.press)
        let gap = active ? (bite ? 0.55 : X < -36 ? K.gap * 0.62 : K.gap) : held ? 11 : 5.5
        p.tx = fx + (gx / gl) * gap; p.tz = fz + (gz / gl) * gap
        p.ts = active ? (d > 4 ? this.top(p1) * (0.9 + 0.1 * tired) : Math.max(3.4, hyp(own.vx, own.vz) + 1.6)) : 4
        p.look = d < 5 ? 1 : 0; this.marked[p1] = 1
      }
      if (p2 >= 0 && ((t.press === 2 && active) || (X < -26 && Math.abs(own.z) < 24))) {
        const p = s.p[p2], gx = -HALF_L * D - own.x, gz = -own.z, gl = hyp(gx, gz) || 1
        p.tx = own.x + (gx / gl) * (t.press === 2 ? 2.6 : 4.2); p.tz = own.z + (gz / gl) * (t.press === 2 ? 2.6 : 4.2); p.ts = t.press === 2 ? 7.2 : 6.6; p.look = 1; this.marked[p2] = 1
      }
    }
    // zones with man-orientation: take the most dangerous opponents first
    const deep = bx < -8
    for (let r = 0; r < 10; r++) {
      let o = -1, ov = -1
      for (let k = oOff + 1; k < oOff + 11; k++) { if (this.marked[k] || !s.p[k].on || k === s.owner) continue; const q = s.p[k]; const v = value(-(q.x + q.vx * 0.4) * D, -q.z * D); if (v > ov) { ov = v; o = k } }
      if (o < 0) break
      this.marked[o] = 1
      const q = s.p[o], QX = q.x * D, QZ = q.z * D
      if (QX > bx + 24 && !deep) continue
      let m = -1, md = deep ? 13 : 10
      for (let k = off + 1; k < off + 11; k++) {
        if (this.marked[k] || !s.p[k].on || k === skip || k === skip2 || s.p[k].act === 'fall' || (bx < -14 && farUp(slots[s.p[k].slot], false) > (t.mentality === 2 ? 0.55 : t.mentality === 1 ? 0.75 : 0.9) && t.mentality > -2)) continue
        shape(slots[s.p[k].slot], t, bx, bz, T.att * 0.5, T.line, this.o2)
        const d = hyp(this.o2[0] - QX, this.o2[1] - QZ) * 0.65 + hyp(s.p[k].x * D - QX, s.p[k].z * D - QZ) * 0.45
        if (d < md) { md = d; m = k }
      }
      if (m < 0) continue
      this.marked[m] = 1
      const p = s.p[m], db = hyp(q.x - s.ball.x, q.z - s.ball.z)
      // nobody tracks perfectly: a run has to be noticed, and far-side men are only checked now and then
      if (q.run > 0) {
        if (p.mark !== 100 + o) { p.mark = 100 + o; p.think = K.lag * lerp(0.95, 0.35, this.A[m].ant * 0.6 + this.A[m].con * 0.4) * (0.6 + 0.8 * rnd(s.rng)) * (1 + 0.5 * smooth(0.6, 0.3, p.en)) }
        if (p.think > 0) continue
      } else { p.mark = o; if (db > 9 && chance(s.rng, 0.62 - 0.2 * this.A[m].con)) continue }
      shape(slots[p.slot], t, bx, bz, T.att * 0.5, T.line, this.o2)
      const beyond = QX > bx + 2 && QX > -20 // behind the ball: screen him, don't sit on him
      const tight = clamp(K.tight - 0.5 + db * 0.13 + (1 - this.A[m].pos) * 1.6 - (QX < -36 ? 0.7 : 0) + 0.5 + (beyond ? 2.5 - t.press : 0), 0.8, 7)
      const gx = -HALF_L - QX, gz = -QZ * 0.9, gl = hyp(gx, gz) || 1
      const lead = 0.35
      let mx = QX + q.vx * D * lead + (gx / gl) * tight, mz = QZ + q.vz * D * lead + (gz / gl) * tight
      const w = QX < -28 ? 0.92 : beyond ? 0.2 + 0.16 * t.press : K.zone + 0.08 * t.press
      mx = lerp(this.o2[0], mx, w); mz = lerp(this.o2[1], mz, w)
      const def = farUp(slots[p.slot], false) < 0.2
      if (def) { // the back line holds together and only drops for a runner
        const run = -q.vx * D
        if (mx < T.line - 1 && run < 4 && QX > T.line - 1) mx = T.line
        if (mx > T.line + 7) mx = T.line + 7
      }
      this.go(p, clamp(mx, -50, 48) * D, clamp(mz, -33, 33) * D, (QX < -20 || hyp(q.vx, q.vz) > 5 ? 1.25 : 0.55) + 0.1 * t.press, 1)
    }
    for (let k = off + 1; k < off + 11; k++) {
      const p = s.p[k]; if (this.marked[k] || !p.on || k === skip || k === skip2 || p.act === 'fall') continue
      shape(slots[p.slot], t, bx, bz, T.att * 0.5, T.line, this.o2)
      const behind = p.x * D > this.o2[0] + 6
      this.go(p, this.o2[0] * D, this.o2[1] * D, (behind ? 0.5 + 0.6 * this.A[k].wor : 0.45) * (t.mentality > 0 && farUp(slots[p.slot], false) > 0.35 ? 1 - 0.25 * t.mentality : 1), 1) // the more a side attacks, the less its front men run back
    }
    if (own && s.gkHold > 0) for (let k = off + 1; k < off + 11; k++) { // whoever still stands in front of him walks away, so that he can kick it
      const p = s.p[k]; if (p.on && !p.act && hyp(p.x - own.x, p.z - own.z) < 8) { p.tx = Math.min(p.x * D, own.x * D - 10) * D; p.tz = p.z + (p.z >= own.z ? 2 : -2); p.ts = 4.8; p.look = 1 }
    }
  }

  // ───────────────────────────── locomotion ─────────────────────────────
  private moveAll() {
    const s = this.s, b = s.ball
    // what the plan costs in legs: a fast game and a hard press tire a side, a slow one spares it
    const legs = (t: Tactics) => (t.tempo === 2 ? 1.12 : t.tempo === 0 ? 0.88 : 1) * (t.press === 2 ? 1.05 : t.press === 0 ? 0.95 : 1) * (t.mentality > 0 ? 1 + 0.04 * t.mentality : 1) * (t.line === 2 ? 1.07 : 1), work = [legs(s.tm[0].tac), legs(s.tm[1].tac)]
    for (let i = 0; i < N; i++) {
      const p = s.p[i]; if (!p.on) continue
      const a = this.A[i]
      if (p.act === 'fall' || p.act === 'injured') { p.vx *= 0.9; p.vz *= 0.9; p.x += p.vx * DT; p.z += p.vz * DT; continue }
      if (p.act === 'slide') { const k = p.at < 0.5 ? 0.985 : 0.9; p.vx *= k; p.vz *= k; p.x += p.vx * DT; p.z += p.vz * DT; continue }
      if (p.act === 'dive') { const f = p.at < 0.5 ? 1 : 0.85; if (p.at < 0.05) { p.vz = p.ax * Math.min(3.2, p.az * 1.6); p.vx = 0 } p.vx *= f; p.vz *= f * 0.985; p.z += p.vz * DT * 0.35 + p.ax * diveOff(p.az) * (diveUp(p.at, p.ad) - diveUp(p.at - DT, p.ad)); continue } // he gets up where he landed
      let dx = p.tx - p.x, dz = p.tz - p.z
      const d = hyp(dx, dz), top = this.top(i)
      let want = Math.min(p.ts, top)
      const sp = hyp(p.vx, p.vz)
      // facing restricts speed: nobody sprints backwards
      const mv = Math.atan2(dz, dx)
      const wantYaw = p.look && (want < 5.2 || d < 1.5) ? Math.atan2(b.z - p.z, b.x - p.x) : d > 0.3 ? mv : Math.atan2(b.z - p.z, b.x - p.x)
      if (!(s.plan && s.plan.i === i)) { const rate = lerp(9.5, 4.6, clamp(sp / 8, 0, 1)) * (0.8 + 0.4 * a.agi) * DT; p.yaw += clamp(angDiff(p.yaw, wantYaw), -rate, rate) }
      if (d > 0.5) { const back = Math.abs(angDiff(p.yaw, mv)); if (back > 0.9) want = Math.min(want, lerp(6, 3.9, smooth(0.9, 2.4, back))) }
      const dec = 6.4 + 1.6 * a.bal
      want = Math.min(want, Math.sqrt(2 * dec * 0.8 * Math.max(0, d - 0.05)))
      if (d > 0.02) { dx = (dx / d) * want; dz = (dz / d) * want } else dx = dz = 0
      let ax = dx - p.vx, az = dz - p.vz
      const al = hyp(ax, az)
      const speeding = dx * p.vx + dz * p.vz > sp * sp - 0.01
      const lim = (speeding ? this.acc[i] * (1.08 - 0.8 * clamp(sp / top, 0, 1)) + 0.6 : dec + 1.2 * a.agi) * DT
      if (al > lim) { ax *= lim / al; az *= lim / al }
      p.vx += ax; p.vz += az
      p.x += p.vx * DT; p.z += p.vz * DT
      const v = hyp(p.vx, p.vz)
      p.st.dist += v * DT
      // energy: standing costs almost nothing, sprinting a lot
      const f = v / 9
      const press = work[p.team]
      p.en = Math.max(0.05, p.en - (0.000016 + 0.00062 * f * f * f) * press * (1.55 - 0.85 * a.sta) * DT)
      p.burst = clamp(p.burst + (v > 6.6 ? -0.055 - 0.05 * (1 - a.sta) : 0.05 + 0.05 * a.nat) * DT, 0, 1)
      p.x = clamp(p.x, -HALF_L - 4, HALF_L + 4); p.z = clamp(p.z, -HALF_W - 4, HALF_W + 4)
    }
    // bodies take up room
    if (s.tick % 4 === 0) for (let i = 0; i < N; i++) { const p = s.p[i]; if (!p.on) continue; for (let j = i + 1; j < N; j++) { const q = s.p[j]; if (!q.on) continue; const x = q.x - p.x, z = q.z - p.z; if (x > 0.7 || x < -0.7 || z > 0.7 || z < -0.7) continue; const d = hyp(x, z) || 0.01; if (d < 0.62) { const o = ((0.62 - d) / d) * 0.42, wi = this.A[j].str + 0.4, wj = this.A[i].str + 0.4, w = wi + wj; p.x -= x * o * (wi / w) * 2; p.z -= z * o * (wi / w) * 2; q.x += x * o * (wj / w) * 2; q.z += z * o * (wj / w) * 2 } } }
    if (s.phase === 'play' && s.tick % 600 === 0) for (const p of s.p) if (p.on && !p.inj && p.slot && chance(s.rng, 0.000055 * (1 + 3.5 * smooth(0.6, 0.25, p.en)) * (1.4 - 0.8 * this.A[p.i].nat))) this.injure(p)
  }
  private refMove() {
    const r = this.s.ref, b = this.s.ball
    const tx = clamp(b.x * 0.86, -44, 44) - Math.sign(b.x || 1) * 5, tz = clamp(b.z * 0.55 + 9, -24, 24)
    const dx = tx - r.x, dz = tz - r.z, d = hyp(dx, dz), w = Math.min(6.4, d * 0.55)
    const vx = d > 1.5 ? (dx / d) * w : 0, vz = d > 1.5 ? (dz / d) * w : 0
    r.vx += clamp(vx - r.vx, -0.07, 0.07); r.vz += clamp(vz - r.vz, -0.07, 0.07)
    r.x += r.vx * DT; r.z += r.vz * DT
    const y = hyp(r.vx, r.vz) > 3 ? Math.atan2(r.vz, r.vx) : Math.atan2(b.z - r.z, b.x - r.x)
    r.yaw += clamp(angDiff(r.yaw, y), -5 * DT, 5 * DT)
  }

  // ───────────────────────────── laws of the game ─────────────────────────────
  private outOfPlay(): boolean {
    const s = this.s, b = s.ball
    if (isGoal(b)) { this.goal(); return true }
    const ox = Math.abs(b.x) > HALF_L + R, oz = Math.abs(b.z) > HALF_W + R
    if (!ox && !oz) return false
    if (ox && Math.abs(b.x) < HALF_L + NET_DEPTH && Math.abs(b.z) < GOAL_HALF && b.y < GOAL_H) return false
    const last = s.last >= 0 ? s.p[s.last].team : 0
    if (s.shot && !s.shot.resolved) { this.emit('miss', s.p[s.shot.p].team, s.shot.p, -1, s.shot.xg); s.shot.resolved = 1 }
    if (ox) {
      const side = b.x > 0 ? 1 : -1
      const defending: 0 | 1 = s.tm[0].dir === side ? 1 : 0
      if (last === defending) { s.tm[1 - defending].st.cor++; this.emit('corner', 1 - defending, -1); this.setDead('corner', (1 - defending) as 0 | 1, side * (HALF_L - 0.3), Math.sign(b.z || 1) * (HALF_W - 0.3)) }
      else { this.emit('goalkick', defending); this.setDead('goalkick', defending, side * (HALF_L - 5.5), Math.sign(b.z || 1) * 5) }
    } else { this.emit('throw', 1 - last); this.setDead('throw', (1 - last) as 0 | 1, clamp(b.x, -HALF_L + 1, HALF_L - 1), Math.sign(b.z) * HALF_W) }
    return true
  }
  private goal() {
    const s = this.s, side = s.ball.x > 0 ? 1 : -1
    const team: 0 | 1 = s.tm[0].dir === side ? 0 : 1
    // whose goal?
    let sc = s.shot && s.p[s.shot.p].team === team ? s.shot.p : s.last, og = 0
    if (sc < 0) sc = team * 11 + 9
    // a shot that was going in stays the shooter's goal, even when it goes in off the goalkeeper or a defender
    const h = s.hit; if (s.p[sc].team !== team && h && s.p[h.p].team === team && (h.on || s.p[sc].slot === 0) && this.time() - h.t < 5) sc = h.p
    if (s.p[sc].team !== team) og = 1
    s.shot = null; s.owner = -1; s.plan = null
    const var_ = s.pend && s.pend.team === team
    s.phase = var_ ? 'var' : 'goal'; s.pt = 0
    if (var_) { this.emit('goal?', team, sc, s.assist, og); this.emit('var', team, sc, s.pend!.p, s.pend!.near); s.pend!.kind = 'offside'; (s.pend as any).sc = sc; s.stop += 60; return }
    this.award(team, sc, og)
  }
  private award(team: 0 | 1, sc: number, og: number) {
    const s = this.s, T = s.tm[team]
    T.score++; s.stop += 40
    if (!og) { const p = s.p[sc], h = s.hit?.p === sc ? s.hit : null; if (!h) { p.st.sho++; T.st.sho++ } if (!h?.c) { p.st.sot++; T.st.sot++ } s.hit = null // every goal is a shot on target
      p.st.g++; if (s.assist >= 0 && s.assist !== sc && s.p[s.assist].team === team) s.p[s.assist].st.as++ }
    s.p[(1 - team) * 11].st.conc++
    T.mom = clamp(T.mom + 0.5, -1, 1); s.tm[1 - team].mom = clamp(s.tm[1 - team].mom - 0.3, -1, 1)
    this.emit('goal', team, sc, og ? -1 : s.assist, og)
    const by = s.p[sc].team === team ? sc : team * 11 + 9
    const cx = clamp(s.ball.x * 0.8, -46, 46), cz = (s.p[by].z > 0 ? 1 : -1) * 28
    for (const p of s.p) { p.run = 0; if (!p.on) continue; if (p.act === 'fall' || p.act === 'dive') continue; p.act = '' ; if (p.team === team) { if (p.i === by) { p.tx = cx; p.tz = cz; p.ts = 6.5; p.look = 0 } else if (p.slot) { p.tx = cx - Math.sign(cx) * (1 + (p.i % 4) * 0.7); p.tz = cz - Math.sign(cz) * (1 + (p.i % 3) * 0.8); p.ts = 5.6 + (p.i % 3); p.look = 0 } } else { p.tx = p.x * 0.8; p.tz = p.z * 0.9; p.ts = 1.3; p.act = 'despair'; p.at = -(p.i % 5) * 0.2; p.ad = ADUR.despair! } }
    s.kickTeam = (1 - team) as 0 | 1
  }
  private goalStep() {
    const s = this.s, b = s.ball
    stepBall(b, PHYS_DT, this.set.wet); stepBall(b, PHYS_DT, this.set.wet)
    if (s.phase === 'var') {
      for (const p of s.p) { p.ts = Math.min(p.ts, 1.4) }
      if (s.pt > 14) {
        const pd = s.pend as any
        if (pd.near > 0.03) { s.tm[pd.team].st.off++; this.emit('varno', pd.team, pd.sc, pd.p, pd.near); s.phase = 'dead'; this.setDead('freekick', (1 - pd.team) as 0 | 1, s.ball.x * 0.8, s.ball.z) }
        else { this.emit('varyes', pd.team, pd.sc); s.phase = 'goal'; s.pt = 6; this.award(pd.team, pd.sc, 0) }
        s.pend = null
      }
      return
    }
    for (const p of s.p) if (p.on && !p.act && p.team !== s.kickTeam && hyp(p.tx - p.x, p.tz - p.z) < 1.4 && s.pt < 14) { p.act = 'celebrate'; p.at = 0; p.ad = 16 - s.pt }
    if (s.pt > 32) { s.pend = null; this.setDead('kickoff', s.kickTeam, 0, 0) }
  }

  /** stop play and organise a restart */
  setDead(kind: Dead['kind'], team: 0 | 1, x: number, z: number) {
    const s = this.s, T = s.tm[team], D = T.dir
    if (s.phase === 'play' && s.shot && !s.shot.resolved) s.shot = null
    s.phase = 'dead'; s.pt = 0; s.owner = -1; s.plan = null; s.passTo = -1; s.gkHold = 0; s.shot = null; s.build = 0
    if (kind !== 'freekick' && kind !== 'penalty') s.pend = null
    const min = { kickoff: 6, throw: 13, corner: 32, goalkick: 28, freekick: 25, penalty: 40, drop: 4 }[kind] * (T.tac.timewaste ? 1.5 : 1) * (T.tac.tempo === 2 ? 0.8 : 1)
    let taker = -1
    const st = this.set.teams[team], X = x * D
    const by = (f: (p: PState) => number) => { let m = -1e9, r = -1; for (let k = team * 11, e = k + 11; k < e; k++) { const p = s.p[k]; if (!p.on || p.inj) continue; const v = f(p); if (v > m) { m = v; r = k } } return r < 0 ? team * 11 : r }
    if (kind === 'goalkick') taker = s.p[team * 11].inj ? by(p => -hyp(p.x - x, p.z - z)) : team * 11
    else if (kind === 'throw') taker = by(p => (p.slot === 0 ? -99 : -hyp(p.x - x, p.z - z) + (Math.abs(this.slotOf(p).z) > 0.7 ? 6 : 0)))
    else if (kind === 'corner') taker = by(p => (p.slot === 0 ? -9 : (st.cornerTaker !== undefined && p.ref === st.cornerTaker ? 9 : 0) + this.A[p.i].cro - (this.slotOf(p).pos === 'CB' || this.slotOf(p).pos === 'ST' ? 0.5 : 0)))
    else if (kind === 'penalty') taker = by(p => (p.slot === 0 ? -9 : (st.penTaker !== undefined && p.ref === st.penTaker ? 9 : 0) + this.A[p.i].fin * 0.6 + this.A[p.i].com * 0.6))
    else if (kind === 'freekick') taker = X > 14 ? by(p => (p.slot === 0 ? -9 : (st.fkTaker !== undefined && p.ref === st.fkTaker ? 9 : 0) + this.A[p.i].fk)) : by(p => (p.slot === 0 && X > -36 ? -99 : -hyp(p.x - x, p.z - z)))
    else taker = by(p => this.slotOf(p).x + (p.slot ? 0 : -9))
    if (s.so) taker = this.soTaker(team)
    s.dead = { kind, team, x, z, t: 0, min: kind === 'freekick' && X > 14 ? min + 13 : min, taker, ready: 0, dir: D }
    for (const p of s.p) { p.run = 0; p.offs = 0; p.mark = -1; if (p.act !== 'fall' && p.act !== 'injured' && p.act !== 'slide' && p.act !== 'dive') p.act = '' }
    this.predOk = false
  }
  private deadStep() {
    const s = this.s, d = s.dead!, b = s.ball
    d.t += DT
    if (d.t < 1.1 && !s.so) { stepBall(b, PHYS_DT, this.set.wet); stepBall(b, PHYS_DT, this.set.wet); if (d.t < 0.4) return }
    else if (d.t < 1.2 || !d.ready) {
      if (s.subQ.length) this.applySubs()
      if (!d.ready) { d.ready = 1; b.x = d.x; b.z = d.z; b.y = R; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0 }
    }
    if (d.kind === 'throw' && d.ready) { const k = s.p[d.taker]; if (hyp(k.x - d.x, k.z - d.z) < 1.2) { b.x = k.x + Math.cos(k.yaw) * 0.2; b.z = k.z + Math.sin(k.yaw) * 0.2; b.y = 1.95; b.vx = b.vy = b.vz = 0 } }
    if (s.tick % 6 === 0) { this.placeDead(d); if (!d.ready) for (const p of s.p) p.ts = Math.min(p.ts, 5) }
    const k = s.p[d.taker]
    // the man over the ball has gone off or been hurt: somebody else takes it. If there is nobody better he takes it himself, or play would never start again
    if (!k.on || (k.inj && !d.hurt)) { this.setDead(d.kind, d.team, d.x, d.z); if (s.p[s.dead!.taker].inj) s.dead!.hurt = 1; return }
    if (s.plan) { this.runPlan(); if (!s.plan) this.live(d); return }
    const back = d.kind === 'penalty' ? 3.2 : d.kind === 'freekick' && d.x * d.dir > 14 ? 2.6 : d.kind === 'corner' ? 2.2 : d.kind === 'goalkick' ? 2.6 : 0.4
    const set = hyp(k.x - d.x, k.z - d.z) < back + 1.4
    let go = d.ready > 0 && d.t > d.min && (set || d.t > d.min + 14), late = d.t > d.min + 14
    if (s.so) { // he waits for the goalkeeper to settle, takes a breath and goes
      if (d.ready < 2) s.so.h = this.soFar() < 0.45 ? (s.so.h ?? 0) + DT : 0
      go = d.ready === 2 || s.so.h! > 1 + (d.taker % 4) * 0.14 || d.t > 26; late = d.t > 32
    }
    if (!go) return
    if (late) { k.x = d.x; k.z = d.z }
    if (d.kind === 'kickoff' && d.t < d.min + 6) for (const p of s.p) if (p.on && p.i !== d.taker && p.x * s.tm[p.team].dir > 0.6) return
    if (back > 1 && hyp(k.x - b.x, k.z - b.z) > 1) { k.tx = b.x; k.tz = b.z; k.ts = d.kind === 'penalty' ? 4 : 4.6; k.look = 1; d.ready = 2; return }
    this.takeRestart(d)
  }
  private live(d: Dead) {
    const s = this.s
    if (s.so) { const k = s.p[d.taker]; s.phase = 'play'; s.dead = null; s.so.t = s.so.w = 0; s.so.by = d.taker; k.tx = k.x + 0.9 * d.dir; k.tz = k.z; k.ts = 2; return }
    s.phase = 'play'; s.pt = 0; s.dead = null
    for (const p of s.p) p.think = 0
    this.emit('restart', d.team, d.taker, -1, ['kickoff', 'throw', 'corner', 'goalkick', 'freekick', 'penalty', 'drop'].indexOf(d.kind))
  }
  private placeDead(d: Dead) {
    const s = this.s, D = d.dir, X = d.x * D, Z = d.z * D
    const atk = d.team, k = s.p[d.taker]
    // taker
    if (d.ready !== 2) {
      const toGoal = Math.atan2(-d.z, HALF_L * D - d.x)
      const back = d.kind === 'penalty' ? 3.2 : d.kind === 'freekick' && X > 14 ? 2.6 : d.kind === 'corner' ? 2.2 : d.kind === 'goalkick' ? 2.6 : 0.4
      const an = d.kind === 'corner' ? Math.atan2(-d.z, 0) : toGoal
      const lat = d.kind === 'freekick' || d.kind === 'penalty' ? 0.5 : 0
      this.walk(k, d.x - Math.cos(an) * back - Math.sin(an) * lat * back, d.z - Math.sin(an) * back + Math.cos(an) * lat * back + (d.kind === 'throw' ? Math.sign(d.z) * 0.45 : 0), 4.8)
      if (d.kind === 'throw') k.look = hyp(k.x - k.tx, k.z - k.tz) < 1 ? 0 : 1
      if (d.kind === 'throw' && hyp(k.x - k.tx, k.z - k.tz) < 1) k.yaw += clamp(angDiff(k.yaw, Math.atan2(-d.z, 8 * D)), -0.3, 0.3)
    }
    if (s.so) { this.soPlaces(d); return }
    const slotsOf = (t: number) => layout(s.tm[t].tac)
    for (const t of [0, 1] as const) {
      const T = s.tm[t], TD = T.dir, us = t === atk
      const bx = d.x * TD, bz = d.z * TD
      const line = lineTarget(T.tac, bx, us ? 1 : 0)
      let nAtk = 0, nWall = 0
      const wallN = !us && d.kind === 'freekick' && X > 20 && Math.abs(Z) < 22 ? (hyp(HALF_L - X, Z) < 25 ? 5 : 3) : 0
      for (let q = t * 11, e = q + 11; q < e; q++) {
        const p = s.p[q]; if (!p.on || q === d.taker || p.act === 'fall' || p.act === 'injured') continue
        const sl = slotsOf(t)[p.slot]
        if (p.slot === 0) { const g = d.kind === 'penalty' && !us ? 0.1 : us ? 6 : 1.4; this.walk(p, (-HALF_L + g) * TD, d.kind === 'freekick' && !us && X > 20 ? -Math.sign(Z || 1) * 0.8 * -TD * -1 : 0, 3); continue }
        if (d.kind === 'kickoff') { const y = sl.x * 34 - 38; this.walk(p, Math.min(-0.8, y) * TD, sl.z * 27 * TD, 4.6); if (!us && hyp(p.tx, p.tz) < 9.5) { p.tx = -9.6 * TD } continue }
        if (d.kind === 'penalty') { this.walk(p, (HALF_L - 17.6 - (p.i % 3) * 0.6) * D, ((p.i % 11) - 5) * 2.7, 3.6); continue }
        const boxPlay = d.kind === 'corner' || (d.kind === 'freekick' && X > 24)
        if (boxPlay) {
          if (us) {
            const pri = sl.pos === 'CB' || sl.pos === 'ST' ? 0 : sl.x > 0.6 ? 1 : 2
            if ((sl.pos === 'LB' || sl.pos === 'RB') || (pri === 2 && nAtk > 4 - (T.tac.mentality < 0 ? 1 : 0))) { this.walk(p, (sl.pos === 'LB' || sl.pos === 'RB' ? 4 : 27) * TD, sl.z * 12 * TD, 4.2); continue }
            const sp = [[43.5, 1.5], [44.5, -3.5], [41.5, 4.5], [40.5, -0.5], [46.8, 0.5], [35, -4], [34, 7]][nAtk % 7]; nAtk++
            const hx = d.kind === 'freekick' ? Math.min(sp[0] - 3, HALF_L - 7) : sp[0]
            this.walk(p, hx * TD, sp[1] * Math.sign(bz || 1) * TD, 4.4); p.tz += Math.sin(s.tick * 0.02 + q) * 0.8; continue
          }
          if (nWall < wallN && sl.x > 0.25) { const g = Math.atan2(-d.z, HALF_L * D - d.x), l = (nWall - (wallN - 1) / 2) * 0.62; this.walk(p, d.x + Math.cos(g) * 9.15 - Math.sin(g) * l, d.z + Math.sin(g) * 9.15 + Math.cos(g) * l, 4.6); p.look = 1; nWall++; continue }
          if (sl.pos === 'ST' && T.tac.mentality >= 0 && p.slot === 10) { this.walk(p, 2 * TD, 0, 4); continue }
          // mark goal-side
          const sp = [[-49.5, 2.6], [-47.5, -0.5], [-44.8, 2], [-45.8, -3.2], [-42.8, 4.6], [-41.8, -0.6], [-47, 5.6], [-37, 3], [-36, -5], [-48.5, -5.5]][nAtk % 10]; nAtk++
          this.walk(p, sp[0] * TD, sp[1] * Math.sign(bz || 1) * TD, 4.6); continue
        }
        shape(sl, T.tac, bx, bz, us ? 0.85 : 0.15, line, this.o2)
        let x = this.o2[0], z = this.o2[1]
        if (d.kind === 'throw') { const c = us ? 0.4 : 0.36; const dd = hyp(x - bx, z - bz); if (dd < 30) { x = lerp(x, bx + (us ? 0 : -3) + (sl.x - 0.45) * 14, c); z = lerp(z, bz * 0.72, c * 0.9) } }
        if (d.kind === 'goalkick' && !us) x = Math.min(x, 34)
        if (!us) { const dd = hyp(x - bx, z - bz), min = d.kind === 'throw' ? 2.2 : 9.3; if (dd < min) { x = bx - min * 0.95; } }
        this.walk(p, x * TD, z * TD, 4.4)
      }
    }
  }
  private walk(p: PState, x: number, z: number, sp: number) { p.tx = x; p.tz = z; const d = hyp(x - p.x, z - p.z); p.ts = d > 14 ? sp + 1 : d > 5 ? sp * 0.85 : 1.8; p.look = 1 }
  private takeRestart(d: Dead) {
    const s = this.s, p = s.p[d.taker], D = d.dir, a = this.A[p.i], T = s.tm[d.team], t = T.tac, b = s.ball, X = d.x * D, Z = d.z * D
    const mates = () => { const r: PState[] = []; for (let k = d.team * 11, e = k + 11; k < e; k++) if (k !== p.i && s.p[k].on && !s.p[k].inj) r.push(s.p[k]); return r }
    this.updateOffLine(d.team)
    s.prevPass = -1
    p.x = b.x - Math.cos(p.yaw) * 0.45; p.z = b.z - Math.sin(p.yaw) * 0.45
    if (d.kind === 'throw') { p.z = d.z + Math.sign(d.z) * 0.3; p.x = d.x }
    if (d.kind === 'kickoff') { let bm: PState | null = null, bd = 99; for (const m of mates()) { const dd = Math.abs(hyp(m.x, m.z) - 13); if (m.slot && dd < bd) { bd = dd; bm = m } } bm ??= mates()[0]; this.plan(p.i, 'pass', bm!.i, bm!.x, 0, bm!.z, groundSpeed(hyp(bm!.x, bm!.z), 7), 0, 0, 0, 0); return }
    if (d.kind === 'penalty') {
      const side = chance(s.rng, 0.5) ? 1 : -1, bold = 0.4 + 0.6 * a.com
      this.plan(p.i, 'shot', -1, HALF_L * D, chance(s.rng, 0.62) ? range(s.rng, 0.15, 0.6) : range(s.rng, 1.2, 1.95), side * lerp(1.8, 3.1, bold * rnd(s.rng) + (1 - bold) * 0.4), lerp(21, 27, a.sho), 0, 0, 0, 5)
      return
    }
    if (d.kind === 'corner') {
      const sg = Math.sign(Z || 1), near = t.corners === 0 ? 0.65 : t.corners === 2 ? 0.2 : 0.4
      const short = chance(s.rng, 0.12)
      if (!short) {
        const n = rnd(s.rng), tx = n < near ? 47.4 : n < near + 0.3 ? 43.5 : 45.6, tz = n < near ? sg * 3 : n < near + 0.3 ? sg * 0.5 : -sg * 4.6
        let to = -1, bd = -9; for (const m of mates()) { const v = this.A[m.i].hea + this.A[m.i].jum * 0.4 - hyp(m.x * D - tx, m.z * D - tz) * 0.12; if (m.slot && v > bd) { bd = v; to = m.i } }
        for (const m of mates()) if (m.x * D > 38) { m.run = 1.6; m.rx = m.i === to ? tx : 45.5; m.rz = m.i === to ? tz : (m.z * D) * 0.6 }
        this.plan(p.i, 'long', to, tx * D, 1.95, tz * D, 0, 1, sg * 26 * (this.info(p).foot ? 1 : -1), 0, 2); return
      }
    }
    if (d.kind === 'freekick' && X > 20) {
      const dist = hyp(HALF_L - X, Z)
      const shoot = dist < 31 && Math.abs(Z) < 17 && chance(s.rng, clamp((0.15 + 0.75 * a.fk) * (t.freekicks === 2 ? 1.5 : t.freekicks === 0 ? 0.35 : 1) * smooth(33, 20, dist) + (dist < 24 ? 0.25 : 0), 0, 0.97))
      if (shoot) { const sd = chance(s.rng, 0.65) ? -Math.sign(b.z || 1) : Math.sign(b.z || 1); this.plan(p.i, 'shot', -1, HALF_L * D, range(s.rng, 1.35, 2.15), sd * range(s.rng, 2.1, 3.2), lerp(23, 28, a.sho) * lerp(0.92, 1.05, smooth(18, 30, dist)), 0, -Math.sign(sd) * D * lerp(20, 46, a.fk), 0, 4); return }
      if (Math.abs(Z) > 9 || dist > 27) { const sg = Math.sign(Z || 1), tz = chance(s.rng, 0.5) ? -sg * 4 : sg * 1.5; let to = -1, bd = -9; for (const m of mates()) { const v = this.A[m.i].hea - hyp(m.x * D - 44, m.z * D - tz) * 0.1; if (m.slot && v > bd) { bd = v; to = m.i } } for (const m of mates()) if (m.x * D > 34) { m.run = 1.7; m.rx = 45; m.rz = m.i === to ? tz : m.z * D * 0.7 } this.plan(p.i, 'long', to, 44 * D, 1.95, tz * D, 0, 1, sg * 20, 0, 2); return }
    }
    // ordinary restarts: find the best free man
    const max = d.kind === 'throw' ? 19 : 40
    let bu = -9, bm: PState | null = null, lo = 0
    for (const m of mates()) {
      const dd = hyp(m.x - b.x, m.z - b.z); if (dd < 2.5 || dd > max || (m.slot === 0 && d.kind !== 'goalkick' && X > -30)) continue
      const open = Math.min(7, this.nearestOpp(d.team, m.x, m.z)), l = this.lane(p, m.x, m.z, 12, m.i)
      const u = open * 0.12 + clamp(l, -0.4, 0.5) * (d.kind === 'throw' ? 0.3 : 0.8) + (m.x * D - X) * 0.006 * (1 + 0.5 * t.passing) - dd * 0.012 + rnd(s.rng) * 0.15
      if (u > bu) { bu = u; bm = m; lo = l < 0 ? 1 : 0 }
    }
    if (d.kind === 'throw') { const m = bm ?? mates()[5] ?? mates()[0]; const dd = hyp(m.x - b.x, m.z - b.z); this.plan(p.i, 'throw', m.i, m.x + m.vx * 0.5, 0.9, m.z + m.vz * 0.5, 0, 1, 0, 0, 0); s.plan!.v = Math.min(14, 7 + dd * 0.35); return }
    const goLong = d.kind === 'goalkick' && (bu < 0.35 || chance(s.rng, [0.15, 0.42, 0.85][t.passing]))
    if (goLong || !bm) { let tg: PState | null = null, bv = -9; for (const m of mates()) { const v = this.A[m.i].hea + this.slotOf(m).x * 0.8 + rnd(s.rng) * 0.5; if (v > bv) { bv = v; tg = m } } this.plan(p.i, 'long', tg!.i, clamp(tg!.x, -20, 20), 1.7, tg!.z, 0, 1, 0, 0, 0); return }
    this.plan(p.i, lo ? 'long' : 'pass', bm.i, bm.x + bm.vx * 0.4, 0, bm.z + bm.vz * 0.4, groundSpeed(hyp(bm.x - b.x, bm.z - b.z), 7), lo, 0, 0, 0)
  }

  // ── penalty shoot-out ──
  /** the best man who has not been yet. Hurt men stay out of it as long as anybody else can walk */
  private soTaker(team: number) {
    const s = this.s, on = s.p.filter(p => p.team === team && p.on && p.slot), fit = on.filter(p => !p.inj)
    const o = (fit.length ? fit : on.length ? on : s.p.filter(p => p.team === team && p.on)).sort((a, b) => this.A[b.i].fin + this.A[b.i].com - this.A[a.i].fin - this.A[a.i].com || a.i - b.i)
    return o[s.so!.n[team] % o.length].i
  }
  /** who has won it: -1 while it is still open */
  soWon(): -1 | 0 | 1 {
    const { g: [g0, g1], n: [n0, n1] } = this.s.so!, left = (n: number) => Math.max(0, 5 - n)
    if (n0 === n1 && n0 >= 5) return g0 > g1 ? 0 : g1 > g0 ? 1 : -1
    if (n0 > 5 || n1 > 5) return -1
    return g0 > g1 + left(n1) ? 0 : g1 > g0 + left(n0) ? 1 : -1
  }
  private nextKick() {
    const s = this.s, so = s.so!
    if (this.soWon() >= 0) return this.finish()
    so.turn = 1 - so.turn; so.res = 0; so.t = so.w = so.h = 0
    const t = so.turn as 0 | 1
    s.tm[t].dir = 1; s.tm[1 - t].dir = -1
    s.phase = 'dead'; this.setDead('penalty', t, HALF_L - 11, 0); s.dead!.min = 7
  }
  /** everyone waits on the halfway line, the goalkeeper who is not needed beside the box */
  private soPlaces(d: Dead) {
    const s = this.s, D = d.dir
    for (const p of s.p) {
      if (!p.on || p.i === d.taker) continue
      if (p.i === (1 - d.team) * 11) this.walk(p, (HALF_L - 0.2) * D, 0, 5)
      else if (p.slot === 0) this.walk(p, (HALF_L - 0.8) * D, -18.6, 4.4)
      else this.walk(p, 0, (p.team ? 1 : -1) * (0.8 + (p.i % 11) * 0.74), 3.4)
    }
  }
  /** how far the taker or the goalkeeper still has to walk before the kick can be taken, in metres */
  soFar() { const s = this.s, d = s.dead; if (!s.so || !d) return 0; const f = (p: PState) => hyp(p.tx - p.x, p.tz - p.z); return d.t < 0.12 ? 99 : Math.max(f(s.p[d.taker]), f(s.p[(1 - d.team) * 11])) }
  /** a kick in the shoot-out, from the strike of the ball until everybody has seen what became of it. Only the goalkeeper may touch it again */
  private soPlay() {
    const s = this.s, b = s.ball, so = s.so!, t = so.turn as 0 | 1, D = s.tm[t].dir, gk = s.p[(1 - t) * 11]
    so.t += DT
    if (!so.w && s.shot && !s.shot.resolved) this.keeper(gk.team)
    if (s.owner >= 0) this.inHands(s.p[s.owner])
    else for (let k = 0; k < 2; k++) {
      const c = stepBall(b, PHYS_DT, this.set.wet)
      if (!so.w && (c === 'post' || c === 'bar') && s.shot && !s.shot.resolved) { this.emit('post', t, s.shot.p, -1, s.shot.xg); s.shot.resolved = 2 }
      if (!so.w && isGoal(b)) so.res = 1
      if (Math.abs(b.x) > HALF_L + 5.5 && b.vx * b.x > 0) { b.vx *= -0.2; b.vz *= 0.4 } // the boards
    }
    if (!so.w) {
      const sh = s.shot
      if (!so.res && s.owner < 0 && Math.abs(b.x) < HALF_L + 0.6 && !((!sh || sh.resolved) && b.vx * D < 0.15) && so.t < 3) return
      const by = so.by ?? (sh ? sh.p : s.last), how = so.res ? 0 : s.owner >= 0 || s.lastTeam !== t ? 1 : sh?.resolved === 2 ? 2 : 0
      if (!so.res) so.res = 2
      so.n[t]++; if (so.res === 1) so.g[t]++
      this.emit(so.res === 1 ? 'sogoal' : 'somiss', t, by, gk.i, how)
      so.w = this.soWon() >= 0 ? 2.4 : 2; s.shot = null; s.plan = null
      const act = (p: PState, k: 'celebrate' | 'despair', wait: number) => { if (p.on && p.act !== 'dive') { p.act = k; p.at = -wait; p.ad = 4 } }, up = so.res === 1 ? t : 1 - t, end = this.soWon() >= 0
      act(s.p[by], so.res === 1 ? 'celebrate' : 'despair', 0.12); s.p[by].tx = s.p[by].x; s.p[by].tz = s.p[by].z
      for (const p of s.p) if (p.slot && p.i !== by) { if (p.team === up) { if (end || p.i % 3) act(p, 'celebrate', 0.2 + (p.i % 5) * 0.09) } else if (end) act(p, 'despair', 0.2 + (p.i % 4) * 0.12) }
      return
    }
    if (!gk.act && s.owner !== gk.i) { gk.act = so.res === 1 ? 'despair' : 'celebrate'; gk.at = 0; gk.ad = 4; gk.tx = gk.x; gk.tz = gk.z }
    if (so.res === 2 && b.x * D > HALF_L - 0.15 && b.x * D < HALF_L + 0.2 && Math.abs(b.z) < GOAL_HALF && b.y < GOAL_H && b.vx * D > 0) b.vx *= -0.3 // it has been given as a miss, so it does not trickle in afterwards
    if ((so.w -= DT) <= 0) { so.w = 0; s.owner = -1; s.gkHold = 0; this.nextKick() }
  }

  // ── after the whistle ──
  private over = false
  /** for the pictures after the last whistle. Play it on a copy, so that the match itself stays exactly as it finished */
  curtain() {
    const s = this.s; if (s.phase !== 'end' || this.over) return; this.over = true
    const w = s.so ? this.soWon() : s.tm[0].score > s.tm[1].score ? 0 : s.tm[1].score > s.tm[0].score ? 1 : -1, hero = this.hero()
    s.plan = null; s.shot = null; s.dead = null
    for (const p of s.p) {
      if (!p.on) continue; p.run = 0; p.look = 1; p.tx = p.x; p.tz = p.z
      if (p.act === 'dive' || p.act === 'fall' || p.act === 'slide') continue
      if (w < 0) { p.act = ''; p.tx = p.x * 0.55; p.tz = p.z * 0.7; p.ts = 1.5; p.look = 0 }
      else if (p.team !== w) { if (p.act !== 'despair') { p.act = 'despair'; p.at = -(p.i % 5) * 0.18 } p.ad = 20 }
      else if (p.i === hero) { p.tx = p.x * 0.72; p.tz = p.z * 0.72; p.ts = s.so ? 5.4 : 2; p.act = ''; p.look = 0 }
      else { const h = s.p[hero], a = p.i * 2.4, q = 1.1 + (p.i % 3) * 0.5; p.act = ''; p.tx = h.x * 0.72 + Math.cos(a) * q; p.tz = h.z * 0.72 + Math.sin(a) * q; p.ts = 5.2 + (p.i % 4) * 0.5; p.look = 0 }
    }
  }
  /** the man they all run to: whoever settled it, or the best of the winners */
  hero() {
    const s = this.s, w = s.so ? this.soWon() : s.tm[0].score >= s.tm[1].score ? 0 : 1
    if (s.so) return s.so.res === 1 && s.so.by !== undefined && s.p[s.so.by].team === w ? s.so.by : Math.max(0, w) * 11
    return s.p.filter(p => p.on && p.team === w).sort((a, b) => b.st.g * 3 + b.st.as - a.st.g * 3 - a.st.as || a.i - b.i)[0]?.i ?? 0
  }
  private afterStep() {
    const s = this.s; s.tick++; this.timers()
    if (s.owner < 0) for (let k = 0; k < 2; k++) stepBall(s.ball, PHYS_DT, this.set.wet)
    const w = s.so ? this.soWon() : s.tm[0].score > s.tm[1].score ? 0 : s.tm[1].score > s.tm[0].score ? 1 : -1
    if (w >= 0) for (const p of s.p) if (p.on && !p.act) {
      if (p.team !== w) { p.act = 'despair'; p.at = 0; p.ad = 20 }
      else if (hyp(p.tx - p.x, p.tz - p.z) < 1.3 || (s.pt > 1.6 && p.slot === 0) || (s.pt > 3 && hyp(p.vx, p.vz) < 1.5)) { p.act = 'celebrate'; p.at = 0; p.ad = 20; p.tx = p.x; p.tz = p.z }
    }
    this.moveAll(); this.refMove()
  }

  // ── substitutions ──
  requestSub(team: 0 | 1, out: number, inn: number): string {
    const T = this.s.tm[team], q = this.s.subQ.filter(x => x.team === team)
    if (T.subs + q.length >= 5) return 'All five substitutions have been used'
    if (T.used.includes(inn) || q.some(x => x.inn === inn || x.out === out)) return 'That player has already been used'
    if (!this.s.p[out].on) return 'That player is not on the pitch'
    this.s.subQ.push({ team, out, inn }); return ''
  }
  private applySubs() {
    const s = this.s
    for (const q of s.subQ) {
      const p = s.p[q.out], T = s.tm[q.team]
      if (!p.on || T.subs >= 5 || (s.dead && s.dead.taker === q.out && s.dead.t > 2)) continue
      const old = p.ref; s.out.push({ team: q.team, ref: old, st: { ...p.st, off: Math.floor(this.time() / 60) }, en: p.en, yel: p.yel, inj: p.inj })
      T.subs++; T.used.push(q.inn)
      p.ref = q.inn; p.st = { ...rpS, on: Math.floor(this.time() / 60) }; p.en = clamp(this.info(p).cond, 0.3, 1); p.burst = 1; p.yel = 0; p.inj = 0; p.act = ''; p.x = 0; p.z = -HALF_W - 1; p.vx = p.vz = 0
      this.bind(p); s.stop += 25
      this.emit('sub', q.team, q.out, old)
    }
    s.subQ = []
  }
  setTactics(team: 0 | 1, t: Partial<Tactics>) {
    const T = this.s.tm[team], f = t.formation && t.formation !== T.tac.formation, was = layout(T.tac)
    Object.assign(T.tac, t); if (!f) return
    // a new shape: every man takes the free place nearest to where he was. A man who is off keeps the hole he left.
    const M = this.s.p.filter(p => p.team === team).sort((a, b) => a.slot - b.slot), by = new Map(M.map(p => [p.slot, p])), at = settle(was, layout(T.tac), (i, pos) => { const p = by.get(i); return p ? familiarity(this.info(p).pos, pos) : 1 })
    for (const p of M) p.slot = at[p.slot]
    this.bindAll()
  }
  /** two men of one team change places on the pitch. The goalkeeper stays where he is. */
  swap(a: number, b: number): boolean { const p = this.s.p[a], q = this.s.p[b]; if (!p || !q || p === q || p.team !== q.team || !p.slot || !q.slot) return false; const t = p.slot; p.slot = q.slot; q.slot = t; p.run = q.run = 0; this.bind(p); this.bind(q); return true }

  /** words from the manager: they move morale, which moves decisions and touch a little. Returns how it landed. */
  talk(team: 0 | 1, kind: 'calm' | 'demand' | 'praise'): number {
    const s = this.s, d = s.tm[team].score - s.tm[1 - team].score, base = kind === 'demand' ? (d < 0 ? 0.16 : d === 0 ? 0.06 : -0.08) : kind === 'praise' ? (d > 0 ? 0.12 : d === 0 ? 0.05 : -0.05) : d < 0 ? 0.05 : 0.08
    for (const p of s.p) if (p.team === team) { const m = this.set.teams[team].players[p.ref]; m.morale = clamp(m.morale + base * (0.7 + (m.a.com / 100) * 0.6), 0, 1); this.bind(p) }
    return base
  }
  /** match rating 3..10 from what a player actually did */
  /** what a rating is made of: the thing he did, how often, and what it was worth */
  static marks(st: PStats, pos: string, conceded: number): [string, number, number][] {
    const back = pos === 'CB' || pos === 'LB' || pos === 'RB', gk = pos === 'GK', L: [string, number, number][] = [
      ['goal', st.g, 1.05], ['assist', st.as, 0.65], ['key', st.key, 0.14], ['sot', st.sot - st.g, 0.12], ['wide', st.sho - st.sot, -0.05], ['pass', st.pasC, 0.013], ['astray', st.pas - st.pasC, -0.035],
      ['tackle', st.tac, 0.13], ['int', st.int, 0.05], ['dribble', st.dri, 0.07], ['block', st.blk, 0.12], ['lost', st.los, -0.025], ['foul', st.foul, -0.07],
      ['save', gk ? st.sav : 0, 0.26], ['clean', (gk || back) && !conceded ? 1 : 0, gk ? 0.75 : 0.55], ['let', gk || back ? conceded : 0, gk ? -0.42 : -0.2]]
    return L.map(([k, n, w]) => [k, n, n * w])
  }
  static rating(st: PStats, pos: string, conceded: number, mins: number): number {
    const r = Match.marks(st, pos, conceded).reduce((a, x) => a + x[2], 6.35)
    return clamp(lerp(6.4, r, clamp(mins / 30, 0.2, 1)), 3, 10)
  }
  /** run to the end at full speed (tests, instant result) */
  runAll() { let n = 0; while (this.s.phase !== 'end' && n++ < 1_200_000) { if (this.s.phase === 'break') this.resume(); this.step() } return this }
}
export { HALF_L, HALF_W, GOAL_HALF, GOAL_H }
