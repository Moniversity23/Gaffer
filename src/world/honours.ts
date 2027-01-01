import { CROWN } from './press'
import { nm } from './market'
import { NATS, type World } from './types'

/** Trophies and awards, one place for each name. What was won more than once is counted there, and the place knows every year. */
export interface Won { yr: number; club?: number; pid?: number; x?: string }
export interface Spot { n: string; L: Won[]; /** won, but in years nobody wrote down */ old?: number }
const N = Object.values(NATS)
/** the biggest prize stands first, and its place stays its place */
const rank = (n: string) => (/^(Under-20|Youth Team)/.test(n) ? 6 : n === CROWN || n === 'World Champions Cup' ? 0 : N.some(x => x.l1 === n) ? 1 : N.some(x => x.cup === n) ? 2 : N.some(x => x.l2 === n) ? 5 : /^(Coach|Golden|Young Player)/.test(n) ? 1 : / of the /.test(n) ? 3 : 4)
export const count = (s: Spot) => s.L.length + (s.old ?? 0)
export function spots(L: (Won & { n: string })[]): Spot[] {
  const M = new Map<string, Spot>(); for (const { n, ...x } of L) { const s = M.get(n); if (s) s.L.push(x); else M.set(n, { n, L: [x] }) }
  for (const s of M.values()) s.L.sort((a, b) => b.yr - a.yr)
  return [...M.values()].sort((a, b) => rank(a.n) - rank(b.n) || a.n.localeCompare(b.n))
}
/** who won it, most wins first, then the latest */
export function winners(s: Spot): { club?: number; pid?: number; yrs: number[]; x?: string }[] {
  const M = new Map<string, { club?: number; pid?: number; yrs: number[]; x?: string }>()
  for (const x of s.L) { const k = x.pid !== undefined ? 'p' + x.pid : 'c' + x.club, o = M.get(k); if (o) o.yrs.push(x.yr); else M.set(k, { club: x.club, pid: x.pid, x: x.x, yrs: [x.yr] }) }
  return [...M.values()].sort((a, b) => b.yrs.length - a.yrs.length || b.yrs[0] - a.yrs[0])
}
/** your own trophies, and behind them the league the boys won under you */
export const myTrophies = (w: World) => spots([...w.me.tro.map(t => ({ n: t.c, yr: t.yr, club: t.club })), ...(w.yts ?? []).filter(t => t.win).map(t => ({ n: 'Under-20 League', yr: t.yr, club: t.club }))])
/** what you and your men were voted: your own coach's award, and every award a man won while he played for you */
export function myAwards(w: World): Spot[] {
  const m = w.me, at = new Map(m.career.map(c => [c.yr, c.club])), mine = w.awards.filter(a => at.get(a.yr) === a.club || (!at.has(a.yr) && a.yr === w.yr && a.club === w.user)).map(a => ({ n: a.t, yr: a.yr, club: a.club, pid: a.pid, x: a.x })), S = spots(mine)
  const coy = [...(m.coy ?? [])], old = Math.max(0, (m.cos ?? 0) - coy.length)
  if (coy.length || old) S.unshift({ n: 'Coach of the Season', L: coy.sort((a, b) => b.yr - a.yr), ...(old ? { old } : {}) }); return S
}
export const awards = (w: World, pid?: number) => spots(w.awards.filter(a => (pid === undefined ? !!w.P[a.pid] : a.pid === pid)).map(a => ({ n: a.t, yr: a.yr, club: a.club, pid: a.pid, x: a.x })))
export const champions = (w: World) => spots(w.past.map(x => ({ n: x.c, yr: x.yr, club: x.w })))
export interface Great { n: string; pid: number; /** the years of his Golden Crowns */ yrs: number[]; /** what he left behind when he stopped */ end?: string }
/** the Hall of Fame, one line for each man: the crowns he won, and his numbers once he has stopped */
export function fame(w: World): Great[] {
  const M = new Map<string, Great>(); for (const h of w.hof) { const k = h.pid + h.n, o = M.get(k) ?? { n: h.n, pid: h.pid, yrs: [] }; M.set(k, o); if (h.t.startsWith(CROWN)) { if (!o.yrs.includes(h.yr)) o.yrs.push(h.yr) } else o.end = h.t }
  for (const o of M.values()) o.yrs.sort((a, b) => b - a); return [...M.values()]
}
export const holder = (w: World, x: { club?: number; pid?: number }) => (x.pid !== undefined ? (w.P[x.pid] ? nm(w.P[x.pid]) : 'A player of old') : (w.C[x.club ?? -1]?.name ?? 'A club of old'))
