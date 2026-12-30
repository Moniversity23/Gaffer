import { clamp } from '../core/math'
import { gauss, int, weighted } from '../core/rng'
import { dist, lum, makePlayer, SQUAD } from './gen'
import { type Club, NATS, type World } from './types'

/** a club somebody dreamed up: everything about it that is a matter of taste */
export interface OwnClub { name: string; code: string; ground: string; a: string; b: string; c: string; pat: number; a2: string; b2: string; crest: [number, number] }
/** where every new club begins: the second division of the country with the lowest standing in the game */
export const BOTTOM = 'NGA' as const
export const START = { cash: 9e4, cap: 1500, lvl: 52.5 }
const ink = (bg: string, a: string) => (dist(bg, a) > 170 ? a : lum(bg) > 0.5 ? '#14181f' : '#ffffff')
/** shirt number that can be read on the pattern it sits on */
const num = (pat: number, a: string, b: string, c: string) => (pat >= 1 && pat <= 3 ? [c, '#14181f', '#ffffff', '#f6d33c'].sort((x, y) => Math.min(dist(y, a), dist(y, b)) - Math.min(dist(x, a), dist(x, b)))[0] : ink(a, b))
export const kits = (o: OwnClub) => ({ kit: { a: o.a, b: o.b, c: o.c, pat: o.pat, shorts: o.b, socks: o.a, num: num(o.pat, o.a, o.b, o.c) }, kit2: { a: o.a2, b: o.b2, c: o.b2, pat: 0, shorts: o.a2, socks: o.a2, num: ink(o.a2, o.b2) } })
/** what is wrong with it, in words, or nothing */
export function check(o: OwnClub, w: World | null): string {
  const n = o.name.trim(); if (n.length < 3) return 'Give your club a name of at least three letters.'
  if (!/^[A-Za-z0-9]{2,4}$/.test(o.code.trim())) return 'The short name needs 2 to 4 letters.'
  if (dist(o.a, o.b) < 60) return 'Pick a second colour that stands out from the first.'
  if (dist(o.a, o.a2) < 130) return 'The away shirt is too close to the home shirt.'
  if (w?.C.some(c => c.name.toLowerCase() === n.toLowerCase())) return 'Another club already has that name.'
  return ''
}
/** the league stays at sixteen: your club takes the licence of the weakest one there, with a squad, a ground and a bank account to match */
export function ownClub(w: World, o: OwnClub): Club {
  const r = w.rng, c = w.C.filter(x => x.nat === BOTTOM && x.tier === 2).sort((a, b) => a.str - b.str)[0], K = kits(o)
  w.P.forEach((p, i) => { if (p && p.club === c.id) delete w.P[i] })
  Object.assign(c, { name: o.name.trim(), code: o.code.trim().toUpperCase(), ground: o.ground.trim() || o.name.trim().split(' ')[0] + ' Ground', rep: 5, cash: START.cash, cap: START.cap, fac: { train: 1, youth: 1, med: 1, stad: 1, scout: 1 }, ...K, gk: { ...c.gk, ...(dist(c.gk.a, o.a) < 150 ? (g => ({ a: g, shorts: g, socks: g }))(['#e6d81c', '#1fbf62', '#ff7a1a', '#d94fd0', '#20c5d8'].sort((x, y) => dist(y, o.a) - dist(x, o.a))[0]) : {}) }, crest: o.crest, own: 1, fans: 55, hon: [], form: [], debt: 0, build: null, ticket: 1, str: START.lvl })
  const used = new Set<string>(), info = NATS[BOTTOM]
  SQUAD.forEach((pos, k) => {
    const depth = SQUAD.slice(0, k).filter(x => x === pos).length, age = clamp(Math.round(24.5 + gauss(r) * 4.4), 17, 35), grp = weighted(r, info.grps, x => x[1])[0]
    let p = makePlayer(w, { grp, pos, ovr: START.lvl + gauss(r) * 2 - depth * 1.8 - (age < 20 ? 3 : 0), age, club: c.id, rep: 5 }); for (let t = 0; t < 12 && used.has(p.l); t++) p = makePlayer(w, { grp, pos, ovr: p.ovr, age, club: c.id, rep: 5 })
    used.add(p.l); p.joined = w.yr; p.home = -1; p.clause = 0; p.until = w.yr + int(r, 1, 3); w.P[p.id] = p
  })
  return c
}
/** what the league gives a club you made yourself each summer it stays in the second division: enough for a good signing or two, nothing for a club that has money or a name */
export const growth = (c: Club) => (c.own && c.tier === 2 && c.cash < 9e5 && c.rep < 30 ? Math.round(NATS[c.nat].tv * 340) * 1e4 : 0)
