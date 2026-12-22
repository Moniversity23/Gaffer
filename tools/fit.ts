/** Fits src/engine/tune.ts to real-football statistics with a small evolution strategy. Usage: tsx tools/fit.ts <seed> <minutes> <out.json> */
import fs from 'node:fs'
import { Match } from '../src/engine/match'
import { T, type Tune } from '../src/engine/tune'
import { mkTeam } from './fixture'
// per-team targets [value, tolerance]
const G: Record<string, [number, number]> = { goals: [1.38, 0.35], sho: [12.6, 2.2], sot: [4.4, 1], xg: [1.38, 0.3], cor: [5, 1.4], foul: [11, 2.5], off: [1.8, 0.8], pas: [470, 60], acc: [82, 3], third: [85, 22], tac: [17, 5], head: [42, 14], cross: [16, 5], hshot: [2.4, 1], thr: [21, 6], play: [58, 5], km: [10.7, 0.6], far: [4.6, 1.6], x3: [26, 5] }
export function measure(n: number, seed: number) {
  const a: Record<string, number> = {}; for (const k in G) a[k] = 0
  let held = 0, adv = 0
  for (let i = 0; i < n; i++) {
    const m = new Match({ seed: seed + i * 13, teams: [mkTeam(74, seed + i * 2), mkTeam(74, seed + i * 2 + 1)], wet: 0, extraTime: false, neutral: true })
    let c = 0
    while (m.s.phase !== 'end' && c++ < 900000) {
      if (m.s.phase === 'break') m.resume(); m.step()
      const s = m.s
      if (c % 10 === 0 && s.phase === 'play' && s.owner >= 0) { held++; if (s.ball.x * s.tm[s.p[s.owner].team].dir > 17.5) adv++ }
    }
    for (const t of [0, 1]) { const S = m.s.tm[t]; a.goals += S.score; for (const k of ['sho', 'sot', 'xg', 'cor', 'foul', 'off', 'pas', 'third', 'tac'] as const) a[k] += S.st[k]; a.acc += S.st.pasC / Math.max(1, S.st.pas) * 100; a.play += S.poss / 60 * 2 }
    for (const p of [...m.s.p, ...m.s.out]) a.head += p.st.head
    for (const e of m.ev) { if (e.k === 'cross') a.cross++; if (e.k === 'throw') a.thr++; if (e.k === 'shot') { const S = Math.hypot(52.5 - Math.abs(e.x), e.z); if (S > 17.5) a.far++; } }
    a.hshot += m.ev.filter((e, j) => e.k === 'shot' && m.ev[j + 1]?.k === 'kick' && m.ev[j].v < 0.4 && (e as any).h).length
    const full = m.s.p.filter(p => p.slot && p.st.on === 0 && p.on); a.km += full.reduce((x, p) => x + p.st.dist, 0) / full.length / 1000 * 2
  }
  for (const k in a) a[k] /= n * 2
  a.x3 = adv / Math.max(1, held) * 100
  return a
}
export function loss(a: Record<string, number>) { let l = 0; for (const k in G) { if (k === 'hshot') continue; const z = Math.abs(a[k] - G[k][0]) / G[k][1]; l += z < 2 ? z * z : 4 * z - 4 } return l }
if (process.argv[1]?.includes('fit')) {
  const seed = +process.argv[2], end = Date.now() + +process.argv[3] * 60000, out = process.argv[4]
  const keys = Object.keys(T) as (keyof Tune)[]; let r = seed * 9301 + 7
  const rn = () => { r = (r * 16807) % 2147483647; return r / 2147483647 }, gs = () => Math.sqrt(-2 * Math.log(rn() + 1e-9)) * Math.cos(6.283 * rn())
  if (process.argv[5] && fs.existsSync(process.argv[5])) Object.assign(T, JSON.parse(fs.readFileSync(process.argv[5], 'utf8')).best)
  let mean = { ...T }, sig = 0.22, best = { ...T }, bl = 1e9, gen = 0
  const set = (v: Tune) => Object.assign(T, v)
  while (Date.now() < end) {
    const pop: { v: Tune; l: number; a: any }[] = []
    for (let i = 0; i < 8; i++) {
      const v = { ...mean }
      if (i > 0) for (const k of keys) { if (rn() < 0.55) { if (k === 'lineTop' || k === 'pressH') v[k] = mean[k] + gs() * sig * 18; else v[k] = Math.max(1e-4, mean[k] * Math.exp(gs() * sig)) } }
      v.move = Math.min(1.15, Math.max(0.7, v.move)); v.think = Math.min(1.5, Math.max(0.5, v.think)); v.react = Math.min(0.8, Math.max(0.25, v.react)); v.lineTop = Math.min(-12, Math.max(-32, v.lineTop)); v.pressH = Math.min(20, Math.max(-22, v.pressH)); v.gap = Math.min(3.2, Math.max(1, v.gap)); v.vAmp = Math.min(0.4, Math.max(0.12, v.vAmp)); v.foul = Math.min(0.7, v.foul); v.zone = Math.min(0.8, v.zone); v.openW = Math.min(0.9, v.openW); v.tight = Math.min(3.4, Math.max(1, v.tight))
      set(v); const a = measure(4, seed * 1000 + gen * 50); pop.push({ v, l: loss(a), a })
      if (Date.now() > end) break
    }
    pop.sort((x, y) => x.l - y.l)
    const top = pop.slice(0, 3), w = [0.5, 0.3, 0.2], nm = { ...mean }
    if (top.length === 3) for (const k of keys) nm[k] = top[0].v[k] * w[0] + top[1].v[k] * w[1] + top[2].v[k] * w[2]
    mean = nm; gen++; sig = Math.max(0.07, sig * 0.97)
    if (pop[0].l < bl * 1.0 || gen % 6 === 0) { bl = pop[0].l; best = { ...mean } }
    fs.writeFileSync(out, JSON.stringify({ gen, l: pop[0].l, best: mean, a: pop[0].a }))
    console.log(gen, pop.map(p => p.l.toFixed(0)).join(' '), Object.entries(pop[0].a).map(([k, v]) => k + (v as number).toFixed(k === 'goals' || k === 'xg' ? 2 : 0)).join(' '))
  }
}
