import { hear, vex } from './foe'
import { clamp } from '../core/math'
import { hash, makeRng, pick } from '../core/rng'
import { fullName } from './gen'
import { ord, position } from './life'
import { dealsOf, ending, ours } from './deals'
import { mail, news } from './mail'
import { eur, nm } from './market'
import { speech } from './speech'
import { dateStr, money, seasonName, squad } from './season'
import { type Ask, type Club, type Fixture, type Fx, NATS, type Player, type Room, type World } from './types'

/** The world's best player gets the Golden Crown. The name is made up, like every club and player here. */
export const CROWN = 'Golden Crown'
/** the day five names are read out, and the night one of them wins */
export const LISTED = 253, NIGHT = 308
/** the young ones have a night of their own, a week before the crown: nobody older than this, and its own two days */
export const YOUNG = 'Young Player of the Year', UNDER = 21, LISTED_Y = 246, NIGHT_Y = 300
/** 0: the best player in the world, 1: the best young one. Both races run in the same way, each with its own names, votes and hall */
export type Race = 0 | 1
export const race = (w: World, y: Race = 0) => (y ? w.young : w.gala)
export const prize = (y: Race = 0) => (y ? YOUNG : CROWN)
export const avg = (p: Player) => (p.st.ap ? p.st.rt / p.st.ap : 0)
/** how good a season was, for the vote: marks first, then quality, goals and assists */
export const merit = (p: Player) => avg(p) * 10 + p.ovr * 0.55 + p.st.g * 0.25 + p.st.as * 0.2
/** the same for a young one: what he has done counts more than how good he is already */
export const promise = (p: Player) => avg(p) * 10 + p.ovr * 0.4 + p.st.g * 0.25 + p.st.as * 0.2
const score = (p: Player, y: Race) => (y ? promise(p) : merit(p))
export const may = (p: Player | undefined, y: Race = 0) => !!p && p.club >= 0 && (y ? p.age <= UNDER && p.st.ap >= 12 : p.st.ap >= 15)
export const line = (p: Player) => `${p.st.g} goal${p.st.g === 1 ? '' : 's'}, ${p.st.as} assist${p.st.as === 1 ? '' : 's'}, ${avg(p).toFixed(2)} average`

