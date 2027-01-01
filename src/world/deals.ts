import { clamp } from '../core/math'
import { chance } from '../core/rng'
import { vex } from './foe'
import { outlook, youthWage } from './books'
import { mail, news } from './mail'
import { agentFee, eur, movePlayer, nm, offerTerms, wantWage } from './market'
import { mate } from './orders'
import { value } from './ratings'
import { END_DAY, money, squad } from './season'
import type { Msg, Player, Staff, World } from './types'

/**
 * Contracts, in one place: everybody of yours whose deal ends this season, in the first team, the youth team or out on loan.
 * Three things hold for every club you coach. Nobody under 20 can leave you for nothing. A boy's youth deal ends on the day he turns 20,
 * and he goes then unless he has had a first team call-up or a new deal. And nobody goes before you were told, more than once.
 */
export const GROWN = 20
/** the days on which your assistant writes about deals that end: a first look, the winter window, the last months and the last call */
export const TELL = [14, 150, 240, 296]
/** what you decided this season: handed to your assistant, free to go, and those he could not or would not sign, with his reason */
export interface Deals { club: number; yr: number; told: number; hand: number[]; go: number[]; no: Record<number, string>; last?: 1; /** men the papers have asked about, and those you said would stay */ asked?: number[]; word?: number[] }
export function dealsOf(w: World): Deals { if (!w.dl || w.dl.club !== w.user || w.dl.yr !== w.yr) w.dl = { club: w.user, yr: w.yr, told: 0, hand: [], go: [], no: {} }; return w.dl }

/** everybody under contract with you, also those out on loan */
export const mine = (w: World) => w.P.filter(p => p && (p.loan ? p.loan.from === w.user : p.club === w.user))
/** raised at your club, wherever he is now */
export const ours = (w: World, p: Player) => !!p.ac || p.home === w.user
/** has he ever been asked up to your first team? */
export const called = (w: World, p: Player) => !!p.cu || (!p.loan && p.club === w.user && (p.sq !== 2 || p.st.ap > 0)) || p.hist.some(h => h.club === w.user && h.ap > 0)
/** the season at whose start a boy's youth deal ends: the one in which he turns 20 */
export const youthEnd = (w: World, p: Player) => w.yr + Math.max(1, GROWN - p.age)

export interface Row { p: Player; k: 'team' | 'loan' | 'youth'; st: 'open' | 'no' | 'hand' | 'go' | 'safe'; why: string }
/** whose deal ends with this season, those who need you first */
export function ending(w: World): Row[] {
  const d = dealsOf(w), h = mate(w), job = !!h && !!w.help?.renew
  const L = mine(w).filter(p => p.until <= w.yr + 1).map((p): Row => {
    const k = p.loan ? 'loan' : p.sq === 2 ? 'youth' : 'team', had = p.age === GROWN - 1 && ours(w, p) && called(w, p), safe = p.age < GROWN - 1 || had
    const st: Row['st'] = d.go.includes(p.id) ? (safe ? 'safe' : 'go') : d.no[p.id] !== undefined ? 'no' : h && (job || d.hand.includes(p.id)) ? 'hand' : safe ? 'safe' : 'open'
    const why = p.want === 'leave' ? 'He wants to go. Sell him in time, or he leaves for nothing.' : st === 'no' ? d.no[p.id] : st === 'go' ? 'You let him go. He leaves in the summer.' : safe ? (had ? 'He has had his call-up, so he stays one more year at least.' : `Nobody under ${GROWN} can leave for nothing. His deal goes on by itself.`) : k === 'youth' ? `He turns ${GROWN} in the summer and leaves then, unless you move him up or sign him.` : k === 'loan' ? `On loan at ${w.C[p.club].name}. His deal with you ends in the summer.` : 'His deal ends in the summer. He can leave for nothing then.'
    return { p, k, st, why }
  })
  const o = { no: 0, open: 1, hand: 2, go: 3, safe: 4 }, r = { team: 0, loan: 1, youth: 2 }
  return L.sort((a, b) => o[a.st] - o[b.st] || r[a.k] - r[b.k] || b.p.ovr + b.p.pot * 0.3 - a.p.ovr - a.p.pot * 0.3)
}
/** how many of them still wait for a word from you */
export const waiting = (w: World) => ending(w).filter(r => r.st === 'open' || r.st === 'no').length
/** the last week of the season, and somebody still waits: the calendar stops once and asks */
export const lastCall = (w: World) => w.day >= END_DAY - 7 && !w.over && !dealsOf(w).last && waiting(w) > 0
/** the same for the summer after, so nothing comes as a surprise */
export const later = (w: World) => mine(w).filter(p => p.until === w.yr + 2 && p.age >= GROWN - 2).sort((a, b) => b.ovr - a.ovr)

