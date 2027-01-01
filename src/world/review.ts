import { clamp } from '../core/math'
import { mail } from './mail'
import { squad } from './season'
import type { Review, World } from './types'

/** the coach who did most with what he had: places above what was expected, and more for a title */
export function bestCoach(w: World, order: number[]): number { let b = order[0], v = -99; order.forEach((t, i) => { const x = w.C[t].aim - i - 1 + (i === 0 ? 6 : i < 3 ? 2 : 0) - i * 0.01; if (x > v) { v = x; b = t } }); return b }
/** the boys' season beside the men's: where they finished, who was best, what they won, and how many of your own played for the first team */
function kids(w: World): Review['kids'] {
  const u = w.user, y = w.yts?.find(x => x.yr === w.yr && x.club === u); if (!y) return undefined
  const A = w.awards.filter(a => a.yr === w.yr && a.club === u && /^(Under-20|Youth Team)/.test(a.t)), b = A.find(a => a.t.startsWith('Youth Team'))
  return { pos: y.pos, win: y.win, best: b?.pid ?? 0, say: b?.x ?? '', aw: A.filter(a => a !== b).map(a => `${a.t}: ${w.P[a.pid]?.l ?? ''}`), up: squad(w, u).filter(p => p.ac && p.age <= 21 && p.st.ap > 0).length }
}
/** your season on one page. Written before the new year starts, while its matches and marks are still there. */
export function review(w: World, o: { pos: number; order: number[]; W: number; D: number; L: number; move: Review['move']; crown: number; young?: number }): Review {
  const u = w.C[w.user], m = w.me, S = squad(w, u.id).filter(p => p.st.ap > 0), F = w.fx.filter(f => f.done && (f.h === u.id || f.a === u.id) && w.comps[f.c]?.k !== 'friendly')
  let gf = 0, ga = 0, top = 0, win = ''; for (const f of F) { const h = f.h === u.id, a = h ? f.hs : f.as, b = h ? f.as : f.hs; gf += a; ga += b; const s = (a - b) * 10 + a; if (a > b && s > top) { top = s; win = `${a}-${b} ${h ? 'against' : 'at'} ${w.C[h ? f.a : f.h].name}` } }
  const g = [...S].sort((a, b) => b.st.g - a.st.g || b.st.as - a.st.as)[0], av = (p: (typeof S)[0]) => p.st.rt / p.st.ap, B = S.filter(p => p.st.ap >= 12).sort((a, b) => av(b) * 10 + b.st.g * 0.2 - av(a) * 10 - a.st.g * 0.2)[0] ?? S[0], led = Object.values(u.fin.season).reduce((s, x) => s + x, 0), k = bestCoach(w, o.order), mine = k === u.id
  if (mine) { m.cos = (m.cos ?? 0) + 1; (m.coy ??= []).push({ yr: w.yr, club: u.id }); m.rep = clamp(m.rep + 3, 0, 100); m.xp += 150; if (!m.ach.includes('coach')) { m.ach.push('coach'); m.xp += 400 } mail(w, 'award', 'You are the coach of the season', `Nobody in the league did more with what they had. The other coaches voted for you, ${m.name}, and ${u.name} finished ${o.pos === 1 ? 'as champions' : 'higher than anybody expected'}.`, { from: 'League office' }) }
  return { yr: w.yr, club: u.id, tier: u.tier, pos: o.pos, aim: u.aim, was: m.career.length && m.career[m.career.length - 1].club === u.id ? m.career[m.career.length - 1].pos : 0, w: o.W, d: o.D, l: o.L, gf, ga, tro: m.tro.filter(t => t.yr === w.yr).map(t => t.c), move: o.move, goals: [g?.id ?? 0, g?.st.g ?? 0], best: [B?.id ?? 0, B ? Math.round(av(B) * 100) / 100 : 0], win, cash: [Math.round(u.cash - led), Math.round(u.cash)], coach: w.C[k].mgr.name, coachClub: k, mine: mine ? 1 : 0, crown: o.crown, young: o.young, kids: kids(w) }
}
