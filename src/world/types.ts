import type { RngState } from '../core/rng'
import type { Deals } from './deals'
import type { Pos, Tactics } from '../engine/types'
import type { Kit } from '../render/human'

export type Nat = 'ENG' | 'ESP' | 'ITA' | 'GER' | 'FRA' | 'POR' | 'BRA' | 'NGA'
export interface SeasonLine { yr: number; club: number; ap: number; g: number; as: number; av: number; ovr: number }
export interface PSeason { ap: number; g: number; as: number; yc: number; rc: number; cs: number; rt: number; mom: number; min: number }
export interface Player {
  id: number; f: string; l: string; grp: string; li: number; nat: string; age: number; bd: number // birthday, day of season 0..363. It no longer decides when he gets older: see age.ts
  pos: Pos; alt: Pos[]; foot: 0 | 1; h: number; w: number
  a: number[]; ovr: number; pot: number
  val: number; wage: number; until: number; clause: number
  mor: number; cond: number; sharp: number; inj: number; injN: string; susp: number; form: number[]
  st: PSeason; hist: SeasonLine[]; caps: number; cg: number; pers: number
  club: number; sq: 0 | 1 | 2 // first team, reserves, youth
  loan: { from: number; until: number; opt: number; share: number; sq?: 0 | 1 | 2 } | null // `sq`: the squad he comes back to
  list: 0 | 1 | 2 // transfer-listed, loan-listed
  tr: string; want: string; role: number; joined: number; paid: number; home: number // home-grown club
  ac?: 1 // came through your academy
  lad?: 1 // a local boy who fills the youth team. He leaves at 20 unless you want him
  cu?: 1 // he has been asked up to your first team
  yh?: { yr: number; club: number; ap: number; g: number; as: number; av: number }[] // his seasons in your youth team
  buy?: Buy // how he came to your club, kept while he is there
  trait: number[]; log: number[] // overall at each season's end and month
}
/** the day you signed him: what he was worth then, what he cost you, how good and how old he was */
/** `ap`: the games he had already played for others that season, so they do not count as yours */
export interface Buy { v: number; paid: number; yr: number; ovr: number; age: number; ap?: number }
export type Slot = 'shirt' | 'kit' | 'ground'
/** a sponsor's contract. `wk` comes every week; `x` is paid per win, or once for finishing `t` or higher. */
export interface Deal { s: Slot; n: string; k: 'steady' | 'wins' | 'finish' | 'fans'; wk: number; x: number; t: number; yrs: number; until: number }
/** the business side of your club */
export interface Biz {
  pull: number // how big your following is next to other clubs of your size: 1 is usual
  deals: Deal[]; offers: Partial<Record<Slot, { L: Deal[]; day: number; ask: 0 | 1 }>>
  shop: number; shopDay?: number // level of the club shop, and the day the next one opens
  camps: { k: string; from: number; to: number; q: number; who?: number }[]; last: Record<string, number> // running campaigns, and when each kind last ended, counted in days since year 0
  pass?: { yr: number; n: number; got: number } // season tickets sold this season
  old?: { wk: number; yr: number } // contracts from before the money was rebuilt, running out
}
export interface Staff { id: number; name: string; kind: 'coach' | 'scout' | 'physio' | 'analyst' | 'youth' | 'assistant'; skill: number; pot: number; wage: number; until: number; nat: string; job: ScoutJob | null }
export interface ScoutJob { grp: string; pos: string; min: number; max: number; pid: number; wk: number }
export interface Club {
  id: number; nat: Nat; tier: 1 | 2; name: string; code: string; rep: number; cash: number // the one balance: fees, wages, buildings and everything else
  cap: number; ground: string; seed: number; fac: { train: number; youth: number; med: number; stad: number; scout: number }
  kit: Kit; kit2: Kit; gk: Kit; tac: Tactics; xi: number[]; bench: number[]
  mgr: { name: string; lvl: number; rep: number; since: number; seed: number; grp: string }
  fans: number; board: number; aim: number; rival: number; form: string[]; str: number
  fin: { wk: number[][]; season: Record<string, number>; last: Record<string, number> } // ledger by category
  hon: { yr: number; c: string }[]; ticket: number; build: { k: string; day: number; wk?: number } | null; debt: number; due?: number // still owed on loans, and what goes back a week
  biz?: Biz; red?: number // sponsors, shop and marketing (your club only), and weeks in a row overdrawn
  tk?: { cap: number; pen: number; fk: number; cor: number } // your chosen captain and set-piece takers, by player id
  crest?: [number, number]; own?: 1 // badge shape and pattern picked by hand, and the mark of a club you founded
}
export interface Fixture { id: number; c: number; r: number; day: number; h: number; a: number; hs: number; as: number; done: 0 | 1; ko: 0 | 1; n: 0 | 1; ph: number; pa: number; g: number }
export interface Row { t: number; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }
export interface Comp { id: number; k: 'league' | 'cup' | 'champ' | 'shield' | 'friendly'; name: string; nat: Nat | ''; tier: number; teams: number[]; rounds: string[]; table: Row[]; groups: number[][]; cur: number; alive: number[]; winner: number; days: number[]; prize: number }
export interface Msg { id: number; day: number; yr: number; k: string; title: string; body: string; who: number; club: number; read: 0 | 1; act: MsgAct | null; from: string }
export interface MsgAct { k: string; opts: { t: string; e: string }[]; d: any; done: string }
/** one question at a press conference. Each answer says what it does, so the page can show it and nothing is hidden. */
export type Fx = [k: 'fans' | 'board' | 'mood' | 'kids' | 'rep' | 'man' | 'rel' | 'them', v: number, id?: number]
export interface Ask { by: string; of: string; q: string; who: number; vote?: 1; /** about a contract that ends */ deal?: 1; a: { t: string; r: string; h: string; fx: Fx[]; who?: number }[] }
/** a press conference: the letter that called it (or -1), the question you are at, and the answers so far */
export interface Room { m: number; t: string; i: number; L: Ask[]; got: number[]; /** about the young player’s night */ y?: 1; /** after a ceremony */ n?: 1 }
/** the race for the world's best player: five names, their votes, yours, and the winner once the night has come */
export interface Gala { yr: number; L: { id: number; pts: number; club: number }[]; vote: number; push: number; win: number; out?: 1; said?: 1; say?: string[]; x?: string }
/** a season on one page, written the day it ends */
export interface Review { yr: number; club: number; tier: number; pos: number; aim: number; was: number; w: number; d: number; l: number; gf: number; ga: number; tro: string[]; move: '' | 'up' | 'down'; goals: [number, number]; best: [number, number]; win: string; cash: [number, number]; coach: string; coachClub: number; mine: 0 | 1; crown: number; young?: number; kids?: { pos: number; win: 0 | 1; best: number; say: string; aw: string[]; up: number } }
export interface Bid { id: number; pid: number; from: number; to: number; fee: number; kind: 'buy' | 'loan'; opt: number; sellOn: number; day: number; st: 'open' | 'agreed' | 'rejected' | 'lost' | 'done'; round: number; rivals: number[] }
/** the last day of a transfer window, played by the hour */
export interface Dead {
  yr: number; day: number; h: number; end: 0 | 1 // the hour on the clock, and whether the doors have shut
  log: { h: number; t: string; k: 'deal' | 'you' | 'foe' | 'word'; c: number; p: number }[] // the ticker, newest first
  bids: { id: number; pid: number; to: number; fee: number; max: number; h: number; kind: 'buy' | 'loan'; n: number; st: '' | 'yes' | 'no' }[] // calls for your men, open until hour `h`
  men: { pid: number; fee: number; wage: number; yrs: number; kind: 'buy' | 'loan' | 'free'; why: string; h: number; st: '' | 'med' | 'war' | 'in' | 'lost'; up?: number; by?: number; paid?: number }[] // men you can still get, as one full package, and what it came to in the end
  cash: number // the balance when the day began
}
/** the coach who has it in for you */
export interface Foe {
  club: number; name: string; grp: string; seed: number; heat: number; yr: number; day: number // when it began
  h: [number, number, number] // your wins, draws and defeats against him
  said: { t: string; yr: number }[] // what you said about him, in your words
  log: { yr: number; day: number; t: string; g: number }[] // the story so far, newest first, and which way it turned
  lvl: number; last?: number; hand?: number // how good he is, the match he last wrote about, and the match after which you still have to face him
  out?: number // out of work since this day, counted in days
  used?: string[] // the lines he has already tried before a match
}
export interface Manager { name: string; nat: string; grp: string; seed: number; age: number; rep: number; xp: number; style: string; career: { yr: number; club: number; pos: number; w: number; d: number; l: number; tr: string[] }[]; tro: { yr: number; c: string; club: number }[]; w: number; d: number; l: number; gf: number; ga: number; ach: string[]; diff: number; sacked: number; start: number; streak: number; best: number; cos?: number; coy?: { yr: number; club: number }[] }
/** your rescue book. n: the day of the last try, last: the last day one was played to the end, run: days in a row, top: the longest row, all: every star */
export interface Rescue { n: number; tries: number; best: number; last: number; run: number; top: number; all: number; days: number; log: { n: number; s: number }[] }
/** what a lad has done in the youth team this season. last: his minutes in the last four games */
export interface YStat { ap: number; g: number; as: number; rt: number; min: number; mom: number; cs: number; form: number[]; last: number[] }
/** one game of the under-20 league. pl: who played for us, with minutes, rating, goals and assists; fill: boys on trial who made up the numbers */
export interface YGame { rd: number; day: number; h: number; a: number; hg: number; ag: number; pl?: [number, number, number, number, number][]; mom?: number; fill?: number }
/** the youth team's season. rd: rounds played; way: whom the coach picks; win: the champions */
export interface Youth { club: number; yr: number; t: number[]; lv: number[]; table: Row[]; rd: number; g: YGame[]; st: Record<number, YStat>; way: 'win' | 'all' | 'best'; win?: number; /** the boys of the other clubs: club, games, goals, assists, marks added up, clean sheets */ far?: Record<number, number[]> }
/** a man in intense training. left: weeks to go, from: his skills when he began, r: his exact rating then */
export interface Extra { pid: number; left: number; from: number[]; r: number }
/** something you have asked of your assistant. pid: about one man, 0 for the team; v: how, or how much; the rest is where things stood when you asked: games played, his games, minutes and rating */
export interface Order { k: string; pid: number; v: string; yr: number; day: number; g: number; ap: number; min: number; ovr: number }
export interface World {
  v: number; seed: number; rng: RngState; day: number; yr: number; pid: number; mid: number; fid: number
  P: Player[]; C: Club[]; comps: Comp[]; fx: Fixture[]; msg: Msg[]; news: { day: number; yr: number; t: string; k: string; c: number; p: number }[]
  me: Manager; user: number; staff: Staff[]; staffPool: Staff[]; know: Record<number, number>; short: number[]; bids: Bid[]
  acad: Record<string, number>; training: { focus: string; load: number }; lastXI: number[]
  rec: Record<string, { v: number; t: string }>; hof: { n: string; t: string; yr: number; pid: number }[]; awards: { yr: number; t: string; pid: number; club: number; x: string }[]
  intl: { yr: number; name: string; win: string; run: string }[]; ntr: Record<string, number>; coef: Record<string, number>; offers: { club: number; day: number }[]; summer: 0 | 1; over: 0 | 1; rel: Record<string, number>
  prefs: { quality: string; view: string; vol: number; com: number; crowd: number; len: number; lines?: 0 | 1; hold?: 1 }; past: { yr: number; c: string; w: number; r: number; top: string }[]
  sold: { pid: number; from: number; to: number; pct: number }[]; tseen: Record<string, number>
  daily?: { d: string; k: string; at: number; done: 0 | 1 } // today's challenge
  help?: Partial<Record<'team' | 'train' | 'renew' | 'deals' | 'mail', 1>> // jobs you handed to your assistant
  habit?: Tactics[]; once?: { was: Partial<Tactics>; now: Partial<Tactics> } // how you set up in your last games, and a plan meant for one match only
  dd?: Dead | null; foe?: Foe | null; foes?: { name: string; h: [number, number, number]; yr: number; how: string }[] // a transfer window's last day, your enemy, and the old ones
  yt?: Youth; yts?: { yr: number; club: number; pos: number; win: 0 | 1 }[] // your youth team's season, and how the earlier ones ended
  dl?: Deals // contracts that end this season, and what you decided about them
  terms?: 1 // youth deals last until a boy turns 20
  xt?: Extra[]; xr?: Record<number, number> // intense training: who is in it, and the day from which a man may go again
  ord?: Order[]; did?: { d: number; t: string[]; was: number[]; now: number[] } // what you asked your assistant to do, and what he changed for the match of day d (the eleven before and after)
  shapes?: 1 // the other coaches know the versions of a shape
  ages?: 1 // everybody gets older on the first day of a season, and missed birthdays have been made up
  res?: Rescue // the rescue of the day
  gala?: Gala; /** the same race for the best player of 21 or younger */ young?: Gala; room?: Room | null; spoke?: number; rev?: Review // the award race, an open press conference, the last match you spoke about, last season on one page
}
export const NATS: Record<Nat, { name: string; flag: string; grps: [string, number][]; lv: [number, number]; tv: number; l1: string; l2: string; cup: string }> = {
  ENG: { name: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', grps: [['eng', 46], ['fra', 8], ['spa', 7], ['por', 7], ['nga', 4], ['waf', 5], ['nld', 5], ['ger', 3], ['nor', 4], ['ita', 2], ['sla', 3], ['jpn', 2], ['kor', 1], ['ara', 2]], lv: [77, 67], tv: 1, l1: 'Premier Division', l2: 'Championship Division', cup: 'English Crown Cup' },
  ESP: { name: 'Spain', flag: '🇪🇸', grps: [['spa', 66], ['por', 9], ['fra', 7], ['waf', 4], ['ara', 3], ['sla', 3], ['ger', 2], ['nga', 2], ['nld', 2], ['ita', 1]], lv: [76, 66], tv: 0.72, l1: 'Liga Primera', l2: 'Liga Segunda', cup: 'Copa Nacional' },
  ITA: { name: 'Italy', flag: '🇮🇹', grps: [['ita', 55], ['spa', 10], ['sla', 8], ['por', 6], ['fra', 6], ['nga', 3], ['waf', 4], ['nld', 3], ['nor', 3]], lv: [75.5, 65.5], tv: 0.62, l1: 'Lega Prima', l2: 'Lega Cadetti', cup: 'Coppa Tricolore' },
  GER: { name: 'Germany', flag: '🇩🇪', grps: [['ger', 54], ['fra', 9], ['nld', 6], ['nor', 5], ['jpn', 4], ['kor', 2], ['sla', 6], ['spa', 5], ['waf', 4], ['ara', 3], ['nga', 2]], lv: [75.5, 66], tv: 0.62, l1: 'Bundesklasse', l2: 'Bundesklasse Zwei', cup: 'Deutscher Pokalring' },
  FRA: { name: 'France', flag: '🇫🇷', grps: [['fra', 58], ['waf', 15], ['por', 7], ['ara', 6], ['spa', 5], ['nld', 2], ['sla', 2], ['nga', 3], ['jpn', 1]], lv: [73.5, 64.5], tv: 0.46, l1: 'Division Élite', l2: 'Division Avenir', cup: 'Coupe de la République' },
  POR: { name: 'Portugal', flag: '🇵🇹', grps: [['por', 72], ['spa', 9], ['waf', 5], ['fra', 4], ['sla', 3], ['nga', 2], ['nor', 2]], lv: [71.5, 62], tv: 0.28, l1: 'Liga Atlântica', l2: 'Liga de Honra', cup: 'Taça Lusitana' },
  BRA: { name: 'Brazil', flag: '🇧🇷', grps: [['por', 88], ['spa', 11], ['ita', 1]], lv: [71.5, 62.5], tv: 0.26, l1: 'Campeonato Série Ouro', l2: 'Campeonato Série Prata', cup: 'Copa Tropical' },
  NGA: { name: 'Nigeria', flag: '🇳🇬', grps: [['nga', 88], ['waf', 11], ['ara', 1]], lv: [64, 57], tv: 0.09, l1: 'Naija Premier League', l2: 'Naija National League', cup: 'Unity Cup' },
}
/** passport per name group, weighted */
export const PASS: Record<string, [string, number][]> = {
  eng: [['ENG', 80], ['SCO', 7], ['WAL', 6], ['IRL', 7]], spa: [['ESP', 52], ['ARG', 24], ['URU', 9], ['COL', 10], ['MEX', 5]], ita: [['ITA', 100]], ger: [['GER', 84], ['AUT', 10], ['SUI', 6]], fra: [['FRA', 84], ['BEL', 16]], por: [['BRA', 62], ['POR', 38]], nga: [['NGA', 100]],
  waf: [['GHA', 26], ['SEN', 26], ['CIV', 24], ['MLI', 14], ['CMR', 10]], nld: [['NED', 82], ['BEL', 18]], sla: [['CRO', 34], ['SRB', 30], ['POL', 20], ['CZE', 16]], nor: [['DEN', 34], ['SWE', 34], ['NOR', 32]], jpn: [['JPN', 100]], kor: [['KOR', 100]], ara: [['MAR', 48], ['EGY', 24], ['ALG', 28]],
}
export const COUNTRY: Record<string, [string, string]> = { ENG: ['England', '🏴󠁧󠁢󠁥󠁮󠁧󠁿'], SCO: ['Scotland', '🏴󠁧󠁢󠁳󠁣󠁴󠁿'], WAL: ['Wales', '🏴󠁧󠁢󠁷󠁬󠁳󠁿'], IRL: ['Ireland', '🇮🇪'], ESP: ['Spain', '🇪🇸'], ARG: ['Argentina', '🇦🇷'], URU: ['Uruguay', '🇺🇾'], COL: ['Colombia', '🇨🇴'], MEX: ['Mexico', '🇲🇽'], ITA: ['Italy', '🇮🇹'], GER: ['Germany', '🇩🇪'], AUT: ['Austria', '🇦🇹'], SUI: ['Switzerland', '🇨🇭'], FRA: ['France', '🇫🇷'], BEL: ['Belgium', '🇧🇪'], BRA: ['Brazil', '🇧🇷'], POR: ['Portugal', '🇵🇹'], NGA: ['Nigeria', '🇳🇬'], GHA: ['Ghana', '🇬🇭'], SEN: ['Senegal', '🇸🇳'], CIV: ['Ivory Coast', '🇨🇮'], MLI: ['Mali', '🇲🇱'], CMR: ['Cameroon', '🇨🇲'], NED: ['Netherlands', '🇳🇱'], CRO: ['Croatia', '🇭🇷'], SRB: ['Serbia', '🇷🇸'], POL: ['Poland', '🇵🇱'], CZE: ['Czechia', '🇨🇿'], DEN: ['Denmark', '🇩🇰'], SWE: ['Sweden', '🇸🇪'], NOR: ['Norway', '🇳🇴'], JPN: ['Japan', '🇯🇵'], KOR: ['South Korea', '🇰🇷'], MAR: ['Morocco', '🇲🇦'], EGY: ['Egypt', '🇪🇬'], ALG: ['Algeria', '🇩🇿'] }
export const PERS = ['Professional', 'Ambitious', 'Loyal', 'Temperamental', 'Laid-back', 'Leader', 'Determined', 'Joker'] as const
export const GRP_NAME: Record<string, string> = { eng: 'British Isles', spa: 'Spain & South America', ita: 'Italy', ger: 'Germany & Alps', fra: 'France & Belgium', por: 'Brazil & Portugal', nga: 'Nigeria', waf: 'West Africa', nld: 'Low Countries', sla: 'Eastern Europe', nor: 'Scandinavia', jpn: 'Japan', kor: 'South Korea', ara: 'North Africa' }
export const TRAITS = ['Clinical finisher', 'Speedster', 'Playmaker', 'Dead-ball specialist', 'Aerial threat', 'Ball winner', 'Long-shot taker', 'Engine', 'Flair', 'Shot stopper', 'Sweeper keeper', 'Rock at the back', 'Big-game player', 'Injury prone', 'Leader of men'] as const
export const newSeason = (): PSeason => ({ ap: 0, g: 0, as: 0, yc: 0, rc: 0, cs: 0, rt: 0, mom: 0, min: 0 })
/** the places in a full squad, first team and cover */
/** beds in the youth house: boys may stay until they are 20, so the youth team can hold this many */
export const YROOM = 30
export const SQUAD: Pos[] = ['GK', 'GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'LB', 'RB', 'RB', 'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST', 'ST']
