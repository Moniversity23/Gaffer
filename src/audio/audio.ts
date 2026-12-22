import { clamp } from '../core/math'
const base = () => import.meta.env.BASE_URL + 'assets/audio/'
interface Vox { idx: Record<string, [number, number, number]>; buf: ArrayBuffer; o: number }

/** Layered match sound: crowd bed + loud bed + reactions + close pitch sounds + commentary, with the crowd ducking under the voice. */
export class Sound {
  ctx: AudioContext | null = null; private out!: GainNode; private crowd!: GainNode; private duck!: GainNode; private fx!: GainNode; private vox!: GainNode; private amb!: GainNode; private loud!: GainNode
  private b: Record<string, AudioBuffer> = {}; private packs: Record<string, Vox> = {}; private clips = new Map<string, Promise<AudioBuffer | null>>(); private loops: AudioBufferSourceNode[] = []
  vol = { master: 0.9, crowd: 0.8, com: 1, fx: 0.9 }; private chantAt = 0; on = false; private last: Record<string, number> = {}
  /** must be called from a tap: phones refuse to start audio otherwise */
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return; const c = (this.ctx = new C()), g = (to: AudioNode) => { const n = c.createGain(); n.connect(to); return n }
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination); this.out = g(comp); this.duck = g(this.out); this.crowd = g(this.duck); this.fx = g(this.out); this.vox = g(this.out); this.amb = g(this.crowd); this.loud = g(this.crowd); this.loud.gain.value = 0; this.setVol(this.vol)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }
  setVol(v: Partial<Sound['vol']>) { Object.assign(this.vol, v); if (!this.ctx) return; const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(this.vol.master, t, 0.05); this.crowd.gain.setTargetAtTime(this.vol.crowd * 0.85, t, 0.05); this.fx.gain.setTargetAtTime(this.vol.fx, t, 0.05); this.vox.gain.setTargetAtTime(this.vol.com * 1.25, t, 0.05) }
  async load(onP?: (p: number) => void) {
    if (!this.ctx) return; const names = ['amb', 'loud', 'goal', 'ooh', 'boo', 'chant1', 'chant2', 'chant3', 'whistle', 'whistle3', 'kick', 'tap', 'post', 'net']; let n = 0
    await Promise.all([...names.map(async k => { if (!this.b[k]) try { this.b[k] = await this.ctx!.decodeAudioData(await (await fetch(base() + k + '.mp3')).arrayBuffer()) } catch { /* a missing sound never stops a match */ } onP?.(++n / 17) }), ...['lines', 'names', 'clubs'].map(async k => { if (!this.packs[k]) try { const buf = await (await fetch(base() + k + '.vox')).arrayBuffer(), l = new DataView(buf).getUint32(0, true); this.packs[k] = { idx: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, l))), buf, o: 4 + l } } catch { /* silent commentary */ } onP?.(++n / 17) })])
  }
  start(homeSize: number) {
    if (!this.ctx) return; this.stop(); this.on = true
    for (const [k, g, v] of [['amb', this.amb, clamp(0.5 + homeSize / 90000, 0.5, 1.1)], ['loud', this.loud, 0]] as const) { if (!this.b[k]) continue; const s = this.ctx.createBufferSource(); s.buffer = this.b[k]; s.loop = true; s.connect(g); s.start(); g.gain.value = v; this.loops.push(s) }
    this.chantAt = this.ctx.currentTime + 9
  }
  stop() { for (const s of this.loops) try { s.stop() } catch { /* already stopped */ } this.loops = []; this.on = false; this.qstop() }
  play(k: string, vol = 1, rate = 1, where: 'fx' | 'crowd' = 'fx', pan = 0) { const c = this.ctx; if (!c || !this.b[k] || c.state !== 'running') return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.b[k]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); const to = where === 'fx' ? this.fx : this.crowd; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p); p.connect(to) } else g.connect(to); s.start() }
  once(k: string, gap: number): boolean { const t = performance.now() / 1000; if (t - (this.last[k] ?? -99) < gap) return false; this.last[k] = t; return true }
  /** 0 quiet … 1 roaring; the crowd rides the match */
  tension(v: number) { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime; this.loud.gain.setTargetAtTime(clamp(v, 0, 1) * 0.95, t, 0.7); if (t > this.chantAt && v < 0.72) { this.play('chant' + (1 + Math.floor(Math.random() * 3)), 0.32 + Math.random() * 0.3, 0.97 + Math.random() * 0.06, 'crowd', Math.random() * 1.2 - 0.6); this.chantAt = t + 16 + Math.random() * 26 } }

  // ── the commentary box ──
  private q: { keys: string[]; prio: number; exp: number }[] = []; private busy = 0; private cur: AudioBufferSourceNode[] = []; private curP = 0
  private clip(k: string): Promise<AudioBuffer | null> {
    let p = this.clips.get(k); if (p) return p
    const [pack, key] = k.split(':'), v = this.packs[pack], e = v?.idx[key]; p = !v || !e || !this.ctx ? Promise.resolve(null) : this.ctx.decodeAudioData(v.buf.slice(v.o + e[0], v.o + e[0] + e[1])).catch(() => null); this.clips.set(k, p); return p
  }
  /** queue a line. Higher priority cuts in; anything stale is dropped rather than read out late */
  say(keys: string[], prio: number, ttl = 1.6) { if (!this.ctx || this.vol.com <= 0 || !this.on) return; const now = this.ctx.currentTime; if (now < this.busy) { if (prio > this.curP + 1) this.qstop(); else { this.q = this.q.filter(x => x.exp > now && x.prio >= prio); if (this.q.length < 2) this.q.push({ keys, prio, exp: now + ttl }); return } } this.speak(keys, prio) }
  private async speak(keys: string[], prio: number) {
    const c = this.ctx!; this.curP = prio; this.busy = c.currentTime + 0.6; const bs = (await Promise.all(keys.map(k => this.clip(k)))).filter(Boolean) as AudioBuffer[]; if (!bs.length || !this.on) { this.busy = 0; return }
    let t = c.currentTime + 0.02; this.duck.gain.setTargetAtTime(0.55, t, 0.08); for (const b of bs) { const s = c.createBufferSource(); s.buffer = b; s.connect(this.vox); s.start(t); this.cur.push(s); t += b.duration - 0.10 }
    this.busy = t + 0.16; this.duck.gain.setTargetAtTime(1, t + 0.05, 0.35)
  }
  private qstop() { for (const s of this.cur) try { s.stop() } catch { /* finished */ } this.cur = []; this.busy = 0; this.q = [] }
  get speaking() { return !!this.ctx && this.ctx.currentTime < this.busy }
  tick() { if (!this.ctx) return; const now = this.ctx.currentTime; if (now >= this.busy && this.q.length) { const n = this.q.shift()!; if (n.exp > now) this.speak(n.keys, n.prio) } if (this.cur.length > 12) this.cur = this.cur.slice(-6) }
}
export const sound = new Sound()
