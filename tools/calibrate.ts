import { Match } from '../src/engine/match'
import { mkTeam } from './fixture'
const n = +(process.argv[2] ?? 12), la = +(process.argv[3] ?? 74), lb = +(process.argv[4] ?? 74)
const ta = JSON.parse(process.argv[5] ?? '{}'), tb = JSON.parse(process.argv[6] ?? '{}')
const sum: Record<string, number[]> = {}; const add = (k: string, a: number, b: number) => { (sum[k] ??= [0, 0])[0] += a; sum[k][1] += b }
let w = 0, d = 0, l = 0, ms = 0; const sc: string[] = [], evs: Record<string, number> = {}; let play = 0, dist = 0, en = 0, fw = 0
for (let i = 0; i < n; i++) {
  const m = new Match({ seed: 100 + i * 77, teams: [mkTeam(la, i * 2 + 1, ta), mkTeam(lb, i * 2 + 2, tb)], wet: 0, extraTime: false, neutral: true })
  const t0 = performance.now(); m.runAll(); ms += performance.now() - t0
  const [A, B] = m.s.tm; sc.push(A.score + '-' + B.score); if (A.score > B.score) w++; else if (A.score < B.score) l++; else d++
  add('goals', A.score, B.score); add('poss', A.poss / (A.poss + B.poss) * 100, B.poss / (A.poss + B.poss) * 100); play += (A.poss + B.poss) / 60
  for (const k of ['sho', 'sot', 'xg', 'big', 'cor', 'foul', 'yel', 'red', 'off', 'pas', 'pasC', 'third', 'tac', 'sav'] as const) add(k, A.st[k], B.st[k])
  for (const t of [0, 1]) { const P = [...m.s.p.filter(p => p.team === t).map(p => p.st), ...m.s.out.filter(o => o.team === t).map(o => o.st)]; for (const k of ['int', 'dri', 'blk', 'head'] as const) add(k, t ? 0 : P.reduce((x, y) => x + y[k], 0), t ? P.reduce((x, y) => x + y[k], 0) : 0) }
  const full = m.s.p.filter(p => p.slot && p.st.on === 0 && p.on); dist += full.reduce((x, p) => x + p.st.dist, 0) / full.length / 1000; en += full.reduce((x, p) => x + p.en, 0) / full.length
  for (const e of m.ev) evs[e.k] = (evs[e.k] ?? 0) + 1 / n
}
console.log(`W${w} D${d} L${l}  ${sc.join(' ')}  ${(ms / n).toFixed(0)}ms/match  in play ${(play / n).toFixed(0)}min  km ${(dist / n).toFixed(1)}  energy ${(en / n).toFixed(2)}`)
if(process.argv[7]) { console.log(["goals","sho","xg","pas","poss","cor","foul","tac","third"].map(k=>k+" "+(sum[k][0]/n).toFixed(1)+"/"+(sum[k][1]/n).toFixed(1)).join("  ")); process.exit() }
for (const k in sum) console.log(k.padEnd(6), (sum[k][0] / n).toFixed(2).padStart(7), (sum[k][1] / n).toFixed(2).padStart(7))
console.log('pass% ', (sum.pasC[0] / sum.pas[0] * 100).toFixed(0), (sum.pasC[1] / sum.pas[1] * 100).toFixed(0), ' ev', Object.entries(evs).filter(([k]) => !['pass', 'kick', 'intercept', 'restart', 'sub'].includes(k)).map(([k, v]) => k + ':' + v.toFixed(1)).join(' '))
