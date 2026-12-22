import { useState } from 'react'
import { commit, go, S, setTab, toast, useGame, W } from '../state/store'
import { act, comp, myFx, nextFx, today } from '../world/game'
import { ord, position } from '../world/life'
import { eur } from '../world/market'
import { compLabel, dateStr, sortTable, squad, windowDays, windowOpen } from '../world/season'
import type { Msg } from '../world/types'
import { Bar, Crest, Form, onCol, PFace, PRow, Seg, sheet, Sheet, Stat } from './bits'

export function MsgView({ m }: { m: Msg }) {
  useGame(); const w = W(), p = m.who > 0 ? w.P[m.who] : null, c = m.club >= 0 ? w.C[m.club] : null; if (!m.read) { m.read = 1 }
  return <div><div className="row" style={{ alignItems: 'flex-start', marginBottom: 12 }}>{p ? <PFace p={p} cls="L" /> : c ? <Crest c={c} s={52} /> : null}<div className="g"><h2>{m.title}</h2><div className="mu sm" style={{ marginTop: 5 }}>{m.from ? m.from + ' · ' : ''}{dateStr(m.day, m.yr)}</div></div></div>
    <p style={{ margin: '0 0 14px', fontSize: 16, lineHeight: 1.5 }}>{m.body}</p>
    {m.act?.done && <p className="ac b" style={{ margin: '0 0 14px' }}>{m.act.done}</p>}
    <div className="col">{m.act && !m.act.done && m.act.opts.map(o => <button key={o.e} className={'btn ' + (o === m.act!.opts[0] ? 'p' : '')} onClick={() => { const r = act(w, m.id, o.e); if (r) toast(r); commit(); if (m.act?.done) sheet(null) }}>{o.t}</button>)}
      {p && p.club !== -2 && <button className="btn o" onClick={() => { sheet(null); go('player', p.id) }}>View {p.l}</button>}</div></div>
}
export const openMsg = (m: Msg) => sheet(<Sheet close={() => { sheet(null); commit() }}><MsgView m={m} /></Sheet>)
const MRow = ({ m }: { m: Msg }) => { const w = W(), p = m.who > 0 ? w.P[m.who] : null, c = m.club >= 0 ? w.C[m.club] : null; return <button className="li" onClick={() => openMsg(m)}>{p ? <PFace p={p} /> : <span style={{ width: 40, display: 'grid', placeItems: 'center', flex: 'none' }}><Crest c={c ?? w.C[w.user]} s={32} /></span>}<div className="g"><div className={'el ' + (m.read ? '' : 'b')}>{m.title}</div><div className="mu sm el">{m.act && !m.act.done ? <span className="ac">Needs your answer</span> : m.act?.done || m.body}</div></div><span className="dm xs nw">{dateStr(m.day, m.yr)}</span>{!m.read && <i style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--ac)', flex: 'none' }} />}</button> }

export function Inbox() { useGame(); const w = W(), [t, T] = useState('all'), L = w.msg.filter(m => t === 'all' || (t === 'act' ? m.act && !m.act.done : t === 'scout' ? ['scout', 'youth'].includes(m.k) : ['bid', 'transfer', 'contract', 'job'].includes(m.k))); return <><Seg v={t} set={T} o={[['all', 'All'], ['act', 'To answer'], ['scout', 'Scouts'], ['deal', 'Transfers']]} /><div className="pn t">{L.slice(0, 60).map(m => <MRow key={m.id} m={m} />)}{!L.length && <p className="mu ct" style={{ padding: 22 }}>Nothing here right now.</p>}</div></> }

export function Home() {
  useGame(); const w = W(), c = w.C[w.user], f = nextFx(w), lg = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, T = sortTable(lg.table), pos = position(w, c), i0 = Math.max(0, Math.min(T.length - 5, pos - 3)), S0 = squad(w, c.id), out = S0.filter(p => p.inj > 0 || p.susp > 0), key = [...S0].filter(p => p.sq === 0).sort((a, b) => b.ovr - a.ovr)
  const o = f ? w.C[f.h === c.id ? f.a : f.h] : null, H = f ? w.C[f.h] : c, A = f ? w.C[f.a] : c, last = myFx(w).filter(x => x.done).slice(-1)[0], act0 = w.msg.filter(m => (m.act && !m.act.done) || !m.read), dd = f ? f.day - w.day : 0
  return <>
    {f && o && <button className="hero" style={{ '--h1': H.kit.a, '--h2': A.kit.a === H.kit.a ? A.kit.b : A.kit.a, width: '100%', display: 'block' } as any} onClick={() => (today(w) ? go('pre') : go('club', o.id))}>
      <div className="sm" style={{ opacity: 0.9 }}>{compLabel(comp(w, f), f)}</div><div className="row sb" style={{ margin: '14px 0 12px' }}><div className="ct g"><Crest c={H} s={56} /><h3 style={{ marginTop: 7 }}>{H.name}</h3></div><div className="ct"><div className="num" style={{ fontSize: 26 }}>{dd === 0 ? 'Today' : dd === 1 ? 'Tomorrow' : dateStr(f.day, w.yr)}</div><div className="xs" style={{ opacity: 0.85 }}>{f.h === c.id ? 'Home' : f.n ? 'Neutral ground' : 'Away'}</div></div><div className="ct g"><Crest c={A} s={56} /><h3 style={{ marginTop: 7 }}>{A.name}</h3></div></div>
      <div className="row sb"><Form f={H.form} /><Form f={A.form} /></div></button>}
    {act0.length > 0 && <div className="pn t">{act0.slice(0, 4).map(m => <MRow key={m.id} m={m} />)}<button className="li ac b" style={{ minHeight: 46, justifyContent: 'center' }} onClick={() => go('inbox')}>Open inbox</button></div>}
    <div className="pn"><div className="grid3"><Stat v={<>{pos}<small>{ord(pos)}</small></>} t={`Target ${c.aim}${ord(c.aim)}`} /><Stat v={eur(Math.max(0, c.budget))} t="Transfer budget" /><Stat v={windowOpen(w.day) ? `${windowDays(w.day)} days` : 'Closed'} t="Transfer window" c={windowOpen(w.day) ? 'good' : ''} /></div>
      <div className="grid2" style={{ marginTop: 14 }}><div><div className="row sb sm mu" style={{ marginBottom: 5 }}><span>Board</span><span>{Math.round(c.board)}%</span></div><Bar v={c.board} /></div><div><div className="row sb sm mu" style={{ marginBottom: 5 }}><span>Fans</span><span>{Math.round(c.fans)}%</span></div><Bar v={c.fans} /></div></div></div>
    {last && <button className="pn row" style={{ width: '100%' }} onClick={() => (S.report?.f.id === last.id ? go('report') : go('fx'))}><span className="mu sm g">Last result</span><Crest c={w.C[last.h]} s={26} /><span className="num" style={{ fontSize: 21 }}>{last.hs}-{last.as}{last.ph || last.pa ? <small className="mu"> ({last.ph}-{last.pa} p)</small> : ''}</span><Crest c={w.C[last.a]} s={26} /></button>}
    <div className="pn t"><h3 style={{ padding: '13px 12px 4px' }}>{lg.name}</h3><table><thead><tr><th /><th /><th>P</th><th>GD</th><th>Pts</th></tr></thead><tbody>{T.slice(i0, i0 + 5).map((r, i) => <tr key={r.t} className={r.t === c.id ? 'me' : ''} onClick={() => go('club', r.t)}><td>{i0 + i + 1}</td><td><span className="row" style={{ gap: 8 }}><Crest c={w.C[r.t]} s={22} />{w.C[r.t].name}</span></td><td>{r.p}</td><td>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td className="num">{r.pts}</td></tr>)}</tbody></table><button className="li ac b" style={{ minHeight: 46, justifyContent: 'center' }} onClick={() => setTab('world')}>Full table</button></div>
    {out.length > 0 && <div className="pn t"><h3 style={{ padding: '13px 12px 4px' }}>Unavailable</h3>{out.slice(0, 6).map(p => <PRow key={p.id} p={p} sub={p.inj > 0 ? `${p.injN}, back in about ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}` : `Suspended for ${p.susp} match${p.susp > 1 ? 'es' : ''}`} />)}</div>}
    <h3 style={{ margin: '18px 0 8px' }}>Your best players</h3><div className="hs">{key.slice(0, 6).map(p => <CardL key={p.id} id={p.id} />)}</div>
    <div className="pn"><h3>News</h3>{w.news.filter(n => n.k !== 'result').slice(0, 7).map((n, i) => <button key={i} className="row" style={{ width: '100%', padding: '9px 0', borderTop: i ? '1px solid var(--ln)' : 0 }} onClick={() => (n.p > 0 && w.P[n.p] ? go('player', n.p) : n.c >= 0 ? go('club', n.c) : 0)}><span className="g sm">{n.t}</span><span className="dm xs nw">{dateStr(n.day, n.yr)}</span></button>)}{!w.news.length && <p className="mu sm" style={{ margin: 0 }}>Quiet so far. Press Continue to start your season.</p>}</div>
  </>
}
import { Card } from './bits'
const CardL = ({ id }: { id: number }) => <Card p={W().P[id]} />
