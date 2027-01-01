import { foeAnswer, foeOut, foeWeek, hear } from './foe'
import { clamp } from '../core/math'
import { dealsAnswer, moveUp, signed, youthEnd } from './deals'
import { chance, gauss, int, pick, range, rnd, shuffle, weighted } from '../core/rng'
import { ATTRS, type AttrKey, type Pos } from '../engine/types'
import { makeManager, makePlayer, styleTactics } from './gen'
import { loadOf } from './heal'
import { mail, news } from './mail'
import { askPrice, bond, eur, games, going, nm, roots, wantWage, plans, shape } from './market'
import { at, GKA, rate, value, weights } from './ratings'
import { attendance, canTrade, money, rosters, sortTable, squad } from './season'
import { bizWeek } from './biz'
import { does, MORE, moreSeats } from './build'
import { extraWeek, inExtra, WORK } from './extra'
import { ago, moment, momentDone, MOMENTS } from './moments'
import { schooling } from './youth'
import { acadWeek, bill, borrow, flows, loans, repay, scale, youthWage } from './books'
import { type Club, COUNTRY, NATS, type Player, type Staff, type World, SQUAD, YROOM } from './types'

export const FOCUS: Record<string, { name: string; k: AttrKey[] }> = {
  balanced: { name: 'Balanced', k: [] }, attack: { name: 'Attacking play', k: ['fin', 'sho', 'dri', 'cro', 'lon', 'vis'] }, defend: { name: 'Defending', k: ['tac', 'pos', 'ant', 'hea', 'con'] }, possession: { name: 'Possession', k: ['pas', 'fir', 'ctl', 'vis', 'dec', 'com'] },
  physical: { name: 'Physical', k: ['pac', 'acc', 'str', 'sta', 'jum', 'agi', 'bal'] }, tactical: { name: 'Tactical', k: ['pos', 'dec', 'tea', 'ant', 'con', 'wor'] }, set: { name: 'Set pieces', k: ['fk', 'cro', 'hea', 'jum'] }, keeper: { name: 'Goalkeeping', k: ['ref', 'han', 'gkp', 'div', 'aer', 'one', 'dis'] }, recovery: { name: 'Recovery', k: [] },
}
const PHYS = new Set<AttrKey>(['pac', 'acc', 'str', 'sta', 'agi', 'bal', 'jum', 'nat']), MENT = new Set<AttrKey>(['vis', 'dec', 'com', 'pos', 'ant', 'con', 'lea', 'tea'])
const coach = (w: World, c: Club, k: Staff['kind']) => (c.id === w.user ? Math.max(25, ...w.staff.filter(s => s.kind === k).map(s => s.skill)) : 30 + c.rep * 0.55)

