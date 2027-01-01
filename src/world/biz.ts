import { clamp } from '../core/math'
import { chance, hash, int, makeRng, pick, range, type RngState, shuffle } from '../core/rng'
import { dealWeek, flows, shirtWeek, size, sponsorWeek, WEEKS } from './books'
import { mail } from './mail'
import { eur, nice, nm } from './market'
import { money, squad, usual } from './season'
import { type Biz, type Club, type Deal, type Player, type Slot, type World } from './types'

/** the business side of your club: sponsors, the shop, season tickets and marketing. Other clubs run on averages; yours runs on what you decide. */
const YEAR = 364
export const SLOTS: Record<Slot, { name: string; part: number; note: string }> = { shirt: { name: 'Front of the shirt', part: 0.5, note: 'The biggest one. Every photo of your team carries it.' }, kit: { name: 'Kit maker', part: 0.3, note: 'They make the shirts and pay to do it.' }, ground: { name: 'Ground and boards', part: 0.2, note: 'The boards around the pitch and the stands.' } }
export const KINDS: Record<Deal['k'], { name: string; note: string }> = { steady: { name: 'Steady', note: 'The same money every week, whatever happens.' }, wins: { name: 'Paid for wins', note: 'Less every week, and a bonus for every league win.' }, finish: { name: 'Paid for the table', note: 'Less every week, and a big payment if you finish high enough.' }, fans: { name: 'Follows the fans', note: 'Goes up when the supporters are happy and down when they are not.' } }
// made-up companies, put together from made-up names and what they sell
const A = ['Oakmerrin', 'Tandrel', 'Brightwick', 'Sunvarrow', 'Quillavane', 'Marrowby', 'Velmorrick', 'Kestrane', 'Onderrane', 'Palvista', 'Norrick', 'Zumarrel', 'Lumerrick', 'Tidewick', 'Farrowell', 'Adunco', 'Belvane', 'Corrista', 'Dunmarrow', 'Eskoya', 'Fennigan', 'Halbrennick', 'Ikorra', 'Jorvane']
const B: Record<Slot, string[]> = { shirt: ['Airways', 'Mobile', 'Motors', 'Bank', 'Travel', 'Energy', 'Foods', 'Insurance'], kit: ['Sportswear', 'Athletic', 'Sport', 'Kits'], ground: ['Cement', 'Water', 'Homes', 'Tools', 'Logistics', 'Tyres', 'Bakery', 'Paints'] }
const abs = (w: World) => w.yr * YEAR + w.day
export const newBiz = (): Biz => ({ pull: 1, deals: [], offers: {}, shop: 0, camps: [], last: {} })
/** people who follow the club: its name, times how well you sell it */
export const followers = (c: Club) => { const v = 1700 * Math.exp(c.rep * 0.112) * (c.biz?.pull ?? 1), q = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return Math.round(v / q) * q }
export const base = (c: Club, s: Slot) => sponsorWeek(c) * SLOTS[s].part * (0.4 + 0.6 * (c.biz?.pull ?? 1))
const tidy = (v: number) => { const q = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(10, v))) - 1); return Math.max(10, Math.round(v / q) * q) }
/** the share of league games a club with this target usually wins */
export const winRate = (aim: number) => clamp(0.63 - (aim - 1) * 0.024, 0.25, 0.65)

