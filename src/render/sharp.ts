/**
 * Keeps the 3D picture as sharp as this phone can draw smoothly. It starts at a clear resolution, climbs while frames arrive on time,
 * and steps down as soon as they do not. Going up waits for a camera cut, so you never see the picture change.
 */
export class Sharp {
  px: number; private n = 0; private sum = 0; private good = 0; private wait = 4; private before = 0; private flops = 0; private from = 0; private ready = false
  constructor(private lo: number, private hi: number, start: number, private bad = 0.0215) { this.px = Math.max(lo, Math.min(hi, start)) }
  /** the time of one frame in seconds, and whether the camera cut on it. Answers a new pixel ratio, or 0 to stay as it is. */
  frame(dt: number, cut = false): number {
    if (cut && this.ready) { this.ready = false; this.good = 0; this.px = Math.min(this.hi, this.px * 1.15); this.n = this.sum = 0; return this.px }
    if (dt <= 0 || dt > 0.25) return 0 // back from another app, not a slow frame
    this.sum += dt; if (++this.n < 45) return 0
    const a = this.sum / this.n; this.n = this.sum = 0
    if (a <= this.bad) { this.flops = 0; this.before = 0; if (a < this.bad * 0.84 && this.px < this.hi - 0.01) { if (++this.good >= this.wait) this.ready = true } else { this.good = 0; this.ready = false } return 0 }
    // fewer pixels did not help twice running: something else sets the pace (a 30 Hz power mode, say), so give the sharpness back
    if (this.before) { if (a > this.before * 0.94) this.flops++; else this.flops = 0 } else this.from = this.px
    if (this.flops >= 2) { this.px = this.from; this.bad = a * 1.15; this.flops = 0; this.before = 0; this.good = 0; this.ready = false; return this.px }
    this.good = 0; this.ready = false; this.before = a; if (this.px <= this.lo + 0.001) return 0
    this.wait = Math.min(64, this.wait * 2); this.px = Math.max(this.lo, this.px * (a > this.bad * 1.7 ? 0.7 : 0.85)); return this.px
  }
}
