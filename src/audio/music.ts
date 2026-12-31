import { clamp } from '../core/math'
const base = () => import.meta.env.BASE_URL + 'assets/audio/', KEY = 'gaffer-music'
export const TRACKS: [string, string][] = [['m1', 'Floodlights'], ['m2', 'Sunday League'], ['m3', 'Cup Night']]

/** Music for the menus and the award night, on its own sound line so the match never carries it.
 *  One track is held at a time (about 20 MB once unpacked) and it is let go when a match starts. */
export class Music {
  vol = 0.6; on = true; title = ''; first = true; onChange = () => {}; onFirst = () => {}
  private c: AudioContext | null = null; private out!: GainNode; private bed!: GainNode; private src: AudioBufferSourceNode | null = null; private held = false; private hid = false; private woke = 0; private i = -1; private run = 0; private t: ReturnType<typeof setTimeout> | undefined; private nap: ReturnType<typeof setTimeout> | undefined; private small: Record<string, Promise<AudioBuffer | null>> = {}
  constructor() { try { const s = localStorage.getItem(KEY); if (s) { const v = JSON.parse(s); this.first = false; this.on = v.on !== false; this.vol = clamp(+v.vol || 0, 0, 1) } } catch { /* the usual setting */ } }
  private keep() { this.first = false; try { localStorage.setItem(KEY, JSON.stringify({ on: this.on, vol: this.vol })) } catch { /* only lasts until the game is closed */ } this.onChange() }
  private get want() { return this.on && this.vol > 0 && !this.held && !this.hid }
  /** call from a tap: phones refuse to start audio otherwise */
  wake() {
    if (!this.on || this.held) return
    if (!this.c) { const C = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return; const c = (this.c = new C({ latencyHint: 'playback' }) as AudioContext); this.out = c.createGain(); this.out.connect(c.destination); this.bed = c.createGain(); this.bed.connect(this.out); this.woke = Date.now() }
    this.sync()
  }
  get awake() { return this.c?.state === 'running' }
  set(vol: number) { this.vol = clamp(vol, 0, 1); this.on = this.vol > 0; this.keep(); this.wake(); this.sync() }
  /** the first tap in the game may be this very button: then it means "play", not "stop" */
  toggle() { if (this.on && (!this.c || Date.now() - this.woke < 700)) { this.keep(); this.wake(); return } this.on = !this.on; if (this.on && !this.vol) this.vol = 0.6; this.keep(); if (this.on) this.wake(); this.sync() }
  /** a watched match has its own sound: fade out, then free everything */
  hold(v: boolean) { if (v === this.held) return; this.held = v; this.sync() }
  hide(v: boolean) { if (v === this.hid) return; this.hid = v; this.sync() }
  private sync() {
    const c = this.c; if (!c) return; clearTimeout(this.nap)
    if (this.want) { if (c.state !== 'running') c.resume().catch(() => {}); this.out.gain.setTargetAtTime(this.vol * this.vol * 0.9, c.currentTime, 0.12); if (!this.src && !this.t && !this.busy) this.next(0.2); return }
    this.out.gain.setTargetAtTime(0, c.currentTime, this.hid ? 0.05 : 0.35)
    this.nap = setTimeout(() => { if (this.want) return; if (!this.hid) this.drop(); c.suspend().catch(() => {}) }, this.hid ? 250 : 1600)
  }
  private busy = false; private st = 0
  private drop() { this.run++; clearTimeout(this.t); this.t = undefined; this.busy = false; const s = this.src; this.src = null; if (s) { s.onended = null; try { s.stop() } catch { /* already over */ } s.disconnect() } if (this.title) { this.title = ''; this.onChange() } }
  private next(after: number) { clearTimeout(this.t); this.t = setTimeout(() => { this.t = undefined; void this.play() }, after * 1000) }
  private async play() {
    const c = this.c; if (!c || !this.want) return; const me = ++this.run; this.busy = true; this.i = (this.i + 1) % TRACKS.length; const [k, name] = TRACKS[this.i], b = await this.get(k, 2)
    if (me !== this.run) return; this.busy = false; if (!b) { if (this.want) this.next(20); return } if (!this.want) return
    const s = c.createBufferSource(); s.buffer = b; s.connect(this.bed); this.bed.gain.cancelScheduledValues(c.currentTime); this.bed.gain.value = 1; s.onended = () => { if (this.src !== s) return; this.src = null; this.title = ''; this.onChange(); this.next(5) }; s.start(); this.src = s; this.title = name; if (this.first) { this.keep(); this.onFirst() } else this.onChange()
  }
  /** unpacked at the rate it was made at, which takes a third less memory than the phone's own rate */
  private async get(k: string, ch: number): Promise<AudioBuffer | null> { try { const d = await (await fetch(base() + k + '.mp3')).arrayBuffer(), O = window.OfflineAudioContext; let c: BaseAudioContext = this.c!; try { if (O) c = new O(ch, 1, 32000) } catch { /* this phone wants its own rate */ } return await c.decodeAudioData(d) } catch { return null } }
  /** have the award-night sounds waiting, so they start on time */
  ready(...k: string[]) { if (this.c && this.on) for (const x of k) this.small[x] ??= this.get(x, 2) }
  /** applause, made on the spot: hundreds of small bursts of noise, thick at first and thinning out */
  clap(sec: number, v = 0.7) {
    const c = this.c; if (!c || !this.want || c.state !== 'running') return; const r = 22050, n = Math.round(r * (sec + 1.2)), b = c.createBuffer(2, n, r)
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let k = 0, N = Math.round(sec * 95); k < N; k++) { const u = Math.pow(Math.random(), 1.15), at = Math.round(u * sec * r + Math.random() * 1800), len = 130 + Math.random() * 210, a = (0.25 + Math.random() * 0.75) * (u < 0.7 ? 1 : 1 - (u - 0.7) * 2.2); for (let i = 0; i < len && at + i < n; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp((-5 * i) / len) } }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.6; s.buffer = b; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(v * 0.55, c.currentTime + 0.25); g.gain.setTargetAtTime(0, c.currentTime + sec * 0.85, 0.45); s.connect(f); f.connect(g); g.connect(this.out); s.start(); s.onended = () => g.disconnect()
  }
  /** a short piece over the top: the music steps aside for it and comes back afterwards */
  async sting(k: string, then = 4) {
    if (!this.c || !this.want) return; this.ready(k); const q = ++this.st, c = this.c, t0 = c.currentTime; this.bed.gain.cancelScheduledValues(t0); this.bed.gain.setTargetAtTime(0, t0, 0.18); const b = await this.small[k]; delete this.small[k]; if (q !== this.st || !this.want) return; if (!b) { this.bed.gain.setTargetAtTime(1, c.currentTime, 0.4); return }
    this.drop(); this.busy = true; const me = this.run, s = c.createBufferSource(); s.buffer = b; s.connect(this.out); s.start(); this.src = s; s.onended = () => { if (this.run !== me || this.src !== s) return; this.src = null; this.busy = false; this.next(then) }
  }
}
export const music = new Music()
/** wire it to the page once: start on the first tap, rest when the game is not on screen */
export function listen() {
  const go = () => { music.wake(); if (music.awake) for (const e of ['pointerup', 'click', 'keydown']) removeEventListener(e, go, true) }; for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, go, true)
  document.addEventListener('visibilitychange', () => music.hide(document.hidden))
}
