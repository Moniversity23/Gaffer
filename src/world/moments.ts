import { clamp } from '../core/math'
import { chance, hash, makeRng, pick, type RngState } from '../core/rng'
import { bill } from './books'
import { extraWhy, startExtra } from './extra'
import { mail } from './mail'
import { eur, nm } from './market'
import { rate, weights } from './ratings'
import { nextFx } from './game'
import { injure, money, squad } from './season'
import type { Msg, Player, World } from './types'

/**
 * Small moments in the life of a club: a veteran who takes a boy under his wing, exams, two men out late, a letter from a child.
 * Each has a cause in the club as it is today, three answers, and every answer gives something and costs something.
 */
interface Moment { p?: Player; t: string; b: string; o: [string, string][]; d?: Record<string, number> }
const abs = (w: World) => w.yr * 364 + w.day, mo = (p: Player | null | undefined, v: number) => { if (p) p.mor = clamp(p.mor + v, 0, 100) }, legs = (p: Player | null | undefined, v: number) => { if (p) p.cond = clamp(p.cond + v, 30, 100) }
const men = (w: World) => squad(w, w.user).filter(p => p.sq !== 2 && !p.loan), boys = (w: World) => squad(w, w.user, 2).filter(p => !p.loan), fans = (w: World, v: number) => { const c = w.C[w.user]; c.fans = clamp(c.fans + v, 0, 100) }
/** a point more in the things that count most in his place, as far as his gift goes */
function learn(p: Player, n: number) { const L = [...weights(p.pos)].sort((a, b) => b[1] * (99 - p.a[b[0]]) - a[1] * (99 - p.a[a[0]])).slice(0, n); for (const [i] of L) if (p.a[i] < 97) p.a[i]++; p.ovr = Math.max(p.ovr, Math.min(p.pot, Math.round(rate(p.a, p.pos)))) }
const mud = (w: World) => Math.max(1000, Math.round((bill(w, w.C[w.user]) * 0.6) / 500) * 500)

