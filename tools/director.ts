// runs whole matches through the match director without a screen: npx tsx tools/director.ts <mode> <n>
;(import.meta as any).env ??= { BASE_URL: './' }
import { Session, type ViewMode } from '../src/match/session'
import { FrameLog } from '../src/render/frames'
import { mkTeam } from './fixture'
export function stub() { const log = new FrameLog(18), b = new Float32Array(9); let cuts = 0; return { log, special: null as any, cuts: () => cuts, cut() { cuts++ }, lineup() {}, render(t: number) { if (log.n > 3) log.ball(t, b) }, ballPos: () => b, tag: () => null, stadium: { excite() {}, flare() {}, drawScreen() {}, goals: [{ strike() {} }, { strike() {} }] } } as any }
export function play(mode: ViewMode, seed: number, dt = 1 / 30, o: { ko?: boolean; speed?: number } = {}) {
  const set = { seed, teams: [mkTeam(75, 1, {}, 3, true), mkTeam(74, 2)] as any, wet: 0.1, extraTime: !!o.ko }, v = mode === 'text' || mode === 'instant' ? null : stub()
  const booth: any = { who: () => null, club: ['', ''], clubName: ['Home', 'Away'], home: 0 }; let s: Session, breaks = 0, goalsShown = 0, end = false; s = new Session(set, v, booth, i => (i < 0 ? '' : 'P' + s.m.s.p[i].ref)); s.speed = o.speed ?? 1
  s.onBreak = () => { breaks++ }; s.onEnd = () => { end = true }; s.onEvent = e => { if (e.k === 'goal') goalsShown++ }; s.begin(mode); let t = 0, n = 0; const st: Record<string, number> = {}, seq: string[] = []; let last = ''
  while (!end && n++ < 4e5) { s.frame(dt); t += dt; const p = s.phase; st[p] = (st[p] ?? 0) + dt; if (p !== last) { seq.push(`${s.clock()} ${p}`); last = p } if (p === 'break') s.resume(); const h = s.hud(); if (h.score[0] < 0 || h.score[1] < 0) throw new Error('negative score on screen'); if (!Number.isFinite((s as any).play)) throw new Error('lost the clock') }
  return { s, t, st, breaks, goalsShown, end, seq, frames: n }
}
if (process.argv[1]?.includes('director')) { const mode = (process.argv[2] ?? 'extended') as ViewMode; for (let i = 0; i < +(process.argv[3] ?? 2); i++) { const t0 = Date.now(), r = play(mode, 40 + i), T = r.s.m.s.tm; console.log(`${mode} seed ${40 + i}: ${T[0].score}-${T[1].score}, shown for ${(r.t / 60).toFixed(1)} min`, Object.entries(r.st).map(([k, v]) => `${k} ${v.toFixed(0)}s`).join(' '), `breaks ${r.breaks}, goals announced ${r.goalsShown}, feed ${r.s.feed.length}, ended ${r.end}, ${((Date.now() - t0) / 1000).toFixed(0)}s cpu`); if (process.argv[4]) console.log(r.seq.join(' | ')) } }