/** `yrs` counts the season you are in, so a new deal of two years is one more summer */
export interface Advice { v: 'sign' | 'sell' | 'go'; why: string; wage: number; yrs: number; role: number; fee: number }
/** what your assistant would do with him, and the deal he would offer */
export function advice(w: World, p: Player): Advice {
  const c = w.C[w.user], h = mate(w), ww = Math.max(youthWage(c), wantWage(p, c) * (1.2 - (h?.skill ?? 40) * 0.0015)), u = ww > 3000 ? 50 : 5, wage = Math.ceil(ww / u) * u
  const yrs = (p.age > 31 ? 1 : p.age > 28 ? 2 : 3) + 1, role = p.ovr >= c.str + 2 ? 2 : p.ovr >= c.str - 4 ? 1 : 0, deal = { wage, yrs, role, fee: agentFee(p, wage, 0) }, own = ours(w, p)
  const cover = mine(w).filter(q => q.id !== p.id && q.sq !== 2 && q.pos === p.pos && q.until > w.yr + 1).length
  if (p.want === 'leave') return { v: 'sell', why: 'He has made up his mind. A small fee now is better than nothing in the summer.', ...deal }
  if (p.ovr >= c.str - 5 && p.age < 34) return { v: 'sign', why: p.ovr >= c.str + 2 ? 'One of your best men.' : 'Good enough for your team today.', ...deal }
  if (p.age <= 22 && p.pot >= c.str - (own ? 4 : 1)) return { v: 'sign', why: own ? 'One of your own, and he can still make it here.' : 'He can still become a first team man.', ...deal }
  if (cover < 2 && p.age < 34 && p.ovr >= c.str - 10) return { v: 'sign', why: 'You have hardly anybody else for his place.', ...deal }
  return { v: 'go', why: p.age >= 32 ? `At ${p.age}, his best years are behind him.` : p.age < 23 ? 'A nice lad, but I do not see him reaching your first team.' : 'He is well behind your first team.', ...deal }
}
const clear = (w: World, id: number) => { const d = dealsOf(w); d.hand = d.hand.filter(x => x !== id); d.go = d.go.filter(x => x !== id); delete d.no[id] }
/** the paper is signed, whoever talked to him: you on his page or your assistant */
export function signed(w: World, p: Player, wage: number, yrs: number, role = p.role, clause = 0) {
  p.wage = wage; p.until = w.yr + yrs; p.role = role; p.clause = clause; p.mor = clamp(p.mor + 12, 0, 100); p.want = ''; if (p.list === 1) p.list = 0; p.val = value(p.ovr, p.age, p.pot, yrs); clear(w, p.id)
  const c = w.C[w.user]; if (ours(w, p) && p.sq !== 2 && p.ovr >= c.str) { c.fans = clamp(c.fans + 0.5, 0, 100); news(w, `${nm(p)}, one of their own, signs for ${c.name} until ${p.until}`, 'contract', c.id, p.id) }
}
/** your assistant sits down with him. Empty when it worked, otherwise why it did not */
export function settle(w: World, p: Player, anyway = false): string {
  const c = w.C[w.user], a = advice(w, p), L = outlook(w, c), up = Math.max(0, a.wage - p.wage) * L.left + a.fee
  if ((!anyway && up > c.cash * 0.02 && L.end - up <= 0) || c.cash <= a.fee) return `The bank cannot carry ${eur(a.wage)} a week${a.fee ? ` and ${eur(a.fee)} for his agent` : ''} right now.`
  if (ours(w, p) && p.age < GROWN && p.want !== 'leave') { signed(w, p, a.wage, a.yrs, a.role); return '' } // a boy of your own does not haggle
  const r = offerTerms(w, p, { wage: a.wage, yrs: a.yrs, clause: 0, bonus: 0, role: a.role }, true); if (!r.ok) return r.walk ? r.msg : `He turned down ${eur(a.wage)} a week. ${r.msg}`
  if (a.fee) money(w, c, 'Agents and bonuses', -a.fee); signed(w, p, a.wage, a.yrs, a.role); return ''
}

