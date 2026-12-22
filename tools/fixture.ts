import { ATTRS, type Attrs, type MatchPlayer, type MatchTeam, type Pos, type Tactics, DEFAULT_TACTICS } from '../src/engine/types'
import { FORMATIONS } from '../src/engine/tactics'
import { gauss, makeRng } from '../src/core/rng'
const HI: Record<Pos, string[]> = { GK: ['ref', 'han', 'gkp', 'div', 'aer', 'dis', 'one'], CB: ['tac', 'hea', 'pos', 'ant', 'str', 'jum'], LB: ['tac', 'pac', 'sta', 'cro', 'acc'], RB: ['tac', 'pac', 'sta', 'cro', 'acc'], DM: ['tac', 'pas', 'pos', 'ant', 'sta'], CM: ['pas', 'dec', 'vis', 'sta', 'ctl', 'fir'], AM: ['pas', 'vis', 'dri', 'ctl', 'fir', 'lon'], LM: ['cro', 'pac', 'dri', 'sta'], RM: ['cro', 'pac', 'dri', 'sta'], LW: ['dri', 'pac', 'acc', 'fin', 'cro', 'agi'], RW: ['dri', 'pac', 'acc', 'fin', 'cro', 'agi'], ST: ['fin', 'sho', 'com', 'ant', 'hea', 'pac'] }
const LO: Record<Pos, string[]> = { GK: ['tac', 'dri', 'fin', 'cro', 'sho', 'lon', 'pac'], CB: ['dri', 'fin', 'cro', 'lon', 'fk'], LB: ['fin', 'hea', 'lon'], RB: ['fin', 'hea', 'lon'], DM: ['fin', 'cro'], CM: ['hea'], AM: ['tac', 'hea', 'str'], LM: ['hea', 'tac'], RM: ['hea', 'tac'], LW: ['tac', 'hea', 'str'], RW: ['tac', 'hea', 'str'], ST: ['tac', 'cro', 'pos'] }
export function mkPlayer(id: number, pos: Pos, lvl: number, seed: number): MatchPlayer {
  const r = makeRng(seed * 7919 + id * 31 + 5), a = {} as Attrs
  const gk = ['ref', 'han', 'gkp', 'div', 'aer', 'dis', 'one']
  for (const k of ATTRS) { let v = lvl + gauss(r) * 5 + (HI[pos].includes(k) ? 6 : LO[pos].includes(k) ? -18 : -3); if (gk.includes(k) && pos !== 'GK') v = 12; a[k] = Math.max(8, Math.min(97, v)) }
  return { id, name: pos + id, num: id % 99, pos, a, foot: 1, height: pos === 'CB' || pos === 'GK' ? 189 : 180, weight: 76, cond: 1, sharp: 1, morale: 0.5 }
}
export function mkTeam(lvl: number, seed: number, t: Partial<Tactics> = {}, ai = 3, home = false): MatchTeam {
  const tactics = { ...DEFAULT_TACTICS, ...t }
  const players = FORMATIONS[tactics.formation].map((s, i) => mkPlayer(i, s.pos, lvl, seed))
  ;(['GK', 'CB', 'LB', 'CM', 'DM', 'AM', 'RW', 'LW', 'ST'] as Pos[]).forEach((p, i) => players.push(mkPlayer(11 + i, p, lvl - 4, seed)))
  return { name: 'T' + seed, players, tactics, ai, home }
}
