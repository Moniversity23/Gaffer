import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { S } from '../src/state/store'
import { goFor, hour, onNow, openMen, run } from '../src/world/deadline'
import { finishMatch, fixXI, setupMatch, today } from '../src/world/game'
import { Match } from '../src/engine/match'
import { mate } from '../src/world/help'
import { squad } from '../src/world/season'
import { career, until, win } from '../tools/season'

// the pages that came with the one balance, the assistant, deadline day and the rival coach, drawn as text at the moments that matter
const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object|null|Infinity|\d\.\d{4}/); return t }
let P: any
beforeAll(async () => { P = { ...(await import('../src/ui/Club')), ...(await import('../src/ui/Home')), ...(await import('../src/ui/Match')), ...(await import('../src/ui/Player')), ...(await import('../src/ui/Squad')), ...(await import('../src/ui/Market')), ...(await import('../src/ui/Dead')), ...(await import('../src/ui/Foe')), ...(await import('../src/ui/Shell')) } })
const tabs = { squad: ['tac', 'list', 'train', 'acad'], market: ['find', 'short', 'scout', 'done'], club: ['car', 'fin', 'biz', 'fac', 'staff', 'info'] } as const
const all = () => { for (const [k, L] of Object.entries(tabs)) for (const t of L) { S.sub = { [k]: t } as any; show(P[k[0].toUpperCase() + k.slice(1)]) } S.sub = {} }
describe.each([0, 100, 'own'] as const)('new pages for club %s', club => {
  it('read well through a season with a deadline day and a rival', () => {
    const w = career(club, 8); S.w = w; S.stack = []; S.sub = {}; all(); show(P.Home, { play() {} })
    const mine = squad(w, w.user); for (const p of [mine[0], mine.find(p => p.sq === 2)!, w.P.find(p => p && p.club === -1)!, w.P.find(p => p && p.club > 150)!]) if (p) show(P.Player, { id: p.id })
    const f = today(until(w, x => !!today(x), win))!; const pre = show(P.Pre, { f }); for (const z of ['Defence', 'Midfield', 'Attack']) expect(pre).toContain(z)
    until(w, x => onNow(x), win); expect(show(P.Home, { play() {} })).toContain('It is deadline day'); let t = show(P.DeadPage); expect(t).toContain('10:00'); for (let i = 0; i < 6; i++) { for (const m of openMen(w)) if (m.st !== 'med') { goFor(w, m.pid); break } show(P.DeadPage); hour(w) } run(w, true); while (!w.dd!.end) hour(w); t = show(P.DeadPage); expect(t).toMatch(/shut|closed/i); expect(show(P.Home, { play() {} })).not.toContain('It is deadline day')
    until(w, x => !!x.foe && x.foe.h[0] + x.foe.h[1] + x.foe.h[2] > 0 && x.day > 150, win); if (w.foe) { t = show(P.FoePage); expect(t).toContain(w.foe.name); expect(show(P.Home, { play() {} })).toContain('Your rival'); for (const m of w.msg.filter(m => m.k === 'foe')) show(P.MsgView, { m }) }
    until(w, x => { const f = today(x); return !!f && !!x.foe && (f.h === x.foe.club || f.a === x.foe.club) }, win); const g = today(w); if (g && w.foe) { expect(show(P.Pre, { f: g })).toContain(`${w.foe.name} again`); fixXI(w); const m = new Match(setupMatch(w, g)); m.finish(); finishMatch(w, g, m); expect(show(P.Hand, { f: g })).toContain('comes towards you'); expect(show(P.Hand, { f: { ...g, id: -5 } }).trim()).toBe('') }
    all(); mate(w) && (w.staff = w.staff.filter(s => s.kind !== 'assistant')); show(P.Home, { play() {} }); S.w = null
  }, 90000)
  it('has a page for a career with nobody angry yet', () => { const w = career(club); S.w = w; expect(show(P.FoePage)).toContain('Nobody has it in for you'); S.w = null })
})
