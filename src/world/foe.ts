// The coach who has it in for you. One man in your league takes it personally: he reads what you say, remembers it for years, prepares for you more than for anybody else, wants the players you want, and follows you when you move on.
import { clamp } from '../core/math'
import { hash } from '../core/rng'
import { chance, range } from '../core/rng'
import { level, purse } from './books'
import { nextFx } from './game'
import { makeManager, styleTactics } from './gen'
import { ord, position } from './life'
import { mail, news } from './mail'
import { bidLetter, interest, nice, worth } from './market'
import { usualPlan } from './help'
import { seasonName, squad, windowOpen } from './season'
import type { Club, Fixture, Msg, Player, World } from './types'

const abs = (w: World) => w.yr * 364 + w.day
/** how things stand between you, in words */
export const mood = (h: number) => (h >= 75 ? 'Open war' : h >= 50 ? 'Bitter' : h >= 25 ? 'Cold' : 'Calm')
export const foeClub = (w: World): Club | null => (w.foe && w.foe.club >= 0 ? w.C[w.foe.club] : null)
/** he works harder for this match than for any other */
export const keen = (w: World, club: number) => !!w.foe && w.foe.club === club && w.foe.heat >= 40
/** the last meetings, newest first */
export const meetings = (w: World) => (w.foe ? w.fx.filter(f => f.done && ((f.h === w.user && f.a === w.foe!.club) || (f.a === w.user && f.h === w.foe!.club))).reverse() : [])
export const nextFoe = (w: World): Fixture | undefined => (w.foe ? w.fx.filter(f => !f.done && ((f.h === w.user && f.a === w.foe!.club) || (f.a === w.user && f.h === w.foe!.club))).sort((a, b) => a.day - b.day)[0] : undefined)

/** something happened between you: `g` above nought makes it worse */
export function vex(w: World, g: number, t = '') { const F = w.foe; if (!F) return; F.heat = clamp(F.heat + g, 0, 100); if (t) { F.log.unshift({ yr: w.yr, day: w.day, t, g: Math.sign(g) }); F.log.length = Math.min(F.log.length, 30) } }
/** he hears what you say about him or his club, and he writes it down */
export function hear(w: World, club: number, v: number, words: string) { const F = w.foe; if (!F || F.club !== club) return; if (v < 0) { F.said.unshift({ t: words, yr: w.yr }); F.said.length = Math.min(F.said.length, 12); vex(w, -v * 2.4, `You said: "${words}"`) } else if (v > 0) vex(w, -v * 2.4, `You spoke well of him: "${words}"`) }

