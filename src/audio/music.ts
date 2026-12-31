import { clamp } from '../core/math'
const base = () => import.meta.env.BASE_URL + 'assets/audio/', KEY = 'gaffer-songs', OLD = 'gaffer-music'
/** the first one opens the game */
export const TRACKS: [string, string][] = [['s1', 'Welcome, Gaffer'], ['s2', 'Weaving a Legacy']]
/** a blink of silence: a phone lets a player go on by itself only after a tap has started it once */
const HUSH = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='

/** Music for the menus and the award night, on its own sound line so the match never carries it.
 *  A song is played as it comes, never unpacked whole (three minutes would take 45 MB of a phone's memory), and it is let go
 *  when a match starts. Afterwards it goes on from where it was. */
export class Music {
  vol = 0.6; on = true; title = ''; first = true; onChange = () => {}; onFirst = () => {}
  private c: AudioContext | null = null; private out!: GainNode; private bed!: GainNode; private src: AudioBufferSourceNode | null = null; private el: HTMLAudioElement | null = null; private url = ''; private song = false; private at = 0; private held = false; private hid = false; private woke = 0; private i = -1; private run = 0; private t: ReturnType<typeof setTimeout> | undefined; private nap: ReturnType<typeof setTimeout> | undefined; private small: Record<string, Promise<AudioBuffer | null>> = {}
  /** whoever had turned the old tunes off hears the songs once and can turn them off again; the volume they liked stays */
  constructor() { try { const s = localStorage.getItem(KEY), o = s ?? localStorage.getItem(OLD); if (o) { const v = JSON.parse(o), n = clamp(+v.vol || 0, 0, 1); if (s) { this.first = false; this.on = v.on !== false; this.vol = n } else if (n) this.vol = n } } catch { /* the usual setting */ } }
  private keep() { this.first = false; try { localStorage.setItem(KEY, JSON.stringify({ on: this.on, vol: this.vol })) } catch { /* only lasts until the game is closed */ } this.onChange() }
  private get want() { return this.on && this.vol > 0 && !this.held && !this.hid }
  /** call from a tap: phones refuse to start audio otherwise */
  wake() {
    if (!this.on || this.held) return
    if (!this.c) { const C = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return; const c = (this.c = new C({ latencyHint: 'playback' }) as AudioContext); this.out = c.createGain(); this.out.connect(c.destination); this.bed = c.createGain(); this.bed.connect(this.out); this.woke = Date.now(); this.player(c) }
    this.sync()
  }
  /** one player for every song, started inside the tap */
  private player(c: AudioContext) { try { const el = new Audio(HUSH); c.createMediaElementSource(el).connect(this.bed); el.onended = () => this.over(); el.onerror = () => { if (this.song) this.over(20) }; this.el = el; el.play().catch(() => {}) } catch { this.el = null } }
  private over(after = 2) { if (!this.song) return; this.song = false; this.at = 0; this.free(); this.title = ''; this.onChange(); if (this.want) this.next(after) }
  private free() { if (this.url) URL.revokeObjectURL(this.url); this.url = '' }
  get awake() { return this.c?.state === 'running' }
  set(vol: number) { this.vol = clamp(vol, 0, 1); this.on = this.vol > 0; this.keep(); this.wake(); this.sync() }
  /** the first tap in the game may be this very button: then it means "play", not "stop" */
  toggle() { if (this.on && (!this.c || Date.now() - this.woke < 700)) { this.keep(); this.wake(); return } this.on = !this.on; if (this.on && !this.vol) this.vol = 0.6; this.keep(); if (this.on) this.wake(); this.sync() }
  /** a watched match has its own sound: fade out, then free everything */
  hold(v: boolean) { if (v === this.held) return; this.held = v; this.sync() }
  hide(v: boolean) { if (v === this.hid) return; this.hid = v; this.sync() }
  private sync() {
    const c = this.c; if (!c) return; clearTimeout(this.nap)
    if (this.want) { if (c.state !== 'running') c.resume().catch(() => {}); this.out.gain.setTargetAtTime(this.vol * this.vol * 0.9, c.currentTime, 0.12); if (this.song) { if (this.el!.paused) this.el!.play().catch(() => {}) } else if (!this.src && !this.t && !this.busy) this.next(0.2); return }
    this.out.gain.setTargetAtTime(0, c.currentTime, this.hid ? 0.05 : 0.35)
    this.nap = setTimeout(() => { if (this.want) return; if (this.hid) this.el?.pause(); else this.drop(); c.suspend().catch(() => {}) }, this.hid ? 250 : 1600)
  }
  private busy = false; private st = 0
  private drop() { this.run++; clearTimeout(this.t); this.t = undefined; this.busy = false; if (this.song) { this.song = false; this.at = this.el!.currentTime; if (this.at <= 4) { this.at = 0; this.i-- } this.el!.pause(); this.el!.src = HUSH; this.free() } const s = this.src; this.src = null; if (s) { s.onended = null; try { s.stop() } catch { /* already over */ } s.disconnect() } if (this.title) { this.title = ''; this.onChange() } }
  private next(after: number) { clearTimeout(this.t); this.t = setTimeout(() => { this.t = undefined; void this.play() }, after * 1000) }
  private async play() {
    const c = this.c; if (!c || !this.want) return; const me = ++this.run, back = this.at > 4, i = back ? this.i : (this.i + 1) % TRACKS.length, [k, name] = TRACKS[i], el = this.el, bed = this.bed.gain; this.busy = true
    let ok = false, b: AudioBuffer | null = null
    if (el) try {
      const r = await fetch(base() + k + '.mp3'); if (!r.ok) throw new Error(k); const f = await r.blob(); if (me !== this.run) return
      this.free(); this.url = URL.createObjectURL(new Blob([f], { type: 'audio/mpeg' })); el.src = this.url; if (back) el.currentTime = this.at - 2; bed.cancelScheduledValues(c.currentTime); bed.setValueAtTime(0, c.currentTime); await el.play(); ok = true
    } catch { if (me === this.run) this.free() }
    if (me !== this.run) return
    // a phone that will not play it that way unpacks it whole, at a rate that saves its memory
    if (!ok) { b = await this.get(k, 22050); if (me !== this.run) return }
    this.busy = false; this.i = i; if (!ok && !b) { this.at = 0; if (this.want) this.next(20); return }
    if (ok) { this.song = true; if (!this.want) { this.sync(); return } } else { if (!this.want) return; const s = c.createBufferSource(); s.buffer = b; s.connect(this.bed); s.onended = () => { if (this.src !== s) return; this.src = null; this.at = 0; this.title = ''; this.onChange(); this.next(2) }; s.start(); this.src = s }
    const t0 = c.currentTime; bed.cancelScheduledValues(t0); bed.setValueAtTime(0, t0); bed.linearRampToValueAtTime(1, t0 + (back ? 1.5 : 0.05)); this.title = name
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: name, artist: 'The Gaffer', artwork: [{ src: new URL(import.meta.env.BASE_URL + 'icon-192.png', location.href).href, sizes: '192x192', type: 'image/png' }] }) } catch { /* no lock screen to write on */ }
    if (this.first) { this.keep(); this.onFirst() } else this.onChange()
  }
  /** the short pieces are unpacked at the rate they were made at, which takes a third less memory than the phone's own rate */
  private async get(k: string, rate = 32000): Promise<AudioBuffer | null> { try { const d = await (await fetch(base() + k + '.mp3')).arrayBuffer(), O = window.OfflineAudioContext; let c: BaseAudioContext = this.c!; try { if (O) c = new O(2, 1, rate) } catch { /* this phone wants its own rate */ } return await c.decodeAudioData(d) } catch { return null } }
  /** have the award-night sounds waiting, so they start on time */
  ready(...k: string[]) { if (this.c && this.on) for (const x of k) this.small[x] ??= this.get(x) }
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
