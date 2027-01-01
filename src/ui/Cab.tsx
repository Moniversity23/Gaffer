import type { ReactNode } from 'react'
import { go, W } from '../state/store'
import { count, holder, type Spot, winners } from '../world/honours'
import { CROWN, YOUNG } from '../world/press'
import { seasonName } from '../world/season'
import { Crest, Ic, PFace, Sheet, sheet } from './bits'

export const Cup = ({ off, s = 26 }: { off?: boolean; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={off ? '#465063' : '#f2c14e'} aria-hidden="true"><path d="M6 3h12v3h3v3c0 2.500-1.700 4.300-4 4.800A6 6 0 0 1 13 17v2h4v2H7v-2h4v-2a6 6 0 0 1-4-3.200C4.700 13.300 3 11.500 3 9V6h3z" /></svg>
export const Crown = ({ s = 60 }: { s?: number }) => <svg width={s} height={s * 0.78} viewBox="0 0 100 78" aria-hidden="true"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b0" /><stop offset=".45" stopColor="#ffc62e" /><stop offset="1" stopColor="#c47f0a" /></linearGradient></defs><path d="M8 22 29 40 50 10 71 40 92 22 84 60H16z" fill="url(#cg)" stroke="#8f5c05" strokeWidth="1.500" strokeLinejoin="round" /><rect x="15" y="62" width="70" height="11" rx="3" fill="url(#cg)" stroke="#8f5c05" strokeWidth="1.500" /><g fill="#fff6d2" stroke="#8f5c05"><circle cx="8" cy="19" r="5" /><circle cx="50" cy="7" r="5.500" /><circle cx="92" cy="19" r="5" /></g><g><circle cx="50" cy="67.500" r="3.200" fill="#e2434f" /><circle cx="32" cy="67.500" r="2.600" fill="#2b86ff" /><circle cx="68" cy="67.500" r="2.600" fill="#2b86ff" /></g></svg>
/** the young player's silver star */
export const Star = ({ s = 60 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".5" stopColor="#c9d8ea" /><stop offset="1" stopColor="#7d93ae" /></linearGradient></defs><path d="M50 5 62 36l33 2-26 21 9 32-28-18-28 18 9-32L5 38l33-2z" fill="url(#sg)" stroke="#4d6480" strokeWidth="2" strokeLinejoin="round" /><path d="M50 40l9 11-9 11-9-11z" fill="#2f9df0" stroke="#0f5a96" strokeWidth="1.500" strokeLinejoin="round" /></svg>
const Prize = ({ n, s }: { n: string; s: number }) => (n === CROWN ? <span className="crn" style={{ height: s }}><Crown s={s * 1.18} /></span> : n === YOUNG ? <span className="crn" style={{ height: s }}><Star s={s * 1.04} /></span> : <Cup s={s} />)
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
const Head = ({ n, sub }: { n: string; sub: string }) => <div className="yhx"><Prize n={n} s={58} /><h2>{n}</h2><p>{sub}</p></div>
const show = (n: ReactNode) => sheet(<Sheet close={() => sheet(null)}>{n}</Sheet>), leave = (f: () => void) => () => { sheet(null); f() }

/** every year it was won, with the club and, for an award, the man */
export function Years({ s }: { s: Spot }) {
  const w = W(), k = count(s), clubs = new Set(s.L.map(x => x.club)).size
  return <><Head n={s.n} sub={`Won ${times(k)}${clubs > 1 ? `, with ${clubs} clubs` : ''}`} /><div className="pn t">{s.L.map((x, i) => { const p = x.pid !== undefined ? w.P[x.pid] : null, c = w.C[x.club ?? -1]; return <button className="li" key={i} onClick={leave(() => (p ? go('player', p.id) : c && go('club', c.id)))}>{p ? <PFace p={p} /> : c ? <Crest c={c} s={36} /> : <Ic n="cal" s={26} />}<span className="g"><b className="el blk">{holder(w, x)}</b>{x.pid !== undefined && <small className="mu sm el blk">{[c?.name, x.x].filter(Boolean).join(' · ')}</small>}</span><b className="num yrn">{seasonName(x.yr)}</b></button> })}
    {!!s.old && <p className="mu sm" style={{ margin: 0, padding: '11px 13px 13px' }}>{s.L.length ? `And ${times(s.old)} before that` : `You won it ${times(s.old)}`}, in seasons the game did not write down. From now on it does.</p>}</div></>
}
/** the cabinet: one place for each trophy or award, ×3 under it when it was won three times, and a tap shows the years */
export const Cabinet = ({ L }: { L: Spot[] }) => <div className="cab">{L.map(s => { const k = count(s); return <button key={s.n} onClick={() => show(<Years s={s} />)} aria-label={`${s.n}, won ${times(k)}. Show the years`}><Prize n={s.n} s={46} /><b>{s.n}</b>{k > 1 ? <i className="num">×{k}</i> : <small>{s.L[0] ? seasonName(s.L[0].yr) : 'Won once'}</small>}</button> })}</div>

/** everybody who won it: one line for each, with the years and how many */
export function Roll({ s }: { s: Spot }) {
  const w = W(); return <><Head n={s.n} sub={`${s.L.length} season${s.L.length > 1 ? 's' : ''}, most wins first`} /><div className="pn t">{winners(s).map(x => { const p = x.pid !== undefined ? w.P[x.pid] : null; return <button className="li" key={`${x.pid}-${x.club}`} onClick={leave(() => (p ? go('player', p.id) : x.club !== undefined && go('club', x.club)))}>{p ? <PFace p={p} /> : w.C[x.club ?? -1] ? <Crest c={w.C[x.club!]} s={36} /> : <Ic n="cal" s={26} />}<span className="g"><b className="el blk">{holder(w, x)}</b><small className="mu sm blk">{x.yrs.map(seasonName).join(', ')}</small></span>{x.yrs.length > 1 && <b className="num tms">×{x.yrs.length}</b>}</button> })}</div></>
}
/** a prize the whole game plays for: its name once, and who holds it */
export const Prizes = ({ L }: { L: Spot[] }) => <>{L.map(s => { const x = s.L[0], w = W(), again = s.L.filter(y => (x.pid !== undefined ? y.pid === x.pid : y.club === x.club)).length; return <button className="li" key={s.n} onClick={() => show(<Roll s={s} />)}><span className="przi"><Prize n={s.n} s={30} /></span><span className="g"><b className="el blk">{s.n}</b><small className="mu sm el blk">{seasonName(x.yr)}: {holder(w, x)}</small></span>{again > 1 && <b className="num tms">×{again}</b>}<span className="rtn"><Ic n="chev" s={18} /></span></button> })}</>
