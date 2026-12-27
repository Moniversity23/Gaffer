import names from '../data/names.json'
import clubs from '../data/clubs.json'
import { clamp, lerp } from '../core/math'
import { chance, gauss, hash, int, makeRng, pick, range, rnd, shuffle, weighted, type RngState } from '../core/rng'
import { DEFAULT_TACTICS, type Pos, type Tactics } from '../engine/types'
import { FORMATION_NAMES } from '../engine/tactics'
import { at, fairWage, makeAttrs, rate, value } from './ratings'
import { type Club, NATS, type Nat, newSeason, PASS, type Player, type Staff, type World } from './types'

// 'rec': how many of the surnames, from the start of the list, the commentator has a recording of. 'not': pairs that would spell a real footballer, as "first:last,last;first:last"
const NAMES = names as Record<string, { lang: string; first: string[]; last: string[]; rec: number; not: string }>
const NOT: Record<string, Set<number>> = {}
const real = (g: string, f: number, l: number) => (NOT[g] ??= new Set(NAMES[g].not.split(';').flatMap(x => { const [a, b] = x.split(':'); return (b ?? '').split(',').map(y => +a * 1000 + +y) }))).has(f * 1000 + l)
/** half the time a surname the commentator can say, and then a first name that does not turn it into somebody real */
const surname = (g: string, v: number) => { const { rec, last } = NAMES[g]; return Math.floor(v < 0.5 ? v * 2 * rec : rec + (v * 2 - 1) * (last.length - rec)) }
const forename = (g: string, i: number, l: number) => { const F = NAMES[g].first; while (real(g, i, l)) i = (i + 1) % F.length; return F[i] }
export const fullName = (r: RngState, g: string) => { const i = Math.floor(rnd(r) * NAMES[g].first.length), l = Math.floor(rnd(r) * NAMES[g].last.length); return forename(g, i, l) + ' ' + NAMES[g].last[l] }
export const recorded = (g: string, li: number) => li < (NAMES[g]?.rec ?? 0)
export const SQUAD: Pos[] = ['GK', 'GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'LB', 'RB', 'RB', 'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST', 'ST']
const ALT: Record<Pos, Pos[]> = { GK: [], CB: ['DM', 'RB', 'LB'], LB: ['LM', 'CB'], RB: ['RM', 'CB'], DM: ['CM', 'CB'], CM: ['DM', 'AM'], AM: ['CM', 'LW', 'RW'], LM: ['LW', 'LB'], RM: ['RW', 'RB'], LW: ['RW', 'LM', 'ST'], RW: ['LW', 'RM', 'ST'], ST: ['AM', 'RW', 'LW'] }
const pickW = (r: RngState, a: [string, number][]) => weighted(r, a, x => x[1])[0]

export function makePlayer(w: { rng: RngState; pid: number; yr: number }, o: { grp: string; pos: Pos; ovr: number; age: number; club: number; rep: number; pot?: number; sq?: 0 | 1 | 2; nat?: string }): Player {
  const r = w.rng, N = NAMES[o.grp], li = surname(o.grp, rnd(r)), id = w.pid++
  const ovr = clamp(o.ovr, 34, 94)
  const room = o.age >= 29 ? 0 : clamp((28 - o.age) * 1.35, 0, 17) * clamp(0.24 + rnd(r) * 0.66 + (chance(r, 0.05) ? 0.4 : 0), 0, 1.25)
  const pot = clamp(Math.round(o.pot ?? ovr + room), Math.ceil(ovr), 96)
  const a = makeAttrs(r, o.pos, ovr), tall = { GK: 190, CB: 187, ST: 182, DM: 182 }[o.pos as string] ?? 177
  const h = Math.round(clamp(tall + gauss(r) * 5, 163, 203)), bmi = clamp(23 + gauss(r) * 1.15 + (o.pos === 'CB' || o.pos === 'GK' ? 0.5 : 0), 20, 26.5)
  const p: Player = {
    id, f: forename(o.grp, Math.floor(rnd(r) * N.first.length), li), l: N.last[li], grp: o.grp, li, nat: o.nat ?? pickW(r, PASS[o.grp]), age: o.age, bd: int(r, 0, 363), pos: o.pos, alt: shuffle(r, [...ALT[o.pos]]).slice(0, chance(r, 0.6) ? 1 : chance(r, 0.4) ? 2 : 0), foot: chance(r, ['LB', 'LW', 'LM'].includes(o.pos) ? 0.22 : 0.8) ? 1 : 0, h, w: Math.round(bmi * (h / 100) ** 2),
    a, ovr: Math.round(rate(a, o.pos)), pot, val: 0, wage: 0, until: w.yr + int(r, 1, 4), clause: 0, mor: int(r, 58, 80), cond: 100, sharp: int(r, 55, 75), inj: 0, injN: '', susp: 0, form: [], st: newSeason(), hist: [], caps: 0, cg: 0, pers: int(r, 0, 7), club: o.club, sq: o.sq ?? 0, loan: null, list: 0, tr: '', want: '', role: 0, joined: w.yr - int(r, 0, 4), paid: 0, home: chance(r, 0.24) ? o.club : -1, trait: [], log: [],
  }
  p.trait = traits(p, r); p.val = value(p.ovr, p.age, p.pot, p.until - w.yr); p.wage = Math.round((fairWage(p.ovr, p.age, o.rep) * range(r, 0.85, 1.2)) / 50) * 50
  if (p.ovr > 74 && chance(r, 0.35)) p.clause = Math.round((p.val * range(r, 1.5, 2.6)) / 1e5) * 1e5
  if (p.ovr >= 75) { p.caps = Math.max(0, Math.round((p.ovr - 74) * (p.age - 19) * range(r, 0.2, 0.8))); if (p.pos === 'ST' || p.pos === 'LW' || p.pos === 'RW' || p.pos === 'AM') p.cg = Math.round(p.caps * range(r, 0.05, 0.35)) }
  return p
}
export function traits(p: Player, r: RngState): number[] {
  const t: number[] = [], A = (k: Parameters<typeof at>[1]) => at(p, k), o = p.ovr
  if (p.pos === 'GK') { if (A('ref') > o + 3) t.push(9); if (A('dis') > o || A('one') > o + 4) t.push(10) } else {
    if (A('fin') > Math.max(68, o + 3)) t.push(0); if (A('pac') > Math.max(76, o + 6)) t.push(1); if (A('vis') > Math.max(70, o + 4) && A('pas') > o) t.push(2); if (A('fk') > Math.max(70, o + 3)) t.push(3); if (A('hea') > Math.max(70, o + 3) && p.h > 184) t.push(4); if (A('tac') > Math.max(70, o + 4)) t.push(5); if (A('lon') > Math.max(70, o + 5)) t.push(6); if (A('sta') > Math.max(76, o + 6)) t.push(7); if (A('dri') > Math.max(74, o + 5)) t.push(8); if (p.pos === 'CB' && A('pos') > o + 3) t.push(11)
  }
  if (A('com') > o + 8) t.push(12); if (A('nat') < 42 && chance(r, 0.6)) t.push(13); if (A('lea') > 82) t.push(14)
  return t.slice(0, 4)
}
const COLS = [['#c8102e', '#ffffff', '#ffffff'], ['#0b3d91', '#ffffff', '#f2c230'], ['#111418', '#ffffff', '#d4af37'], ['#0a7a3b', '#ffffff', '#ffffff'], ['#6cabdd', '#ffffff', '#1c2c5b'], ['#f2b705', '#1d1d1b', '#1d1d1b'], ['#7a1f3d', '#7fc4e8', '#7fc4e8'], ['#ffffff', '#1b2a5c', '#1b2a5c'], ['#ff6a13', '#111418', '#111418'], ['#4b2e83', '#ffffff', '#c9b6ff'], ['#e4002b', '#111418', '#111418'], ['#00665e', '#f4e7c5', '#f4e7c5'], ['#1f4ed8', '#e4002b', '#ffffff'], ['#2e7d32', '#f2c230', '#111418'], ['#8c1d18', '#f4c430', '#f4c430'], ['#ffffff', '#c8102e', '#c8102e'], ['#14213d', '#fca311', '#fca311'], ['#007a87', '#ffffff', '#ffffff']]
export const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255 }
export const dist = (a: string, b: string) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255)) }
export const clash = (a: Club, b: Club) => dist(a.kit.a, b.kit.a) < 130
export function makeManager(r: RngState, nat: Nat, rep: number, yr: number) { const g = weighted(r, NATS[nat].grps, x => x[1])[0]; return { name: fullName(r, g), lvl: clamp(Math.round(1 + (rep / 100) * 4.6 + gauss(r) * 0.5), 1, 5), rep: clamp(rep + gauss(r) * 6, 5, 99), since: yr, seed: hash(r.s, 3), grp: g } }
export function styleTactics(r: RngState, lvl: number): Tactics {
  const t: Tactics = { ...DEFAULT_TACTICS, formation: pick(r, FORMATION_NAMES) }
  const s = int(r, 0, 5)
  if (s === 0) Object.assign(t, { passing: 0, press: 2, line: 2, tempo: 1, mentality: 1 }); else if (s === 1) Object.assign(t, { counter: 1, line: 0, passing: 2, tempo: 2 }); else if (s === 2) Object.assign(t, { focus: 1, width: 2 }); else if (s === 3) Object.assign(t, { press: 2, tempo: 2 }); else if (s === 4) Object.assign(t, { line: 0, press: 0, mentality: -1 })
  if (lvl <= 2 && t.press === 2) t.press = 1
  t.corners = int(r, 0, 2); t.freekicks = int(r, 0, 2); return t
}
export const code = (n: string) => { const w = n.normalize('NFD').replace(/[^A-Za-z ]/g, '').toUpperCase().split(' ').filter(x => !['DE', 'DO', 'DU', 'LA', 'DI'].includes(x)); return (w.length > 1 ? w[0].slice(0, 2) + w[w.length - 1][0] : w[0].slice(0, 3)).padEnd(3, 'X') }
export function makeStaff(r: RngState, id: number, kind: Staff['kind'], skill: number, nat: Nat, yr: number): Staff { const g = weighted(r, NATS[nat].grps, x => x[1])[0], s = clamp(Math.round(skill + gauss(r) * 9), 20, 96); return { id, name: fullName(r, g), kind, skill: s, pot: clamp(Math.round(s + gauss(r) * 10), 15, 97), wage: Math.round((500 * Math.exp((s - 40) * 0.052)) / 50) * 50, until: yr + int(r, 1, 3), nat: PASS[g][0][0], job: null } }