/** three companies at the table, each paying in its own way. Worth about the same on an average season, so what decides it is what you believe about yours. */
export function makeOffers(w: World, c: Club, s: Slot, r: RngState = w.rng): Deal[] {
  const b = base(c, s), left = w.day > 200 ? 0 : 1, taken = new Set([...(c.biz?.deals ?? []).map(d => d.n)]), kinds = shuffle(r, ['wins', 'finish', 'fans'] as const).slice(0, 2)
  return (['steady', ...kinds] as Deal['k'][]).map(k => {
    let n = ''; for (let i = 0; i < 30 && (!n || taken.has(n)); i++) n = `${pick(r, A)} ${pick(r, B[s])}`; taken.add(n)
    const yrs = int(r, 1, 3), q = range(r, 0.92, 1.1) * (1 + (yrs - 1) * 0.025), t = clamp(c.aim - (chance(r, 0.4) ? 2 : 0), 1, 14), W = b * WEEKS
    const [wk, x] = k === 'steady' ? [1, 0] : k === 'wins' ? [0.66, (0.42 * W) / (30 * winRate(c.aim))] : k === 'finish' ? [0.7, (t < c.aim ? 0.95 : 0.66) * W] : [1.03, 0]
    return { s, n, k, wk: tidy(b * wk * q), x: x ? tidy(x * q) : 0, t: k === 'finish' ? t : 0, yrs, until: w.yr + yrs - left }
  })
}
/** what a deal brings in over a season, if the season goes the way the board expects and the crowd is somewhere between today's mood and an ordinary one */
export const expect = (c: Club, d: Deal) => WEEKS * dealWeek({ ...c, fans: (c.fans + 60) / 2 }, d) + (d.k === 'wins' ? d.x * 30 * winRate(c.aim) : d.k === 'finish' ? d.x * 0.5 : 0)
export const dealText = (d: Deal) => `${eur(d.wk)} a week${d.k === 'wins' ? `, plus ${eur(d.x)} for every league win` : d.k === 'finish' ? `, plus ${eur(d.x)} if you finish ${d.t === 1 ? 'first' : `in the top ${d.t}`}` : d.k === 'fans' ? ', more when the fans are happy' : ''}`
const free = (c: Club, s: Slot) => !c.biz!.deals.some(d => d.s === s)
/** put companies at the table for every empty place, and write about it */
export function openTalks(w: World, only?: Slot) {
  const c = w.C[w.user], b = c.biz!; for (const s of Object.keys(SLOTS) as Slot[]) {
    if (!free(c, s) || b.offers[s] || (only && s !== only)) continue; const L = makeOffers(w, c, s); b.offers[s] = { L, day: abs(w), ask: 0 }
    mail(w, 'sponsor', `${SLOTS[s].name}: three offers`, `Three companies want this place. ${L.map(d => `${d.n}: ${dealText(d)}, for ${d.yrs} season${d.yrs > 1 ? 's' : ''}`).join('. ')}. You can ask one of them for more under Club, Business.`, { from: 'Commercial office', act: { k: 'deal', d: { s, day: abs(w) }, done: '', opts: L.map((d, i) => ({ t: `Sign ${d.n}`, e: String(i) })) } })
  }
}
export function signDeal(w: World, s: Slot, i: number): string {
  const c = w.C[w.user], b = c.biz!, o = b.offers[s], d = o?.L[i]; if (!d || !free(c, s)) return 'That offer is gone.'
  b.deals.push(d); delete b.offers[s]; const out = `${d.n} signed until ${d.until + 1}: ${dealText(d)}.`
  for (const m of w.msg) if (m.act?.k === 'deal' && !m.act.done && m.act.d.s === s) { m.act.done = out; m.read = 1 } return out
}
/** one try per place. It works more often when people talk about your club. If it fails, that company leaves and the others stay. */
export const askOdds = (c: Club) => clamp(0.45 + ((c.biz?.pull ?? 1) - 1) * 0.5 + (c.fans - 60) * 0.005 + (c.form.slice(-5).filter(x => x === 'W').length - 2) * 0.04, 0.2, 0.85)
export function askMore(w: World, s: Slot, i: number): { ok: boolean; msg: string } {
  const c = w.C[w.user], o = c.biz!.offers[s], d = o?.L[i]; if (!o || !d || o.ask) return { ok: false, msg: 'You already asked once.' }
  o.ask = 1; if (chance(w.rng, askOdds(c))) { const k = range(w.rng, 1.1, 1.22); d.wk = tidy(d.wk * k); if (d.x) d.x = tidy(d.x * k); retitle(w, c, s); return { ok: true, msg: `${d.n} agree: ${dealText(d)}.` } }
  o.L.splice(i, 1); retitle(w, c, s); return { ok: false, msg: `${d.n} close the folder and leave. ${o.L.length} still want to talk.` }
}
const retitle = (w: World, c: Club, s: Slot) => { for (const m of w.msg) if (m.act?.k === 'deal' && !m.act.done && m.act.d.s === s) m.act.opts = c.biz!.offers[s]!.L.map((d, i) => ({ t: `Sign ${d.n}`, e: String(i) })) }

