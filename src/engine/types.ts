import type { Move } from './shapes'
import type { RngState } from '../core/rng'
import type { Ball } from './ball'

/** Attribute order is fixed: saves store attributes as arrays in this order. */
export const ATTRS = ['pas', 'fir', 'dri', 'sho', 'fin', 'cro', 'tac', 'hea', 'ctl', 'lon', 'fk', 'vis', 'dec', 'com', 'pos', 'ant', 'con', 'lea', 'wor', 'agg', 'tea', 'pac', 'acc', 'str', 'sta', 'agi', 'bal', 'jum', 'nat', 'ref', 'han', 'gkp', 'div', 'aer', 'dis', 'one'] as const
export type AttrKey = (typeof ATTRS)[number]
export type Attrs = Record<AttrKey, number>
export const ATTR_NAMES: Record<AttrKey, string> = { pas: 'Passing', fir: 'First touch', dri: 'Dribbling', sho: 'Shot power', fin: 'Finishing', cro: 'Crossing', tac: 'Tackling', hea: 'Heading', ctl: 'Ball control', lon: 'Long shots', fk: 'Free kicks', vis: 'Vision', dec: 'Decisions', com: 'Composure', pos: 'Positioning', ant: 'Anticipation', con: 'Concentration', lea: 'Leadership', wor: 'Work rate', agg: 'Aggression', tea: 'Teamwork', pac: 'Pace', acc: 'Acceleration', str: 'Strength', sta: 'Stamina', agi: 'Agility', bal: 'Balance', jum: 'Jumping', nat: 'Natural fitness', ref: 'Reflexes', han: 'Handling', gkp: 'GK positioning', div: 'Diving', aer: 'Aerial ability', dis: 'Distribution', one: 'One-on-ones' }

export type Pos = 'GK' | 'CB' | 'LB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST'
export interface Tactics {
  formation: string
  mentality: number // -2 park the bus … +2 ultra attacking
  press: number // 0 stand off, 1 balanced, 2 press hard
  tempo: number // 0 slow, 1 normal, 2 fast
  line: number // 0 deep, 1 normal, 2 high
  width: number // 0 narrow, 1 normal, 2 wide
  passing: number // 0 short, 1 mixed, 2 direct
  focus: number // -1 through the middle, 0 mixed, 1 down the wings
  counter: number // 0/1
  tackling: number // 0 stay on feet, 1 normal, 2 get stuck in
  corners: number // 0 near post, 1 mixed, 2 far post
  freekicks: number // 0 cross, 1 mixed, 2 shoot
  timewaste: number // 0/1
  /** what you asked single men to do, by shape and place. Never changed in place: a new order makes a new object */
  moves?: Record<string, Record<number, Move>>
}
export const DEFAULT_TACTICS: Tactics = { formation: '4-3-3', mentality: 0, press: 1, tempo: 1, line: 1, width: 1, passing: 1, focus: 0, counter: 0, tackling: 1, corners: 1, freekicks: 1, timewaste: 0 }

export interface MatchPlayer { id: number; name: string; num: number; pos: Pos; a: Attrs; foot: 0 | 1; height: number; weight: number; cond: number; sharp: number; morale: number; pen?: number }
export interface MatchTeam { name: string; players: MatchPlayer[]; tactics: Tactics; ai: number /* 0 = human-controlled, 1..5 coach quality */; home: boolean; captain?: number; penTaker?: number; fkTaker?: number; cornerTaker?: number
  /** what the coach on the bench was asked to do: men to bring on and from when, men to take off after an hour, young ones for the end of a won game, and whether a yellow card is enough. By player id. */
  wish?: { on: [number, number][]; off: number[]; kids: number[]; card: boolean } }
export interface MatchSetup { seed: number; teams: [MatchTeam, MatchTeam]; wet: number; extraTime: boolean; neutral?: boolean; strict?: number }