/** weekly growth and decline. Room to grow × age × minutes × facilities × character; old legs go before old heads. */
export function develop(w: World, p: Player, c: Club | null) {
  const r = w.rng, mine = c?.id === w.user, tr = c ? c.fac.train : 2, yth = c ? c.fac.youth : 1, load = mine ? loadOf(w) : 1, room = p.pot - p.ovr
  const age = p.age, ageK = age < 18 ? 1.25 : age < 21 ? 1.15 : age < 24 ? 0.8 : age < 27 ? 0.42 : age < 30 ? 0.14 : 0
  const min = p.st.ap ? clamp(p.st.min / Math.max(1, (w.day / 7 - 3) * 60), 0, 1.15) : 0, pro = [1.18, 1.08, 1, 0.88, 0.8, 1.04, 1.14, 0.94][p.pers]
  const ment = mine && age < 22 && w.P.some(q => q && q.club === c!.id && q.age > 28 && q.pos === p.pos && (q.pers === 0 || q.pers === 5)) ? 1.1 : 1
  const solo = mine && inExtra(w, p) // six weeks alone with a coach: worth most to a man who gets no games
  let g = 0
  if (room > 0 && p.inj <= 0) g = 0.045 * ageK * clamp(room / 9, 0.18, 1.35) * (age < 20 ? does.youth(yth) : does.train(tr)) * (solo ? 2.1 - 0.7 * Math.min(1, min) : 0.55 + 0.6 * min + (mine ? schooling(w, p) : p.sq === 2 ? 0.25 : 0)) * pro * ment * (0.8 + (coach(w, c ?? w.C[0], age < 20 ? 'youth' : 'coach') / 100) * 0.4) * [0.72, 1, 1.22][load] * (0.85 + p.mor / 330) * clamp(1 - (p.ovr - 83) / 13, 0.12, 1)
  let dec = age >= 30 ? 0.011 * (age - 29) ** 1.28 * (1.35 - at(p, 'nat') / 160) : 0; if (p.pos === 'GK') dec *= age < 34 ? 0.15 : 0.6
  if (p.inj > 40) dec += 0.02; if (solo) dec *= 0.5
  const foc = mine ? FOCUS[p.tr || (solo ? WORK[p.pos] : w.training.focus)] ?? FOCUS.balanced : FOCUS.balanced, W = weights(p.pos), n = W.length
  if (g > 0) for (const [i, wt] of W) { const k = ATTRS[i], f = foc.k.length ? (foc.k.includes(k) ? 1.75 : 0.72) : 1; p.a[i] = Math.min(98, p.a[i] + g * f * (0.6 + rnd(r) * 0.8) * (0.7 + (wt * n) * 0.3) * (PHYS.has(k) && age > 26 ? 0.3 : 1)) }
  if (mine && foc.k.length && room > -3) for (const k of foc.k) if (!GKA.has(k) || p.pos === 'GK') { const i = ATTRS.indexOf(k); p.a[i] = Math.min(98, p.a[i] + (solo ? 0.012 + 0.09 * clamp(room / 7, 0.1, 1) : 0.012) * (0.6 + tr * 0.06) * pro) }
  if (dec > 0) ATTRS.forEach((k, i) => { if (GKA.has(k) && p.pos !== 'GK') return; p.a[i] = Math.max(8, p.a[i] - dec * (PHYS.has(k) ? 1.75 : MENT.has(k) ? -0.12 : 0.5) * (0.6 + rnd(r) * 0.8)) })
  p.ovr = Math.round(rate(p.a, p.pos)); if (p.ovr > p.pot) p.pot = p.ovr
}
export function weekly(w: World) {
  const wk = Math.floor(w.day / 7), r = w.rng
  w.P.forEach(p => {
    if (!p) return; const c = p.club >= 0 ? w.C[p.club] : null
    if (c?.id === w.user || (p.id + wk) % 4 === 0) { const n = c?.id === w.user ? 1 : 4; for (let i = 0; i < n; i++) develop(w, p, c) }
    if (wk % 4 === 0) { p.val = value(p.ovr, p.age, p.pot, p.until - w.yr); if (c?.id === w.user) p.log.push(p.ovr) }
    p.mor += (62 - p.mor) * 0.035; if (p.sharp > 40 && p.inj <= 0) p.sharp -= 2.5
  })
  const R = rosters(w), away = w.P.filter(p => p?.loan)
  for (const c of w.C) { // the books: one balance, and everything goes through it
    const L = flows(w, c, R[c.id]), x = repay(c), inc = L['Television'] + L['Sponsors'] + L['Shirts and shop']; L['Wages'] = -bill(w, c, R[c.id], away); if (x) { L['Loan repayments'] = -x; c.debt -= x }
    let net = 0; for (const k in L) { money(w, c, k, L[k]); net += L[k] } c.fin.wk.push([wk, Math.round(net), Math.round(c.cash)]); if (c.fin.wk.length > 60) c.fin.wk.shift()
    if (c.id === w.user) { c.red = c.cash < 0 ? (c.red ?? 0) + 1 : 0; continue }
    // owners of other clubs do not let money lie idle for ever, and they step in before the lights go out
    const full = inc * 42; if (c.cash > full) c.cash -= (c.cash - full) * 0.04; else if (c.cash < -inc * 4) c.cash += inc * 6; else if (c.cash < inc * 12) c.cash += inc * 0.3
  }
  extraWeek(w); scouts(w); academy(w); bizWeek(w); userWeek(w); foeWeek(w)
  for (const c of w.C) if (c.build && w.day >= c.build.day) { finishBuild(w, c) }
  if (wk % 3 === 1) managers(w)
  plans(w, R); for (const c of w.C) if ((c.id + wk) % 8 === 0) shape(w, c, R[c.id])
  for (const c of w.C) if (c.id !== w.user && chance(r, 0.004)) improve(w, c)
}
function improve(w: World, c: Club) { const k = pick(w.rng, ['train', 'youth', 'med', 'stad', 'scout'] as const); const x = facCost(c, k); if (c.fac[k] < 10 && c.cash > x * 3.5) { c.cash -= x; c.fac[k]++ } }
/** days from one season's start to the next, the summer included */
export const YEAR = 364
export const facCost = (c: Club, k: string) => (k === 'cap' ? Math.round((c.cap * MORE * 3400 * Math.sqrt(NATS[c.nat].tv + 0.1)) / 1e5) * 1e5 : Math.round((9e5 * Math.pow(1.62, c.fac[k as keyof Club['fac']]) * Math.sqrt(NATS[c.nat].tv + 0.08)) / 1e5) * 1e5)
/** how many weeks a job takes: new seats, or the next level of a building */
export const buildWeeks = (c: Club, k: string) => (k === 'cap' ? 15 : 5 + Math.ceil(c.fac[k as 'train'] * 0.75))
export function startBuild(w: World, k: string): string { const c = w.C[w.user]; if (c.build) return 'The builders are already on site.'; const x = facCost(c, k); if (c.cash < x) return `The club needs ${eur(x)} in the bank.`; if (k !== 'cap' && c.fac[k as 'train'] >= 10) return 'Already world class.'; money(w, c, 'Facilities', -x); const wk = buildWeeks(c, k); c.build = { k, day: w.day + wk * 7, wk }; return '' }
/** a new season: the builders kept working through the summer, and what they finished by now is ready */
export function carryBuild(w: World) { for (const c of w.C) if (c.build) { c.build.day -= YEAR; if (c.build.day <= 0) finishBuild(w, c) } }
/**
 * Work begun in an older version of the game. Its finishing day was counted from the season it began in, so after a new season
 * it seemed to start again or never ended. The share already done is kept, and the rest takes the shorter time of today.
 */