// ───────── the shop ─────────
export const SHOP = 5
export const shopCost = (w: World, c: Club) => nice(shirtWeek({ ...c, biz: undefined }, squad(w, c.id)) * 3.2 * (1 + (c.biz?.shop ?? 0) * 0.55) + 2000)
export function openShop(w: World): string { const c = w.C[w.user], b = c.biz!, x = shopCost(w, c); if (b.shop >= SHOP) return 'It is as big as it gets.'; if (b.shopDay) return 'The builders are already in the shop.'; if (c.cash < x) return `That costs ${eur(x)}.`; money(w, c, 'Shirts and shop', -x); b.shopDay = abs(w) + 28; return '' }

// ───────── season tickets ─────────
export const PASS_END = 35
/** three ways to sell them: fewer at nearly the full price, or many at a bigger discount. The money comes now, and those seats earn nothing at league games. */
export function passes(c: Club): { t: string; n: number; one: number; got: number; off: number }[] {
  const mood = clamp(0.35 + c.fans / 150, 0.4, 1) * clamp(1.5 - 0.5 * (c.ticket / usual(c)), 0.5, 1.1); return ([['Few', 0.24, 0.08], ['Some', 0.38, 0.15], ['Many', 0.54, 0.24]] as const).map(([t, k, off]) => { const n = Math.round((c.cap * k * mood) / 10) * 10, one = c.ticket * 15 * (1 - off); return { t, n, one, got: Math.round(n * one), off } })
}
export function sellPasses(w: World, i: number): string { const c = w.C[w.user], b = c.biz!, o = passes(c)[i]; if (w.day > PASS_END) return 'The season has started, so nobody buys one now.'; if (b.pass) return 'They are on sale already.'; b.pass = { yr: w.yr, n: o.n, got: o.got }; money(w, c, 'Season tickets', o.got); if (i === 2) c.fans = clamp(c.fans + 2, 0, 100); return '' }