// ───────── how it starts ─────────
const lg = (w: World) => w.comps.find(x => x.k === 'league' && x.teams.includes(w.user))
const beaten = (w: World, t: number) => w.fx.find(f => f.done && w.comps[f.c]?.k === 'league' && ((f.h === w.user && f.a === t && f.hs > f.as) || (f.a === w.user && f.h === t && f.as > f.hs)))
function begin(w: World) {
  const c = w.C[w.user], L = lg(w), past = new Set((w.foes ?? []).map(f => f.name)); if (!L) return
  const o = L.teams.filter(t => t !== w.user).map(t => w.C[t]).filter(o => !past.has(o.mgr.name)).map(o => ({ o, s: -(w.rel[o.id] ?? 0) * 1.6 + (c.rival === o.id || o.rival === c.id ? 2.2 : 0) + o.mgr.lvl * 0.7 + (beaten(w, o.id) ? 1.8 : 0) - Math.abs(o.aim - c.aim) * 0.25 - Math.abs(position(w, o) - position(w, c)) * 0.2 + (hash(w.seed, o.id, w.yr) % 100) / 40 })).sort((a, b) => b.s - a.s)[0]?.o; if (!o) return
  const beat = beaten(w, o.id), bad = (w.rel[o.id] ?? 0) <= -3, riv = c.rival === o.id || o.rival === c.id, n = o.mgr.name
  const [why, q, t] = bad ? [`has read what you said about his club`, `Some people talk a lot for a man who has won nothing.`, 'He did not like what you said about his club'] : beat ? [`cannot accept the ${Math.max(beat.hs, beat.as)}-${Math.min(beat.hs, beat.as)} defeat against you`, `They were lucky. Everybody in the ground saw it.`, `You beat his ${o.name}, and he called it luck`] : riv ? [`never misses a chance to talk about his neighbours`, `There is one big club here, and it is not theirs.`, `He said there is only one big club here`] : [`wanted your job at ${c.name} and was told no`, `They picked the wrong man. Time will show it.`, `He wanted your job and did not get it`]
  w.foe = { club: o.id, name: n, grp: o.mgr.grp, seed: o.mgr.seed, lvl: o.mgr.lvl, heat: 30 + (bad ? 12 : 0) + (riv ? 6 : 0), yr: w.yr, day: w.day, h: [0, 0, 0], said: [], log: [] }
  for (const f of w.fx) if (f.done && ((f.h === w.user && f.a === o.id) || (f.a === w.user && f.h === o.id)) && w.comps[f.c]?.k !== 'friendly') { const d = f.h === w.user ? f.hs - f.as : f.as - f.hs; w.foe.h[d > 0 ? 0 : d < 0 ? 2 : 1]++ }
  w.foe.log.push({ yr: w.yr, day: w.day, t, g: 1 })
  letter(w, `${n} has a problem with you`, `${n}, the ${o.name} coach, ${why}. He told the papers: "${q}" It sounds personal, and it will not be the last you hear of him.`, 'open'); news(w, `${n} on ${w.me.name}: "${q}"`, 'press', o.id)
}
const HIT = ['He talks because his team cannot play', 'I did not know he was still working', 'His players run away from him, not for him', 'He can say it again after the match', 'I have won more this week than he has all year', 'When he wins something, I will listen']
const KIND = ['He is a good coach. I wish him well', 'I respect him, and I look forward to the match', 'He wants to win, and so do I. Nothing more']
function letter(w: World, t: string, b: string, q: string, ask = true) {
  const F = w.foe!, i = hash(w.seed, w.day, w.yr), used = new Set(F.said.map(s => s.t)), hit = [...HIT.slice(i % HIT.length), ...HIT].find(x => !used.has(x)) ?? HIT[i % HIT.length], kind = KIND[i % KIND.length]
  mail(w, 'foe', t, b, { club: F.club, from: F.name, ...(ask ? { act: { k: 'foe', d: { q, hit, kind }, done: '', opts: [{ t: `Answer: "${hit}"`, e: 'hit' }, { t: `Answer: "${kind}"`, e: 'kind' }, { t: 'Say nothing', e: 'none' }] } } : {}) })
}
/** what you told the papers about him */
export function foeAnswer(w: World, m: Msg, e: string): string {
  const c = w.C[w.user], d = m.act!.d, F = w.foe, all = (v: number, t = w.user) => squad(w, t, 0).forEach(p => (p.mor = clamp(p.mor + v, 0, 100))); m.read = 1
  if (!F) return (m.act!.done = 'He has nothing more to say.')
  if (e === 'hit') { const back = F.heat > 60 && chance(w.rng, 0.4); c.fans = clamp(c.fans + 3, 0, 100); all(2); if (back && F.club >= 0) all(4, F.club); hear(w, F.club, -3, d.hit); news(w, `${w.me.name} on ${F.name}: "${d.hit}"`, 'press', w.user); m.act!.done = back ? `The fans love it. But ${F.name} has put your words on his dressing room wall.` : 'The fans love it, and your players walk a little taller. He will not forget it.' }
  else if (e === 'kind') { c.board = clamp(c.board + 1.5, 0, 100); hear(w, F.club, 3, d.kind); m.act!.done = 'The papers wanted a fight and got good manners. He has less to be angry about.' }
  else { all(1); vex(w, -1); m.act!.done = 'You leave it there. Your players like the calm.' }
  return m.act!.done
}

