import { createElement as h, type FC } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { rnd } from '../src/core/rng'
import { S } from '../src/state/store'
import { fame, poster } from '../src/world/biz'
import { LAST, openDay, openMen, total } from '../src/world/deadline'
import { dealsOf, ending, lost, partings } from '../src/world/deals'
import { foeClub } from '../src/world/foe'
import { changeJob, myFx } from '../src/world/game'
import { counsel, follow, homeMan, mate } from '../src/world/help'
import { prospect, weekly } from '../src/world/life'
import { loanOut, wantWage } from '../src/world/market'
import { enter, say } from '../src/world/press'
import { value } from '../src/world/ratings'
import { squad } from '../src/world/season'
import { type Player, type World, YROOM } from '../src/world/types'
import { youth } from '../src/world/youth'
import { career, settle, until, win } from '../tools/season'

const G = globalThis as any; for (const [k, v] of Object.entries({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} })) G[k] ??= v
const show = (C: FC<any>, p: any = {}) => { const t = renderToString(h(C, p)).replace(/<(style|svg)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' '); expect(t).not.toMatch(/undefined|NaN|\[object/); return t }
let P: any; beforeAll(async () => { P = { ...(await import('../src/ui/Comps')), ...(await import('../src/ui/Foe')) } })
const sharp = (w: World) => { mate(w)!.skill = 90; mate(w)!.until = 99999; return w }
/** a boy of your own, as good as you say */
const boy = (w: World, pos: Player['pos'], ovr: number, age = 18) => { const p = prospect(w, w.user, 'eng', pos, 3, age); p.pos = pos; p.ovr = ovr; p.pot = ovr + 12; p.home = w.user; p.ac = 1; p.sq = 2; return p }

describe('what belongs together works together', () => {
  it('your assistant looks at home before he looks at the market, and a boy he moves up gets a real contract', () => {
    const w = sharp(career(100, 7)), c = w.C[100], best = Math.max(...squad(w, 100).filter(p => p.pos === 'ST').map(p => p.ovr)), b = boy(w, 'ST', best + 1); b.until = w.yr + 1
    expect(homeMan(w, 'ST', best)).toMatchObject({ k: 'up', p: { id: b.id } }); expect(follow(w, { k: 'weak', act: { n: '', k: 'up', a: b.id } } as any)).toContain('first real contract'); expect(b.sq).toBe(0); expect(b.cu).toBe(1); expect(b.until).toBeGreaterThan(w.yr + 1)
    const away = boy(w, 'CB', c.str + 3, 21); away.sq = 0; loanOut(w, away, 101, { yr: w.yr, day: 300 } as any, 0); expect(away.club).toBe(101); expect(homeMan(w, 'CB', c.str)).toMatchObject({ k: 'back', p: { id: away.id } })
    const gone = boy(w, 'GK', 92, 22); gone.club = -1; gone.sq = 0; expect(homeMan(w, 'GK', 80)).toMatchObject({ k: 'home', p: { id: gone.id } }); follow(w, { k: 'weak', act: { n: '', k: 'home', a: gone.id } } as any); expect(gone.club).toBe(100)
  })
  it('his tip about contracts counts boys and men on loan, and opens the contracts page', () => {
    const w = sharp(career(100, 7)); until(w, x => x.day >= 130, win); const L = ending(w).filter(r => r.st === 'open' || r.st === 'no'), t = counsel(w).find(x => x.k === 'ex')
    const b = boy(w, 'CM', 60, 19); b.until = w.yr + 1; const now = ending(w).filter(r => r.st === 'open' || r.st === 'no'); expect(now.length).toBe(L.length + 1); const u = counsel(w).find(x => x.k === 'ex')!; expect(u.to).toEqual({ page: 'deals' }); if (now.length > 1) expect(u.t).toContain(`${now.length} contracts`); void t
    follow(w, u); expect(dealsOf(w).hand).toContain(b.id)
  }, 60000)
  it('a full youth team stays full without anybody being sent away', () => {
    const w = career('own', 5); while (squad(w, w.user, 2).length < YROOM) boy(w, 'CM', 40, 15); w.acad = { home: 5, west: 5, south: 5 } as any; const ids = squad(w, w.user, 2).map(p => p.id); for (let i = 0; i < 40; i++) weekly(w); expect(ids.every(i => w.P[i].club === w.user)).toBe(true)
    expect(w.P.filter(p => p && p.home === w.user && p.club === -1)).toHaveLength(0)
  })
  it('a man who grew up with you comes back for less, and rings first on deadline day', () => {
    const w = career(100, 7), c = w.C[100], p = boy(w, 'ST', c.str + 2, 23); p.club = -1; p.sq = 0; const less = wantWage(p, c); p.home = -1; const more = wantWage(p, c); expect(less).toBeLessThan(more); p.home = 100; expect(lost(w)).toContain(p); p.club = -2
    for (const q of squad(w, 100).filter(q => q.pos === 'ST')) q.ovr = c.str - 8; until(w, x => x.day === LAST[0] - 1, win); const hit = [1, 2, 3, 4, 5, 6].map(s => { const v = JSON.parse(JSON.stringify(w)) as World; v.day = LAST[0]; for (let i = 0; i < s; i++) rnd(v.rng); Object.assign(v.P[p.id], { club: -1, joined: w.yr - 2, ovr: Math.round(c.str) + 2, loan: null }); openDay(v); return { v, m: v.dd && openMen(v).find(x => x.pid === p.id) } }).find(x => x.m)!
    expect(hit).toBeTruthy(); expect(hit.m!.fee).toBe(0); expect(total(hit.v, hit.m!)).toBe(0); expect(hit.m!.why).toContain('grew up here')
  }, 60000)
  it('the papers ask about the man whose contract ends, and a broken word costs you', () => {
    const w = career(100, 7); until(w, x => x.day >= 200, win); const p = squad(w, 100, 0).sort((a, b) => b.ovr - a.ovr)[0]; p.until = w.yr + 1; p.ovr = Math.max(p.ovr, w.C[100].str + 2); delete w.room; for (const q of squad(w, 100)) if (q !== p) q.until = Math.max(q.until, w.yr + 3)
    const f = myFx(w).find(f => !f.done)!, R = enter(w, -1, f)!; expect(R.L.some(q => q.deal && q.who === p.id)).toBe(true); while (w.room!.L[w.room!.i].who !== p.id || !w.room!.L[w.room!.i].deal) { say(w, 0); w.room!.i++ } say(w, 0); expect(dealsOf(w).word).toContain(p.id)
    delete w.room; expect(enter(w, -1, f)!.L.some(q => q.deal)).toBe(false); const fans = (w.C[100].fans = 70); p.age = 26; w.yr++; expect(partings(w)).toContain(p); w.yr--; expect(w.C[100].fans).toBeLessThan(fans)
  }, 60000)
  it('a youth game against the rival coach counts between the two of you, and both pages say so', () => {
    const w = career(100, 7), y = youth(w)!; until(w, x => x.day >= 3 && !!x.foe, win); delete w.yt; const c = foeClub(w)!, z = youth(w)!; expect(z.table.some(r => r.t === c.id)).toBe(true); void y; S.w = w; expect(show(P.FoePage)).toMatch(/same youth league|youth teams met too/)
    until(w, x => x.yt!.g.some(g => (g.h === c.id || g.a === c.id) && (g.h === 100 || g.a === 100) && g.hg !== g.ag), win); if (w.foe!.club === c.id) { expect(w.foe!.log.some(l => /youth team beat/.test(l.t))).toBe(true); S.w = w; expect(show(P.FoePage)).toContain('Your youth teams met too') }
    S.sub = { world: 'c' }; expect(show(P.Comps)).toMatch(/Under-20 League Your youth team is \d/)
  }, 60000)
  it('the first game of one of your own is news, and the fans like it', () => {
    const w = career(100, 7), c = w.C[100]; c.fans = 60; until(w, x => { const f = myFx(x).find(f => !f.done)!; return f.day === x.day && x.comps[f.c].k !== 'friendly' }, win); const was = c.fans, b = w.P[c.xi[5]]; b.home = 100; b.hist = []; b.st.ap = 0
    settle(w, win); expect(b.st.ap).toBe(1); expect(w.news.some(n => n.p === b.id && /one of their own, plays his first game/.test(n.t))).toBe(true); expect(c.fans).toBeGreaterThan(was)
  }, 60000)
  it('an award puts a man on the posters for a year, and a new deal is worth money at once', () => {
    const w = career(100, 7), L = squad(w, 100, 0).sort((a, b) => b.ovr - a.ovr), p = L[3]; expect(fame(w, p)).toBe(0); w.awards.push({ yr: w.yr, t: 'Golden Crown', pid: p.id, club: 100 } as any); expect(fame(w, p)).toBe(4); p.ovr = L[0].ovr; expect(poster(w)!.id).toBe(p.id); w.yr += 2; expect(fame(w, p)).toBe(0)
    expect(value(80, 25, 82, 1)).toBeLessThan(value(80, 25, 82, 3))
  })
  it('the old club’s habits stay there when you change jobs', () => { const w = career(100, 7); w.habit = [{ ...w.C[100].tac }]; changeJob(w, 120); expect(w.user).toBe(120); expect(w.habit).toEqual([]) })
})
