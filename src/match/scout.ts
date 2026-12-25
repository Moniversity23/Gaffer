import { clamp, smooth } from '../core/math'
import { Match } from '../engine/match'
import type { MatchSetup, MatchState, MEvent } from '../engine/types'

/**
 * How long a match takes to watch. Each view has a budget of real seconds for ninety minutes of football, one for each speed button, and the
 * budget is spread over the match by `part`. While you watch, `used` counts what you have spent. When you are ahead of the plan there is time
 * for more build-up play; when goals and replays have put you behind it, the smaller chances are left out until the plan has caught up.
 * Goals, penalties and red cards are always shown. Nothing here touches the football itself: it only decides which of it you see.
 */
export type Show = 'full' | 'extended' | 'key'
export const PLAN: Record<Show, number[]> = { full: [236, 140, 112, 92], extended: [178, 114, 94, 78], key: [120, 84, 72, 62] }
/** a cup tie is planned a little tighter, so that extra time and penalties still fit */
export const budget = (mode: Show, speed: number, cup = false) => PLAN[mode][clamp(Math.round(speed / 2) - 1, 0, 3)] * (cup ? 0.86 : 1)
const HALF = 2700
/** the share of the budget that should be spent by now: the last ten minutes get more of it than any other ten. A level cup tie saves some up on the way, and extra time spends it */
export function part(s: MatchState): number {
  if (s.half > 2) return 0.86 + 0.07 * (Math.min(4, s.half) - 3 + Math.min(1, s.clock / 900))
  const t = (s.half - 1) * HALF + Math.min(HALF, s.clock); return t < 4800 ? (t / 4800) * 0.83 : 0.83 + ((t - 4800) / 600) * 0.17
}
/** what the scout is told when it sets off: `until` is the tick your passage runs to, `used` the share of the budget that will be gone by then */
export interface Brief { mode: Show; speed: number; until: number; used: number; at: number }
/** the next passage: the state to cut to, everything that happened before it, when it ends and the tick of the moment it is about */
export interface Found { t: number; s: MatchState; ev: MEvent[]; end: number; peak: number; goal: boolean }

/** A second copy of the match that runs on ahead of yours and looks for the next passage worth your time. */
export class Scout {
  private snaps: { t: number; s: MatchState }[] = []; private seen: number; private show: number; private hunt = 0
  constructor(private F: Match, private n0: number, private b: Brief) { this.seen = F.ev.length; this.show = b.at }
  static from(set: MatchSetup, s: MatchState, n0: number, b: Brief) { const m = new Match(set, s); m.ev.length = n0; return new Scout(m, n0, b) }
  /** seconds of real time behind the plan (or ahead, below zero) when the far copy has got to where it is now, as a share of the budget */
  private owed() { const s = this.F.s, tie = this.F.set.extraTime && s.half === 2 && s.clock > 1200 && s.tm[0].score === s.tm[1].score ? 0.18 : 0; return this.b.used - part(s) + tie }
  /** runs until it has found something, or for about `ms`, or for `most` steps */
  run(ms: number, most = Infinity): Found | null {
    const F = this.F, X = this.b, sp = X.speed, t0 = performance.now(), hold = (real: number, least: number) => Math.max(least, real * sp) * 60; let k = 0
    const back = (ticks: number) => this.snaps.filter(s => s.t <= F.s.tick - ticks).pop() ?? this.snaps[0] ?? { t: F.s.tick, s: F.snapshot() }
    const plan = (b: { t: number; s: MatchState }, end: number, peak = 0, goal = false): Found => ({ t: b.t, s: b.s, ev: F.ev.slice(this.n0, b.s.evn), end, peak, goal })
    while (k++ < most && ((k & 15) !== 0 || performance.now() - t0 < ms)) {
      F.step(); const s = F.s, now = s.tick; if (now % 120 === 0) { this.snaps.push({ t: now, s: F.snapshot() }); if (this.snaps.length > 16) this.snaps.shift() }
      if (s.phase === 'break' || s.phase === 'end') return plan(back(s.half > 2 ? 300 : hold(2.6, 6)), 1e9) // the last seconds before a whistle, and the whistle
      if (now <= X.until) { this.seen = F.ev.length; this.show = F.time(); continue }
      if (s.so) return plan({ t: now, s: F.snapshot() }, 1e9)
      const owed = this.owed()
      for (; this.seen < F.ev.length; this.seen++) {
        const e = F.ev[this.seen], w = this.worth(e, owed); if (!w) continue
        if (w === 2) return plan({ t: now, s: F.snapshot() }, now + hold(X.mode === 'full' ? 8 : 5.5, 12)) // a corner, or a pass that opens them up: from here on
        let goal = e.k[0] === 'g'; const lead = clamp(s.build + 2, X.mode === 'full' && owed < 0 ? 8 : 5.5, X.mode === 'key' || owed > 0.03 || s.half > 2 ? 9 : 14); const from = back(Math.max(lead, 2.1 * sp) * 60); for (let i = 0; i < 240 && !goal; i++) { F.step(); goal = F.s.phase === 'goal' } return plan(from, now + hold(0.9, 4.6), now, goal)
      }
      // time in hand: show some of the play in between, from a moment when somebody is coming forward if there is one soon
      if (X.mode !== 'key' && owed < (X.mode === 'full' ? -0.045 : -0.04) && s.phase === 'play' && s.owner >= 0) { this.hunt++; const x = s.ball.x * s.tm[s.p[s.owner].team].dir; if (x > 8 || this.hunt > 60 * 40) return plan({ t: now, s: F.snapshot() }, now + hold(X.mode === 'full' ? 9 : 5.5, 14)) }
    }
    return null
  }
  /** 0 leave it out, 1 show how it came about, 2 show what comes of it */
  private worth(e: MEvent, owed: number): 0 | 1 | 2 {
    const k = e.k, F = this.F; if (k === 'goal' || k === 'goal?' || k === 'penalty' || k === 'red') return 1
    if (k === 'shot') { const big = e.v > 0.13 || (!!F.s.shot?.onT && e.v > 0.05); return owed < (big ? 0.07 : this.b.mode === 'key' ? -9 : 0.004) ? 1 : 0 }
    if (this.b.mode === 'key' || F.time() - this.show < 40) return 0
    return owed < -0.03 && (k === 'corner' || (k === 'through' && Math.abs(e.x) > 20)) ? 2 : 0
  }
}
/** 1 around the moment a passage is about and 0 away from it: fast speeds ease off here so that the shot can be seen */
export const near = (sec: number) => smooth(-1.7, -1, sec) * (1 - smooth(1.5, 2.3, sec))
