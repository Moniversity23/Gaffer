/**
 * Keeps the pictures of a match evenly spaced. A screen shows a new picture 60, 90 or 120 times a second. When a device can draw only
 * some of those in time, the football stutters, although it draws plenty: one picture stays for one beat of the screen and the next for
 * two. So the game picks a beat it can hold, draws on every beat, every second or every third, and always moves the play on by whole beats.
 */
const RATES = [1 / 144, 1 / 120, 1 / 90, 1 / 75, 1 / 72, 1 / 60, 1 / 50, 1 / 48, 1 / 30]
/** as many pictures a second as football needs: a screen of 120 shows 60, which looks the same and lets a tablet breathe */
const ENOUGH = 1 / 91
export class Beat {
  /** seconds between two refreshes of this screen */ step = 1 / 60
  /** a picture on every one, every second or every third refresh */ every = 1
  private last = 0; private drawn = 0; private due = 0; private seen: number[] = []; private left = 0
  /** a saver draws half as often from the start */
  constructor(private saver = false, step = 1 / 60) { this.step = step; this.set() }
  /** how long one picture stays on the screen, in seconds */
  get goal() { return this.step * this.every }
  private set() { const most = this.saver ? 1 / 30.5 : ENOUGH; let n = 1; while (this.step * (n + 0.02) < most && this.step * n < 1 / 31) n++; this.every = n }
  /** draw less often, but evenly. Answers whether there was room for it */
  ease() { if (this.step * (this.every + 1) > 1 / 29) return false; this.every++; return true }
  /** every refresh of the screen comes by here with its time. Answers the seconds of play to draw now, or -1 to leave the picture that is up */
  tick(now: number): number {
    if (!this.last) { this.last = this.drawn = now; this.due = 1; return this.goal }
    const gap = (now - this.last) / 1000; this.last = now; if (gap > 0.004) this.learn(gap)
    const k = Math.max(1, Math.round(gap / this.step)); this.due += k; if (this.due < this.every) return -1
    // whole beats, and what the rounding left over is made good a little at a time, so the match keeps real time
    const real = (now - this.drawn) / 1000; this.drawn = now; this.due = 0; const whole = Math.max(1, Math.round(real / this.step)) * this.step; if (Math.abs(real - whole) > this.step * 0.5 || real > 0.5) { this.left = 0; return real }
    this.left += real - whole; const fix = Math.max(-0.0006, Math.min(0.0006, this.left)); this.left -= fix; return whole + fix
  }
  /** back from another app: the time away does not count */
  skip(now: number) { this.last = this.drawn = now; this.due = 0; this.left = 0 }
  /** a screen can turn out to be faster than it seemed at first, never slower: a slow picture only makes the gaps longer */
  private learn(gap: number) { const q = this.seen; q.push(gap); if (q.length < 48) return; const s = rate(q); q.length = 0; if (s < this.step * 0.95) this.at(s) }
  /** what a look at the empty screen found */
  at(step: number) { const was = this.goal; this.step = step; this.set(); if (was > 1 / 45 && !this.saver) while (this.goal < was * 0.98 && this.step * (this.every + 1) <= 1 / 29) this.every++ } // a match that had settled at an even 30 stays there
}
/** the beat of the screen from a row of gaps: the shortest one that keeps coming back, as one of the rates screens are made with */
export function rate(gaps: number[]) { const s = gaps.slice().sort((a, b) => a - b), g = s[Math.floor(s.length * 0.15)] ?? 1 / 60; let best = 1 / 60, d = 0.1; for (const r of RATES) { const e = Math.abs(Math.log(g / r)); if (e < d) { d = e; best = r } } return best }
/** watch the empty screen for a moment */
export const look = (n = 22) => new Promise<number>(ok => { const q: number[] = []; let last = 0, stop = false; const f = (t: number) => { if (stop) return; if (last) q.push((t - last) / 1000); last = t; if (q.length < n) requestAnimationFrame(f); else { stop = true; ok(rate(q)) } }; requestAnimationFrame(f); setTimeout(() => { if (!stop) { stop = true; ok(q.length > 6 ? rate(q) : 1 / 60) } }, 1500) })