/** put them in your assistant's hands, or take them back */
export function hand(w: World, ids: number[], on = true) { const d = dealsOf(w); for (const id of ids) { clear(w, id); if (on) d.hand.push(id) } }
/** no new deal: he knows where he stands, and nobody asks you again */
export function letGo(w: World, ids: number[], on = true) { const d = dealsOf(w); for (const id of ids) { const p = w.P[id]; clear(w, id); if (on) { d.go.push(id); if (p && p.age >= GROWN) p.mor = clamp(p.mor - 4, 0, 100) } } }
/** he joins the first team. A boy whose youth deal is nearly over gets his first real contract with it, so he cannot slip away */
export function upTerms(w: World, p: Player): { wage: number; yrs: number } | null { if (!ours(w, p) || p.until > w.yr + 1) return null; const a = advice(w, p); return { wage: Math.max(p.wage, a.wage), yrs: 4 } }
export function moveUp(w: World, p: Player): string { const t = upTerms(w, p); p.sq = 0; p.cu = 1; if (!t) { clear(w, p.id); return '' } signed(w, p, t.wage, t.yrs); return `He signs his first real contract, until ${p.until} at ${eur(t.wage)} a week.` }

// ───────── your boys who went away ─────────
/** men you raised who have no club today */
export const lost = (w: World) => w.P.filter(p => p && p.club === -1 && p.home === w.user && p.age < 30).sort((a, b) => b.ovr + Math.max(0, b.pot - b.ovr) * 0.5 - a.ovr - Math.max(0, a.pot - a.ovr) * 0.5)
export const homeWage = (w: World, p: Player) => { const ww = Math.max(youthWage(w.C[w.user]), wantWage(p, w.C[w.user])), u = ww > 3000 ? 50 : 5; return Math.ceil(ww / u) * u }
/** he comes home: no fee, no agent, and he is one of your own again */
export function comeHome(w: World, p: Player): string {
  if (p.club !== -1 || p.home !== w.user) return ''; const c = w.C[w.user], boy = p.age < GROWN
  p.club = c.id; p.sq = boy ? 2 : p.ovr >= c.str - 8 ? 0 : 1; p.ac = 1; p.loan = null; p.list = 0; p.want = ''; p.clause = 0; p.role = 0; p.joined = w.yr; p.paid = 0; delete p.buy; p.wage = homeWage(w, p); p.until = boy ? Math.max(w.yr + 2, youthEnd(w, p)) : w.yr + 3; p.mor = clamp(Math.max(p.mor, 60) + 15, 0, 100); w.know[p.id] = 100
  news(w, `${nm(p)} comes home to ${c.name}`, 'transfer', c.id, p.id); return `${p.l} is home again, until ${p.until} at ${eur(p.wage)} a week`
}

