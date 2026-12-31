import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { S } from '../src/state/store'
import { today } from '../src/world/game'
import { startBuild } from '../src/world/life'
import { enter, LISTED, NIGHT, onward, say, skip } from '../src/world/press'
import type { World } from '../src/world/types'
import { career, until, win } from '../tools/season'

// every new page is drawn as text, for a big club and for a tiny one, to be sure that it opens, says what it should and shows no broken words
const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity/); return t }
const run = (w: World, day: number) => until(w, x => x.day >= day, win), post = (w: World, k: string) => w.msg.find(m => m.act?.k === k && !m.act.done)!.id
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/Press')), ...(await import('../src/ui/Night')), ...(await import('../src/ui/Club')), ...(await import('../src/ui/Home')), ...(await import('../src/ui/Match')), ...(await import('../src/ui/Settings')), ...(await import('../src/ui/Player')), ...(await import('../src/ui/Title')) } })
describe.each([0, 'own'] as const)('pages for club %s', club => {
  it('open and read well all season', () => {
    const w = career(club), c = w.C[w.user]; S.w = w; S.sub = {}; for (const t of ['car', 'fin', 'biz', 'fac', 'staff', 'info']) { S.sub = { club: t }; show(P.Club) }
    show(P.Home, { play() {} }); expect(show(P.Settings)).toMatch(/Music.*Match sound|Match sound.*Music/); show(P.Title); c.cash += 1e8; startBuild(w, 'youth'); for (const t of ['fin', 'fac', 'info']) { S.sub = { club: t }; show(P.Club) }
    const f = today(run(w, 6)); if (f) show(P.Pre, { f }); run(w, LISTED); const id = post(w, 'crown'); show(P.MsgView, { m: w.msg.find(m => m.id === id) })
    for (let i = 0; i < 9; i++) { const a = show(P.PressRoom, { id }); expect(a.length).toBeGreaterThan(150); if (!w.room) break; say(w, i % 3); show(P.PressRoom, { id }); if (!onward(w)) break }
    expect(show(P.PressRoom, { id })).toContain('The room is empty'); run(w, NIGHT); const n = post(w, 'night'); show(P.CrownNight, { id: n }); skip(w, n); expect(show(P.CrownNight, { id: n })).toContain('Golden Crown'); enter(w, n); show(P.PressRoom, { id: n }); until(w, () => false, win); expect(show(P.SeasonReview, { fresh: true })).toMatch(/Champions|1st|2nd|3rd|\dth/); show(P.SeasonReview); show(P.Home, { play() {} }); S.w = null
  }, 60000)
})