// ───────── the race ─────────
/** each of the 256 coaches gives 5, 3 and 1 points; a better season draws more of them. Nothing here touches the world's dice. */
const COACHES = 256, PTS = COACHES * 9
function count(w: World, y: Race) { const g = race(w, y)!, s = g.L.map(x => score(w.P[x.id], y)), m = Math.max(...s), e = s.map(x => Math.exp((x - m) * 0.3)), t = e.reduce((a, b) => a + b, 0); g.L.forEach((x, i) => { x.club = w.P[x.id].club; x.pts = Math.round((e[i] / t) * (PTS - 90)) + (g.vote === x.id ? 5 : 0) + (x.club === w.user ? g.push : 0) }); g.L.sort((a, b) => b.pts - a.pts || a.id - b.id) }
function names(w: World, y: Race): Player[] {
  const L = w.P.filter(p => may(p, y)).sort((a, b) => score(b, y) - score(a, y) || a.id - b.id).slice(0, 5); if (L.length < 5) return []
  w[y ? 'young' : 'gala'] = { yr: w.yr, L: L.map(p => ({ id: p.id, pts: 0, club: p.club })), vote: 0, push: 0, win: 0 }; count(w, y); return L
}
/** five names are read out, and every coach is asked for his vote */
export function shortlist(w: World, y: Race = 0) {
  const L = names(w, y); if (!L.length) return; const own = L.filter(p => p.club === w.user), T = prize(y)
  mail(w, 'award', own.length ? `${own.map(p => p.l).join(' and ')} up for the ${T}` : y ? `Five names for the young player’s night` : `Five names for the ${T}`, `${y ? `The five best players of ${UNDER} or younger this season:` : 'The five best players in the world this season:'} ${L.map(p => `${nm(p)} (${w.C[p.club].name})`).join(', ')}. The winner is ${y ? 'named' : 'crowned'} on ${dateStr(y ? NIGHT_Y : NIGHT, w.yr, true)}. Every head coach has a vote, and the press want to hear yours.`, { who: (own[0] ?? L[0]).id, from: T, act: { k: 'crown', d: y ? { y } : {}, done: '', opts: [{ t: 'Meet the press', e: 'press' }, { t: 'Send your assistant', e: 'skip' }] } })
  news(w, `${T} shortlist: ${L.map(p => p.l).join(', ')}`, 'award', (own[0] ?? L[0]).club, (own[0] ?? L[0]).id)
}
/** the last count. Nobody is told yet: the letter asks whether you want to be there */
export function crownNight(w: World, y: Race = 0) {
  if (race(w, y)?.yr !== w.yr || race(w, y)!.L.some(x => !(w.P[x.id]?.club >= 0))) names(w, y); const g = race(w, y); if (g?.yr !== w.yr || g.win) return
  count(w, y); g.win = g.L[0].id
  for (const m of w.msg) if (m.act && !m.act.done && m.act.k === 'crown' && !m.act.d.y === !y) { m.act.done = 'The vote has closed.'; m.read = 1 } if (w.room && w.room.m > 0) w.room = null
  const who = g.L.map(x => w.P[x.id].l).sort().join(', ')
  mail(w, 'award', y ? 'The young player’s night is tonight' : `The ${CROWN} is tonight`, y ? `Five young men, one silver star. ${who} are in their seats, most of them in the first good suit of their lives. Who is the ${YOUNG}?` : `Five players, one crown. ${who} are in their seats and the votes of 256 coaches are in the envelope.`, { from: prize(y), act: { k: 'night', d: y ? { yr: w.yr, y } : { yr: w.yr }, done: '', opts: [{ t: 'Watch the ceremony', e: 'show' }, { t: 'Just tell me who won', e: 'skip' }] } })
}
/** the envelope is opened, once: the record books, and what winning brings the winner and his club */
function open(w: World, y: Race) {
  const g = race(w, y); if (!g?.win || g.out) return; g.out = 1; const x = g.L[0], p = w.P[g.win], c = w.C[x.club], T = prize(y); g.say = speech(w, y); g.x = y ? `${p.age} years old, ${line(p)}` : line(p)
  w.awards.unshift({ yr: g.yr, t: T, pid: p.id, club: x.club, x: g.x }); if (!y) w.hof.unshift({ n: nm(p), t: `${CROWN} ${seasonName(g.yr)}`, yr: g.yr, pid: p.id }); news(w, `${nm(p)} ${y ? 'is the' : 'wins the'} ${T}`, 'award', x.club, p.id)
  p.mor = clamp(p.mor + 20, 0, 100); if (w.foe && w.foe.club === x.club) vex(w, 2, `${p.l}, his player, won the ${T}`); if (x.club !== w.user) return
  if (w.foe && w.foe.club >= 0) vex(w, 2, `Your ${p.l} won the ${T}, and he said the vote was bought`); if (c.biz) c.biz.pull = clamp(c.biz.pull + (y ? 0.02 : 0.05), 0.6, 1.6)
  money(w, c, 'Prize money', bonus(c, y)); const k = y ? 0.5 : 1, me = w.me; c.fans = clamp(c.fans + 6 * k, 0, 100); c.board = clamp(c.board + 4 * k, 0, 100); me.rep = clamp(me.rep + 2 * k, 0, 100); me.xp += 200 * k; const a = y ? 'gem' : 'crown'; if (!me.ach.includes(a)) { me.ach.push(a); me.xp += 400 * k }
  // one of your own on that stage: every boy in the youth team wants to be next
  if (ours(w, p)) squad(w, w.user, 2).forEach(q => (q.mor = clamp(q.mor + 10 * k, 0, 100)))
}
/** what the sponsors pay a club whose man is the best in the world */
export const bonus = (c: Club, y: Race = 0) => Math.round(((y ? 8e5 : 2e6) * Math.sqrt(NATS[c.nat].tv) * (c.tier === 1 ? 1 : 0.5)) / 1e5) * 1e5
export const verdict = (w: World, y: Race = 0) => { const g = race(w, y)!, p = w.P[g.win]; return `${nm(p)} wins with ${g.L[0].pts} points.${g.L[0].club === w.user ? ` The sponsors pay the club ${eur(bonus(w.C[w.user], y))}.` : ` ${w.P[g.L[1].id]?.l ?? 'The runner-up'} is second.`}${g.say?.length ? ` He said: “${g.say[g.say.length - 1]}”` : ''}` }
/** you stay away: the letter is answered and nothing else happens */
export function skip(w: World, id: number): string {
  const m = w.msg.find(x => x.id === id), a = m?.act; if (!m || !a || a.done) return ''; const y: Race = a.d.y ? 1 : 0, g = race(w, y); if (a.k === 'night') open(w, y)
  a.done = a.k === 'night' ? (g?.yr === a.d.yr && g?.win ? verdict(w, y) : 'The ceremony is over.') : 'Your assistant spoke for you. You did not vote.'; if (w.room?.m === id) w.room = null; m.read = 1; return a.done
}
/** the season ends: a ceremony you did not go to has still been held */
export const seenNight = (w: World, y?: Race) => { for (const k of y === undefined ? ([1, 0] as const) : [y]) if (race(w, k)?.yr === w.yr) open(w, k); for (const m of w.msg) if (m.act?.k === 'night' && !m.act.done && (y === undefined || !m.act.d.y === !y)) skip(w, m.id) }