// ───────── letters ─────────
const some = (L: Player[], n = 6) => { const a = L.slice(0, n).map(p => p.l), m = L.length - a.length; return m > 0 ? `${a.join(', ')} and ${m} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '' }
const s = (n: number, one: string, many: string) => (n === 1 ? one : many)
const sender = (h?: Staff) => h?.name ?? 'Club secretary'
/** how his youth season goes, in a few words */
const form = (w: World, p: Player) => { const y = w.yt?.club === w.user && w.yt.yr === w.yr ? w.yt.st[p.id] : undefined; return y?.ap ? `${y.g ? `${y.g} goal${s(y.g, '', 's')} in ` : ''}${y.ap} youth game${s(y.ap, '', 's')}` : '' }
function write(w: World, i: number) {
  const h = mate(w), F = w.foe && w.foe.club >= 0 ? w.foe : null, R = ending(w).filter(r => r.st === 'open' || (r.st === 'no' && i >= TELL.length)), L = R.map(r => r.p), no = new Set(R.filter(r => r.st === 'no').map(r => r.p.id)), kid = (p: Player) => p.age < GROWN && ours(w, p), boys = L.filter(kid), men = L.filter(p => !kid(p)), last = i >= TELL.length, left = Math.max(1, Math.round((END_DAY - w.day) / 7)), weeks = `in ${left} week${s(left, '', 's')}`
  const show = { t: 'Show me', e: 'open' }, act = (P: Player[]) => ({ k: 'deals', d: { ids: P.map(p => p.id), r: 1 }, done: '', opts: [...(P.length === 1 && kid(P[0]) ? [{ t: 'Move him up', e: 'up' }] : []), show, ...(!h ? [] : P.every(p => no.has(p.id)) ? [{ t: `Sign ${s(P.length, 'him', 'them')} anyway`, e: 'sign' }, { t: `Let ${s(P.length, 'him', 'them')} go`, e: 'go' }] : [{ t: `Hand to ${h.name.split(' ')[0]}`, e: 'hand' }])] })
  if (men.length) { const away = men.filter(p => p.loan); mail(w, 'contract', last ? `Last call: ${men.length} contract${s(men.length, ' ends', 's end')} ${weeks}` : `${men.length} contract${s(men.length, ' ends', 's end')} this summer`, `${some(men)} can leave for nothing when the season is over.${away.length ? ` ${some(away)} ${s(away.length, 'is', 'are')} out on loan, and ${s(away.length, 'his deal counts', 'their deals count')} too.` : ''} ${last ? 'After that it is too late.' : i === 2 ? 'The window is open now, so those you do not want can still bring some money.' : h ? 'Talk to them yourself, or leave them to me.' : 'Talk to them while there is time.'}${F && men[0].ovr >= w.C[F.club].str - 4 ? ` ${F.name} has already asked about ${men[0].l}.` : ''}`, { from: sender(h), who: men[0].id, act: act(men) }) }
  if (boys.length) { const b = boys[0], f = form(w, b); mail(w, 'youth', `${last ? 'Last call: ' : ''}${boys.length === 1 ? `${b.l} leaves` : `${boys.length} of our boys leave`} in the summer`, `${boys.length === 1 ? `${nm(b)}${f ? ` (${f})` : ''} turns ${GROWN}` : `${some(boys)} turn ${GROWN}`} this summer and ${s(boys.length, 'has', 'have')} not had a first team call-up. ${s(boys.length, 'He goes', 'They go')} ${last ? weeks : 'at the end of the season'} unless you move ${s(boys.length, 'him', 'them')} up or sign ${s(boys.length, 'him', 'them')}.${boys.length > 1 && f ? ` ${b.l} is the best of them: ${f}.` : ''}`, { from: sender(h), who: b.id, act: act(boys) }) }
}
/** every day: the letters, and the talks your assistant has with the men in his hands */
export function dealsDay(w: World) {
  // a letter closes by itself once everybody in it is settled, and a new round of letters takes the place of the last one
  const d = dealsOf(w), i = TELL.filter(x => x <= w.day).length, fresh = i > d.told, mail1 = w.msg.filter(m => m.act?.k === 'deals' && !m.act.done); if (mail1.length) { const st = new Map(ending(w).map(r => [r.p.id, r.st])), ok = (id: number) => !['open', 'no'].includes(st.get(id) ?? ''); for (const m of mail1) if (m.yr !== w.yr || (m.act!.d.ids as number[]).every(ok)) m.act!.done = 'Settled.'; else if (fresh && m.act!.d.r) m.act!.done = 'A newer letter has the latest.' }
  const h = mate(w); if (fresh) { d.told = i; write(w, i) }
  if (!h) return
  const job = !!w.help?.renew, L = ending(w).filter(r => r.st === 'hand' && (d.hand.includes(r.p.id) || (job && w.day % 7 === 0 && w.day >= (r.p.age < GROWN ? 150 : 21)))).slice(0, d.hand.length ? 4 : 2); if (!L.length) return
  const yes: Player[] = [], no: Player[] = []
  for (const { p } of L) {
    const a = advice(w, p); if (a.v !== 'sign') { d.hand = d.hand.filter(x => x !== p.id); d.no[p.id] = a.why; no.push(p); continue }
    const k = 'h' + p.id, was = settle(w, p); if (!was) { yes.push(p); delete w.tseen[k]; continue }
    const n = (w.tseen[k] = (w.tseen[k] ?? 0) + 1); if (n >= 3 || /^The bank/.test(was)) { delete w.tseen[k]; d.hand = d.hand.filter(x => x !== p.id); d.no[p.id] = was; no.push(p) }
  }
  if (!yes.length && !no.length) return
  const t = yes.length ? (yes.length === 1 ? `${yes[0].l} signs until ${yes[0].until}` : `${yes.length} men sign new deals`) : no.length === 1 ? `No new deal for ${no[0].l} yet` : `No new deals for ${no.length} men yet`
  const told = yes.length ? `${yes.map(p => `${p.l} until ${p.until} at ${eur(p.wage)} a week`).join(', ')}. ` : '', hold = no.length === 1 ? `${nm(no[0])}: ${d.no[no[0].id]} Without a word from you he leaves in the summer.` : no.length ? `I have not signed ${some(no, 9)}. ${no.slice(0, 3).map(p => `${p.l}: ${d.no[p.id]}`).join(' ')} Without a word from you they leave in the summer.` : ''
  mail(w, 'contract', t, (told + hold).trim(), { from: h.name, who: (yes[0] ?? no[0]).id, act: no.length ? { k: 'deals', d: { ids: no.map(p => p.id) }, done: '', opts: [{ t: no.length > 1 ? 'Sign them anyway' : 'Sign him anyway', e: 'sign' }, { t: no.length > 1 ? 'Let them go' : 'Let him go', e: 'go' }, { t: 'Show me', e: 'open' }] } : undefined })
}
/** your answer to one of these letters */
export function dealsAnswer(w: World, m: Msg, e: string): string {
  const L = ((m.act!.d.ids ?? []) as number[]).map(id => w.P[id]).filter(p => p && p.until <= w.yr + 1 && (p.loan ? p.loan.from : p.club) === w.user); if (!L.length) return 'That is settled already.'
  if (e === 'hand') { hand(w, L.map(p => p.id)); return `${mate(w)?.name ?? 'Your assistant'} talks to ${L.length > 1 ? 'them' : 'him'} and writes to you.` }
  if (e === 'go') { letGo(w, L.map(p => p.id)); return `${some(L)} ${L.length > 1 ? 'leave' : 'leaves'} in the summer.` }
  if (e === 'up') { const t = moveUp(w, L[0]); return `${L[0].l} moves up to the first team. ${t}`.trim() }
  if (e === 'sign') { const ok: Player[] = [], not: string[] = []; for (const p of L) { const x = settle(w, p, true); if (x) not.push(`${p.l}: ${x}`); else ok.push(p) } return `${ok.length ? `${some(ok)} ${ok.length > 1 ? 'have' : 'has'} signed. ` : ''}${not.join(' ')}`.trim() }
  return ''
}

// ───────── the turn of the year ─────────
/** called on the first day of the new season, when everybody is a year older and deals that were over are over */
export function partings(w: World) {
  const c = w.C[w.user]; if (!c) return; const d = w.dl?.club === c.id && w.dl.yr === w.yr - 1 ? w.dl : null, h = mate(w), stay: Player[] = [], sign: Player[] = [], gone: Player[] = []
  for (const p of squad(w, c.id)) {
    if (p.loan || p.until > w.yr) continue
    if (p.age < GROWN) { p.until = youthEnd(w, p); continue }
    if (p.age === GROWN && ours(w, p) && called(w, p) && !d?.go.includes(p.id)) { p.until = w.yr + 1; stay.push(p); continue }
    if (h && d && (d.hand.includes(p.id) || (w.help?.renew && d.no[p.id] === undefined)) && !d.go.includes(p.id) && advice(w, p).v === 'sign' && !settle(w, p)) { sign.push(p); continue }
    gone.push(p)
  }
  const kids = gone.filter(p => p.home === c.id), big = gone.filter(p => p.ovr >= c.str), heart = kids.filter(p => p.ovr >= c.str - 3)
  for (const p of gone) { p.club = -1; p.sq = 0; p.want = ''; p.list = 0 }
  if (gone.length) mail(w, 'contract', gone.length > 1 ? `${gone.length} men leave, their contracts are over` : `${gone[0].l} leaves, his contract is over`, `${gone.slice(0, 12).map(p => `${p.l} (${p.age})`).join(', ')}${gone.length > 12 ? ` and ${gone.length - 12} more` : ''}.${stay.length ? ` ${some(stay)} ${stay.length > 1 ? 'have' : 'has'} had a call-up, so ${stay.length > 1 ? 'they stay' : 'he stays'} one more year.` : ''}${sign.length ? ` ${h!.name} signed ${some(sign)} at the last minute.` : ''}${kids.length ? ` ${some(kids)} grew up here. As long as ${kids.length > 1 ? 'they have' : 'he has'} no club, you can bring ${kids.length > 1 ? 'them' : 'him'} home under Contracts, with no fee and no agent.` : ''}`, { from: sender(h), who: gone.sort((a, b) => b.ovr - a.ovr)[0].id })
  else if (stay.length || sign.length) mail(w, 'contract', `${some([...stay, ...sign])} ${stay.length + sign.length > 1 ? 'stay' : 'stays'}`, `${stay.length ? `${some(stay)} ${stay.length > 1 ? 'have' : 'has'} had a first team call-up, so ${stay.length > 1 ? 'they stay' : 'he stays'} one more year. ` : ''}${sign.length ? `${h!.name} signed ${some(sign)} at the last minute.` : ''}`.trim(), { from: sender(h) })
  // the rival coach reads the papers too: a man you let go for nothing may turn up in his team
  const F = w.foe && w.foe.club >= 0 && w.foe.club !== c.id ? w.foe : null, prey = F ? gone.filter(p => p.age < 33 && p.ovr >= w.C[F.club].str - 4).sort((a, b) => b.ovr - a.ovr)[0] : undefined
  if (F && prey && chance(w.rng, 0.6)) { const k = w.C[F.club]; movePlayer(w, prey, k.id, 0, wantWage(prey, k), 3); vex(w, -2, `He took ${prey.l} from you for nothing`); mail(w, 'foe', `${F.name} takes ${prey.l}`, `${nm(prey)} left you for nothing, and ${k.name} had the paper ready the same day. ${F.name} says he cannot believe his luck.`, { from: F.name, who: prey.id }) }
  // letting a good man go for nothing is noticed, most of all when he is one of your own
  const lied = gone.filter(p => d?.word?.includes(p.id)); if (lied.length) { c.fans = clamp(c.fans - 4, 0, 100); w.me.rep = clamp(w.me.rep - 1, 0, 100); news(w, `"He stays", said ${w.me.name}. ${some(lied)} ${lied.length > 1 ? 'are' : 'is'} gone`, 'press', c.id, lied[0].id) }
  if (big.length) c.board = clamp(c.board - Math.min(4, big.length * 1.5), 0, 100); if (heart.length) { c.fans = clamp(c.fans - Math.min(4, heart.length * 1.5), 0, 100); news(w, `${c.name} lose ${nm(heart.sort((a, b) => b.ovr - a.ovr)[0])}, one of their own, for nothing`, 'contract', c.id, heart[0].id) }
  return gone
}
/** a career from before: boys keep their youth deal until they are 20, and nobody is cut short but the local lads, who always went at 20 */
export function youthTerms(w: World) { const c = w.C[w.user]; if (!c) return; for (const p of squad(w, c.id, 2)) if (!p.loan && p.age < GROWN) { if (!p.buy && p.home !== c.id) { p.home = c.id; p.ac = 1 } const e = youthEnd(w, p); p.until = p.lad ? e : Math.max(p.until, e) } }