// ───────── week by week ─────────
export function foeWeek(w: World) {
  const L = lg(w), c = w.C[w.user]; if (!L || !c) return; const F = w.foe
  if (!F) { const n = L.table.find(r => r.t === w.user)?.p ?? 0; if (n >= 3 && w.day < 270 && chance(w.rng, (w.foes?.length ?? 0) ? 0.05 : 0.34)) begin(w); return }
  F.heat = clamp(F.heat - (F.heat > 20 ? F.heat * 0.007 : 0), 0, 100)
  if (F.heat < 9 && abs(w) - (F.yr * 364 + F.day) > 140) { peace(w); return }
  // out of work, he waits for a chair in your league
  if (F.club < 0) { if (abs(w) - (F.out ?? 0) > 20 && w.day > 40 && w.day < 280 && chance(w.rng, 0.16)) { const o = L.teams.filter(t => t !== w.user && w.C[t].mgr.lvl <= 4).map(t => w.C[t]).sort((a, b) => position(w, b) - b.aim - (position(w, a) - a.aim))[0]; if (o) hire(w, o, `${F.name} is back`, `${o.name} have let ${o.mgr.name} go and given the job to ${F.name}. He asked at once when his team meets yours.`) } return }
  // he knows which of your men are unhappy
  if (windowOpen(w.day) && F.heat >= 35 && chance(w.rng, 0.22)) { const o = w.C[F.club], S = squad(w, w.user, 0).filter(p => !p.loan && (p.want === 'leave' || p.mor < 42 || p.list === 1) && p.joined !== w.yr && Math.abs(level(o.rep) - p.ovr) < 9 && !w.msg.some(m => m.act && !m.act.done && m.act.d?.pid === p.id) && purse(w, o) > worth(w, p) * 0.8 && interest(w, p, o).v > 0.35).sort((a, b) => b.ovr - a.ovr)[0]; if (S) raid(w, S, o) }
}
function raid(w: World, p: Player, o: Club) { const fee = nice(Math.min(purse(w, o), worth(w, p) * range(w.rng, 0.95, 1.2))); bidLetter(w, p, o, fee, nice(fee * range(w.rng, 1.02, 1.25)), `${w.foe!.name} has heard that ${p.l} is not happy, and wants him for himself. `); vex(w, 2, `He made an offer for ${p.l}`) }
/** two days before you meet, he picks up the telephone */
export function foeDay(w: World) {
  const F = w.foe; if (!F || F.club < 0 || F.heat < 18) return; const f = nextFx(w); if (!f || f.day - w.day > 3 || f.day <= w.day || F.last === f.id || (f.h !== F.club && f.a !== F.club) || w.comps[f.c]?.k === 'friendly') return
  F.last = f.id; if (!chance(w.rng, 0.45 + F.heat / 130)) return
  const o = w.C[F.club], c = w.C[w.user], u = usualPlan(w), last = meetings(w)[0], d = last ? (last.h === w.user ? last.hs - last.as : last.as - last.hs) : 0, old = F.said.find(s => s.yr < w.yr) ?? (F.said.length > 2 ? F.said[F.said.length - 1] : undefined), star = squad(w, w.user, 0).filter(p => p.st.g >= 4 && !p.inj).sort((a, b) => b.st.g - a.st.g)[0], O: [string, string][] = []
  if (old) O.push([`He has kept your words`, `"${old.t}". ${F.name} read it out to the reporters. "He said that about me in ${seasonName(old.yr)}. I keep the page on my desk. I will give it back to him after the match."`])
  if (F.lvl >= 3 && (w.habit?.length ?? 0) >= 3) O.push([`He says he knows your team by heart`, `"${c.name}? Always ${u.formation}${u.press === 2 ? ', always pressing high' : u.line === 2 ? ', always that high line' : u.mentality < 0 ? ', always waiting at the back' : ''}. My players have seen it so often that they are bored." He has prepared for exactly that, so another plan could surprise him.`])
  if (star) O.push([`He is talking about ${star.l}`, `"Stop ${star.l} and there is nothing left of ${c.name}," says ${F.name}. "We know how to stop him." ${star.l} has ${star.st.g} goals this season.`])
  if (d > 0) O.push([`He still calls it luck`, `"The last time they were lucky," says ${F.name} about the ${Math.max(last!.hs, last!.as)}-${Math.min(last!.hs, last!.as)}. "Luck does not come twice."`]); if (d < 0) O.push([`He reminds you of the last time`, `"We beat them the last time, and I have not seen anything new," says ${F.name}.`])
  O.push([`${F.name} starts early`, `"I looked at the table and I looked at their team. I am not worried," says ${F.name}. "Perhaps their coach is."`])
  let i = O.findIndex(x => !(F.used ?? []).includes(x[0].slice(0, 12))); if (i < 0) { F.used = []; i = 0 } const [t, b] = O[i]; F.used = [t.slice(0, 12), ...(F.used ?? [])]; letter(w, `${t} before ${o.name}`, b, 'game'); news(w, `${F.name} talks before the match against ${c.name}`, 'press', F.club)
}