const ALL: Record<string, { when(w: World, r: RngState): Moment | null; say(w: World, d: any): { t: string; e: string }; does(w: World, d: any, e: string, r: RngState): string }> = {
  mentor: {
    when(w, r) {
      const old = men(w).filter(p => p.age >= 30 && [0, 2, 5, 6].includes(p.pers) && p.mor > 40 && p.inj <= 0), v = old.length ? pick(r, old) : null, L = v ? [...boys(w), ...men(w).filter(p => p.age < 20)].filter(p => p.age < 21 && p.pot >= p.ovr + 6 && p.inj <= 0 && (p.pos === 'GK') === (v.pos === 'GK')).sort((a, b) => b.pot - a.pot).slice(0, 4) : []
      if (!v || !L.length) return null; const k = pick(r, L); return { p: v, t: `${v.l} wants to help ${k.l}`, b: `${nm(v)}, ${v.age}, has watched ${nm(k)} train. “Give me the boy twice a week after training. I wish somebody had done that for me.”`, o: [['Twice a week', 'yes'], ['Once a week is enough', 'some'], ['He should save his legs', 'no']], d: { q: k.id } }
    },
    say: () => ({ t: 'A boy learns more from a man like him than from any drill. I would say yes.', e: 'yes' }),
    does(w, d, e) { const v = w.P[d.pid], k = w.P[d.q]; if (e === 'no') { mo(v, -5); return `${v.l} shrugs. He meant it well.` } learn(k, e === 'yes' ? 2 : 1); mo(k, 8); mo(v, e === 'yes' ? 5 : 2); legs(v, e === 'yes' ? -10 : -4); return e === 'yes' ? `${k.l} is a better player for it, and ${v.l} is proud. His legs are tired.` : `${k.l} has learned something, and ${v.l} still has his legs.` },
  },
  exam: {
    when(w, r) { const L = [...boys(w), ...men(w)].filter(p => p.age <= 18 && p.age >= 15); if (!L.length) return null; const p = pick(r, L); return { p, t: `${p.l} has exams`, b: `His school asks whether ${nm(p)}, ${p.age}, can miss training for two weeks. He has not dared to ask you himself.`, o: [['School comes first', 'school'], ['He can do both', 'both'], ['Football comes first', 'ball']] } },
    say: () => ({ t: 'Few of them become professionals. I would let him learn, and he will not forget it.', e: 'school' }),
    does(w, d, e) { const p = w.P[d.pid]; if (e === 'school') { mo(p, 16); p.sharp = clamp(p.sharp - 12, 0, 100); legs(p, 20); return 'He passes. His mother sends you a card.' } if (e === 'both') { mo(p, -5); legs(p, -12); return 'He falls asleep on the bus twice, but he gets through it.' } learn(p, 1); mo(p, -14); fans(w, -1); return 'He trains well. His parents do not greet you any more.' },
  },
  late: {
    when(w, r) { const f = nextFx(w); if (!f || f.day - w.day > 3) return null; const L = men(w).filter(p => p.inj <= 0 && [1, 3, 4, 7].includes(p.pers) && p.age < 31); if (L.length < 2) return null; const a = pick(r, L), b = pick(r, L.filter(p => p !== a)); return { p: a, t: 'Two men out late', b: `${nm(a)} and ${nm(b)} were seen in town at two in the morning, days before the match. There are photos.`, o: [['Fine them a week’s wages', 'fine'], ['Extra laps at seven', 'laps'], ['A quiet word', 'word']], d: { q: b.id } } },
    say: w => (men(w).some(p => p.pers === 5) ? { t: 'The leaders in the team will sort it out. A quiet word from you is enough.', e: 'word' } : { t: 'If nothing happens, more of them will go. I would let them run.', e: 'laps' }),
    does(w, d, e, r) { const L = [w.P[d.pid], w.P[d.q]]; if (e === 'fine') { const s = L.reduce((s, p) => s + p.wage, 0); money(w, w.C[w.user], 'Wages', s); L.forEach(p => mo(p, -9)); men(w).forEach(p => mo(p, 1)); return `${eur(s)} stays with the club. The others think that it is fair.` } if (e === 'laps') { L.forEach(p => { legs(p, -12); p.sharp = clamp(p.sharp + 5, 0, 100) }); men(w).forEach(p => mo(p, 1)); return 'The whole squad watches them run, with coffee. Their legs are heavy now.' } if (men(w).some(p => p.pers === 5) || chance(r, 0.5)) { L.forEach(p => mo(p, 5)); return 'They know that you know. It will not happen again soon.' } L.forEach(p => legs(p, -8)); men(w).forEach(p => mo(p, -1)); return 'They nod, and go out again on Thursday.' },
  },
  child: {
    when(w, r) { const L = men(w).filter(p => p.st.ap > 4).sort((a, b) => b.st.g + b.st.as - a.st.g - a.st.as).slice(0, 3); if (!L.length) return null; const p = pick(r, L); return { p, t: 'A letter from a nine-year-old', b: `“${p.l} is the best player in the world. My grandad says he is not. Can we come and watch him train, so that I can prove it?”`, o: [['Invite the whole school class', 'class'], ['Invite the two of them', 'two'], ['Send a signed shirt', 'shirt']] } },
    say: () => ({ t: 'A morning like that is remembered for years. I would invite the two of them.', e: 'two' }),
    does(w, d, e) { const p = w.P[d.pid]; if (e === 'class') { fans(w, 4); men(w).forEach(x => (x.sharp = clamp(x.sharp - 2, 0, 100))); mo(p, 4); return 'Thirty children, one lost football boot, and not much training. The town talks about it for a week.' } if (e === 'two') { fans(w, 2); mo(p, 8); return `${p.l} plays with them for half an hour. The grandad has changed his mind.` } fans(w, 1); return 'The shirt hangs over a bed now. The grandad still says no.' },
  },
  mud: {
    when(w) { return w.day > 95 && w.day < 230 && w.C[w.user].fac.train < 7 ? { t: 'The training ground is under water', b: `After a week of rain there is more mud than grass. The groundsman wants ${eur(mud(w))} for new drains.`, o: [[`Pay the ${eur(mud(w))}`, 'pay'], ['Train on the match pitch', 'main'], ['A bit of mud is good for them', 'on']], d: { n: mud(w) } } : null },
    say: (w, d) => (w.C[w.user].cash > d.n * 12 ? { t: 'We can afford it, and an injury would cost more.', e: 'pay' } : { t: 'Money is short. I would use the match pitch for a week.', e: 'main' }),
    does(w, d, e, r) { const L = men(w); if (e === 'pay') { if (w.C[w.user].cash < d.n) return 'There is not enough money for that. They train in the mud.'; money(w, w.C[w.user], 'Facilities', -d.n); L.forEach(p => { legs(p, 5); p.sharp = clamp(p.sharp + 3, 0, 100) }); return 'The drains work. The players feel the difference in their legs.' } if (e === 'main') { fans(w, -2); L.forEach(p => (p.sharp = clamp(p.sharp + 2, 0, 100))); return 'Good training, and a match pitch that looks like a field on Saturday.' } L.forEach(p => mo(p, 2)); if (chance(r, 0.35)) { const p = pick(r, L.filter(p => p.inj <= 0)), was = w.rng; w.rng = r; injure(w, p); w.rng = was; return `They laugh all morning, until ${p.l} slips. ${p.injN}.` } return 'They laugh all morning, and nobody gets hurt. This time.' },
  },
  watch: {
    when(w) { const y = w.yt; if (!y || y.club !== w.user || y.yr !== w.yr || y.rd < 2 || y.rd > 13) return null; return { t: 'The boys have a wish', b: 'The youth team ask whether the first team will come and watch their next match. They have saved the best seats.', o: [['We all go', 'all'], ['Two of the older players go', 'two'], ['The first team needs its rest', 'no']] } },
    say: () => ({ t: 'It costs an evening, and the boys will run for a month. I would go.', e: 'all' }),
    does(w, _d, e) { const L = boys(w); if (e === 'all') { L.forEach(p => { mo(p, 12); p.sharp = clamp(p.sharp + 5, 0, 100) }); men(w).forEach(p => legs(p, -3)); fans(w, 1); return 'The whole first team stands in the rain and sings for the under-20s. The boys will never forget it.' } if (e === 'two') { L.forEach(p => mo(p, 6)); return 'They sign everything that is held in front of them, and stay until the end.' } L.forEach(p => mo(p, -4)); return 'The best seats stay empty.' },
  },
  agent: {
    when(w, r) { const n = w.me.w + w.me.d + w.me.l, L = men(w).filter(p => p.age <= 23 && p.pot >= p.ovr + 5 && p.inj <= 0 && n > 7 && p.st.ap < n * 0.3 && !p.list); if (!L.length) return null; const p = pick(r, L), can = !extraWhy(w, p); return { p, t: `${p.l}’s agent calls`, b: `“He is ${p.age}, he has played ${p.st.ap} time${p.st.ap === 1 ? '' : 's'}, and nobody talks to him about a plan. Lend him out, or work with him.”`, o: [...(can ? [['Start intense training', 'work'] as [string, string]] : []), ['Put him up for loan', 'loan'], ['His time will come', 'wait']] } },
    say: (w, d) => (!extraWhy(w, w.P[d.pid]) ? { t: 'The agent has a point. Six weeks alone with a coach would do him good.', e: 'work' } : { t: 'He needs matches, and he will not get them here. I would lend him out.', e: 'loan' }),
    does(w, d, e) { const p = w.P[d.pid]; if (e === 'work') { const no = startExtra(w, p); if (!no) { mo(p, 10); return `${p.l} starts six weeks of intense training tomorrow.` } p.list = 2; return `He cannot start now: ${no.toLowerCase()}. He is up for loan instead.` } if (e === 'loan') { p.list = 2; mo(p, 4); return `${p.l} is up for loan. Clubs will call when the window is open.` } mo(p, -9); return 'The agent has heard that before.' },
  },
}
export const MOMENTS = Object.keys(ALL)
/** how long ago a letter of this kind came, in days */
export const ago = (w: World, k: string, pid?: number) => { const m = w.msg.find(m => m.act?.k === k && (pid === undefined || m.act.d?.pid === pid)); return m ? abs(w) - (m.yr * 364 + m.day) : 9999 }
/** about once a month one of them happens, and the same one not twice in a season's third */
export function moment(w: World): boolean {
  const r = makeRng(hash(w.seed, w.yr, w.day, 91)); if (!chance(r, 0.3)) return false; const L = MOMENTS.filter(k => ago(w, k) > 110)
  while (L.length) { const k = pick(r, L), m = ALL[k].when(w, r); L.splice(L.indexOf(k), 1); if (!m) continue; mail(w, 'event', m.t, m.b, { who: m.p?.id, act: { k, d: { pid: m.p?.id, ...m.d }, done: '', opts: m.o.map(([t, e]) => ({ t, e })) } }); return true }
  return false
}
/** what your answer does */
export function momentDone(w: World, m: Msg, e: string): string {
  const a = m.act!, d = a.d, gone = [d.pid, d.q].some(i => i !== undefined && w.P[i]?.club !== w.user); return gone ? 'He has left the club in the meantime.' : ALL[a.k].does(w, d, e, makeRng(hash(w.seed, m.id, w.day, 92)))
}
export const momentView = (w: World, m: Msg) => { const d = m.act!.d; return d.pid !== undefined && w.P[d.pid]?.club !== w.user ? null : ALL[m.act!.k].say(w, d) }
