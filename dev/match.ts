import { Match } from '../src/engine/match'
import { mkTeam } from '../tools/fixture'
import { MatchView } from '../src/render/view'
import { makeLook } from '../src/render/identity'
const q = new URLSearchParams(location.search), G = ['nga', 'eng', 'jpn', 'por', 'spa', 'waf', 'nor', 'ita', 'fra', 'ger', 'ara', 'nld']
const N = 'Okafor Ashworth Tanaka Almeida Herrera Mensah Larsen Bianchi Diallo Keller Haddad Bakker'.split(' ')
const m = new Match({ seed: +(q.get('seed') ?? 5), teams: [mkTeam(78, 1, {}, 3, true), mkTeam(76, 2)], wet: 0.2, extraTime: false })
const v = new MatchView(document.getElementById('c') as HTMLCanvasElement)
const cast = (t: number) => m.set.teams[t].players.slice(0, 11).map((p, i) => ({ key: '' + p.id, name: N[(i + t * 5) % 12], num: i + 1, look: makeLook(100 * t + i, G[(i * 5 + t * 3) % 12], 19 + ((i * 7) % 15), p.height, p.weight), foot: (i % 4 === 0 ? 0 : 1) as 0 | 1, gk: i === 0, boots: ['#f4f4f4', '#ff4d00', '#d8ff00', '#111', '#00c2ff'][i % 5] }))
await v.build({ quality: q.get('q') ?? 'balanced', refLook: makeLook(9, 'eng', 40, 182, 78), stadium: { seed: +(q.get('st') ?? 3), cap: +(q.get('cap') ?? 58000), home: '#c8102e', home2: '#ffffff', away: '#6cabdd', name: 'Redcastle', fill: 0.96, seatA: '#a3142b', seatB: '#d9d9de', wet: 0.2 },
  kits: [{ a: '#c8102e', b: '#ffffff', c: '#ffffff', pat: 7, shorts: '#ffffff', socks: '#c8102e', num: '#ffffff' }, { a: '#6cabdd', b: '#1c2c5b', c: '#1c2c5b', pat: 0, shorts: '#ffffff', socks: '#6cabdd', num: '#14224a' }], gk: [{ a: '#e6d81c', b: '#111', c: '#111', pat: 0, shorts: '#e6d81c', socks: '#e6d81c', num: '#111' }, { a: '#1fbf62', b: '#111', c: '#111', pat: 0, shorts: '#1fbf62', socks: '#1fbf62', num: '#111' }], cast: [cast(0), cast(1)] }, () => {})
v.lineup(m.s.p.map(p => p.ref)); v.lift = +(q.get('lift') ?? 0)
if (q.get('cam')) v.setMode(q.get('cam') as any)
const T = +(q.get('t') ?? 60), want = q.get('ev'); let n = 0
while (n++ < 60 * 60 * 40) { m.step(); v.log.push(m); if (want ? m.ev.some(e => e.k === want) : n >= T * 60) break }
for (let i = 0; i < +(q.get('after') ?? 0.5) * 60; i++) { m.step(); v.log.push(m) }
if (q.get('sp')) v.special = { kind: q.get('sp') as any, t: 1, who: q.get('who') === 'g' ? m.ev.filter(e => e.k === (want ?? 'goal')).pop()!.p : +(q.get('who') ?? 9) }
if (q.get('ex')) { v.stadium.excite(0, 0.8); v.stadium.flare(1); for (let i = 0; i < 40; i++) v.stadium.update(i * 0.05, 0.05, v.cam) }
const t0 = performance.now(); v.render(v.log.time - +(q.get('back') ?? 0.4), 0.016); await new Promise(r => setTimeout(r, 600)); v.render(v.log.time - +(q.get('back') ?? 0.4), 0.016)
console.log('draws', v.R.info.render.calls, 'tris', v.R.info.render.triangles, (performance.now() - t0).toFixed(0)); requestAnimationFrame(() => { v.render(v.log.time - +(q.get('back') ?? 0.4), 0.016); document.title = 'ready' })