// ───────── the matches ─────────
export function foeAfter(w: World, f: Fixture, mine: number) {
  const F = w.foe; if (!F || F.club < 0 || (f.h !== F.club && f.a !== F.club) || w.comps[f.c]?.k === 'friendly') return
  const s = `${Math.max(f.hs, f.as)}-${Math.min(f.hs, f.as)}`; F.h[mine > 0 ? 0 : mine < 0 ? 2 : 1]++; F.hand = f.id; for (const m of w.msg) if (m.k === 'foe' && m.act && !m.act.done) { m.act.done = 'The match has given the answer.'; m.read = 1 }
  if (mine > 0) vex(w, 5 + Math.min(8, mine * 2), mine > 2 ? `You took his team apart, ${s}` : `You beat him ${s}`); else if (mine < 0) vex(w, -1, `He beat you ${s}`); else vex(w, 1, `${f.hs}-${f.as}, and nobody was happy`)
}
/** the final whistle has gone and he comes towards you */
export const HANDS: [string, string, string][] = [['shake', 'Shake his hand', 'Calms things down'], ['walk', 'Walk past him', 'The fans enjoy it, he does not'], ['word', 'Say something', 'He will never forget it']]
export function meet(w: World, k: string): string {
  const F = w.foe, c = w.C[w.user]; if (!F) return ''; const m = meetings(w)[0], d = m ? (m.h === w.user ? m.hs - m.as : m.as - m.hs) : 0; F.hand = 0
  if (k === 'shake') { vex(w, -7, 'You shook his hand'); return F.heat > 55 ? 'He takes your hand, but he looks past you.' : 'He nods and says "good game". For a second he seems to mean it.' }
  if (k === 'walk') { c.fans = clamp(c.fans + 2, 0, 100); vex(w, 6, 'You walked past his hand'); return 'His hand stays in the air, and every camera has it.' }
  const t = d > 0 ? 'Better luck next time' : d < 0 ? 'Enjoy it. It will not happen again' : 'You were lucky today'; c.fans = clamp(c.fans + 3, 0, 100); c.board = clamp(c.board - 1, 0, 100); hear(w, F.club, -4, t); return `"${t}," you say. He stops, turns round, and has to be held back.`
}

