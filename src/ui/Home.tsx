import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { prep } from '../render/portraits'
import { commit, go, S, setTab, toast, useGame, W } from '../state/store'
import { act, comp, myFx, nextFx, today } from '../world/game'
import { ord, position } from '../world/life'
import { aims, inForm, level, odds, points, tip } from '../world/progress'
import { compLabel, dateStr, sortTable, squad } from '../world/season'
import type { Msg, Player } from '../world/types'
import { Bar, Crest, Face, Form, HeroShot, Ic, kitOf, Mini, PFace, PRow, Seg, sheet, Sheet } from './bits'
import { Contracts, DealsBox } from './Deals'
import { FoeCard, FoeFace } from './Foe'
import { hh, onNow, waiting } from '../world/deadline'
import { Opinion, Tips } from './Help'
import { mate } from '../world/help'
import { race } from '../world/press'
import { RescueCard } from './Rescue'
import { Level, Money, Tiles } from './Shell'

export function MsgView({ m }: { m: Msg }) {
  useGame(); const w = W(), p = m.who > 0 ? w.P[m.who] : null, c = m.club >= 0 ? w.C[m.club] : null; if (!m.read) { m.read = 1 }
  return <div><div className="row" style={{ alignItems: 'flex-start', marginBottom: 12 }}>{p ? <PFace p={p} cls="L" /> : m.k === 'foe' && w.foe?.name === m.from ? <FoeFace /> : c ? <Crest c={c} s={52} /> : null}<div className="g"><h2>{m.title}</h2><div className="mu sm" style={{ marginTop: 5 }}>{m.from ? m.from + ' · ' : ''}{dateStr(m.day, m.yr)}</div></div></div>
    <p style={{ margin: '0 0 14px', fontSize: 16, lineHeight: 1.5 }}>{m.body}</p>
    {m.act?.done && <p className="ac b" style={{ margin: '0 0 14px' }}>{m.act.done}</p>}
    <Opinion m={m} />
    <div className="col">{m.act && !m.act.done && m.act.opts.map(o => <button key={o.e} className={'btn ' + (o === m.act!.opts[0] ? 'p' : '')} onClick={() => { if (o.e === 'open' && m.act!.k === 'deals') { sheet(null); go('deals'); return } if (o.e === 'press' || o.e === 'show') { sheet(null); go(o.e === 'press' ? 'room' : 'night', m.id); return } const r = act(w, m.id, o.e); if (r) toast(r); commit(); if (m.act?.done) sheet(null) }}>{o.t}</button>)}
      {m.act?.done && m.act.k === 'night' && race(w, m.act.d.y ? 1 : 0)?.out && race(w, m.act.d.y ? 1 : 0)!.yr === m.yr && w.yr === m.yr && <button className="btn" onClick={() => { sheet(null); go('night', m.id) }}>See the votes</button>}
      {m.k === 'youth' && m.act?.k !== 'deals' && <button className="btn o" onClick={() => { sheet(null); S.sub = { ...S.sub, youth: /awards/.test(m.title) ? 'st' : 'team' }; commit(); setTab('squad', 'acad') }}>{/awards/.test(m.title) ? 'Open the youth stats' : 'Open the youth team'}</button>}
      {p && p.club !== -2 && <button className="btn o" onClick={() => { sheet(null); go('player', p.id) }}>View {p.l}</button>}{m.k === 'foe' && w.foe && <button className="btn o" onClick={() => { sheet(null); go('foe') }}>You and {w.foe.name}</button>}</div></div>
}
export const openMsg = (m: Msg) => sheet(<Sheet close={() => { sheet(null); commit() }}><MsgView m={m} /></Sheet>)
const MRow = ({ m }: { m: Msg }) => { const w = W(), p = m.who > 0 ? w.P[m.who] : null, c = m.club >= 0 ? w.C[m.club] : null; return <button className="li" onClick={() => openMsg(m)}>{p ? <PFace p={p} /> : <span style={{ width: 40, display: 'grid', placeItems: 'center', flex: 'none' }}><Crest c={c ?? w.C[w.user]} s={32} /></span>}<div className="g"><div className={'el ' + (m.read ? '' : 'b')}>{m.title}</div><div className="mu sm el">{m.act && !m.act.done ? <span className="ac">Needs your answer</span> : m.act?.done || m.body}</div></div><span className="dm xs nw">{dateStr(m.day, m.yr)}</span>{!m.read && <i style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--ac)', flex: 'none' }} />}</button> }

export function Inbox() { useGame(); const w = W(), [t, T] = useState(S.stack[S.stack.length - 1]?.tab ?? 'all'), L = w.msg.filter(m => t === 'all' || (t === 'act' ? m.act && !m.act.done : t === 'scout' ? ['scout', 'youth'].includes(m.k) : ['bid', 'transfer', 'contract', 'job'].includes(m.k))); return <><Seg v={t} set={T} o={[['all', 'All'], ['act', 'To answer'], ['scout', 'Scouts'], ['deal', 'Transfers'], ['con', 'Contracts']]} />{t === 'con' ? <Contracts /> : <div className="pn t">{L.slice(0, 60).map(m => <MRow key={m.id} m={m} />)}{!L.length && <p className="mu ct" style={{ padding: 22 }}>Nothing here right now.</p>}</div>}</> }


type N = { day: number; yr: number; t: string; k: string; c: number; p: number }
const openNews = (n: N, el = false) => { const w = W(); if (n.p > 0 && w.P[n.p]) go('player', n.p); else if (n.c >= 0) go('club', n.c); else if (el) go('news') }
const NewsPic = ({ n, cls = '' }: { n: N; cls?: string }) => { const w = W(), p = n.p > 0 ? w.P[n.p] : null; return p ? <PFace p={p} cls={cls} big={!!cls} /> : <span className={'face crst ' + cls}>{n.c >= 0 ? <Crest c={w.C[n.c]} s={cls ? 62 : 32} /> : <Ic n="ball" s={cls ? 44 : 24} />}</span> }
export function News() { useGame(); const w = W(), [t, T] = useState('all'), L = w.news.filter(n => t === 'all' || (t === 'club' ? n.c === w.user : t === 'transfer' ? n.k === 'transfer' : n.k === 'result')); return <><Seg v={t} set={T} o={[['all', 'All'], ['club', 'Your club'], ['transfer', 'Transfers'], ['result', 'Results']]} /><div className="pn t">{L.slice(0, 60).map((n, i) => <button key={i} className="li" disabled={!(n.p > 0 && w.P[n.p]) && n.c < 0} onClick={() => openNews(n)}><NewsPic n={n} /><span className="g sm">{n.t}</span><span className="dm xs nw">{dateStr(n.day, n.yr)}</span></button>)}{!L.length && <p className="mu ct" style={{ padding: 22 }}>Quiet so far.</p>}</div></> }
const ago = (n: N) => { const w = W(), d = (w.yr - n.yr) * 364 + w.day - n.day; return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 14 ? `${d} days ago` : dateStr(n.day, n.yr) }

const Box = ({ t, c = '', more, on, children }: { t: ReactNode; c?: string; more?: string; on?: () => void; children: ReactNode }) => <section className={'bx ' + c}><div className="bh"><h3>{t}</h3>{on && <button onClick={on}>{more ?? 'See all'} <Ic n="arr" s={15} /></button>}</div>{children}</section>
/** points after every match, climbing */
function Climb({ L }: { L: number[] }) {
  const W0 = 260, H0 = 84, top = Math.max(3, L[L.length - 1] ?? 3), P = [0, ...L].map((v, i, a) => [6 + (i / Math.max(1, a.length - 1)) * (W0 - 14), H0 - 7 - (v / top) * (H0 - 16)]), step = Math.ceil(P.length / 12)
  return <svg className="climb" viewBox={`0 0 ${W0} ${H0}`} role="img" aria-label={`${L[L.length - 1] ?? 0} points from ${L.length} matches`}>{L.length > 0 && <><path d={'M' + P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + `V${H0}H6z`} fill="url(#cg)" /><defs><linearGradient id="cg" x2="0" y2="1"><stop stopColor="#27d35c" stopOpacity=".28" /><stop offset="1" stopColor="#27d35c" stopOpacity="0" /></linearGradient></defs><path d={'M' + P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')} fill="none" stroke="#27d35c" strokeWidth="2.4" strokeLinejoin="round" />{P.map((p, i) => (P.length - 1 - i) % step === 0 && <circle key={i} cx={p[0]} cy={p[1]} r="3.4" fill="#27d35c" />)}</>}</svg>
}
const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <span key={i} className={i <= n ? 'y' : ''}><Ic n="star" s={16} /></span>)}</span>

function NextMatch({ play }: { play: () => void }) {
  const w = W(), f = nextFx(w), c = w.C[w.user], k = f ? `${f.id}:${w.day}:${c.xi.join()}:${JSON.stringify(c.tac)}` : '', o3 = useMemo(() => (f ? odds(w, f) : null), [k])
  if (!f || !o3) return <section className="bx nm"><div className="bh"><h3><span className="gold"><Ic n="world" s={22} /></span> Next Match</h3></div><p className="mu">The season is over. Continue to start the next one.</p></section>
  const H = w.C[f.h], A = w.C[f.a], opp = f.h === c.id ? A : H, cm = comp(w, f), dd = f.day - w.day, rounds = cm.k === 'league' ? Math.max(...w.fx.filter(x => x.c === f.c).map(x => x.r)) + 1 : 0, t = tip(opp), Side = (x: typeof H) => <button className="tm" onClick={() => go('club', x.id)}><Crest c={x} s={66} /><b>{x.name}</b><Form f={x.form} /></button>
  return <section className="bx nm"><div className="bh"><h3><span className="gold"><Ic n="world" s={24} /></span> Next Match</h3><span className="chip">{dd <= 0 ? 'Today' : dd === 1 ? 'Tomorrow' : `In ${dd} days`}</span></div>
    <div className="vs">{Side(H)}<span className="v">VS</span>{Side(A)}</div>
    <div className="inf"><div>{cm.k === 'league' ? <>{cm.name} • Matchday {f.r + 1}{rounds ? ` of ${rounds}` : ''}</> : compLabel(cm, f).replace(' · ', ' • ')}</div><div><Ic n="stad" s={17} />{f.n ? 'Neutral ground' : H.ground}</div><div><Ic n="cal" s={16} />{dateStr(f.day, w.yr, true)} • {f.n ? 'Neutral' : f.h === c.id ? 'Home' : 'Away'}</div></div>
    <div className="odds" role="img" aria-label={`Win ${o3[0]}%, draw ${o3[1]}%, lose ${o3[2]}%`}><div className="ob"><i style={{ width: o3[0] + '%' }} /><i style={{ width: o3[1] + '%' }} /><i style={{ width: o3[2] + '%' }} /></div><div className="ol"><span>Win {o3[0]}%</span><span>Draw {o3[1]}%</span><span>Lose {o3[2]}%</span></div></div>
    <p className="tip"><b>{t.see}</b> {t.so}</p>
    <button className="btn blue full" onClick={() => (today(w) ? go('pre') : go('prep'))}>Prepare for Match <Ic n="arr" s={18} /></button>{void play}</section>
}

export function Home({ play }: { play: () => void }) {
  useGame(); const w = W(), c = w.C[w.user], m = w.me, lg = w.comps.find(x => x.k === 'league' && x.teams.includes(c.id))!, T = sortTable(lg.table), pos = position(w, c), i0 = Math.max(0, Math.min(T.length - 5, pos - 3)), S0 = squad(w, c.id), out = S0.filter(p => p.inj > 0 || p.susp > 0), key = S0.filter(p => p.sq !== 2).sort((a, b) => b.ovr - a.ovr)
  const L = points(w), mine = T.find(r => r.t === c.id)!, total = (lg.teams.length - 1) * 2, star = inForm(w), who: Player | undefined = star?.p ?? key[0], stars = star ? Math.max(1, Math.min(5, Math.round((star.av - 5.4) * 1.7))) : 0, kids = S0.filter(p => p.sq === 2).sort((a, b) => b.pot - a.pot).slice(0, 3)
  const hero = key.filter(p => p.pos !== 'GK' && p.inj <= 0).slice(0, 3), news = (w.news.find(n => n.c === c.id && n.k !== 'result') ?? w.news.find(n => n.k !== 'result') ?? w.news[0]) as N | undefined, sc = w.staff.filter(s => s.kind === 'scout'), busy = sc.filter(s => s.job).length, asks = (x: (typeof w.msg)[number]) => !!x.act && !x.act.done, act0 = [...w.msg.filter(asks), ...w.msg.filter(x => !asks(x) && !x.read)], last = myFx(w).filter(x => x.done).slice(-1)[0], A = aims(w), lv = level(m.xp), nA = Object.values(w.acad).filter(x => x > 0).length
  // while you read this page, take the pictures the squad page will ask for
  useEffect(() => { const t = setTimeout(() => { const n = nextFx(w), o = n && w.C[n.h === c.id ? n.a : n.h]; prep([...key, ...(o ? o.xi.map(i => w.P[i]).filter(Boolean) : [])].map(p => [p, kitOf(p)])) }, 2500); return () => clearTimeout(t) }, [w.day])
  return <div className="hm">
    <div className="strip"><Level /><Money /></div>
    <div className="top3"><div className="stage"><h1 className="slog"><span>Dream Big.</span><span className="y">Manage Better.</span><svg viewBox="0 0 300 16" aria-hidden="true"><path d="M4 11C90 3 190 2 296 5M60 14c60-5 130-7 190-6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg></h1><div className="men3">{hero[1] && <HeroShot p={hero[1]} cls="l" />}{hero[2] && <HeroShot p={hero[2]} cls="r" />}{hero[0] && <HeroShot p={hero[0]} cls="m" />}</div></div><NextMatch play={play} /></div>
    {onNow(w) && <button className="pn row ddb" onClick={() => go('dead')}><span className="num">{hh(w.dd!.h)}</span><span className="g"><b>It is deadline day</b><small>{waiting(w) ? `${waiting(w)} waiting for your answer` : 'The window shuts at 23:00'}</small></span><Ic n="arr" s={20} /></button>}
    <RescueCard />
    <DealsBox />
    {act0.length > 0 && <Box t="Waiting for you" c="t askb" more="Open inbox" on={() => go('inbox')}>{act0.slice(0, 3).map(x => <MRow key={x.id} m={x} />)}</Box>}
    <Box t={mate(w) ? `${mate(w)!.name}, your assistant` : 'Your assistant'} c="asb" more={mate(w) ? 'Instructions' : 'Find one'} on={() => (mate(w) ? go('ask') : setTab('club', 'staff'))}><Tips n={3} /></Box>
    {w.foe && <Box t="Your rival" c="fob"><FoeCard /></Box>}
    <div className="r1">
      <Box t="Manager Status" c="ms"><button className="mst" onClick={() => setTab('club', 'car')}><Face p={{ id: m.seed, grp: m.grp, age: m.age, h: 181, w: 80 }} kit={{ a: '#1b2230', b: '#1b2230', c: '#e9edf3', pat: 0, shorts: '#111', socks: '#111', num: '#fff' }} cls="G" big /><span className="g"><b className="nm1">{m.name}</b><small>Manager, level {lv.n}</small><span className="tro"><span className="gold"><Ic n="world" s={20} /></span>Trophies: {m.tro.length}</span></span><span className="hex"><svg viewBox="0 0 60 66" aria-hidden="true"><path d="M30 3 56 17.500v31L30 63 4 48.500v-31z" fill="url(#hx)" stroke="#6cf09a" strokeWidth="2.500" strokeLinejoin="round" /><defs><linearGradient id="hx" x2="0" y2="1"><stop stopColor="#25b052" /><stop offset="1" stopColor="#0c5a28" /></linearGradient></defs></svg><b>{Math.round(m.rep)}</b><small>Manager Rating</small></span></button></Box>
      <Box t="Team Performance" c="tp" more="Table" on={() => setTab('world')}><div className="tpb"><div className="ps"><b>{mine.p ? <>{pos}<sup>{ord(pos)}</sup></> : '–'}</b><small>{lg.name}</small></div>{L.length ? <Climb L={L} /> : <p className="mu sm g" style={{ margin: 0 }}>Your points climb here once the league starts.</p>}<div className="pts"><span><b>{mine.pts}</b> Pts</span><small>{mine.p} of {total} matches</small></div></div><div className="mdb"><i style={{ width: (mine.p / total) * 100 + '%' }} /></div></Box>
      <Box t={star ? 'Player of the Month' : 'Star Player'} c="pm">{who && <button className="pmb" onClick={() => go('player', who.id)}><span className="pf"><PFace p={who} cls="P" big /></span><span className="g"><b className="nm1">{who.f}<br />{who.l}</b><span className="row" style={{ gap: 8, margin: '6px 0' }}><span className="ovp">{who.ovr}</span><span className="mu b">{who.pos}</span></span>{star ? <><Stars n={stars} /><small>{star.av.toFixed(1)} average{star.n > 1 ? `, last ${star.n}` : ''}</small></> : <small>Your highest rated man</small>}</span></button>}</Box>
      <Box t="Latest News" c="ln" on={() => go('news')}>{news ? <button className="nwb" onClick={() => openNews(news, true)}><NewsPic n={news} cls="N" /><span className="g"><b>{news.t}</b><small>{ago(news)}</small></span></button> : <p className="mu sm">Quiet so far. Continue your career to make some.</p>}</Box>
    </div>
    <div className="r2">
      <Box t="Squad" c="sq" on={() => setTab('squad', 'list')}><div className="rail">{key.slice(0, 12).map(p => <Mini key={p.id} p={p} />)}</div></Box>
      <Box t={<><span className="rnd"><Ic n="acad" s={17} /></span> International Academy</>} c="ia"><div className="art kids">{kids.map((p, i) => <span key={p.id} className={'k' + i}><PFace p={p} cls="K" big /></span>)}</div><p>Develop global talent and discover the next star.</p><small>{nA} of 5 academies open, {S0.filter(p => p.sq === 2).length} youngsters</small><button className="btn blue s" onClick={() => setTab('squad', 'acad')}>Explore Academy <Ic n="arr" s={16} /></button></Box>
      <Box t={<><span className="rnd g2"><Ic n="scout" s={17} /></span> Scout Network</>} c="sn"><svg className="art globe" viewBox="0 0 160 160" aria-hidden="true"><g fill="none" stroke="#3f8cff" strokeWidth="1.200"><circle cx="80" cy="80" r="70" /><ellipse cx="80" cy="80" rx="28" ry="70" /><ellipse cx="80" cy="80" rx="54" ry="70" /><path d="M10 80h140M20 44h120M20 116h120" /></g><path d="M52 58Q84 20 112 62M112 62Q124 92 96 112M52 58Q46 92 96 112" fill="none" stroke="#ffc62e" strokeWidth="1.600" strokeDasharray="4 4" />{[[52, 58], [112, 62], [96, 112]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="8" fill="#ffc62e" opacity=".22" /><circle cx={x} cy={y} r="3.600" fill="#ffc62e" /></g>)}</svg><p>Send scouts worldwide for top talent.</p><small>{sc.length ? `${busy} of ${sc.length} scout${sc.length > 1 ? 's' : ''} out looking` : 'No scouts yet. Hire one under Staff.'}</small><button className="btn blue s" onClick={() => (sc.length ? setTab('market', 'scout') : setTab('club', 'staff'))}>{sc.length ? 'Send Scouts' : 'Hire a Scout'} <Ic n="arr" s={16} /></button></Box>
    </div>
    <div className="tgrid"><Tiles onPlay={play} /></div>
    <div className="r3">
      <Box t="Board Objectives" c="bo">{A.map(a => <div className="aim" key={a.t}><span className={'tk1 ' + (a.ok ? 'y' : '')}>{a.ok && <Ic n="check" s={13} />}</span><div className="g"><div className="row sb"><b>{a.t}</b><small>{a.s}</small></div><Bar v={a.v} c={a.ok ? 'var(--good)' : 'var(--warn)'} /></div></div>)}<div className="grid2" style={{ marginTop: 14 }}><div><div className="row sb sm mu" style={{ marginBottom: 5 }}><span>Board trust</span><span>{Math.round(c.board)}%</span></div><Bar v={c.board} /></div><div><div className="row sb sm mu" style={{ marginBottom: 5 }}><span>Fans</span><span>{Math.round(c.fans)}%</span></div><Bar v={c.fans} /></div></div></Box>
      <Box t={lg.name} c="t" more="Full table" on={() => setTab('world')}><table><thead><tr><th /><th /><th>P</th><th>GD</th><th>Pts</th></tr></thead><tbody>{T.slice(i0, i0 + 5).map((r, i) => <tr key={r.t} className={r.t === c.id ? 'me' : ''} onClick={() => go('club', r.t)}><td>{i0 + i + 1}</td><td><button className="row" style={{ gap: 8 }}><Crest c={w.C[r.t]} s={22} />{w.C[r.t].name}</button></td><td>{r.p}</td><td>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td className="num">{r.pts}</td></tr>)}</tbody></table></Box>
      <div className="stk">{last && <Box t="Last Result" more="Fixtures" on={() => go('fx')}><button className="row lr" onClick={() => (S.report?.f.id === last.id ? go('report') : go('fx'))}><span className="g el r">{w.C[last.h].name}</span><Crest c={w.C[last.h]} s={26} /><span className="num" style={{ fontSize: 23 }}>{last.hs}-{last.as}{last.ph || last.pa ? <small className="mu"> ({last.ph}-{last.pa} p)</small> : ''}</span><Crest c={w.C[last.a]} s={26} /><span className="g el">{w.C[last.a].name}</span></button></Box>}
        <Box t="Unavailable" c="t">{out.slice(0, 4).map(p => <PRow key={p.id} p={p} sub={p.inj > 0 ? `${p.injN}, back in about ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}` : `Suspended for ${p.susp} match${p.susp > 1 ? 'es' : ''}`} />)}{!out.length && <p className="mu sm" style={{ padding: '0 14px 14px', margin: 0 }}>Everyone is fit and free to play.</p>}</Box></div>
    </div>
  </div>
}