export function healBuild(w: World) {
  for (const c of w.C) { const b = c.build; if (!b || b.wk) continue; const old = b.k === 'cap' ? 154 : 56 + c.fac[b.k as 'train'] * 7; let left = b.day - w.day; if (!c.fin.season['Facilities'] || left > old) left -= YEAR; while (left > old) left -= YEAR; b.wk = buildWeeks(c, b.k); b.day = w.day + Math.max(0, Math.round((left / old) * b.wk * 7)) }
}
function finishBuild(w: World, c: Club) { const b = c.build!, was = c.cap; c.build = null; if (b.k === 'cap') c.cap = moreSeats(c); else c.fac[b.k as 'train'] = Math.min(10, c.fac[b.k as 'train'] + 1); if (c.id === w.user) mail(w, 'club', b.k === 'cap' ? `${c.ground} now holds ${c.cap.toLocaleString()}` : 'Building work finished', b.k === 'cap' ? `${(c.cap - was).toLocaleString()} new seats are ready for the next home game: ${was.toLocaleString()} before, ${c.cap.toLocaleString()} now.` : `Your ${({ train: 'training ground', youth: 'youth facilities', med: 'medical centre', stad: 'matchday facilities', scout: 'recruitment centre' } as any)[b.k]} have been upgraded to level ${c.fac[b.k as 'train']}.`, {}) }

// ───────── scouting: you only know what somebody has seen ─────────
export const known = (w: World, p: Player) => (p.club === w.user || p.loan?.from === w.user ? 100 : clamp(Math.max(w.know[p.id] ?? 0, (p.ovr - 66) * 3.4 + (p.club >= 0 && w.C[p.club].nat === w.C[w.user]?.nat ? 26 : 6) + (p.caps ? 8 : 0)), 5, 96))
/** what your reports say a number is: exact when he is fully scouted, a range when he is not */
export function seen(w: World, p: Player, i: number, v: number): [number, number] { const k = known(w, p); if (k >= 92) return [Math.round(v), Math.round(v)]; const e = (100 - k) * 0.115, h = (((p.id * 9301 + i * 49297) % 233280) / 233280 - 0.5) * e; return [Math.max(1, Math.round(v + h - e / 2)), Math.min(99, Math.round(v + h + e / 2))] }
function scouts(w: World) {
  const r = w.rng, me = w.C[w.user]; if (!me) return
  for (const s of w.staff) {
    if (s.kind !== 'scout' || !s.job) continue; const j = s.job; j.wk++; const q = (s.skill / 100) * does.scout(me.fac.scout)
    if (j.pid > 0) { const p = w.P[j.pid]; if (!p) { s.job = null; continue } w.know[p.id] = clamp((w.know[p.id] ?? known(w, p)) + 26 + q * 26, 0, 100); if (w.know[p.id] >= 92) { report(w, s, p); s.job = null } continue }
    const L = w.P.filter(p => p && p.club !== w.user && !p.loan && (j.grp === '' || p.grp === j.grp) && (j.pos === '' || p.pos === j.pos) && p.age >= j.min && p.age <= j.max)
    for (const p of shuffle(r, L).slice(0, 14)) w.know[p.id] = clamp((w.know[p.id] ?? 0) + 8 + q * 16, 0, 100)
    // a good scout hears about the right names sooner
    const lv = me.str, c = L.filter(p => (w.know[p.id] ?? 0) < 88 && p.pot + gauss(r) * (11 - (s.pot / 100) * 9) > lv + 3 && p.ovr > lv - 22 && askPrice(w, p, me) < me.cash * 1.15 + 2e5 * scale(me))
    if (c.length && chance(r, 0.24 + q * 0.5)) { const p = weighted(r, c, x => Math.max(0.1, x.pot - lv) * (x.age < 22 ? 1.6 : 1)); w.know[p.id] = clamp((w.know[p.id] ?? 0) + 42 + q * 30, 0, 100); report(w, s, p) }
  }
}
function report(w: World, s: Staff, p: Player) {
  const me = w.C[w.user], [lo, hi] = seen(w, p, 90, p.ovr), e = Math.max(1, Math.round((100 - s.pot) / 12)), po = clamp(p.pot + Math.round(gauss(w.rng) * e), p.ovr, 97), best = ATTRS.map((k, i) => [k, p.a[i]] as const).filter(([k]) => p.pos === 'GK' || !GKA.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => ({ pac: 'pace', dri: 'dribbling', fin: 'finishing', pas: 'passing', tac: 'tackling', str: 'strength', vis: 'vision', hea: 'heading', ref: 'reflexes', han: 'handling' } as any)[x[0]] ?? ATTRN(x[0]))
  mail(w, 'scout', `${s.name}: ${nm(p)}, ${p.age}, ${p.pos}`, `Current ability ${lo === hi ? lo : `${lo}–${hi}`}, could reach about ${po}. Stands out for ${best[0]} and ${best[1]}. ${p.club >= 0 ? `At ${w.C[p.club].name}, who would want around ${eur(askPrice(w, p, me))}.` : 'Out of contract, so he would only cost wages.'} ${po > me.str + 8 ? 'I would move quickly on this one.' : po > me.str + 3 ? 'He would improve us in time.' : 'A useful squad option.'}`, { who: p.id, from: s.name })
}
const ATTRN = (k: AttrKey) => ({ fir: 'his first touch', sho: 'shot power', cro: 'crossing', ctl: 'ball control', lon: 'long shots', fk: 'free kicks', dec: 'decision-making', com: 'composure', pos: 'positioning', ant: 'anticipation', con: 'concentration', lea: 'leadership', wor: 'work rate', agg: 'aggression', tea: 'teamwork', acc: 'acceleration', sta: 'stamina', agi: 'agility', bal: 'balance', jum: 'jumping', nat: 'natural fitness', gkp: 'positioning', div: 'diving', aer: 'command of his area', dis: 'distribution', one: 'one-on-ones' } as Record<string, string>)[k] ?? k

