// plays a career quickly for the tests: your own matches are settled by `score`, everything else goes on as usual
import { Match } from '../src/engine/match'
import { advance, finishMatch, fixXI, newCareer, setupMatch, today } from '../src/world/game'
import type { OwnClub } from '../src/world/own'
import type { World } from '../src/world/types'
export const MINE: OwnClub = { name: 'Lawanson Rovers', code: 'lar', ground: 'Lawanson Oval', a: '#0a7a3b', b: '#ffffff', c: '#f2b705', pat: 1, a2: '#ffffff', b2: '#14213d', crest: [3, 2] }
export const career = (club: number | 'own', seed = 7) => newCareer({ name: 'Test Boss', nat: 'NGA', grp: 'nga', look: 1, club: club === 'own' ? 0 : club, diff: 3, style: 'balanced', seed, own: club === 'own' ? MINE : undefined })
export const draw = (): [number, number] => [1, 1], win = (h: boolean): [number, number] => (h ? [2, 0] : [0, 2])
/** play today's match, if there is one, to the score you name */
export function settle(w: World, score: (home: boolean) => [number, number]) { const f = today(w); if (!f) return; fixXI(w); const m = new Match(setupMatch(w, f)); m.finish(); const [a, b] = score(f.h === w.user); m.s.tm[0].score = a; m.s.tm[1].score = f.ko && a === b ? b + 1 : b; finishMatch(w, f, m) }
/** go on until `stop` says so, or a new season has begun */
export function until(w: World, stop: (w: World, r: string) => boolean, score: (home: boolean) => [number, number] = draw, each?: () => void) { const yr = w.yr; let n = 0, r = ''; while (n++ < 600 && w.yr === yr && !stop(w, r)) { settle(w, score); each?.(); w.C[w.user].board = Math.max(w.C[w.user].board, 60); r = advance(w) } return w }