// ───────── marketing: seven ideas, each with its moment ─────────
export interface Camp { name: string; what: string; best: string; cost: number; days: number }
export const CAMPS: Record<string, Camp> = {
  local: { name: 'Free shirts for schools', what: 'Boys and girls near the ground get a shirt and tickets. More people follow the club for years.', best: 'When the fans are not at their happiest and there is room in the stands.', cost: 0.3, days: 28 },
  launch: { name: 'Shirt launch with a star', what: 'One of your players on every wall in town. Shirts sell much faster for five weeks.', best: 'In the first ten weeks, with a player the whole country knows.', cost: 0.35, days: 35 },
  film: { name: 'Film behind the scenes', what: 'A camera crew follows the squad for two months. A lot of new followers, and shirts sell better.', best: 'When you are winning. Nobody watches a losing team argue.', cost: 0.5, days: 56 },
  tour: { name: 'Summer tour', what: 'Three weeks of friendlies far away. You are paid well for it at once, and new people follow you. The players come home tired.', best: 'Before the fifth week, with a famous squad.', cost: 0, days: 14 },
  family: { name: 'Family day', what: 'Cheap seats and games for children at the next home match. Fuller stands and happier fans, less money that day.', best: 'When seats have been empty.', cost: 0.12, days: 14 },
  derby: { name: 'Derby week', what: 'Posters, songs and a special shirt before you meet your rivals. Win, and the town is yours. Lose, and it hurts more.', best: 'In the three weeks before you play them.', cost: 0.2, days: 21 },
  heroes: { name: 'Our own boys', what: 'A campaign around the players who came through your academy. The fans love it and so do the sponsors.', best: 'When academy players play for the first team every week.', cost: 0.2, days: 35 },
}
export const campCost = (w: World, c: Club, k: string) => { const x = CAMPS[k].cost; return x ? nice(size(w, c) * x + 500) : 0 }
export const tourPay = (w: World, c: Club) => nice(size(w, c) * 0.9 * (0.6 + 0.4 * (c.biz?.pull ?? 1)))
export const derbyDay = (w: World) => w.fx.filter(f => !f.done && (f.h === w.user || f.a === w.user) && (f.h === w.C[w.user].rival || f.a === w.C[w.user].rival) && w.comps[f.c].k !== 'friendly').sort((a, b) => a.day - b.day)[0]
/** what a trophy of his own adds to a face on a poster, for a year after he won it */
export const fame = (w: World, p: Player) => Math.max(0, ...w.awards.filter(a => a.pid === p.id && a.yr >= w.yr - 1).map(a => (a.t === 'Golden Crown' ? 4 : a.t === 'Young Player of the Year' ? 3 : /^(Youth|Under-20)/.test(a.t) ? 0 : 1.5)))
/** the face for a campaign: the best known man in the squad, with a soft spot for your own */
export const poster = (w: World, own = false): Player | null => squad(w, w.user).filter(p => p.sq !== 2 && !p.loan && (!own || p.ac || p.home === w.user)).sort((a, b) => b.ovr + (b.caps ? 2 : 0) + (b.ac ? 2 : 0) + fame(w, b) - a.ovr - (a.caps ? 2 : 0) - (a.ac ? 2 : 0) - fame(w, a))[0] ?? null
/** why it cannot start today, or nothing */
export function campBar(w: World, k: string): string {
  const c = w.C[w.user], b = c.biz!; if (b.camps.some(x => x.k === k)) return 'Running now'; if (b.camps.length >= 2) return 'Two at a time is the most your people can run'
  if (k === 'tour' && w.day >= 35) return 'Only before the season gets going'; if (k === 'launch' && w.day >= 98 && !(w.day > 147 && w.day < 190)) return 'Only in the first weeks of the season, or while the winter window is open'
  if (k === 'derby') { const f = derbyDay(w); if (!f) return 'You have played them for this season'; if (f.day - w.day > 24) return `The derby is ${Math.round((f.day - w.day) / 7)} weeks away` }
  if (k === 'heroes' && !poster(w, true)) return 'There is no home-grown player in the first team yet'; if (k === 'family' && !w.fx.some(f => !f.done && f.h === w.user && f.day - w.day <= 14)) return 'No home match in the next two weeks'; return ''
}
/** how well it would go if it started today: 1 is normal. The same idea twice in a year is never as fresh. */
export function campFit(w: World, k: string): number {
  const c = w.C[w.user], b = c.biz!, f = c.form.slice(-5), win = f.length ? (f.filter(x => x === 'W').length - f.filter(x => x === 'L').length) / f.length : 0, star = poster(w), stale = b.last[k] && abs(w) - b.last[k] < 280 ? 0.55 : 1; let q = 1
  if (k === 'local') q = 1.45 - c.fans / 140 + Math.min(0.2, c.cap / 2e5); if (k === 'launch') q = 0.7 + clamp(((star?.ovr ?? 50) - c.str) * 0.06, 0, 0.6) + (w.day < 70 ? 0.25 : 0) + (star?.ac ? 0.1 : 0); if (k === 'film') q = 1 + win * 0.7; if (k === 'tour') q = 0.75 + clamp(((star?.ovr ?? 50) - c.str) * 0.05, 0, 0.5) + (c.rep > 70 ? 0.15 : 0)
  if (k === 'family') q = 1.5 - c.fans / 125; if (k === 'derby') q = 0.95 + win * 0.35; if (k === 'heroes') { const n = squad(w, c.id, 0).filter(p => (p.ac || p.home === c.id) && p.st.ap >= Math.max(1, (w.day / 7 - 5) * 0.45)).length; q = 0.6 + Math.min(5, n) * 0.18 + (w.yts?.some(t => t.win && t.club === c.id && t.yr >= w.yr - 1) ? 0.15 : 0) + (star && poster(w, true) === star && fame(w, star) > 2 ? 0.15 : 0) }
  return clamp(q * stale, 0.3, 1.8)
}
export const fitWord = (q: number) => (q >= 1.25 ? 'Great moment' : q >= 0.85 ? 'Good moment' : 'Poor moment')
export function startCamp(w: World, k: string): string {
  const c = w.C[w.user], b = c.biz!, bar = campBar(w, k); if (bar) return bar; const x = campCost(w, c, k), q = campFit(w, k); if (c.cash < x) return `That costs ${eur(x)}.`
  if (x) money(w, c, 'Marketing', -x); if (k === 'tour') { money(w, c, 'Marketing', tourPay(w, c)); for (const p of squad(w, c.id, 0)) { p.cond = clamp(p.cond - 14, 20, 100); p.sharp = clamp(p.sharp + 4, 0, 100) } }
  const to = k === 'derby' ? derbyDay(w)!.day + 1 : k === 'family' ? w.fx.filter(f => !f.done && f.h === w.user).sort((a, d) => a.day - d.day)[0].day + 1 : w.day + CAMPS[k].days; b.camps.push({ k, from: abs(w), to: w.yr * YEAR + to, q, who: k === 'launch' ? poster(w)?.id : k === 'heroes' ? poster(w, true)?.id : undefined }); return ''
}
/** seats that fill because of a campaign: added to the usual crowd at your ground */
export const lift = (c: Club, rival: boolean) => (c.biz ? c.biz.camps.reduce((s, x) => s + (x.k === 'family' ? 0.12 * x.q : x.k === 'derby' && rival ? 0.08 * x.q : 0), 0) : 0)
function endCamp(w: World, x: Biz['camps'][0]) {
  const c = w.C[w.user], b = c.biz!, was = followers(c), P = (v: number) => { b.pull = clamp(b.pull + v * x.q * (v > 0 ? clamp((1.6 - b.pull) * 1.8, 0, 1.2) : 1), 0.6, 1.6) }, F = (v: number) => { c.fans = clamp(c.fans + v, 0, 100) }; b.last[x.k] = abs(w); let t = ''
  if (x.k === 'local') { P(0.05); F(4 * x.q); t = 'The children are wearing your shirt to school.' } if (x.k === 'launch') { P(0.04); t = `${x.who && w.P[x.who] ? nm(w.P[x.who]) : 'Your player'} is on half the backs in town.` } if (x.k === 'film') { P(0.08); t = x.q > 1.1 ? 'Everybody is talking about the last episode.' : 'It was watched, but not much talked about.' } if (x.k === 'tour') { P(0.05); t = 'New people know your name.' }
  if (x.k === 'family') { P(0.015); F(5 * x.q); t = 'There were more children than programmes.' } if (x.k === 'heroes') { P(0.05); F(4 * x.q); if (w.P[x.who ?? 0]) w.P[x.who!].mor = clamp(w.P[x.who!].mor + 8, 0, 100); t = 'The supporters sing the names of their own boys.' }
  if (x.k === 'derby') { const f = w.fx.filter(f => f.done && (f.h === w.user || f.a === w.user) && (f.h === c.rival || f.a === c.rival)).sort((a, z) => z.day - a.day)[0], d = f ? (f.h === w.user ? f.hs - f.as : f.as - f.hs) : 0; if (d > 0) { P(0.08); F(6); t = 'You won the derby, and the town belongs to you.' } else if (d < 0) { P(-0.02); F(-6); t = 'You lost the derby after all that noise, and it hurts.' } else { P(0.02); t = 'A draw. Both sides are still arguing about it.' } }
  const now = followers(c); mail(w, 'sponsor', `${CAMPS[x.k].name}: how it went`, `${t} The club has ${now.toLocaleString()} followers now, ${now >= was ? 'up' : 'down'} from ${was.toLocaleString()}.`, { from: 'Commercial office', who: x.who })
}

