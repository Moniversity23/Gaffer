import LINES from '../data/commentary.json'
import type { Match } from '../engine/match'
import type { MEvent } from '../engine/types'
import { recorded } from '../world/gen'
import { sound } from './audio'

const L = LINES as unknown as Record<string, [string, string][]>
export interface Voice { grp: string; li: number; name: string }
export interface Booth { who: (p: number) => Voice | null; club: [string, string]; clubName: [string, string]; home: 0 | 1 }

/** Speaks only about things that are in the event log. Picks lines it has not used lately, and knows the score and the clock. */
export class Commentator {
  private used: string[] = []; private quiet = 0; private lastName = -1; private t = 0; private said = new Set<string>()
  constructor(private m: Match, private b: Booth) {}
  private pick(cat: string, v?: 'C' | 'L'): string | null { const a = L[cat]; if (!a) return null; const o = a.map((x, i) => [i, x[0]] as const).filter(([, k]) => !v || (v === 'C') === (k === 'C')); const f = o.filter(([i]) => !this.used.includes(cat + '_' + i)), l = f.length ? f : o; if (!l.length) return null; const k = cat + '_' + l[Math.floor(Math.random() * l.length)][0]; this.used.push(k); if (this.used.length > 90) this.used.shift(); return 'lines:' + k }
  private nm(p: number): string[] { const v = this.b.who(p); return v && recorded(v.grp, v.li) ? [`names:${v.grp}_${v.li}`] : [] }
  /** a man's name and what he does, or nothing when his name was never recorded */
  private does(p: number, cat: string): (string | null | string[])[] { const n = this.nm(p); return n.length ? [n, this.pick(cat)] : [] }
  private say(p: number, ttl: number, ...k: (string | null | string[])[]) { const f = k.flat().filter(Boolean) as string[]; if (f.length) { sound.say(f, p, ttl); this.quiet = 0 } }
  private score(): string | null { const [a, b] = this.m.s.tm.map(t => t.score), h = Math.max(a, b), l = Math.min(a, b), i = ['0-0', '1-0', '2-0', '3-0', '4-0', '5-0', '1-1', '2-1', '3-1', '4-1', '5-1', '2-2', '3-2', '4-2', '5-2', '3-3', '4-3', '5-3', '4-4', '5-4'].indexOf(`${h}-${l}`); return i < 0 ? null : 'lines:score_' + i }
  on(e: MEvent) {
    const s = this.m.s, min = this.m.time() / 60, T = s.tm, C = (c: string, p = 0.5) => { if (Math.random() < p) this.say(2, 4, this.pick(c, 'C')) }
    switch (e.k) {
      case 'goal': case 'goal?': {
        const head = false, late = min > 86, a = T[0].score, b = T[1].score, og = e.v === 1, d = Math.hypot(52.5 - Math.abs(e.x), e.z); void head; void d
        const lines: (string | null | string[])[] = og ? [this.pick('goal')] : Math.random() < 0.55 && this.nm(e.p).length ? this.does(e.p, 'goal_n') : [this.pick('goal')]
        this.say(9, 2, ...lines); if (e.k === 'goal?') return
        if (late && Math.abs(a - b) <= 1) this.say(8, 5, this.pick('goal_late')); else if (a === b) this.say(8, 5, this.pick('goal_equal')); else if (e.team === 1 - this.b.home && Math.random() < 0.5) this.say(7, 5, this.pick('goal_away'))
        this.say(6, 9, this.pick('goal_colour', 'C')); this.say(6, 12, 'lines:score_intro_1', this.score(), Math.random() < 0.6 && a !== b && this.b.club[a > b ? 0 : 1] ? ['lines:to_club_0', this.b.club[a > b ? 0 : 1]] : null); break
      }
      case 'shot': if (e.v > 0.25) this.say(6, 0.7, this.nm(e.p), this.pick('chance_n')); else this.say(5, 0.7, this.nm(e.p), this.pick('shot_n')); break
      case 'save': this.say(7, 1.4, e.v > 0.08 ? this.pickN('save', e.v > 0.14 ? [0, 1, 2, 3] : [2, 4, 5]) : this.pickN('save', [4, 5])); if (e.v > 0.15) C('save', 0.55); break
      case 'miss': if (e.v > 0.06) { this.say(6, 1.4, this.pickN('miss', e.v > 0.14 ? [0, 2, 3] : [3, 4])); if (e.v > 0.14) C('miss', 0.7) } break
      case 'post': this.say(8, 1.2, this.pick('post')); break
      case 'block': this.say(4, 1, this.pick('block', 'L')); C('block', 0.25); break
      case 'penalty': this.say(9, 2.5, this.pick('penalty', 'L')); C('penalty', 0.9); break
      case 'red': this.say(9, 3, this.pick('red', 'L')); C('red', 1); break
      case 'yellow': this.say(4, 3, this.pick('yellow', 'L')); C('yellow', 0.3); break
      case 'foul': if (Math.random() < 0.6) this.say(3, 1.2, this.pick('foul', 'L')); break
      case 'offside': this.say(4, 2, this.pick('offside', 'L')); C('offside', 0.35); break
      case 'corner': this.say(3, 2, this.pick('corner')); break
      case 'var': this.say(8, 4, 'lines:var_0'); this.say(6, 9, 'lines:var_3'); break
      case 'varno': this.say(9, 3, 'lines:var_1'); break; case 'varyes': this.say(9, 3, 'lines:var_2'); break
      case 'cross': this.say(3, 0.7, this.pick('cross')); break
      case 'through': if (Math.random() < 0.5) this.say(3, 0.7, this.pick('through')); break
      case 'tackle': if (Math.random() < 0.4) this.say(2, 0.7, ...(Math.random() < 0.5 ? this.does(e.p, 'tackle_n') : [this.pick('tackle', 'L')])); break
      case 'intercept': if (Math.abs(e.x) < 30 && Math.random() < 0.12) this.say(1, 0.6, this.pick('intercept')); break
      case 'dribble': if (Math.random() < 0.6) this.say(2, 0.6, this.nm(e.p), this.nm(e.p).length ? 'lines:pass_n_7' : null); break
      case 'sub': this.say(3, 6, this.pick('sub', 'L')); C('sub', 0.4); break
      case 'injury': this.say(5, 4, this.pick('injury', 'L')); C('injury', 0.5); break
      case 'added': this.say(4, 6, this.pick('added')); break
      case 'half': if (e.v === 2) this.say(6, 5, this.pick('half2', 'L')); else if (e.v === 5) this.say(6, 5, this.pickN('late', [3])); break
      case 'sogoal': this.say(9, 1.2, ...(Math.random() < 0.55 && this.nm(e.p).length ? this.does(e.p, 'goal_n') : [this.pickN('goal', [0, 1, 2, 4, 6])])); break
      case 'somiss': if (e.v === 0) this.say(8, 1.2, this.pickN('miss', [2, 5])); break // a save or the post has already been called
      case 'ht': this.say(7, 6, this.pick('halftime', 'L')); this.say(5, 9, this.pick('halftime', 'C')); break
      case 'ft': { const w = s.so ? this.m.soWon() : -1, d = w >= 0 ? 1 - w * 2 : T[0].score - T[1].score, k = d > 0 ? 'fulltime_home' : d < 0 ? 'fulltime_away' : 'fulltime_draw'; this.say(8, 6, this.pick(k, 'L')); this.say(5, 10, this.pick(k, 'C')); break }
      case 'tactic': if (Math.random() < 0.5) this.say(2, 5, e.v > 0 ? this.pick('tac_attack', 'C') : e.v < 0 ? this.pick('tac_deep', 'C') : null); break
      case 'pass': case 'long': // names called as the ball moves, the way a commentator fills open play
        if (!sound.speaking && e.p2 >= 0 && e.p2 !== this.lastName && this.quiet > 0.9 && Math.random() < 0.55) { this.lastName = e.p2; if (Math.random() < 0.78) this.say(0, 0.6, this.nm(e.p2)); else this.say(0, 0.6, ...this.does(e.p2, 'pass_n')) } break
    }
  }
  private pickN(c: string, i: number[]) { const f = i.filter(x => !this.used.includes(c + '_' + x)), l = f.length ? f : i, k = c + '_' + l[Math.floor(Math.random() * l.length)]; this.used.push(k); return 'lines:' + k }
  /** once a second while play is on: analysis, but only what the numbers support */
  idle(dt: number) {
    this.quiet += dt; this.t += dt; if (this.quiet < 5 || sound.speaking) return; const s = this.m.s, min = this.m.time() / 60, [A, B] = s.tm, tot = A.poss + B.poss, once = (k: string, f: () => void) => { if (this.said.has(k)) return false; this.said.add(k); f(); return true }
    const key = Math.floor(min / 12)
    if (min > 80 && min < 84 && once('late', () => this.say(3, 3, 'lines:late_0'))) return; if (min > 88 && Math.abs(A.score - B.score) <= 1 && once('late2', () => this.say(3, 3, this.pick('late')))) return
    if (tot > 700 && Math.max(A.poss, B.poss) / tot > 0.62 && once('dom' + key, () => this.say(2, 3, this.pick('stats_dom', 'C')))) return
    if (min > 20 && Math.abs(A.st.xg - B.st.xg) < 0.3 && A.score === B.score && once('even' + key, () => this.say(2, 3, this.pick('stats_even', 'C')))) return
    if (s.tm.some(t => t.tac.press === 2) && min > 10 && once('press' + key, () => this.say(2, 3, this.pick('tac_press', 'C')))) return
    if (min > 66 && s.p.filter(p => p.on && p.slot).reduce((a, p) => a + p.en, 0) / 20 < 0.62 && once('tired', () => this.say(2, 3, this.pick('tired', 'C')))) return
    if (this.quiet > 9) { this.quiet = 4; const o = s.owner; if (o >= 0) { const x = Math.abs(s.ball.x * s.tm[s.p[o].team].dir) > 18; this.say(1, 1, x ? this.pick('attack') : Math.random() < 0.5 && this.b.club[s.p[o].team] ? ['lines:to_club_2', this.b.club[s.p[o].team]] : this.nm(o)) } }
  }
  open() { this.say(6, 8, 'lines:kickoff_' + Math.floor(Math.random() * 2)); this.say(5, 9, this.pick('kickoff', 'C')) }
}