// ───────── academies ─────────
export const ACADS: Record<string, { name: string; grps: [string, number][]; bias: Pos[]; note: string }> = {
  home: { name: 'Home academy', grps: [], bias: SQUAD, note: 'Local lads. Fans love a home-grown player.' }, waf: { name: 'West Africa', grps: [['nga', 50], ['waf', 50]], bias: ['ST', 'LW', 'RW', 'DM', 'CB', 'CM', 'RB'], note: 'Lagos and Accra. Strong street-football culture and deep numbers.' },
  sam: { name: 'South America', grps: [['por', 50], ['spa', 50]], bias: ['AM', 'LW', 'RW', 'ST', 'CM', 'LB'], note: 'São Paulo and Buenos Aires. Futsal schooling, close control.' }, eur: { name: 'Europe', grps: [['fra', 22], ['ger', 18], ['nld', 16], ['sla', 18], ['nor', 12], ['ita', 14]], bias: ['CB', 'CM', 'GK', 'DM', 'LB', 'RB', 'AM'], note: 'Paris and Rotterdam. Tactically schooled early.' }, eas: { name: 'East Asia', grps: [['jpn', 62], ['kor', 38]], bias: ['CM', 'AM', 'LW', 'RB', 'LB', 'RW'], note: 'Osaka and Seoul. Technique and discipline through school football.' },
}
export const acadCost = (w: World, k: string) => { const l = w.acad[k] ?? 0; return Math.round((6e5 * Math.pow(1.9, l) * Math.sqrt(NATS[w.C[w.user].nat].tv + 0.08)) / 5e4) * 5e4 }
export function buildAcad(w: World, k: string): string { const c = w.C[w.user], x = acadCost(w, k); if ((w.acad[k] ?? 0) >= 5) return 'Already at the highest level.'; if (c.cash < x) return `The club needs ${eur(x)} in the bank.`; money(w, c, 'Academies', -x); w.acad[k] = (w.acad[k] ?? 0) + 1; return '' }
/** one youngster: potential has a long tail, so once in a while an academy finds somebody special. No nation is better or worse, only different. */
export function prospect(w: World, club: number, grp: string, pos: Pos, lvl: number, age = 15): Player {
  const r = w.rng, c = w.C[club], pot = clamp(58.5 + lvl * 1.325 + does.gift(c.fac.youth) + gauss(r) * 6 + (chance(r, 0.05 + lvl * 0.008) ? range(r, 5, 12) : 0), 45, 95), p = makePlayer(w, { grp, pos, ovr: pot - range(r, 17, 28), age, club, rep: 10, pot, sq: 2 }); p.wage = youthWage(c); p.until = club === w.user ? youthEnd(w, p) : w.yr + 3; p.home = club; if (club === w.user) p.ac = 1; w.P[p.id] = p; return p
}
function academy(w: World) {
  const c = w.C[w.user], r = w.rng; if (!c) return; const full = squad(w, c.id, 2).length >= YROOM, ys = w.staff.filter(s => s.kind === 'youth').reduce((a, s) => Math.max(a, s.skill), 30)
  for (const k in w.acad) { const l = w.acad[k]; if (!l) continue; money(w, c, 'Academies', -acadWeek(c, l)); if (!chance(r, 0.035 + l * 0.012 + ys * 0.0003) || full) continue; const A = ACADS[k], grp = k === 'home' ? NATS[c.nat].grps[0][0] : weighted(r, A.grps, x => x[1])[0], p = prospect(w, c.id, grp, pick(r, A.bias), l, int(r, 15, 17)); mail(w, 'youth', stars(w, p).startsWith('hard') ? `${A.name} sends ${nm(p)}` : `${A.name} recommends ${nm(p)}`, `A ${p.age}-year-old ${posName(p.pos)} from ${p.nat === 'NED' ? 'the ' : ''}${COUNTRY[p.nat]?.[0] ?? 'abroad'}. ${hope(w, p)} He has joined your youth team.`, { who: p.id }) }
}
export const posName = (p: Pos) => ({ GK: 'goalkeeper', CB: 'centre-back', LB: 'left-back', RB: 'right-back', DM: 'defensive midfielder', CM: 'midfielder', AM: 'playmaker', LM: 'left midfielder', RM: 'right midfielder', LW: 'left winger', RW: 'right winger', ST: 'striker' })[p]
export function stars(w: World, p: Player) { const e = (((p.id * 7919) % 97) / 97 - 0.5) * (p.age < 18 ? 7 : p.age < 21 ? 4 : 1.5), v = p.pot + e; return v > 87 ? 'world class' : v > 81 ? 'the very top level' : v > 75 ? 'a strong first-division player' : v > 69 ? 'a solid professional' : v > 62 ? 'the lower leagues' : v >= (w.C[w.user]?.str ?? 99) ? 'a useful man for this club' : 'hard to see as a professional' }
/** the same as a sentence */
export const hope = (w: World, p: Player) => { const s = stars(w, p); return s.startsWith('hard') ? 'The coaches find it hard to see him as a professional.' : `The coaches think that he can ${s.startsWith('the lower') ? 'play in' : s.startsWith('the very') ? 'reach' : 'become'} ${s}.` }
export function intake(w: World) {
  const c = w.C[w.user]; if (!c) return
  // boys go where they have seen others get on: youth champions this season, or one of your own named the best young player last season
  const won = w.yt?.club === c.id && w.yt.yr === w.yr && w.yt.win === c.id, gem = w.awards.find(a => a.t === 'Young Player of the Year' && a.club === c.id && a.yr === w.yr - 1)
  const l = w.acad.home ?? 1, n = 3 + Math.floor(l / 2) + (won ? 1 : 0) + (gem ? 1 : 0), out: Player[] = []; for (let i = 0; i < n; i++) out.push(prospect(w, c.id, chance(w.rng, 0.82) ? NATS[c.nat].grps[0][0] : weighted(w.rng, NATS[c.nat].grps, x => x[1])[0], pick(w.rng, SQUAD), l + 1, 15))
  const b = out.sort((a, z) => z.pot - a.pot)[0], more = won && gem ? 'Two more than usual came, because of your youth champions and the Young Player of the Year.' : won ? 'One more than usual came, because your boys are the champions.' : gem ? `One more than usual came. They all want to be the next ${w.P[gem.pid]?.l ?? 'young star'}.` : ''
  mail(w, 'youth', `Youth intake: ${n} new boys`, `The best of them is ${nm(b)}, a ${posName(b.pos)}. ${hope(w, b)} ${more ? `${more} ` : ''}All ${n} play for your youth team from now on.`, { who: b.id })
}