// ───────── the seasons ─────────
/** he moves into another chair and takes the feud with him */
function hire(w: World, o: Club, t: string, b: string) { const F = w.foe!, from = F.club; if (from >= 0) { w.C[from].mgr = makeManager(w.rng, w.C[from].nat, w.C[from].rep, w.yr); w.C[from].tac = styleTactics(w.rng, w.C[from].mgr.lvl) } o.mgr = { name: F.name, lvl: F.lvl, rep: o.rep, since: w.yr, seed: F.seed, grp: F.grp }; o.tac = styleTactics(w.rng, F.lvl); F.club = o.id; delete F.out; vex(w, 6, `He took over at ${o.name}`); letter(w, t, b, 'open', false); news(w, `${F.name} is the new coach of ${o.name}`, 'manager', o.id) }
/** his club has had enough of him */
export function foeOut(w: World, mine = false) { const F = w.foe; if (!F) return; const c = w.C[F.club]; F.club = -1; F.out = abs(w); if (mine) vex(w, 24, `You took his job at ${c.name}`); else { vex(w, 3, `${c.name} let him go`); letter(w, `${F.name} has lost his job`, `${c.name} have let him go. He says that you are part of the reason, and that he will be back.`, 'out', false) } }
function peace(w: World) { const F = w.foe!; w.foes = [{ name: F.name, h: F.h, yr: F.yr, how: 'It ended with respect' }, ...(w.foes ?? [])].slice(0, 8); letter(w, `${F.name} writes to you`, `"We have said enough about each other. You are a good coach, and I should have told you sooner." The two of you met ${F.h[0] + F.h[1] + F.h[2]} times: ${F.h[0]} won, ${F.h[1]} drawn, ${F.h[2]} lost.`, 'peace', false); w.me.rep = clamp(w.me.rep + 1.5, 0, 100); w.foe = null }
/** the last day: who came out on top */
export function foeSeason(w: World, order: Record<string, number[]>) {
  const F = w.foe, c = w.C[w.user], o = foeClub(w); if (!F || !o || !c) return; const L = order[c.nat + c.tier]; if (!L?.includes(o.id)) { F.heat *= 0.85; return }
  const a = L.indexOf(c.id) + 1, b = L.indexOf(o.id) + 1, up = a < b, y = w.fx.filter(f => f.done && w.comps[f.c]?.k !== 'friendly' && ((f.h === w.user && f.a === o.id) || (f.a === w.user && f.h === o.id))), won = y.filter(f => (f.h === w.user ? f.hs - f.as : f.as - f.hs) > 0).length
  vex(w, up ? 7 : -2, up ? `You finished ${a}${ord(a)}, he finished ${b}${ord(b)}` : `He finished ${b}${ord(b)}, above you`)
  letter(w, up ? `You finished above ${F.name}` : `${F.name} finished above you`, up ? `${a}${ord(a)} against ${b}${ord(b)}. "The table does not tell the whole story," he says. You beat him ${won === 1 ? 'once' : `${won} times`} in ${y.length} meetings this season.` : `${b}${ord(b)} against ${a}${ord(a)}. "I said they picked the wrong man, and here is the table," he says. You have the summer to answer.`, 'end', false)
}
/** a new season: if you no longer share a league, he may well come after you */
export function foeSummer(w: World) {
  const F = w.foe, c = w.C[w.user], L = lg(w); if (!F || !c || !L || F.club < 0 || L.teams.includes(F.club)) return
  if (F.heat >= 28 && chance(w.rng, 0.65)) { const o = L.teams.filter(t => t !== w.user).map(t => w.C[t]).sort((x, y) => (y.id === c.rival ? 5 : 0) - Math.abs(y.rep - c.rep) * 0.3 - ((x.id === c.rival ? 5 : 0) - Math.abs(x.rep - c.rep) * 0.3))[0]; if (o) hire(w, o, `${F.name} has followed you`, `He has left his club and taken the job at ${o.name}, in your league. "Good," he said when they asked him about you. "Now he cannot hide."`) } else F.heat *= 0.8
}
export const foeWhen = (w: World, x: { yr: number; day: number }) => { const d = abs(w) - x.yr * 364 - x.day; return d < 1 ? 'today' : d < 14 ? `${d} day${d > 1 ? 's' : ''} ago` : d < 120 ? `${Math.round(d / 7)} weeks ago` : seasonName(x.yr) }