export function makeWorld(seed: number, yr = 2026): World {
  const rng = makeRng(seed), r = rng
  const w: World = { v: 1, seed, rng, day: 0, yr, pid: 1, mid: 1, fid: 1, P: [], C: [], comps: [], fx: [], msg: [], news: [], me: null as any, user: -1, staff: [], staffPool: [], know: {}, short: [], bids: [], acad: {}, training: { focus: 'balanced', load: 1 }, lastXI: [], rec: {}, hof: [], awards: [], intl: [], ntr: {}, coef: { ENG: 92, ESP: 88, GER: 82, ITA: 82, FRA: 70, BRA: 64, POR: 60, NGA: 38 }, offers: [], summer: 0, over: 0, rel: {}, prefs: { quality: 'balanced', view: 'extended', vol: 0.9, com: 1, crowd: 0.8, len: 1 }, past: [], sold: [], tseen: {} }
  for (const nat of Object.keys(NATS) as Nat[]) {
    const src = (clubs as any)[nat], info = NATS[nat]
    for (const t of [1, 2] as const) (src['t' + t] as string[]).forEach((name, i) => {
      const id = w.C.length, q = 1 - i / 15, lv = info.lv[t - 1] + (t === 1 ? lerp(-3.8, 8.2, q ** 1.7) : lerp(-3, 4, q)) + gauss(r) * 0.6
      const rep = clamp(Math.round((lv - 50) * 2.45 + 4), 6, 97), cap = Math.round((nat === 'NGA' ? 0.55 : nat === 'POR' ? 0.75 : 1) * (t === 1 ? lerp(17000, 78000, q ** 1.6) : lerp(7000, 32000, q)) * range(r, 0.88, 1.12) / 100) * 100
      const c1 = COLS[(id * 7 + int(r, 0, 3)) % COLS.length], pat = chance(r, 0.42) ? 0 : int(r, 1, 7), dark = lum(c1[0]) < 0.55
      const alt = COLS.filter(k => dist(k[0], c1[0]) > 190), c2 = pick(r, alt)
      const num = (bg: string, a: string) => (dist(bg, a) > 170 ? a : lum(bg) > 0.5 ? '#14181f' : '#ffffff')
      const kit = { a: c1[0], b: c1[1], c: c1[2], pat, shorts: chance(r, 0.5) ? c1[1] : c1[0], socks: chance(r, 0.7) ? c1[0] : c1[1], num: pat === 1 || pat === 2 || pat === 3 ? (dark ? '#f6d33c' : '#14181f') : num(c1[0], c1[1]) }
      const kit2 = { a: c2[0], b: c2[1], c: c2[2], pat: chance(r, 0.7) ? 0 : 5, shorts: c2[0], socks: c2[0], num: num(c2[0], c2[1]) }
      const gk = pick(r, ['#e6d81c', '#1fbf62', '#ff7a1a', '#d94fd0', '#20c5d8'].filter(k => dist(k, c1[0]) > 150)), mgr = makeManager(r, nat, rep, yr - int(r, 0, 4))
      const rich = Math.exp((rep - 50) * 0.055) * info.tv ** 0.5
      w.C.push({ id, nat, tier: t, name, code: code(name), rep, cash: Math.round(rich * 9e6), budget: Math.round((rich * 7e6) / 1e5) * 1e5, wageCap: 0, cap, ground: name.split(' ')[0] + ' ' + pick(r, ['Park', 'Arena', 'Stadium', 'Ground', 'Road', 'Field']), seed: hash(seed, id, 77), fac: { train: clamp(Math.round(rep / 11 + gauss(r)), 1, 10), youth: clamp(Math.round(rep / 12 + gauss(r) * 1.4), 1, 10), med: clamp(Math.round(rep / 12 + gauss(r)), 1, 10), stad: clamp(Math.round(rep / 12 + gauss(r)), 1, 10), scout: clamp(Math.round(rep / 12 + gauss(r)), 1, 10) }, kit, kit2, gk: { a: gk, b: '#14181f', c: '#14181f', pat: 0, shorts: gk, socks: gk, num: '#14181f' }, tac: styleTactics(r, mgr.lvl), xi: [], bench: [], mgr, fans: 62, board: 60, aim: 0, rival: -1, form: [], str: lv, fin: { wk: [], season: {}, last: {} }, hon: [], ticket: Math.round(clamp(8 + rep * 0.5, 4, 60) * (nat === 'NGA' ? 0.22 : 1)), build: null, debt: 0 })
      const used = new Set<string>() // no two men in a starting squad share a surname while the name pool allows it
      SQUAD.forEach((pos, k) => {
        const depth = SQUAD.slice(0, k).filter(x => x === pos).length, age = clamp(Math.round(25.6 + gauss(r) * 4.2 - (depth > 1 ? 2.5 : 0)), 17, 37)
        const o = lv + gauss(r) * 2.4 - depth * 2.7 - (age < 20 ? 6 : age < 22 ? 2.5 : 0) + (chance(r, 0.04) ? 3.5 : 0) + 1.1
        const pl = makePlayer(w, { grp: weighted(r, info.grps, x => x[1])[0], pos, ovr: o, age, club: id, rep, sq: k > 22 && t === 1 ? 0 : 0 })
        const L = NAMES[pl.grp].last; for (let t = 0; t < L.length && used.has(pl.l); t++) { pl.li = (pl.li + 1) % L.length; pl.l = L[pl.li] } pl.f = forename(pl.grp, NAMES[pl.grp].first.indexOf(pl.f), pl.li); used.add(pl.l); w.P.push(pl)
      })
      if (t === 1 || i < 6) for (let k = 0; k < 4; k++) { const age = int(r, 16, 18), pt = clamp(info.lv[0] + gauss(r) * 7 + rep * 0.05, 50, 93); w.P.push(makePlayer(w, { grp: chance(r, 0.8) ? info.grps[0][0] : weighted(r, info.grps, x => x[1])[0], pos: pick(r, SQUAD), ovr: pt - 14 - rnd(r) * 9, age, club: id, rep: rep * 0.4, pot: pt, sq: 2 })) }
    })
  }
  for (let k = 0; k < w.C.length; k += 2) { w.C[k].rival = k + 1; w.C[k + 1].rival = k }
  for (let k = 0; k < 260; k++) { const nat = pick(r, Object.keys(NATS) as Nat[]), age = int(r, 19, 35); const p = makePlayer(w, { grp: weighted(r, NATS[nat].grps, x => x[1])[0], pos: pick(r, SQUAD), ovr: 55 + gauss(r) * 7, age, club: -1, rep: 15 }); p.until = yr; w.P.push(p) }
  for (const c of w.C) c.wageCap = Math.round((w.P.filter(p => p.club === c.id).reduce((s, p) => s + p.wage, 0) * 1.18) / 1000) * 1000
  // P is indexed by id for speed
  const byId: Player[] = []; for (const p of w.P) byId[p.id] = p; w.P = byId
  return w
}