// ───────── board, dressing room, press ─────────
export function position(w: World, c: Club) { const l = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id)); return l ? sortTable(l.table).findIndex(r => r.t === c.id) + 1 : 0 }
function userWeek(w: World) {
  const c = w.C[w.user], r = w.rng; if (!c) return; const wk = Math.floor(w.day / 7), pos = position(w, c), lg = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, pl = lg.table.find(x => x.t === c.id)!.p
  if (pl > 3) { const d = c.aim - pos; c.board = clamp(c.board + clamp(d * 0.17, -1.3, 1) * [0.75, 0.9, 1, 1.1, 1.2][w.me.diff - 1] + (c.red ? -0.8 - Math.min(1.6, c.red * 0.12) : 0) + (c.fans - 55) * 0.012, 0, 100) }
  if (pl > 8 && c.board < 10 && wk % 2 === 0) { sack(w, `The board of ${c.name} have lost patience. You are ${pos}${ord(pos)} and they expected better than that.`); return }
  if (pl > 6 && c.board < 26 && wk % 4 === 0) mail(w, 'board', 'The chairman wants a word', `Position ${pos} is not what we agreed. We expected to be around ${c.aim}${ord(c.aim)}. Results need to change soon.`, { from: 'Chairman' })
  // an empty bank: the bills are still paid, but nothing new can be bought, and the board counts the weeks
  if (c.red && (c.red === 1 || c.red % 6 === 0) && !w.msg.some(m => m.act?.k === 'money' && !m.act.done)) mail(w, 'event', 'The club is overdrawn', `The balance is ${eur(c.cash)}${c.red > 1 ? ` and has been below zero for ${c.red} weeks` : ''}. The wages are still paid, but nobody can be signed and nothing can be built until it is back above zero. The board loses trust every week it stays there.`, { from: 'Finance office', act: { k: 'money', d: {}, done: '', opts: [...(loans(w, c).length ? [{ t: 'Take a loan', e: 'loan' }] : []), { t: 'List the three best paid', e: 'sell' }, { t: 'Raise ticket prices', e: 'tickets' }] } })
  // jobs come looking for managers who are winning
  if (pl > 8 && ago(w, 'job') > 100 && chance(r, 0.02 + Math.max(0, c.aim - pos) * 0.008 + (w.me.rep > c.rep ? 0.03 : 0))) { const o = w.C.filter(x => x.id !== c.id && x.rep > c.rep + 1 && x.rep < Math.max(c.rep + 12, w.me.rep + 8)); if (o.length) offer(w, pick(r, o)) }
  event(w)
}
export const ord = (n: number) => (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
export function offer(w: World, c: Club) { if (w.msg.some(m => m.k === 'job' && m.act && !m.act.done)) return; mail(w, 'job', `${c.name} want you as manager`, `${NATS[c.nat].name}, ${c.tier === 1 ? NATS[c.nat].l1 : NATS[c.nat].l2}. ${c.cap.toLocaleString()} seats, ${eur(c.cash)} in the bank. They finished talks with their current manager and you are first choice.`, { club: c.id, from: c.name, act: { k: 'job', d: { club: c.id }, done: '', opts: [{ t: 'Take the job', e: 'yes' }, { t: 'Stay loyal', e: 'no' }] } }) }
export function sack(w: World, why: string) { w.over = 1; w.me.sacked++; w.me.rep = clamp(w.me.rep - 9, 1, 100); mail(w, 'board', 'You have been dismissed', why, { from: 'Chairman' }) }
function managers(w: World) { for (const c of w.C) { if (c.id === w.user) continue; const l = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, p = position(w, c), n = l.table[0].p; if (n < 9) continue; if (p - c.aim > 5 && chance(w.rng, 0.17)) { const old = c.mgr.name; if (w.foe?.club === c.id) { if (!chance(w.rng, 0.4)) continue; foeOut(w) } c.mgr = makeManager(w.rng, c.nat, c.rep, w.yr); c.tac = styleTactics(w.rng, c.mgr.lvl); if (c.nat === w.C[w.user]?.nat || c.rep > 78) news(w, `${c.name} sack ${old}. ${c.mgr.name} takes over`, 'manager', c.id) } else if (c.mgr.lvl >= 3 && chance(w.rng, 0.05)) { const f = { ...styleTactics(w.rng, c.mgr.lvl) }; if (p > c.aim + 2) c.tac = f } } }

/** a letter you leave lying answers itself in the end: the bid is taken back, the job goes to another man, the dressing room moves on.
 *  So an old letter never waits for ever, and never keeps new bids, jobs and events away */
export function lapse(w: World) {
  for (const m of w.msg) { const a = m.act; if (!a || a.done || a.k === 'crown' || a.k === 'night' || a.k === 'deal' || a.k === 'deals') continue; const bid = a.k === 'bid' || a.k === 'loanbid', n = (w.yr - m.yr) * YEAR + w.day - m.day, shut = bid && !canTrade(w); if (!shut && n < (bid ? 14 : 21)) continue
    a.done = shut ? 'The window shut before you answered.' : bid ? 'They heard nothing and took the offer back.' : a.k === 'job' ? 'They heard nothing and hired somebody else.' : 'You gave no answer, and the moment has passed.'; m.read = 1 }
}
/** things that happen at football clubs. Each has a cause in the squad's actual state, and each choice costs something. */
function event(w: World) {
  const r = w.rng, c = w.C[w.user], S = squad(w, c.id, 0).filter(p => !p.loan), wk = w.day / 7; if (wk < 5 || w.msg.filter(m => m.act && !m.act.done && m.act.k !== 'deal' && m.act.k !== 'deals').length > 4) return
  const M = (k: string, p: Player | null, t: string, b: string, opts: [string, string][], d: any = {}) => mail(w, 'event', t, b, { who: p?.id, act: { k, d: { pid: p?.id, ...d }, done: '', opts: opts.map(([t, e]) => ({ t, e })) } })
  const games = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!.table.find(x => x.t === c.id)!.p, recent = (id: number) => w.msg.some(m => m.who === id && m.k === 'event' && w.day - m.day + (w.yr - m.yr) * 316 < 45)
  const bench = S.filter(p => p.ovr >= c.str && p.st.ap < games * 0.4 && games > 7 && p.inj <= 0 && ago(w, 'minutes', p.id) > 110); if (bench.length && ago(w, 'minutes') > 24 && chance(r, 0.24)) { const p = pick(r, bench); p.mor -= 8; return M('minutes', p, `${p.l} wants to play more`, `${nm(p)} knocked on your door. "I've started ${p.st.ap} of ${games}. I didn't sign to watch from the bench."`, [['Promise him games', 'promise'], ['Tell him to earn it', 'earn'], ['Offer to let him leave', 'leave']]) }
  const under = S.filter(p => p.wage < 0.6 * going(p, c) * bond(p) && p.ovr > c.str && !recent(p.id) && p.mor < 75); if (under.length && chance(r, 0.14)) { const p = pick(r, under), ask = Math.round(Math.max(p.wage * 1.08 + 50, Math.min(p.wage * 1.35, wantWage(p, c))) / 50) * 50, own = p.ac || p.home === c.id; return M('raise', p, `${p.l} asks for a new deal`, `${own ? `"This club made me, and I'm not here for a fortune. I'd only like to be paid like a first-team player."` : `"I'm one of the best players here and one of the worst paid."`} He asks for ${eur(ask)} a week, up from ${eur(p.wage)}.`, [[`Agree to ${eur(ask)}`, 'raise'], ['Talk at the end of the season', 'later'], ['No chance', 'no']], { ask }) }
  const hot = S.filter(p => p.pers === 3 && p.mor < 62), cap = S.filter(p => p.pers === 5 || at(p, 'lea') > 74); if (hot.length && S.length > 1 && ago(w, 'row') > 60 && chance(r, 0.11)) { const p = pick(r, hot), q = pick(r, S.filter(x => x !== p)); return M('row', p, `Training ground row`, `${nm(p)} and ${nm(q)} had to be pulled apart this morning. The whole squad saw it.`, [['Fine them both', 'fine'], ['Sit them down together', 'talk'], [`Back ${q.l}`, 'back']], { q: q.id, cap: cap.length }) }
  if (c.form.slice(-4).filter(x => x === 'L').length >= 3 && ago(w, 'slump') > 60 && chance(r, 0.5)) return M('slump', null, 'The dressing room is flat', `Three defeats in four. The coaches ask how you want to handle it before the next game.`, [['Call a clear-the-air meeting', 'meet'], ['Extra training', 'extra'], ['Give them two days off', 'rest']])
  const rv = w.C[w.foe && w.foe.club >= 0 ? w.foe.club : c.rival]; if (ago(w, 'press') > 60 && chance(r, 0.09)) return M('press', null, `Press conference`, `${rv.mgr.name} of ${rv.name} told reporters your team "got lucky all season". The room is waiting for your answer.`, [['Fire back', 'fire'], ['Stay classy', 'calm'], ['Praise your players', 'praise']], { c: rv.id })
    const star = S.filter(p => p.ovr > c.str + 5 && p.mor < 48 && !p.want && !recent(p.id)); if (star.length && chance(r, 0.3)) { const p = pick(r, star); p.want = 'leave'; return M('leave', p, `${p.l} hands in a transfer request`, `"I want to win things and I don't see it happening here." ${nm(p)} wants to go.`, [['Persuade him to stay', 'stay'], ['Accept it and list him', 'list'], ['Refuse', 'refuse']]) }
  if (moment(w)) return
  if (ago(w, 'charity') > 100 && chance(r, 0.05)) return M('charity', null, 'Community day', `The supporters' trust asks the squad to visit local schools on Wednesday. It would cost a training session.`, [['Everyone goes', 'go'], ['Send the injured players', 'some'], ['Not this week', 'no']])
}
export function answer(w: World, id: number, e: string): string {
  const m = w.msg.find(x => x.id === id); if (!m?.act || m.act.done) return ''; if (m.act.k === 'foe') return foeAnswer(w, m, e); if (m.act.k === 'deals') { const t = dealsAnswer(w, m, e); if (t) { m.act.done = t; m.read = 1 } return t } const d = m.act.d, p = d.pid ? w.P[d.pid] : null, c = w.C[w.user], S = squad(w, c.id, 0), all = (v: number) => S.forEach(x => (x.mor = clamp(x.mor + v, 0, 100))), mo = (x: Player | null, v: number) => { if (x) x.mor = clamp(x.mor + v, 0, 100) }; let out = ''
  switch (m.act.k + ':' + e) {
    case 'minutes:promise': mo(p, 14); if (p) p.role = 1; out = `${p?.l} leaves happier. He'll remember the promise.`; break
    case 'minutes:earn': if (p && [0, 6].includes(p.pers)) { mo(p, 6); p.sharp += 8; out = `He takes it as a challenge.` } else { mo(p, -9); out = `He isn't impressed.` } break
    case 'minutes:leave': if (p) { p.list = 1; mo(p, 4) } out = `${p?.l} is on the transfer list.`; break
    case 'raise:raise': if (p) { signed(w, p, d.ask ?? Math.round((p.wage * 1.35) / 50) * 50, Math.max(p.until - w.yr, 3), p.role, p.clause); mo(p, 10) } out = `New deal signed until ${p?.until}.`; break
    case 'raise:later': mo(p, -4); out = `He'll wait, for now.`; break; case 'raise:no': mo(p, -18); if (p?.pers === 1) p.want = 'leave'; out = `His agent has already started making calls.`; break
    case 'row:fine': mo(p, -8); mo(w.P[d.q], -6); all(1); out = `The squad respects the discipline.`; break; case 'row:talk': if (d.cap || chance(w.rng, 0.6)) { mo(p, 9); mo(w.P[d.q], 6); out = `They shook hands.` } else { mo(p, -6); out = `It didn't help. They still aren't speaking.` } break; case 'row:back': mo(p, -16); mo(w.P[d.q], 8); out = `${p?.l} storms out.`; break
    case 'slump:meet': { const g = S.some(x => x.pers === 5); all(g ? 8 : 3); out = g ? `A senior player spoke up and it landed.` : `Honest words. It helped a little.`; break } case 'slump:extra': S.forEach(x => { x.sharp += 6; x.cond -= 8; x.mor -= 3 }); out = `Sharper, but tired.`; break; case 'slump:rest': S.forEach(x => { x.cond = Math.min(100, x.cond + 12); x.mor += 5; x.sharp -= 4 }); out = `Fresh legs, clearer heads.`; break
    case 'press:fire': c.fans = clamp(c.fans + 5, 0, 100); w.rel[d.c] = clamp((w.rel[d.c] ?? 0) - 2, -10, 10); hear(w, d.c, -2, 'Ask him to look at the table'); all(2); out = `The fans loved it. So did the headline writers.`; break; case 'press:calm': c.board = clamp(c.board + 2, 0, 100); out = `The board appreciated the restraint.`; break; case 'press:praise': all(5); out = `The players shared the clip in the group chat.`; break
    case 'kid:up': { const t = p ? moveUp(w, p) : ''; mo(p, 20); out = `${p?.l} moves up to the first team. ${t}`.trim(); break } case 'kid:wait': mo(p, -3); out = `He stays with the youth side.`; break
    case 'money:loan': { const l = loans(w, c).find(l => l.amt > -c.cash) ?? loans(w, c).pop(); if (!l) { out = `No bank will lend the club any more. Somebody has to be sold.`; break } borrow(w, l); out = `${eur(l.amt)} borrowed. ${eur(l.wk)} a week goes back for ${l.n} weeks.`; break } case 'money:sell': { const L = squad(w, c.id).filter(x => !x.loan).sort((a, b) => b.wage - a.wage).slice(0, 3); L.forEach(x => (x.list = 1)); c.board = clamp(c.board + 4, 0, 100); out = `${L.map(x => x.l).join(', ')} are on the transfer list. They cost ${eur(L.reduce((s, x) => s + x.wage, 0))} a week between them.`; break } case 'money:freeze': out = `Spending stops until the balance is back above zero.`; break; case 'money:tickets': c.ticket = Math.max(c.ticket + 1, Math.round(c.ticket * 1.15)); c.fans = clamp(c.fans - 7, 0, 100); out = `Tickets now cost €${c.ticket}. The fans are grumbling.`; break
    case 'leave:stay': if (p && chance(w.rng, 0.35 + w.me.rep / 250 + (p.pers === 2 ? 0.25 : 0))) { p.want = ''; mo(p, 22); out = `He tears up the request.` } else { mo(p, 3); out = `He listens, but his mind is made up.` } break; case 'leave:list': if (p) p.list = 1; mo(p, 8); out = `${p?.l} is on the transfer list.`; break; case 'leave:refuse': mo(p, -14); out = `He'll see out his contract. Unhappily.`; break
    case 'charity:go': c.fans = clamp(c.fans + 6, 0, 100); S.forEach(x => (x.sharp -= 3)); out = `Four hundred kids and a lot of smiles.`; break; case 'charity:some': c.fans = clamp(c.fans + 2, 0, 100); out = `The trust says thank you.`; break; case 'charity:no': c.fans = clamp(c.fans - 2, 0, 100); out = `They understand. Sort of.`; break
    default: if (!MOMENTS.includes(m.act.k)) return ''; out = momentDone(w, m, e)
  }
  m.act.done = out; m.read = 1; return out
}
/** boys you raised and talents you made: their first game and their round numbers are worth something to the fans, the dressing room and to you */
export function grown(w: World, ids: number[]) {
  const c = w.C[w.user]; for (const id of ids) {
    const p = w.P[id]; if (!p || p.club !== w.user || p.loan) continue; const o = roots(p); if (!o) continue; const n = games(p)
    if (n === 1 && o === 'ours' && p.age < 23) { c.fans = clamp(c.fans + 2, 0, 100); w.me.xp += 25; p.mor = clamp(p.mor + 12, 0, 100); mail(w, 'grow', `${p.l} plays his first game`, `A boy from your own youth team has made it to the first team at ${p.age}. The fans sang his name. +25 XP for you.`, { who: p.id }) }
    else if ([25, 50, 100, 200].includes(n)) { const x = n === 25 ? 40 : n === 50 ? 60 : 100; c.fans = clamp(c.fans + 1.5, 0, 100); w.me.xp += x; p.mor = clamp(p.mor + 10, 0, 100); mail(w, 'grow', `${n} games for ${p.l}`, `${o === 'ours' ? 'You raised him here' : `You found him at ${p.buy?.age}`} and he has now played ${n} games for you. ${(p.buy?.ovr ?? p.log[0] ?? p.ovr) < p.ovr ? `He was rated ${p.buy?.ovr ?? p.log[0]} once. Today he is ${p.ovr}. ` : ''}+${x} XP for you.`, { who: p.id }) }
  }
}
export const gate = (w: World, h: Club, a: Club, k: string) => attendance(w, h, a, k)
