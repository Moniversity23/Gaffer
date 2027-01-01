import { Fragment, useState } from 'react'
import { go, S, setTab, useGame, useSub, W } from '../state/store'
import { comp, myFx } from '../world/game'
import { compLabel, dateStr, groupTable, seasonName, sortTable } from '../world/season'
import { COUNTRY, type Comp, type Fixture, NATS, type Player, type Row } from '../world/types'
import { ord } from '../world/life'
import { awards, champions } from '../world/honours'
import { Crest, flag, H, Ic, Pick, PRow, Seg, Sheet, sheet } from './bits'
import { Cup, Prizes } from './Cab'
import { SUBS } from './subs'
import { LEAGUE, youth, youthPos } from '../world/youth'

export const Table = ({ T, me, hi = 0, lo = 0 }: { T: Row[]; me: number; hi?: number; lo?: number }) => { const w = W(); return <table><thead><tr><th /><th /><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr></thead><tbody>{T.map((r, i) => <tr key={r.t} className={r.t === me ? 'me' : ''} onClick={() => go('club', r.t)}><td style={{ boxShadow: i < hi ? 'inset 3px 0 var(--info)' : lo && i >= T.length - lo ? 'inset 3px 0 var(--bad)' : undefined }}>{i + 1}</td><td style={{ maxWidth: 118 }}><button className="row" style={{ gap: 7 }}><Crest c={w.C[r.t]} s={21} /><span className="el">{w.C[r.t].name}</span></button></td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td className="num">{r.pts}</td></tr>)}</tbody></table> }
export const FxRow = ({ f, label }: { f: Fixture; label?: string }) => { const w = W(), u = f.h === w.user || f.a === w.user, r = !f.done || !u ? '' : (f.hs - f.as) * (f.h === w.user ? 1 : -1); return <button className="li" style={{ minHeight: 50 }} onClick={() => (S.report?.f.id === f.id ? go('report') : go('club', f.h === w.user ? f.a : f.h))}><span className="dm xs nw" style={{ width: 44 }}>{dateStr(f.day, w.yr)}</span><div className="g"><div className="row" style={{ gap: 6 }}><span className={'g r el ' + (f.h === w.user ? 'b' : '')}>{w.C[f.h].name}</span><Crest c={w.C[f.h]} s={20} /><span className={'num ct ' + (r === '' ? '' : r > 0 ? 'good' : r < 0 ? 'bad' : 'warn')} style={{ minWidth: 38, fontSize: 17 }}>{f.done ? `${f.hs}-${f.as}` : 'v'}</span><Crest c={w.C[f.a]} s={20} /><span className={'g el ' + (f.a === w.user ? 'b' : '')}>{w.C[f.a].name}</span></div>{label && <div className="dm xs ct el">{label}{f.ph || f.pa ? ` (${f.ph}-${f.pa} on penalties)` : ''}</div>}</div></button> }
const Top = ({ L, f, n }: { L: Player[]; f: (p: Player) => number; n: string }) => { const R = [...L].sort((a, b) => f(b) - f(a) || b.ovr - a.ovr).slice(0, 8).filter(p => f(p) > 0), show = (v: number) => (Number.isInteger(v) ? v : v.toFixed(2)); return R.length ? <div className="pn t tp"><h3>{n}</h3>{R.map((p, i) => <PRow key={p.id} p={p} right={<span className={'num tpn' + (i ? '' : ' one')}>{show(f(p))}</span>} />)}</div> : null }
const Zone = ({ c, t }: { c: string; t: string }) => <span><i style={{ background: c }} />{t}</span>
function CompView({ c }: { c: Comp }) {
  const w = W(), [t, T] = useState('t'), L = w.fx.filter(f => f.c === c.id), ts = new Set(c.teams), P = w.P.filter(p => p && ts.has(p.club) && p.st.ap > 0), lg = c.k === 'league', cur = L.filter(f => f.done).slice(-1)[0]?.r ?? 0, [r, R] = useState(Math.min(cur, Math.max(0, ...L.map(f => f.r)))), cc = lg && c.tier === 1 ? 4 : lg ? 3 : 0
  return <><Seg v={t} set={T} o={[['t', lg ? 'Table' : 'Rounds'], ['f', 'Fixtures'], ['s', 'Players']]} />
    {t === 't' && lg && <><div className="pn t"><Table T={sortTable(c.table)} me={w.user} hi={cc} lo={c.tier === 1 ? 3 : 0} /></div><div className="zn">{c.tier === 1 ? <><Zone c="var(--info)" t="World Champions Cup, by nation ranking" /><Zone c="var(--bad)" t="Relegation" /></> : <Zone c="var(--info)" t="Promotion" />}</div></>}
    {t === 't' && !lg && <>{c.groups.map((_, i) => <div className="pn t" key={i}><h3>Group {String.fromCharCode(65 + i)}</h3><Table T={groupTable(w, c, i)} me={w.user} hi={2} /></div>)}{[...new Set(L.filter(f => f.ko).map(f => f.r))].sort((a, b) => b - a).map(x => <Fragment key={x}><H>{c.rounds[x] ?? `Round ${x + 1}`}</H><div className="pn t">{L.filter(f => f.r === x && f.ko).slice(0, 32).map(f => <FxRow key={f.id} f={f} label={f.ph || f.pa ? ' ' : undefined} />)}</div></Fragment>)}{!L.length && <p className="mu ct">The draw has not been made yet.</p>}</>}
    {t === 'f' && <><div className="pgr"><button className="btn s" aria-label="Earlier" disabled={r <= 0} onClick={() => R(r - 1)}><Ic n="back" s={20} /></button><b>{lg ? `Matchday ${r + 1}` : c.rounds[r] ?? `Round ${r + 1}`}</b><button className="btn s" disabled={r >= Math.max(...L.map(f => f.r))} onClick={() => R(r + 1)} aria-label="Later"><Ic n="arr" s={20} /></button></div><div className="pn t">{L.filter(f => f.r === r).map(f => <FxRow key={f.id} f={f} />)}</div></>}
    {t === 's' && <><Top L={P} n="Goals this season" f={p => p.st.g} /><Top L={P} n="Assists" f={p => p.st.as} /><Top L={P} n="Clean sheets" f={p => p.st.cs} /><Top L={P.filter(p => p.st.ap >= 5)} n="Average rating" f={p => Math.round((p.st.rt / p.st.ap) * 100) / 100} /></>}</>
}
export function MyFixtures() { useGame(); const w = W(), L = myFx(w); return <div className="pn t">{L.map(f => <FxRow key={f.id} f={f} label={compLabel(comp(w, f), f)} />)}</div> }
function Rankings() {
  const w = W(), nt = Object.entries(w.ntr).sort((a, b) => b[1] - a[1]), co = Object.entries(w.coef).sort((a, b) => b[1] - a[1])
  return <><div className="pn t"><h3>National teams</h3><table><tbody>{nt.slice(0, 24).map(([n, v], i) => <tr key={n}><td>{i + 1}</td><td>{flag(n)} {COUNTRY[n]?.[0]}</td><td className="num">{Math.round(v)}</td></tr>)}</tbody></table></div><div className="pn t"><h3>League strength</h3><table><tbody>{co.map(([n, v], i) => <tr key={n}><td>{i + 1}</td><td>{flag(n)} {NATS[n as 'ENG'].l1}</td><td className="num">{v.toFixed(1)}</td></tr>)}</tbody></table></div>{w.intl.length > 0 && <div className="pn"><h3>Nations Cup winners</h3>{w.intl.map((x, i) => <div className="row sb" key={i} style={{ padding: '6px 0' }}><span className="mu">{seasonName(x.yr)}</span><span className="b">{flag(x.win)} {COUNTRY[x.win][0]}</span></div>)}</div>}</>
}
export function Past() { const w = W(), A = awards(w), C = champions(w), rest = C.filter(x => Object.entries(NATS).some(([k, n]) => k !== w.C[w.user].nat && [n.l1, n.l2, n.cup].includes(x.n))), own = C.filter(x => !rest.includes(x)); return <>{A.length > 0 && <div className="pn t"><h3>Awards</h3><Prizes L={A} /></div>}<div className="pn t"><h3>Champions</h3><Prizes L={own} />{!C.length && <p className="mu sm ct" style={{ padding: 16, margin: 0 }}>Nobody has lifted a trophy yet. That is your job.</p>}</div>{rest.length > 0 && <div className="pn t"><h3>In other countries</h3><Prizes L={rest} /></div>}</> }
const badge = (c: Comp) => (c.k === 'league' ? <Ic n="list" s={23} /> : <Cup s={26} />)
/** where you stand in a competition, in a few words */
const stand = (c: Comp) => { const w = W(); if (c.k === 'league') { const n = sortTable(c.table).findIndex(r => r.t === w.user) + 1; return n ? `You are ${n}${ord(n)} of ${c.teams.length}` : `${c.teams.length} clubs` } const f = w.fx.filter(f => f.c === c.id && (f.h === w.user || f.a === w.user)), x = f.find(f => !f.done); return x ? `Next: ${dateStr(x.day, w.yr)}` : f.length ? 'Your run is over' : `${c.teams.length} clubs` }
function Choose({ id, set, mine, rest }: { id: number; set: (n: number) => void; mine: Comp[]; rest: Comp[] }) {
  const Row = ({ c }: { c: Comp }) => <button className={'li' + (c.id === id ? ' sel' : '')} onClick={() => { sheet(null); set(c.id) }}><span className="ict">{badge(c)}</span><span className="g"><b className="el" style={{ display: 'block' }}>{c.name}</b><small className="mu">{stand(c)}</small></span>{c.id === id && <Ic n="check" s={20} />}</button>
  return <><h2 style={{ marginBottom: 12 }}>Choose a competition</h2>{mine.length > 0 && <><H>Yours</H><div className="pn t">{mine.map(c => <Row key={c.id} c={c} />)}</div></>}<H>Around the world</H><div className="pn t">{rest.map(c => <Row key={c.id} c={c} />)}</div></>
}
/** your youth team plays a league of its own: where it stands, and the way there */
export const toYouth = (t: 'team' | 'st' | 'lg') => { S.sub = { ...S.sub, youth: t }; setTab('squad', 'acad') }
function YouthRow() {
  const w = W(), y = youth(w); if (!y) return null; const n = youthPos(w, y), p = y.rd > 0
  return <Pick to ic={<Ic n="acad" s={23} />} n={LEAGUE} t={y.win === w.user ? 'Your youth team are the champions' : p ? `Your youth team is ${n}${ord(n)} of ${y.table.length}` : 'Your youth team starts soon'} onClick={() => toYouth('lg')} />
}
let last: { w: unknown; id: number } | null = null
export function Comps() {
  useGame(); const w = W(), mine = w.comps.filter(c => c.k !== 'friendly' && c.teams.includes(w.user)), rest = w.comps.filter(c => c.k !== 'friendly' && !mine.includes(c)), [id, set] = useState(last?.w === w ? last.id : mine[0]?.id ?? 0), sId = (n: number) => { last = { w, id: n }; set(n) }, c = w.comps[id], [t, T] = useSub('world', 'c')
  return <><Seg v={t} set={T} o={SUBS.world} />
    {t === 'fx' ? <MyFixtures /> : t === 'rank' ? <Rankings /> : t === 'past' ? <Past /> : c && <><Pick ic={badge(c)} n={c.name} t={stand(c)} onClick={() => sheet(<Sheet close={() => sheet(null)}><Choose id={id} set={sId} mine={mine} rest={rest} /></Sheet>)} /><CompView key={id} c={c} /><YouthRow /></>}</>
}
