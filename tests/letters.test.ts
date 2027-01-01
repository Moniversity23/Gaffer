import { describe, expect, it } from 'vitest'
import { act, advance } from '../src/world/game'
import { lapse, YEAR } from '../src/world/life'
import { mail } from '../src/world/mail'
import { career, until, win } from '../tools/season'

const ask = (w: ReturnType<typeof career>, k: string) => { mail(w, k === 'row' ? 'event' : k, k, '', { act: { k, d: { pid: w.C[0].xi[3], to: 1, club: 1, fee: 1e6, max: 1e6, n: 0 }, done: '', opts: [{ t: 'Yes', e: 'yes' }] } }); return w.msg[0] }

describe('letters you never answer', () => {
  it('close by themselves: bids after two weeks, the rest after three', () => {
    const w = career(0), L = ['bid', 'loanbid', 'job', 'row'].map(k => ask(w, k)), d = w.day, open = () => L.filter(m => !m.act!.done).map(m => m.act!.k)
    w.day = d + 13; lapse(w); expect(open()).toEqual(['bid', 'loanbid', 'job', 'row'])
    w.day = d + 14; lapse(w); expect(open()).toEqual(['job', 'row'])
    w.day = d + 21; lapse(w); expect(open()).toEqual([]); for (const m of L) { expect(m.read).toBe(1); expect(act(w, m.id, 'yes')).toBe('') }
  })
  it('count the days across the summer, and leave an answer you gave alone', () => {
    const w = career(0); w.day = 310; const m = ask(w, 'row'), n = ask(w, 'row'); n.act!.done = 'You shook hands.'; w.yr++; w.day = 1; expect(YEAR).toBeGreaterThan(310); lapse(w); expect(m.act!.done).toBeTruthy(); expect(n.act!.done).toBe('You shook hands.')
  })
  it('never pile up over a season nobody reads the post', () => {
    const w = career(0, 7); let most = 0, seen = 0; for (let i = 0; i < 9 && w.day < 300; i++) { until(w, x => x.day >= 33 * (i + 1), win); const o = w.msg.filter(m => m.act && !m.act.done && !['crown', 'night', 'deals'].includes(m.act.k)); most = Math.max(most, o.length); for (const m of o) expect((w.yr - m.yr) * YEAR + w.day - m.day).toBeLessThan(21); expect(w.msg.filter(m => m.act?.k === 'deals' && !m.act.done).length).toBeLessThan(2); seen = w.msg.filter(m => m.act).length }
    expect(most).toBeLessThan(7); expect(seen).toBeGreaterThan(0); expect(typeof advance(w)).toBe('string')
  }, 60000)
})
