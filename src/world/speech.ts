import { hash } from '../core/rng'
import { ord, position } from './life'
import { nm } from './market'
import { prize, type Race, race } from './press'
import { type Player, type World } from './types'

// What the best player in the world says with the crown in his hands. It is about his own season and his own life: goals or clean sheets, trophies, how close the vote was, who brought him up.
// None of it throws the world's dice, and the wording moves on by one every year, so nobody hears last year's speech again.
const n$ = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`

/** how he opens, by the man he is: professional, ambitious, loyal, hot-headed, easy-going, a leader, determined, a joker */
const HELLO: string[][] = [
  ['Good evening. I wrote this down, because I like to be prepared.', 'Good evening. First of all, thank you to everybody who voted.', 'Good evening. I will keep it short. I have training tomorrow.', 'Good evening. I am proud, and I am grateful.'],
  ['I have pictured this night since I was a boy.', 'When I was ten I told my teacher that I would stand here. Sir, are you watching?', 'I always said that I wanted to be the best. Tonight I can say it with this in my hands.', 'People told me that I aim too high. Look how high it is up here.'],
  ['Before anything else: this belongs to everybody at my club.', 'I do not know many words for a night like this. The first one is thank you.', 'I see faces from my club in this room. Tonight we all won.', 'If I could, I would cut this crown into pieces and give everybody at my club one.'],
  ['Some of you wrote that I would never stand here. Well. Good evening!', 'I promised my mother not to shout tonight. Mum, I am sorry. YES!', 'I had a whole speech. I threw it away five minutes ago.', 'I have argued with half of this room. Thank you for voting for me all the same.'],
  ['Wow. It is heavier than it looks.', 'I nearly stayed at home tonight. I am glad that I did not.', 'Is this really mine? All right. Good evening, everybody.', 'My knees are shaking, and that never happens to me on the pitch.'],
  ['One man holds the crown, but it took a whole team to lift it.', 'I ask my team-mates to stand up in their living rooms. This is for you.', 'You wrote one name on your cards tonight. I see twenty-five.', 'Captains say it every week, and tonight I mean it more than ever: this is ours.'],
  ['Nobody gave me anything. That is why this feels so good.', 'I was told no more times than I can count. Thank you for tonight’s yes.', 'I remember the pitches with more stones than grass. They brought me here.', 'I was never the biggest or the fastest. I only refused to go home early.'],
  ['Can I wear it? No? I am going to wear it later.', 'I practised losing in front of the mirror all week. What a waste.', 'My team-mates have a bet on whether I drop this. Nobody move.', 'I would like to thank the chef. The food tonight was even better than my season.'],
]
const AGAIN = ['It is good to see this stage again. I hope that you kept my seat warm.', 'They say that the second one is harder. They are right.', 'I thought that nothing could beat the first time. I was wrong.', 'I promised to bring it back in one piece. Now I may keep it a little longer.']
const MANY = (n: number) => [`Number ${n}. I still did not sleep last night.`, `${n} crowns. My shelf at home needs a carpenter.`, `They ask me whether it gets boring. Ask me again after number ${n + 1}.`, `${n} times on this stage, and my hands still shake.`]

/** his season, in the numbers that matter for his place on the pitch */
function season(w: World, p: Player): string[] {
  const g = p.st.g, a = p.st.as, cs = p.st.cs, back = ['CB', 'LB', 'RB', 'DM'].includes(p.pos), one = g + a
  if (p.pos === 'GK') return cs >= 5 ? [`${n$(cs, 'clean sheet')} this season, and I shouted at my defenders before every one of them.`, `Goalkeepers do not often win this. ${n$(cs, 'match', 'matches')} without a goal against us, and here I am.`, `They remember the goals. Tonight somebody remembered the saves, and the ${n$(cs, 'clean sheet')}.`, `Every child who is put in goal because nobody else wants to: look at this.`] : ['A goalkeeper with the crown! Tell every child who is always put in goal.', 'I had plenty to do this season. That is one way to get noticed.', 'They remember the goals. Tonight somebody remembered the saves.']
  if (back && one < 14) return [cs >= 5 ? `${n$(cs, 'clean sheet')} this season. Defenders do not dream of goals, they dream of that.` : 'I make tackles for a living. I did not think that anybody was counting.', 'This one is for everybody who does the work that is not in the highlights.', `${g ? `I scored ${n$(g, 'goal')} and` : 'I did not score a single goal, but I'} stopped a lot more. I am glad that somebody noticed.`, 'My job is to spoil the evening for better-known men. Sorry about that.']
  if (a > g && a >= 8) return [`${n$(a, 'assist')} this season. Thank you to everybody who put those balls away.`, 'I love a good pass more than a good goal, and I am glad that some of you do too.', `${g} goals and ${a} assists. I still think about the passes that nobody reached.`, `They call me unselfish. The truth is that ${n$(a, 'assist')} feel better than you think.`]
  if (g >= 30) return [`${g} goals. I remember every one of them, and the misses even better.`, `If you had told me in the summer that I would score ${g}, I would have laughed.`, `${g} goals this season. Somebody passed me the ball ${g} times. Remember that.`, `The first goal was the hardest. The other ${g - 1} were a little easier.`]
  if (g >= 12) return [`${n$(g, 'goal')} and ${n$(a, 'assist')}. Not bad for a boy who broke his neighbour’s windows.`, `I scored ${g} this season. My father says it should have been ${g + 3}.`, `${g} goals, and I can tell you who passed me the ball each time.`, `We had some long winter evenings this season. ${g} goals kept me warm.`]
  return ['I had a season in which nearly everything went right. I know how rare that is.', 'I am not the man with the most goals tonight, and that makes me proud of your votes.', 'Every week I tried to play a little better than the week before. That is all there is to it.', 'I enjoyed every single match this season, even the ones in the rain.']
}
/** what his club won, and where it stands on the night */
function team(w: World, p: Player): string[] {
  const c = w.C[p.club]; if (!c) return []; const won = c.hon.filter(h => h.yr === w.yr).map(h => h.c), pos = position(w, c)
  if (won.length > 1) return [`We won the ${won[0]} and the ${won[1]} this season. Next to that, this is the cherry on the cake.`, `${won.length} trophies with ${c.name} in one season. I would like to do that again, please.`, `The ${won[0]}, the ${won[1]}, and now this. Somebody wake me up in the summer.`]
  if (won.length) return [`The night we won the ${won[0]} was the best of my life. This comes right behind it.`, `I would not swap the ${won[0]} for ten of these. But I am happy to have both.`, `We lifted the ${won[0]} together. That is what I will tell my children about.`]
  if (pos === 1) return [`${c.name} are top of the table. Let us finish the job.`, `First place in the table, and a crown. I like this month.`, `We are first, and that is where we want to stay.`]
  if (pos > 0 && pos <= 4) return [`${c.name} are ${pos}${ord(pos)}. I want more than that, and so does everybody in our dressing room.`, `We did not win everything this season. I am still angry about it, and that is good.`, `I would give this crown away for one more trophy with ${c.name}.`]
  return [`It has not been an easy season for ${c.name}. Our fans sang all the same, and I heard you.`, `You do not have to play for the biggest club to stand here. Remember that at ${c.name}.`, `Thank you to the fans of ${c.name}, who sing loudest when we are losing.`]
}
/** the people behind him: his coach, the club that brought him up, the one he has just joined */
function thanks(w: World, p: Player): string[] {
  const c = w.C[p.club], h = w.C[p.home], me = p.club === w.user, b = c ? (me ? w.me.name : c.mgr.name) : '', L: string[] = []
  if (p.age <= 21) L.push(me ? `Coach ${b} put me in the team when others said wait. Thank you for not waiting.` : `My coach, ${b}, let me play when others said that I was too young.`)
  if (p.ac || (h && h.id === p.club)) L.push(`I was a ball boy at ${c.name}. The lads in the youth team: one of you is next.`, `${c.name} taught me to tie my boots. Everything I know, I learned there.`)
  else if (h) L.push(`Everything started at ${h.name}. Thank you for letting a small boy stay after dark.`)
  if (p.joined === w.yr && !p.ac && c) L.push(`A year ago I did not play for ${c.name} yet. Thank you for making it feel like home.`)
  if (b) L.push(...(me ? [`Coach ${b}, you shouted at me on the first day and you were right. Thank you.`, `My coach, ${b}, believed in me on the bad days. Anybody can do it on the good ones.`, `${b} told me in the summer that this could happen. I thought that it was a joke.`] : [`I want to thank my coach, ${b}, who never once told me what I wanted to hear.`, `${b}, our coach, moved me around until I found my place. Thank you for your patience.`]))
  return L
}
/** a word for the others on the chairs */
function rivals(w: World, p: Player, y: Race): string[] {
  const g = race(w, y)!, two = w.P[g.L[1]?.id], gap = g.L[0].pts - (g.L[1]?.pts ?? 0); if (!two) return []
  if (two.club === p.club) return [`${two.l}, we sit next to each other every morning. Next year you may have this seat.`, `Half of this is yours, ${two.l}. You can have it at weekends.`, `${two.l} came second, and I know who passes to whom at our club. Thank you, my friend.`]
  if (gap <= 40) return [`${two.l}, it was as close as it can be. You would have been a fine winner too.`, `${n$(gap, 'point')}! ${two.l}, I will buy you dinner.`, `${two.l}, I was sure that they would read out your name.`]
  return [`${nm(two)}, playing against you makes me better. Please stop for a while.`, `To the other four on these chairs: you pushed me all season. Thank you.`, `${two.l}, see you on the pitch. I expect you to be angry.`]
}
/** what comes next */
function bye(w: World, p: Player, times: number): string[] {
  if (p.age >= 33) return ['They told me at thirty that I was finished. Good night!', `I am ${p.age}. Children, eat your vegetables. Good night.`, 'I do not know how many nights like this I have left, so I will stay until they turn off the lights.', 'My legs say stop. This says one more year.']
  if (p.age <= 21) return [`I am ${p.age}. I will see you here again.`, 'Mum, you can stop crying now. Good night, everybody!', 'I still have to be home by midnight. Thank you, and good night!', 'This is where it starts. Thank you!']
  if (times >= 2) return ['Same time next year? Good night!', 'I will be back at work in the morning. That is the whole secret.', 'Thank you. I am not finished yet.', 'Good night, and please look after the lads who come after us.']
  return ['Tomorrow at nine I am back on the training ground. Good night!', 'This is for every child who kicks a ball against a wall tonight. Keep going.', 'Now I would like to go and dance. Thank you, and good night!', `I want this feeling again. See you next year.`]
}

/** how a young winner opens, again by the man he is */
const FIRST: string[][] = [
  ['Good evening. I have never made a speech, so I asked my old teacher to read this first.', 'Thank you. I will frame this, and then I will train.', 'Good evening. I know how far it is from here to the top. I have counted the steps.'],
  ['This is a beautiful star. There is also a crown, next week. I have seen it.', 'I told everybody at school. Nobody believed me. Good evening, everybody at school!', 'Young player of the year. One day I want to win it without the first word.'],
  ['I still live ten minutes from the training ground, and I like it there.', 'The kit man gave me my first boots. This is for him.', 'I see my old team-mates at the back. Lads, we did this together.'],
  ['They said that I was too small, too wild and too loud. I am still loud!', 'I was sent home from training twice when I was fifteen. Thank you for letting me back in.', 'I am not going to cry. I am NOT going to cry.'],
  ['Is there food after this? Good. Hello, everybody.', 'I thought that they had sent the letter to the wrong house.', 'Nice star. My little sister wants it for her room.'],
  ['There are ten boys who played beside me in the under-twelves. I carry this for all of them.', 'I am the youngest in our dressing room, and they listen to me all the same. Thank you for that.', 'One star, and a whole team behind it. You cannot see them from here, but I can.'],
  ['Two years ago I was on nobody’s list. Hello.', 'I ran to training when there was no bus. I would do it again.', 'Somebody wrote that I would not make it. I kept the newspaper.'],
  ['My mother ironed this shirt three times. Please look at the shirt.', 'They told me to thank everybody, so: everybody, thank you.', 'I practised this walk in our corridor. I fell over twice.'],
]
const LATER = (p: Player) => [`I am ${p.age}. I will see you here again.`, 'Mum, you can stop crying now. Good night, everybody!', 'I still have to be home by midnight. Thank you, and good night!', 'This is where it starts. Thank you!', 'To every boy and girl on a bench tonight: keep your boots on. Good night!', 'Next time I come for the crown. Good night!']
/** the speech of the man who has just won, five short lines. The same evening always gives the same words. */
export function speech(w: World, y: Race = 0): string[] {
  const g = race(w, y); if (!g?.win) return []; const p = w.P[g.win]; if (!p) return []
  const times = 1 + w.awards.filter(a => a.t === prize(y) && a.pid === p.id && a.yr < g.yr).length, say = (k: number, L: string[]) => L.length ? L[(hash(w.seed, k + y * 50) % 97 + g.yr) % L.length] : ''
  const L = [say(1, times > 2 ? MANY(times) : times === 2 ? AGAIN : (y ? FIRST : HELLO)[p.pers] ?? HELLO[0]), say(2, season(w, p)), say(3, hash(w.seed, g.yr, 9 + y) % 3 ? team(w, p) : rivals(w, p, y)), say(4, thanks(w, p)), say(5, y ? LATER(p) : bye(w, p, times))].filter(Boolean)
  return y ? L.map((x, i) => (i && i < 4 ? x.replace(/\bcrowns\b/g, 'stars').replace(/\bcrown\b/g, 'star') : x)) : L // the young ones win a silver star
}