// ───────── the press room ─────────
const PAPERS = ['The Daily Whistle', 'Touchline Radio', 'Sunday Terrace', 'Final Third TV', 'The Evening Pitch', 'World Football Desk']
/** a reporter: always the same one for the same question, without a throw of the world's dice */
const press = (w: World, n: number) => { const r = makeRng(hash(w.seed, w.yr, w.day, n)); return { by: fullName(r, pick(r, ['eng', 'nga', 'spa', 'fra', 'waf', 'ita'])), of: PAPERS[hash(w.seed, w.yr, w.day, n, 3) % PAPERS.length] } }
const A = (t: string, r: string, h: string, ...fx: Fx[]) => ({ t, r, h, fx })
/** a public word lands differently on different men */
const tough = (p: Player, v: number) => ([0, 5, 6].includes(p.pers) ? Math.round(v / -2) : v)
const star = (w: World) => squad(w, w.user, 0).filter(p => !p.loan).sort((a, b) => b.st.g + b.ovr - a.st.g - a.ovr)[0]
const mineIn = (w: World, y: Race = 0) => race(w, y)!.L.map(x => w.P[x.id]).filter(p => p && p.club === w.user)

/** after the shortlist: your vote, your own man, your season */
function listAsks(w: World): Ask[] {
  const g = w.gala!, c = w.C[w.user], own = mineIn(w)[0], s = star(w), pos = position(w, c), n = w.me.name, L: Ask[] = [], want = c.aim <= 1 ? 'wanted the title' : `wanted around ${c.aim}${ord(c.aim)}`, at = pos === 1 ? 'top of the table' : `${pos}${ord(pos)}`
  L.push({ ...press(w, 1), who: 0, vote: 1, q: `Every head coach has a vote for the ${CROWN}. Who gets yours?`, a: g.L.map(x => { const p = w.P[x.id], m = p.club === w.user, fx: Fx[] = m ? [['man', 10, p.id], ['fans', 2]] : p.club === c.rival ? [['rel', 3, p.club], ['fans', -3]] : [['rel', 2, p.club]]; if (own && !m) fx.push(['man', -6, own.id], ['rep', 1]); return { t: nm(p), who: p.id, r: m ? 'Your own man. The room smiles, and he will hear about it before you are home.' : p.club === c.rival ? 'A player from your biggest rivals! Somebody at the back drops his pen.' : `A fair choice. ${w.C[p.club].name} will be glad to hear it.`, h: `${n} votes for ${nm(p)}`, fx } }) })
  if (own) L.push({ ...press(w, 2), who: own.id, q: `${nm(own)} is one of the five. What does he have that the other four do not?`, a: [A(`He is simply the best`, `The cameras love it. So does ${own.l}.`, `"${own.l} is simply the best"`, ['man', 9, own.id], ['fans', 3]), A('Ten men who run for him', 'The dressing room will remember that one.', `"${own.l} has ten men who run for him"`, ['mood', 4], ['man', tough(own, -4), own.id]), A('Ask me when the season is over', 'Short and calm. The chairman nods.', `${n} thinks only of the season`, ['board', 3])] })
  else if (s) L.push({ ...press(w, 2), who: s.id, q: `Nobody from ${c.name} is on the list. Does that bother you?`, a: [A(`${s.l} should be on it`, `${s.l} reads it on his phone and grins.`, `"${s.l} belongs with the best"`, ['man', 10, s.id], ['fans', 1]), A('We win as a team', 'The players share the clip.', `"We win as a team at ${c.name}"`, ['mood', 3]), A('Give us time. One day all five will be ours', 'Laughter in the room, and a roar on the terraces.', `"One day all five will be ours"`, ['fans', 4], ['board', -1])] })
  if (pos <= c.aim - 2 || pos === 1) L.push({ ...press(w, 3), who: 0, q: `The board ${want} and you are ${at}. Are you the coach of the season?`, a: [A('My staff and my players are', 'Handshakes all round at the training ground.', `${n}: "The credit is not mine"`, ['mood', 3], ['board', 1]), A('I would not say no', 'You get the laugh you wanted.', `${n}: "Coach of the season? I would not say no"`, ['fans', 3], ['rep', 1], ['board', -1]), A('We have won nothing yet', 'Serious, and exactly what the board wanted to hear.', `"We have won nothing yet"`, ['board', 3])] })
  else if (pos <= c.aim) L.push({ ...press(w, 3), who: 0, q: `You are ${at}, just where the board wanted you. Is that enough for you?`, a: [A('No. I want more than that', 'The fans have waited a long time for a coach who says so.', `${n} wants more`, ['fans', 4], ['board', -1]), A('We did what we promised', 'The board likes a promise that is kept.', `${n}: "We did what we promised"`, ['board', 3]), A('Ask the players. They earned it', 'It is read out at breakfast, and nobody minds.', `${n} gives the players the credit`, ['mood', 4])] })
  else L.push({ ...press(w, 3), who: 0, q: `You are ${at}, and the board ${want}. Is all this talk of awards a welcome break?`, a: [A('We have not been good enough', 'Honest. The board respects it, the players look at their boots.', `${n}: "Not good enough"`, ['board', 4], ['mood', -2]), A('Look at the table again when we are done', 'A bold promise. The fans will hold you to it.', `"Look at the table when we are done"`, ['fans', 4], ['board', -2]), A('My players give everything', 'They hear that you stand in front of them.', `${n} stands by the players`, ['mood', 4])] })
  return L
}
/** the five young names: your vote, and your own boys */
function youngAsks(w: World): Ask[] {
  const g = w.young!, c = w.C[w.user], own = mineIn(w, 1)[0], n = w.me.name, L: Ask[] = [], kid = squad(w, w.user).filter(p => !p.loan && p.age <= UNDER && ours(w, p)).sort((a, b) => b.pot - a.pot)[0]
  L.push({ ...press(w, 11), who: 0, vote: 1, q: 'Five young players, and every head coach has a vote. Who is the best of them?', a: g.L.map(x => { const p = w.P[x.id], m = p.club === w.user, fx: Fx[] = m ? [['man', 10, p.id], ['kids', 2]] : p.club === c.rival ? [['rel', 3, p.club], ['fans', -2]] : [['rel', 2, p.club]]; if (own && !m) fx.push(['man', -6, own.id], ['rep', 1]); return { t: nm(p), who: p.id, r: m ? 'Your own young man. He has read it three times before lunch.' : p.club === c.rival ? 'A boy from your biggest rivals! The room wakes up.' : `A good eye. ${w.C[p.club].name} say thank you.`, h: `${n} votes for young ${p.l}`, fx } }) })
  if (own) L.push({ ...press(w, 12), who: own.id, q: `${nm(own)} is only ${own.age}. Are you afraid that all this goes to his head?`, a: [A('His feet are on the ground', 'He is. They are, mostly.', `${n}: "${own.l} has his feet on the ground"`, ['man', 7, own.id], ['board', 1]), A('He still cleans his own boots here', 'The older men love that answer.', `${own.l} still cleans his own boots`, ['mood', 4], ['man', tough(own, -3), own.id]), A('Let him dream. He has earned it', 'The fans sing his name that evening.', `"Let him dream", says ${n}`, ['fans', 4], ['man', 5, own.id])] })
  else L.push({ ...press(w, 12), who: kid?.id ?? 0, q: kid ? `None of your boys is on the list. Will ${nm(kid)} be there one day?` : `None of your young men is on the list. When will that change?`, a: [A(kid ? 'Yes. Remember his name' : 'Sooner than you think', kid ? `${kid.l} hears it on the bus home.` : 'Pens move. They will remind you.', kid ? `Remember the name: ${kid.l}` : `${c.name}: young stars sooner than you think`, ...((kid ? [['man', 10, kid.id], ['kids', 3]] : [['kids', 4], ['fans', 1]]) as Fx[])), A('We do not hurry our boys', 'The youth coach nods at the back of the room.', `${n} will not hurry the boys`, ['kids', 4], ['board', 1]), A('I need men who win now', 'The first team likes it. The boys go quiet.', `${n}: "I need men who win now"`, ['mood', 3], ['kids', -4])] })
  return L
}
/** after the young player's night */
function youngNight(w: World): Ask[] {
  const g = w.young!, c = w.C[w.user], win = w.P[g.win], own = mineIn(w, 1)[0], n = w.me.name, L: Ask[] = []
  if (win.club === w.user) {
    const raised = ours(w, win); L.push({ ...press(w, 14), who: win.id, q: raised ? `The best young player in the world grew up in your own youth team. What is the secret?` : `The best young player in the world plays for you. What did you see in him?`, a: [A(raised ? 'The youth coaches. Write about them' : 'The way he trains', raised ? 'Somebody at the training ground is crying, and will never admit it.' : 'The video of his training is everywhere by morning.', raised ? `${n} thanks the youth coaches` : `${win.l}: first to come, last to go`, ['kids', 7], ['man', 2, win.id]), A('He plays when he is good enough, not when he is old enough', 'Every boy in the country wants to play for you.', `"Good enough is old enough at ${c.name}"`, ['kids', 5], ['fans', 3]), A('Ask me again when he is twenty-five', 'Calm. The chairman likes calm.', `${n} keeps calm about ${win.l}`, ['board', 3], ['man', tough(win, -3), win.id])] })
    L.push({ ...press(w, 15), who: win.id, q: 'The big clubs are on the phone. Is he for sale?', a: [A('No. Hang up', 'The loudest cheer of the night.', `"Hang up": ${win.l} is not for sale`, ['fans', 4], ['man', 4, win.id]), A('Every player has a price', 'The chairman hides a smile.', `${c.name}: even ${win.l} has a price`, ['board', 4], ['fans', -4], ['man', -7, win.id]), A('He signs a new contract first', 'He looks at you, and then at his agent.', `New contract for ${win.l}?`, ['man', 6, win.id], ['board', 1])] })
  } else L.push({ ...press(w, 14), who: own?.id ?? win.id, q: own ? `${nm(own)} went home without the star. What do you tell him?` : `${nm(win)} is ${win.age}, and the best of them all. Would you like to have him?`, a: own ? [A('Next year it is yours', 'He puts the invitation on his locker.', `"Next year it is ${own.l}’s"`, ['man', 9, own.id], ['mood', 1]), A('Good. Now be angry, and train', 'He does.', `${n} wants ${own.l} to be angry`, ['man', tough(own, 4), own.id], ['board', 2]), A(`${win.l} deserved it`, 'A generous answer.', `${n} salutes ${nm(win)}`, ['rel', 3, win.club], ['man', -5, own.id])] : [A('Who would not?', 'The fans dream along with you.', `${n} dreams of ${win.l}`, ['fans', 3], ['rel', -1, win.club]), A('We raise our own', 'Every boy in the youth team sits up.', `"We raise our own", says ${n}`, ['kids', 7]), A('I wish him luck, except against us', `${w.C[win.club].name} laugh, and say thank you.`, `${n} wishes ${win.l} luck, except against ${c.name}`, ['rel', 3, win.club])] })
  return L
}
/** after the ceremony: the winner, or the man who missed out, and what comes next */
function nightAsks(w: World): Ask[] {
  const g = w.gala!, c = w.C[w.user], win = w.P[g.win], own = mineIn(w)[0], n = w.me.name, L: Ask[] = []
  if (win.club === w.user) {
    L.push({ ...press(w, 4), who: win.id, q: `You coach the best player in the world. How do you keep him?`, a: [A('He is going nowhere', 'The loudest cheer of the night.', `"${win.l} is going nowhere"`, ['fans', 4], ['man', 5, win.id]), A('Every player has a price', 'Pens move very fast. The chairman hides a smile.', `${c.name}: every player has a price, even ${win.l}`, ['board', 4], ['fans', -5], ['man', -8, win.id]), A('By winning things with him', 'He looks up from the crown and nods.', `"We will win things with ${win.l}"`, ['man', 7, win.id], ['mood', 2])] })
    L.push({ ...press(w, 5), who: win.id, q: 'What did you say to him when his name was read out?', a: [A('Enjoy tonight. Training is at nine', 'Everybody laughs. He knows you mean it.', `"Training is at nine", even for the best in the world`, ['board', 3], ['mood', 1]), A('Nothing. I could not speak', 'There is not a dry eye at the supporters’ club.', `${n} lost for words`, ['fans', 5]), A('That his team made this', 'Ten men at home raise a glass.', `"His team made this"`, ['mood', 5], ['man', tough(win, -3), win.id])] })
  } else if (own) {
    const k = g.L.findIndex(x => x.id === own.id) + 1
    L.push({ ...press(w, 4), who: own.id, q: `${nm(own)} is ${k}${ord(k)}. Was he robbed?`, a: [A('Yes, and everybody knows it', `${own.l} will not forget that you said it.`, `${n}: "${own.l} was robbed"`, ['man', 10, own.id], ['fans', 3], ['rel', -2, win.club]), A(`No. ${win.l} deserved it`, 'A generous answer. Not everybody at home likes it.', `${n} salutes ${nm(win)}`, ['rel', 3, win.club], ['rep', 1], ['man', tough(own, -6), own.id]), A('Next year it is his', 'He puts the photo of the crown on his locker.', `"Next year it is ${own.l}’s turn"`, ['man', 6, own.id], ['mood', 1])] })
    L.push(dream(w))
  } else {
    const v = g.vote ? w.P[g.vote] : null
    L.push({ ...press(w, 4), who: win.id, q: v ? (v.id === win.id ? `You voted for ${win.l}, and he won. What did you see in him?` : `You voted for ${v.l}. Did ${win.l} deserve it?`) : `${nm(win)} is the best player in the world. Did the right man win?`, a: [A('He decides matches on his own', `${w.C[win.club].name} thank you for the kind words.`, `${n} salutes ${nm(win)}`, ['rel', 3, win.club]), A('I would love to coach him one day', 'The fans dream along with you.', `${n} dreams of coaching ${win.l}`, ['fans', 4], ['rel', -1, win.club]), A(v && v.id !== win.id ? 'I stand by my vote' : 'My own players matter more to me', v && v.id !== win.id ? 'You know what you saw, and you say so.' : 'Your players hear it on the way home.', v && v.id !== win.id ? `${n} stands by ${v.l}` : `${n}: "My players matter more"`, ...(v && v.id !== win.id ? ([['rep', 1], ['rel', 1, v.club]] as Fx[]) : ([['mood', 3]] as Fx[])))] })
    L.push(dream(w))
  }
  return L
}
const dream = (w: World): Ask => { const c = w.C[w.user]; return { ...press(w, 5), who: 0, q: `Can ${c.name} have a ${CROWN} winner of its own one day?`, a: [A('He may be in our academy already', 'Every boy in the youth team thinks you mean him.', `Is the next ${CROWN} in the ${c.name} academy?`, ['kids', 8], ['fans', 1]), A(c.tier === 1 ? 'First we need trophies' : `First we go up`, 'Feet on the ground. The board likes that.', c.tier === 1 ? `"First we need trophies"` : `"First we go up"`, ['board', 3]), A('Write it down: within five years', 'They do write it down.', `${c.name}: a ${CROWN} within five years`, ['fans', 5], ['board', -2])] } }