// ── the written feed ──
const side = (z: number, d: number) => (Math.abs(z) < 11 ? 'through the middle' : z * d > 0 ? 'down the right' : 'down the left')
const flank = (z: number, d: number) => (z * d > 0 ? 'on the right' : 'on the left')
/** `fill` marks the small talk between two moments: it only gets a line when the last one has been up for a while */
export function describe(e: MEvent, n: (p: number) => string, club: (t: number) => string, dir: number): { t: string; big: 0 | 1 | 2; fill?: boolean } | null {
  const a = e.p >= 0 ? n(e.p) : '', b = e.p2 >= 0 ? n(e.p2) : '', V = (x: string[]) => x[Math.abs(Math.floor(e.t * 7 + e.x * 13)) % x.length], X = e.x * dir, wide = Math.abs(e.z) > 18, fl = flank(e.z, dir)
  switch (e.k) {
    case 'pass':
      if (!b) return null
      if (X <= 8) return { t: V(X < -22 ? [`${a} plays it out to ${b}`, `${club(e.team)} build from the back`, `${a} keeps it simple. ${b} has it`, `${b} has time on the ball`, `${a} and ${b} take their time`] : [`${a} moves it on to ${b}`, `${club(e.team)} keep the ball`, `${b} looks up ${wide ? fl : 'in midfield'}`, `${a} knocks it to ${b}`, `${b} turns with it${wide ? ' ' + fl : ''}`, `${a} picks out ${b}`]), big: 0, fill: true }
      return { t: V(X > 34 ? [`${a} finds ${b} near the box`, `${a} lays it off to ${b}`, `${b} gets it on the edge of the area`, `${a} squares it to ${b}`, `${club(e.team)} knock on the door`] : [`${a} finds ${b} ${side(e.z, dir)}`, `${a} plays it into ${b}`, `${a} to ${b}`, `${b} takes it from ${a} ${side(e.z, dir)}`, `${a} feeds ${b}${wide ? ' ' + fl : ''}`, `${club(e.team)} come forward through ${b}`, `${b} wants it and gets it from ${a}`]), big: 0 }
    case 'through': return { t: V([`${a} slips a pass in behind for ${b}`, `${a} threads it through to ${b}`, `Clever from ${a}. ${b} is on the move`, `${b} runs on to a ball from ${a}`, `${a} plays ${b} in ${side(e.z, dir)}`, `Lovely weight on that from ${a}`, `${a} spots the run of ${b}`, `${b} chases a pass over the grass from ${a}`, `${a} opens them up for ${b}`]), big: 0 }
    case 'long': return b && X > -10 ? { t: V([`${a} goes long towards ${b}`, `${a} sends a long one up to ${b}`, `Big ball from ${a}, ${b} is under it`]), big: 0 } : null
    case 'cross': return { t: V([`${a} whips it into the box`, `Cross from ${a}${b ? `, looking for ${b}` : ''}`, `${a} swings one in ${side(e.z, dir)}`, `${a} hangs one up in the middle`, `In it comes from ${a}`]), big: 0 }
    case 'clear': return { t: V(X < -30 ? [`${a} gets it away`, `${a} clears the danger`, `Out it goes from ${a}`] : [`${a} hooks it clear`, `${a} puts his foot through it`, `${a} takes no chances`]), big: 0 }
    case 'intercept': return { t: V([`${a} reads it and steps in`, `${a} cuts it out`, `${a} gets there first`, `Loose pass, and ${a} has it`, `${a} picks it off${wide ? ' ' + fl : ''}`]), big: 0, fill: true }
    case 'gather': return { t: V([`${a} gathers`, `Safe hands from ${a}`, `${a} claims it`]), big: 0 }; case 'spill': return { t: `${a} can't hold it!`, big: 1 }
    case 'heavy': return X > 0 ? { t: V([`${a} lets it run away from him`, `Heavy touch from ${a}`]), big: 0, fill: true } : null
    case 'throw': return { t: V([`Throw-in to ${club(e.team)}`, `Out for a throw, ${club(e.team)}'s ball`]), big: 0, fill: true }; case 'goalkick': return { t: `Goal kick to ${club(e.team)}`, big: 0 }
    case 'restart': return e.v === 2 ? { t: V([`${a} swings the corner in`, `${a} takes the corner`]), big: 0 } : e.v === 4 && X > 12 ? { t: `${a} stands over the free kick`, big: 0 } : null
    case 'shot': return { t: V([`${a} shoots!`, `${a} goes for goal!`, `${a} has a go!`, `${a} lets fly!`]), big: 1 }
    case 'save': return { t: V([`${a} saves from ${b}`, `${a} keeps out ${b}`, `Good stop by ${a} from ${b}`]), big: 1 }; case 'miss': return { t: V([`${a} puts it wide`, `${a} misses the target`, `Off target from ${a}`, `${a} can't keep it down`]), big: 1 }
    case 'post': return { t: `${a} hits the woodwork!`, big: 1 }; case 'block': return { t: `${a} throws himself in front of ${b}'s shot`, big: 1 }
    case 'goal': return { t: e.v ? `Own goal by ${a}! ${club(e.team)} benefit` : `GOAL! ${a} scores for ${club(e.team)}${b ? `, set up by ${b}` : ''}`, big: 2 }; case 'goal?': return { t: `${a} has it in the net! But wait…`, big: 2 }
    case 'var': return { t: `VAR is checking for offside`, big: 1 }; case 'varno': return { t: `No goal. ${a} was ${Math.max(1, Math.round(e.v * 100))} cm offside`, big: 2 }; case 'varyes': return { t: `The goal stands`, big: 2 }
    case 'foul': return { t: `${a} brings down ${b}`, big: 0 }; case 'yellow': return { t: `${a} is booked`, big: 1 }; case 'red': return { t: `${a} is sent off${e.v ? ' for a second yellow' : ''}!`, big: 2 }
    case 'penalty': return { t: `Penalty to ${club(e.team)}! ${b} fouled ${a}`, big: 2 }; case 'offside': return { t: `${a} is flagged offside`, big: 0 }; case 'corner': return { t: `Corner to ${club(e.team)}`, big: 0 }
    case 'tackle': return X > -20 ? { t: V([`${a} wins it from ${b}`, `Good challenge by ${a}`, `${a} takes it off ${b}`]), big: 0 } : { t: `${a} with a vital tackle on ${b}`, big: 0 }
    case 'dribble': return { t: V([`${a} goes past ${b}`, `${a} leaves ${b} behind`, `${b} can't stay with ${a}`]), big: 0 }; case 'injury': return { t: `${a} is down injured`, big: 1 }; case 'added': return { t: `${e.v} minute${e.v > 1 ? 's' : ''} added`, big: 1 }
    case 'ht': return { t: 'Half-time', big: 1 }; case 'ft': return { t: 'Full-time', big: 2 }; case 'half': return { t: e.v === 2 ? (e.t > 2760 ? 'They kick off again' : 'Second half under way') : e.v === 5 ? 'It goes to penalties' : 'Extra time', big: 1 }
    case 'tactic': return { t: `${club(e.team)} change their approach`, big: 1 }; case 'sogoal': return { t: `${a} scores for ${club(e.team)}`, big: 1 }; case 'somiss': return { t: e.v === 1 ? `${a} has his penalty saved` : e.v === 2 ? `${a}'s penalty comes back off the frame` : `${a} misses the target`, big: 1 }
  }
  return null
}
