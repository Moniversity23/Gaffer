import { existsSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Music, TRACKS } from '../src/audio/music'

describe('music', () => {
  it('stays quiet and safe where there is no sound or no memory', () => { const m = new Music(); expect(() => { m.set(0.4); m.toggle(); m.toggle(); m.hold(true); m.hold(false); m.hide(true); m.hide(false); m.ready('roll', 'fan'); m.sting('fan'); m.wake() }).not.toThrow(); m.set(5); expect(m.vol).toBeLessThanOrEqual(1); m.set(-1); expect(m.vol).toBeGreaterThanOrEqual(0) })
  it('has every file it asks for, small enough to keep on a phone', () => { let n = 0; for (const f of [...TRACKS.map((t: any) => t.k ?? t[0]), 'roll', 'fan']) { const p = `public/assets/audio/${f}.mp3`; expect(existsSync(p), p).toBe(true); n += statSync(p).size } expect(n).toBeLessThan(2.2e6) })
})