/** the matches the whole town talks about: a final, a semi-final, your rivals, or a giant: the biggest club in your league, or a much bigger one in a cup */
export function bigMatch(w: World, f: Fixture): '' | 'final' | 'semi' | 'foe' | 'derby' | 'giant' {
  const c = w.comps[f.c], me = w.C[w.user], o = w.C[f.h === w.user ? f.a : f.h]; if (!c || c.k === 'friendly' || !o) return ''
  const r = f.ko ? c.rounds[f.r] : ''; return r === 'Final' ? 'final' : r === 'Semi-final' ? 'semi' : w.foe && w.foe.club === o.id && w.foe.heat >= 25 ? 'foe' : me.rival === o.id || o.rival === w.user ? 'derby' : o.rep > me.rep + 14 && (f.ko || (c.k === 'league' && c.teams.every(t => w.C[t].rep <= o.rep))) ? 'giant' : ''
}
export const BIG = { '': '', final: 'It is a final', semi: 'One win from a final', foe: 'Him again', derby: 'The derby', giant: 'Against a giant' }
function matchAsk(w: World, f: Fixture): Ask {
  const o = w.C[f.h === w.user ? f.a : f.h], c = w.C[w.user], k = bigMatch(w, f), n = w.me.name, s = star(w), pr = press(w, 6), cup = w.comps[f.c].name
  if (k === 'final' || k === 'semi') return { ...pr, who: 0, q: k === 'final' ? `It is the final of the ${cup}. How do you sleep before a match like this?` : `One win from the final of the ${cup}. What do you tell the players?`, a: [A(k === 'final' ? 'Like a baby. We are ready' : 'Play as you have all season', 'Calm words, and calm legs.', `${n}: "We are ready"`, ['mood', 3]), A('This is what the fans have waited for', 'They will be singing two hours before kick-off.', `"This one is for the fans"`, ['fans', 4], ['mood', 1]), A(`${o.name} are the favourites`, 'All the pressure moves next door.', `${n} hands ${o.name} the pressure`, ['them', -3], ['fans', -2])] }
  if (k === 'foe') { const F = w.foe!, s = F.said[0], [a, , l] = F.h, q = s ? `${F.name} still talks about your words "${s.t}". Do you take them back?` : a > l ? `You have beaten ${F.name} ${a === 1 ? 'once' : `${a} times`}. He says it was luck. Was it?` : l > a ? `${F.name} has the better of you so far. Is he in your head?` : `You and ${F.name} do not like each other. Is this match personal?`
    return { ...pr, who: 0, q, a: [A('He should worry about his own team', 'Every camera in the room turns round at once.', `${n} fires back at ${F.name}`, ['fans', 4], ['mood', 2], ['rel', -3, o.id]), A('He is a good coach. Let the players decide', 'You can hear the disappointment in the room.', `${n} praises ${F.name}`, ['rel', 3, o.id], ['board', 2]), A('I do not think about him', 'The best answer, or the one that hurts most?', `${n}: "I do not think about him"`, ['mood', 3], ['them', 1], ['rel', -1, o.id])] } }
  if (k === 'derby') return { ...pr, who: 0, q: `${o.name} today. ${o.mgr.name} says it is only another match. Do you agree?`, a: [A('It is the biggest match of our year', 'The fans have waited all week to hear that.', `"The biggest match of our year"`, ['fans', 4], ['mood', 2], ['them', 2]), A('Three points, like every week', 'No headlines, no nerves.', `${n} keeps the derby calm`, ['mood', 2], ['board', 1]), A('He says that because he is nervous', 'The whole city is talking about it.', `${n}: "${o.mgr.name} is nervous"`, ['fans', 5], ['them', -2], ['rel', -3, o.id])] }
  return { ...pr, who: s?.id ?? 0, q: `${o.name} are a much bigger club than ${c.name}. What can you hope for today?`, a: [A('A win. Why else would we play?', 'Your players look at each other and grin.', `${n} wants to beat ${o.name}`, ['mood', 4], ['fans', 2], ['board', -1]), A('A good performance', 'Sensible. Nobody will quote it for long.', `${c.name} hope for a good performance`, ['board', 2]), ...(s ? [A(`Watch ${s.l} today`, `${s.l} stands a little taller.`, `"Watch ${s.l} today"`, ['man', 9, s.id] as Fx, ['fans', 1] as Fx)] : [])] }
}
/** the man everybody asks about: his contract ends this summer, and nobody has said what happens next. Each man once, from the winter on. */
function dealAsk(w: World): Ask[] {
  const d = dealsOf(w), p = w.day < 120 ? undefined : ending(w).filter(r => !d.asked?.includes(r.p.id) && (r.st === 'open' || r.st === 'no') && r.k !== 'youth' && r.p.ovr >= w.C[w.user].str + 1).sort((a, b) => b.p.ovr - a.p.ovr)[0]?.p; if (!p) return []; d.asked = [...(d.asked ?? []), p.id]
  return [{ ...press(w, 8), who: p.id, deal: 1, q: `The contract of ${nm(p)} ends this summer. Will he stay?`, a: [A('He stays. We only have to write it down', 'He hears it on the radio and smiles. Now the club has to keep that word.', `"${p.l} stays," says ${w.me.name}`, ['man', 10, p.id], ['fans', 3]), A('We are talking, and we take our time', 'Nobody can make a headline out of that.', `${w.C[w.user].name} are talking to ${p.l}`, ['board', 1]), A('Nobody is bigger than the club', 'The board likes it. He does not.', `"Nobody is bigger than the club"`, ['board', 3], ['man', -8, p.id])] }]
}
/** walk into the room. The questions are written now and kept, so a closed game opens at the same one. */
export function enter(w: World, m: number, f?: Fixture): Room | null {
  if (w.room && w.room.m === m && !f) return w.room
  if (f) return (w.room = { m: -1 - f.id, t: BIG[bigMatch(w, f)] || 'Before the match', i: 0, L: [matchAsk(w, f), ...dealAsk(w)], got: [] })
  const M = w.msg.find(x => x.id === m), y: Race = M?.act?.d.y ? 1 : 0, g = race(w, y); if (g?.yr !== w.yr) return null; if (!y && w.room?.m === 0) return w.room; const night = g.win > 0; if (night ? g.said : M?.act?.done) return null
  return (w.room = { m: night && !y ? 0 : m, t: y ? (night ? 'The young player’s night' : 'The young player’s vote') : night ? `${CROWN} night` : `${CROWN} press conference`, i: 0, L: y ? (night ? youngNight(w) : youngAsks(w)) : night ? nightAsks(w) : listAsks(w), got: [], ...(y ? { y } : {}), ...(night ? { n: 1 as const } : {}) })
}
/** what one answer does. Shown to you in the same words the page uses. */
function apply(w: World, [k, v, id]: Fx) {
  const c = w.C[w.user], S = (sq: 0 | 2, t = w.user) => squad(w, t, sq).forEach(p => (p.mor = clamp(p.mor + v, 0, 100)))
  if (k === 'fans') c.fans = clamp(c.fans + v, 0, 100); else if (k === 'board') c.board = clamp(c.board + v, 0, 100); else if (k === 'rep') w.me.rep = clamp(w.me.rep + v * 0.4, 0, 100); else if (k === 'mood') S(0); else if (k === 'kids') S(2)
  else if (k === 'man') { const p = w.P[id!]; if (p) p.mor = clamp(p.mor + v, 0, 100) } else if (k === 'rel') w.rel[id!] = clamp((w.rel[id!] ?? 0) + v, -10, 10); else if (k === 'them') { const f = w.fx.find(x => x.id === -1 - (w.room?.m ?? 0)); if (f) S(0, f.h === w.user ? f.a : f.h) }
}
export const fxText = (w: World, [k, v, id]: Fx): { t: string; v: number; ok: boolean } => ({ t: ({ fans: 'Fans', board: 'Board trust', rep: 'Reputation', mood: 'Squad mood', kids: 'Youth team mood', man: `${w.P[id ?? 0]?.l ?? 'Player'}’s mood`, rel: w.C[id ?? 0]?.name ?? 'Other club', them: 'Opponents’ mood' } as Record<string, string>)[k], v, ok: k === 'them' ? v < 0 : v > 0 })
/** answer the question on the table. The last answer closes the room and makes the papers. */
export function say(w: World, i: number): boolean {
  const r = w.room, a = r?.L[r.i]?.a[i]; if (!r || !a || r.got.length > r.i) return false
  r.got.push(i); if (r.L[r.i].deal && !i) { const d = dealsOf(w); d.word = [...(d.word ?? []), r.L[r.i].who] } a.fx.forEach(x => { apply(w, x); if (x[0] === 'rel') hear(w, x[2] ?? -1, x[1], a.t) }); const g = race(w, r.y ?? 0)
  if (r.L[r.i].vote && g?.yr === w.yr) { g.vote = a.who ?? 0; if (w.P[g.vote]?.club === w.user) g.push += 12 } else if (r.m > 0 && !r.n && g?.yr === w.yr && a.fx.some(x => x[0] === 'man' && x[1] > 5 && g.L.some(y => y.id === x[2]))) g.push += 18
  return true
}
/** go on to the next question, or out of the door */
export function onward(w: World): boolean {
  const r = w.room; if (!r || r.got.length <= r.i) return false; if (++r.i < r.L.length) return true
  const g = race(w, r.y ?? 0), said = r.L.map((q, k) => q.a[r.got[k]]), h = said[said.length > 1 ? hash(w.seed, w.day) % said.length : 0]; news(w, h.h, 'press', w.user, h.who ?? r.L[said.indexOf(h)].who)
  if ((r.m === 0 || r.n) && g) g.said = 1; if (r.m > 0 && !r.n) { const m = w.msg.find(x => x.id === r.m); if (m?.act && !m.act.done) { m.act.done = g?.vote ? `You voted for ${nm(w.P[g.vote])}.` : 'You met the press.'; m.read = 1 } } else if (r.m < 0) w.spoke = -1 - r.m
  w.room = null; return false
}
