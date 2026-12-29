/**
 * Keeps the 3D picture as sharp as this device can draw smoothly. It starts at a clear resolution, climbs while frames arrive on time,
 * and steps down as soon as they do not. Going up waits for a camera cut, so you never see the picture change.
 *
 * What a frame costs goes with the number of pixels in the whole picture, not with how fine they are, so a tablet starts with about as
 * many as a phone and earns the rest. If fewer pixels are not enough it asks for lighter work as well (`level`), and gives that back later. When even that
 * is not enough it says so (`tired`), and the pictures come at half the pace, but evenly (see beat.ts).
 */
export class Sharp {
  px: number; /** 0: everything. 1: lighter far players and no haze. 2: no moving shadows either */ level = 0
  /** nothing in a frame is left to save: the pictures have to come less often. The match page answers with `eased` */ tired = false
  private n = 0; private sum = 0; private top = 0; private good = 0; private wait = 4; private before = 0; private flops = 0; private from = 0; private ready = false; private gap = false; private first: number; private bad = 0; private limit = 0; private beat = 1 / 60
  /** goal: how long one picture should stay on the screen, in seconds */
  constructor(private lo: number, private hi: number, start: number, goal = 1 / 60) { this.px = this.first = Math.max(lo, Math.min(hi, start)); this.goal = goal }
  get goal() { return this.beat }
  /** one picture in twelve may come late before something has to give: more than that and you see the football stutter */
  set goal(g: number) { this.beat = g; this.bad = g * 1.085; this.limit = g * 2.2; this.clear() }
  /** what a trial run before kick-off, or the last match, found this device can hold */
  begin(px: number, level = 0) { this.px = this.first = Math.max(this.lo, Math.min(this.hi, px)); this.level = level; this.clear() }
  /** the pictures come less often now, so each one may be finer again. Without room for that the game settles for the pace it has */
  eased(ok: boolean, goal: number) { this.tired = false; this.flops = 0; this.before = 0; if (ok) { this.goal = goal; this.level = Math.max(0, this.level - 1); this.px = Math.min(this.hi, Math.max(this.px, Math.min(this.from || this.first, this.px * 1.4))); this.first = this.px } else this.bad = Math.min(0.12, this.bad * 1.3) }
  get min() { return this.lo } get max() { return this.hi }
  private clear() { this.n = this.sum = this.top = 0 }
  /** the time of one frame in seconds (0 when you have just come back from another app), and whether the camera cut on it. Answers a new pixel ratio, or 0 to stay as it is. */
  frame(dt: number, cut = false): number {
    if (cut && this.ready) { this.ready = false; this.good = 0; this.clear(); if (this.level && this.px >= this.first * 0.8) this.level--; else this.px = Math.min(this.hi, this.px * 1.15); return this.px }
    if (dt <= 0) return 0
    if (dt > 1 && !this.gap) { this.gap = true; return 0 } this.gap = dt > 1 // one long pause can be a phone call. Two running are a device that cannot keep up
    dt = Math.min(dt, 1); this.sum += dt; this.top = Math.max(this.top, dt); if (++this.n < 3 || this.sum < 0.72) return 0
    const a = this.n > 7 ? (this.sum - this.top) / (this.n - 1) : this.sum / this.n; this.clear() // a single hiccup says nothing about the picture
    if (a <= this.bad) { this.flops = 0; this.before = 0; if (a < this.beat * 1.03 && (this.px < this.hi - 0.01 || this.level)) { if (++this.good >= this.wait) this.ready = true } else { this.good = 0; this.ready = false } return 0 }
    this.good = 0; this.ready = false
    if (this.before) { if (a > this.before * 0.94) this.flops++; else this.flops = 0 } else this.from = this.px
    const low = this.px <= this.lo + 0.001; this.before = a; this.wait = Math.min(64, this.wait * 2)
    // fewer pixels are not the answer, or have run out: do less in each frame
    if ((low || this.flops > (a > this.limit ? 0 : 1)) && this.level < 2) { this.level++; this.flops = 0; if (!low && a <= this.limit) this.px = Math.max(this.px, this.from * 0.85); return this.px }
    if (low || this.flops > 1) { this.tired = true; return 0 }
    this.px = Math.max(this.lo, this.px * Math.max(0.5, Math.min(0.87, Math.sqrt((this.beat * 0.95) / a)))); return this.px
  }
}
/** how many picture elements a frame starts with, at most: what a phone has at a clear 1.75 per screen point */
export const START = 1.3e6
/** the least, first and most drawn pixels per screen point for a picture of this many points */
export function range(q: [number, number, number], dpr: number, area: number): [number, number, number] { const f = (n: number) => Math.sqrt(n / Math.max(1, area)); return [Math.min(dpr, q[0], Math.max(0.6, f(0.62e6))), Math.min(dpr, q[1], Math.max(0.9, f(START))), Math.min(dpr, q[2], Math.max(1.2, f(5e6)))] }
