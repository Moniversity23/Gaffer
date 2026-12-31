import { existsSync, statSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Music, TRACKS } from '../src/audio/music'

/** a phone's sound, as far as the player can tell */
function phone(refuse = false) {
  const log = { urls: 0, freed: 0, unpacked: [] as number[] }, param = () => ({ value: 1, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} }), node = () => ({ gain: param(), connect: (x: unknown) => x, disconnect() {} })
  class Ctx { state = 'running'; currentTime = 0; destination = {}; createGain = node; createMediaElementSource = node; createBufferSource = () => ({ ...node(), buffer: null, start() {}, stop() {}, onended: null }); resume = async () => { this.state = 'running' }; suspend = async () => { this.state = 'suspended' } }
  class Player { static last: Player; paused = true; currentTime = 0; onended: (() => void) | null = null; onerror: (() => void) | null = null; private s = ''; constructor(s: string) { this.s = s; Player.last = this } get src() { return this.s } set src(v: string) { this.s = v; this.currentTime = 0; this.paused = true } async play() { if (refuse && this.s.startsWith('blob:')) throw new Error('no'); this.paused = false } pause() { this.paused = true } }
  class Off { constructor(_c: number, _n: number, rate: number) { log.unpacked.push(rate) } decodeAudioData = async () => ({}) }
  vi.stubGlobal('window', { AudioContext: Ctx, OfflineAudioContext: Off }); vi.stubGlobal('Audio', Player); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} }); vi.stubGlobal('fetch', async (u: string) => ({ ok: true, blob: async () => new Blob([u]), arrayBuffer: async () => new ArrayBuffer(8) }))
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:' + ++log.urls); vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => { log.freed++ })
  return { log, el: () => Player.last }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('music', () => {
  it('stays quiet and safe where there is no sound or no memory', () => { const m = new Music(); expect(() => { m.set(0.4); m.toggle(); m.toggle(); m.hold(true); m.hold(false); m.hide(true); m.hide(false); m.ready('roll', 'fan'); m.sting('fan'); m.wake() }).not.toThrow(); m.set(5); expect(m.vol).toBeLessThanOrEqual(1); m.set(-1); expect(m.vol).toBeGreaterThanOrEqual(0) })
  it('has every file it asks for, small enough to keep on a phone', () => { let n = 0; for (const f of [...TRACKS.map(t => t[0]), 'roll', 'fan']) { const p = `public/assets/audio/${f}.mp3`; expect(existsSync(p), p).toBe(true); n += statSync(p).size } expect(n).toBeLessThan(5.2e6) })
  it('opens with the welcome song, then the other one, then the first again', async () => {
    vi.useFakeTimers(); const p = phone(), m = new Music(); m.wake(); await vi.advanceTimersByTimeAsync(500); expect(m.title).toBe('Welcome, Gaffer'); expect(p.el().paused).toBe(false)
    p.el().onended!(); expect(m.title).toBe(''); await vi.advanceTimersByTimeAsync(3000); expect(m.title).toBe(TRACKS[1][1]); p.el().onended!(); await vi.advanceTimersByTimeAsync(3000); expect(m.title).toBe('Welcome, Gaffer'); expect(p.log.unpacked).toEqual([]); expect(p.log.freed).toBe(2)
  })
  it('is silent during a watched match and goes on from where it was', async () => {
    vi.useFakeTimers(); const p = phone(), m = new Music(); m.wake(); await vi.advanceTimersByTimeAsync(500); p.el().currentTime = 60; m.hold(true); await vi.advanceTimersByTimeAsync(2000); expect(p.el().paused).toBe(true); expect(m.title).toBe(''); await vi.advanceTimersByTimeAsync(60000); expect(p.el().paused).toBe(true)
    m.hold(false); await vi.advanceTimersByTimeAsync(500); expect(m.title).toBe('Welcome, Gaffer'); expect(p.el().paused).toBe(false); expect(p.el().currentTime).toBe(58)
    // a song that had hardly begun starts again
    p.el().currentTime = 2; m.hold(true); await vi.advanceTimersByTimeAsync(2000); m.hold(false); await vi.advanceTimersByTimeAsync(500); expect(m.title).toBe('Welcome, Gaffer'); expect(p.el().currentTime).toBe(0)
  })
  it('rests while the game is off the screen, and the off button silences it', async () => {
    vi.useFakeTimers(); const p = phone(), m = new Music(); m.wake(); await vi.advanceTimersByTimeAsync(500); p.el().currentTime = 30; m.hide(true); await vi.advanceTimersByTimeAsync(1000); expect(p.el().paused).toBe(true); m.hide(false); await vi.advanceTimersByTimeAsync(500); expect(p.el().paused).toBe(false); expect(p.el().currentTime).toBe(30)
    m.toggle(); await vi.advanceTimersByTimeAsync(5000); expect(m.on).toBe(false); expect(p.el().paused).toBe(true); m.toggle(); await vi.advanceTimersByTimeAsync(500); expect(m.title).toBe('Welcome, Gaffer'); expect(p.el().currentTime).toBe(28)
  })
  it('steps aside for the award-night sounds and comes back', async () => {
    vi.useFakeTimers(); const p = phone(), m = new Music(); m.wake(); await vi.advanceTimersByTimeAsync(500); p.el().currentTime = 40; void m.sting('fan'); await vi.advanceTimersByTimeAsync(100); expect(p.el().paused).toBe(true); expect((m as any).src).toBeTruthy(); (m as any).src.onended(); await vi.advanceTimersByTimeAsync(5000); expect(p.el().paused).toBe(false); expect(p.el().currentTime).toBe(38)
  })
  it('unpacks the song where the phone refuses to stream it', async () => { vi.useFakeTimers(); const p = phone(true), m = new Music(); m.wake(); await vi.advanceTimersByTimeAsync(500); expect(m.title).toBe('Welcome, Gaffer'); expect(p.log.unpacked).toEqual([22050]); expect((m as any).src).toBeTruthy(); m.hold(true); await vi.advanceTimersByTimeAsync(2000); expect((m as any).src).toBe(null) })
})