// ───────── week by week ─────────
/** the business side moves once a week: campaigns end, the shop opens, offers run out, and prices change the mood */
export function bizWeek(w: World) {
  const c = w.C[w.user], b = c?.biz; if (!b) return; const t = abs(w)
  for (const x of b.camps.filter(x => x.to <= t)) endCamp(w, x); b.camps = b.camps.filter(x => x.to > t)
  if (b.shopDay && b.shopDay <= t) { b.shop++; delete b.shopDay; mail(w, 'sponsor', 'The bigger shop is open', `Shirts and shop now bring in about ${eur(flows(w, c)['Shirts and shop'])} a week.`, { from: 'Commercial office' }) }
  b.pull += (1 - b.pull) * 0.006; c.fans = clamp(c.fans + clamp((1 - c.ticket / usual(c)) * 1.2, -1, 0.5) * (c.ticket > usual(c) || c.fans < 75 ? 1 : 0), 0, 100)
  const old = b.offers; for (const s of Object.keys(old) as Slot[]) if (t - old[s]!.day >= 28 && old[s]!.L.length) { const i = Math.max(0, old[s]!.L.findIndex(d => d.k === 'steady')), msg = signDeal(w, s, i); mail(w, 'sponsor', `${SLOTS[s].name} is taken`, `You did not choose, so the office took the safe one. ${msg}`, { from: 'Commercial office' }) }
  if (w.day > 0 && w.day % 28 === 0 && w.day < 300) openTalks(w)
}
/** a league win pays out where a sponsor promised it */
export function winBonus(w: World) { const c = w.C[w.user]; let s = 0; for (const d of c.biz?.deals ?? []) if (d.k === 'wins') s += d.x; if (s) money(w, c, 'Sponsor bonuses', s); return s }
/** youth that plays earns: the league pays clubs for every game they give to their own boys and to players under 21 */
export const youthPay = (w: World, c: Club, S: Player[] = squad(w, c.id)) => { const n = S.reduce((s, p) => s + (p.loan ? 0 : ((p.ac || p.home === c.id ? 1 : 0) + (p.age <= 21 ? 0.6 : 0)) * (p.st.min / 90)), 0); return { n: Math.round(n), pay: nice(size(w, c, S) * Math.min(5, n * 0.011)) } }
/** the end of a season: promises are paid, contracts that ran out are gone, and next season's tickets go on sale */
export function bizSeason(w: World, pos: number) {
  const c = w.C[w.user], b = c?.biz; if (!b) return; for (const d of b.deals) if (d.k === 'finish') { if (pos <= d.t) { money(w, c, 'Sponsor bonuses', d.x); mail(w, 'sponsor', `${d.n} pay ${eur(d.x)}`, `You finished in the top ${d.t}, as they hoped, so the bonus is in the bank.`, { from: 'Commercial office' }) } }
  b.pull = clamp(b.pull + clamp((c.aim - pos) * 0.012, -0.06, 0.08) + w.me.tro.filter(t => t.yr === w.yr).length * 0.04 + (w.yts?.some(t => t.win && t.club === c.id && t.yr === w.yr) ? 0.02 : 0), 0.6, 1.6); const y = youthPay(w, c); if (y.pay > 1000 && y.n > 0) { money(w, c, 'Youth bonus', y.pay); mail(w, 'youth', `${eur(y.pay)} for playing young players`, `The league pays clubs that trust their own boys and players under 21. Yours played ${y.n} full games' worth this season.`, {}) }
}
export function bizNew(w: World) { const c = w.C[w.user], b = c?.biz; if (!b) return; delete b.pass; b.deals = b.deals.filter(d => d.until >= w.yr); b.offers = {}; for (const x of b.camps) x.to = Math.min(x.to, abs(w)); openTalks(w) }
/** a new job: the shirt is free to sell, the other places are taken for a season or two, and the shop is as big as the club */
export function startBiz(w: World, c: Club, all = false) {
  const r = makeRng(hash(w.seed, w.yr, c.id, 71)), b = (c.biz = newBiz()); b.shop = clamp(Math.round(c.rep / 32) - 1, 0, 2)
  for (const s of Object.keys(SLOTS) as Slot[]) if (all || s !== 'shirt') { const d = makeOffers(w, c, s, r)[0]; b.deals.push({ ...d, until: w.yr + (s === 'kit' ? 1 : 0) }) }
  openTalks(w)
}
/** a famous new face brings people to the club, and a sold favourite takes some away */
export const stir = (c: Club, p: Player, k: number) => { if (c.biz) c.biz.pull = clamp(c.biz.pull + clamp((p.ovr - c.str - 3) * 0.01, 0, 0.06) * k, 0.6, 1.6) }
