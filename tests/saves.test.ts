import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import * as db from '../src/state/db'
import { newCareer } from '../src/world/game'
import type { World } from '../src/world/types'

const career = (seed: number, name: string) => newCareer({ name, nat: 'NGA', grp: 'nga', look: 1, club: 9, diff: 3, style: 'balanced', seed })
const list = async () => (await db.slots()).filter(x => x.slot !== 'auto')
const on = (w: World, yr: number, day: number) => { w.yr = yr; w.day = day; return w }

describe('more than one career', () => {
  const A = career(1, 'First Boss'), B = career(2, 'Second Boss')
  it('keeps the career you play when you start another', async () => {
    await db.save('auto', on(A, 2027, 40), null); expect(await db.swap()).toBe(true); await db.save('auto', B, null)
    const l = await list(); expect(l.map(x => x.mgr)).toEqual(['First Boss']); expect((await db.load('auto'))!.w.me.name).toBe('Second Boss'); expect((await db.load(l[0].slot))!.w.day).toBe(40)
  })
  it('changes places when you go back, so each career is in one place only', async () => {
    const a = (await list())[0].slot; expect(await db.swap(a)).toBe(true)
    const l = await list(); expect(l.map(x => x.mgr)).toEqual(['Second Boss']); const r = (await db.load('auto'))!.w; expect([r.me.name, r.yr, r.day]).toEqual(['First Boss', 2027, 40]); expect((await db.slots())[0].mgr).toBe('First Boss')
  })
  it('keeps the match you were in the middle of', async () => {
    const live = { fx: 7, set: {}, st: {}, ev: [], mode: '2d', at: 1 } as any
    await db.saveLive(live); await db.swap((await list())[0].slot); expect(await db.get('kv', 'live')).toBeNull()
    await db.swap((await list())[0].slot); expect(await db.get('kv', 'live')).toEqual(live); await db.saveLive(null)
  })
  it('does not list a career twice when you have just saved a copy of it, and leaves your own copies alone', async () => {
    await db.save('auto', A, null); await db.save('s1', A, null); expect(await db.swap((await list()).find(x => x.mgr === 'Second Boss')!.slot)).toBe(false)
    expect((await list()).map(x => x.slot)).toEqual(['s1']); await db.swap('s1'); expect((await list()).map(x => x.slot)).toContain('s1')
  })
  it('never loses the copy that is furthest on when you go back to an old one again and again', async () => {
    await db.save('auto', on(career(1, 'First Boss'), 2031, 200), null)
    for (let i = 0; i < 4; i++) { await new Promise(f => setTimeout(f, 3)); await db.swap('s1'); const w = (await db.load('auto'))!.w; w.day += i + 1; await new Promise(f => setTimeout(f, 3)); await db.save('auto', w, null) }
    const mine = (await list()).filter(x => x.slot[0] === 'k' && x.mgr === 'First Boss'); expect(mine.length).toBe(2); expect(mine.map(x => x.yr)).toContain(2031)
  })
})