export type ActKind = '' | 'pass' | 'long' | 'shot' | 'header' | 'touch' | 'tackle' | 'slide' | 'fall' | 'throw' | 'dive' | 'catch' | 'gkthrow' | 'celebrate' | 'despair' | 'jump' | 'injured' | 'block' | 'hold'
export interface PState {
  i: number // match index 0..21
  team: 0 | 1
  ref: number // index into setup team players
  slot: number
  x: number; z: number; vx: number; vz: number; yaw: number
  tx: number; tz: number; ts: number // movement target and speed
  look: number // 1 = keep facing the ball while moving
  en: number // condition 0..1
  burst: number // short-term sprint reserve
  act: ActKind; at: number; ad: number // current action, elapsed, duration
  ax: number; ay: number; az: number // action parameters (direction, height…)
  react: number // seconds before the player can respond to the latest change
  think: number // seconds to the next on-ball decision
  run: number // remaining time of a run in behind / overlap
  rx: number; rz: number
  mark: number
  offs: number // offside flag at the last pass (metres beyond the line; 0 = on)
  yel: number; on: number; inj: number
  bye?: number // he is being taken off and is jogging to this touchline (-1 or 1)
  cool: number // cannot touch the ball again until this reaches 0
  // stats
  st: PStats
}
export interface PStats { pas: number; pasC: number; sho: number; sot: number; g: number; as: number; tac: number; int: number; dri: number; foul: number; sav: number; key: number; dist: number; los: number; xg: number; head: number; blk: number; conc: number; on: number; off: number }
export interface TeamState {
  tac: Tactics
  score: number; poss: number; dir: 1 | -1
  att: number // 0..1 smoothed "we have the ball"
  line: number // current defensive line, in attack coordinates
  offLine: number // offside line this team's attackers must respect (attack coords)
  subs: number; subWin: number
  used: number[] // setup indices already used (on or off)
  mom: number // momentum -1..1
  coachT: number
  st: TStats
}
export interface TStats { sho: number; sot: number; xg: number; cor: number; foul: number; yel: number; red: number; off: number; pas: number; pasC: number; tac: number; big: number; sav: number; third: number }
export type Restart = 'kickoff' | 'throw' | 'corner' | 'goalkick' | 'freekick' | 'penalty' | 'drop'
export interface Dead { kind: Restart; team: 0 | 1; x: number; z: number; t: number; min: number; taker: number; ready: number; dir: number; hurt?: number }
export interface MEvent { t: number; k: string; team: number; p: number; p2: number; x: number; z: number; v: number; h?: number /* the half it happened in; matches kept by an older version have none */ }
export interface MatchState {
  tick: number
  clock: number // seconds of play time in the current half
  half: number // 1,2,(3,4 extra time) 5 shoot-out
  phase: 'pre' | 'play' | 'dead' | 'goal' | 'break' | 'var' | 'shootout' | 'end'
  pt: number // time in phase
  added: number
  stop: number // accumulated stoppage time
  rng: RngState
  ball: Ball
  owner: number
  last: number // last player to touch
  lastTeam: number
  prevPass: number; passTo: number; passT: number; assist: number
  shot: null | { p: number; xg: number; t: number; onT: number; tx: number; ty: number; resolved: number; kind: number }
  hit?: null | { p: number; t: number; on: number; c: number } // the last shot (on: it was going in, c: it counts as one on target), until somebody has the ball under control again: whose goal it is when it goes in off a man
  loose: number // time since anybody controlled the ball
  dead: Dead | null
  kickTeam: 0 | 1
  p: PState[]
  tm: [TeamState, TeamState]
  ref: { x: number; z: number; vx: number; vz: number; yaw: number }
  pend: null | { team: 0 | 1; p: number; kind: string; near: number }
  so: null | { turn: number; g: [number, number]; n: [number, number]; t: number; res: number; by?: number; h?: number; w?: number } // by: who took this kick, h: how long he has stood ready, w: time left to take in what happened
  chase: [number, number]
  plan: null | { i: number; k: ActKind; to: number; tx: number; ty: number; tz: number; v: number; loft: number; curl: number; first: number; kind: number }
  subQ: { team: 0 | 1; out: number; inn: number }[]
  jump?: number // a story that begins in the middle of a half: play goes on from this second of it
  build: number // seconds of continuous possession
  evn: number // length of the event log when this state was captured
  out: { team: 0 | 1; ref: number; st: PStats; en: number; yel: number; inj: number }[] // players who have been substituted
  gkHold: number
  fc?: any // the ball forecast, only present inside a snapshot
}
