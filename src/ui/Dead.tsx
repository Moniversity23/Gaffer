import { useEffect, useRef, useState } from 'react'
import { bump, commit, go, setTab, toast, useGame, W } from '../state/store'
import { outlook } from '../world/books'
import { goFor, hh, hour, letGo, onNow, OPENS, openBids, openMen, promised, reply, SHUTS, sum, table, total } from '../world/deadline'
import { eur, nm, plays, worth } from '../world/market'
import { squad } from '../world/season'
import type { Dead, Player } from '../world/types'
import { Crest, Fact, Foot, H, Ic, PFace, PosTag, PRow, Ovr } from './bits'

type Bid = Dead['bids'][number]; type Man = Dead['men'][number]
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** the clock over the gate, and the hours that are gone */
function Clock({ d }: { d: Dead }) {
  const c = W().C[W().user], left = SHUTS - d.h
  return <section className={'clk' + (d.end ? ' off' : left <= 3 ? ' hot' : '')} style={{ '--h1': c.kit.a, '--h2': c.kit.b } as any}><div className="row"><Crest c={c} s={54} /><div className="g"><small>{d.end ? 'The window is closed' : 'Deadline day'}</small><b className="tm0" role="timer">{hh(d.h)}</b></div><span className="lft"><b>{d.end ? '' : left}</b><small>{d.end ? 'All done' : left === 1 ? 'hour left' : 'hours left'}</small></span></div>
    <div className="hrs" aria-hidden="true">{Array.from({ length: SHUTS - OPENS }, (_, i) => <i key={i} className={i < d.h - OPENS ? 'y' : i === d.h - OPENS && !d.end ? 'n' : ''} />)}</div></section>
}
/** a club on the telephone for one of your men */
function Call({ b }: { b: Bid }) {
  const w = W(), p = w.P[b.pid], t = w.C[b.to], foe = w.foe?.club === b.to, v = worth(w, p), say = (e: 'yes' | 'more' | 'no') => { const r = reply(w, b.id, e); if (r) toast(r); commit() }, d = b.fee / Math.max(1, v), next = squad(w, w.user, 0).filter(x => x !== p && plays(x, p.pos)).sort((a, b) => b.ovr - a.ovr)[0]
  // what the team would lose, unless you put him up for sale yourself
  const lose = p.list ? '' : !next ? ' You have nobody else for his place.' : p.ovr - next.ovr >= 2 ? ` He is your best there, and ${next.l}, ${next.ovr}, would have to step in.` : p.age < 21 ? ` He is only ${p.age}, so his best years are still to come.` : ''
  return <div className={'dcd' + (foe ? ' foe' : '')}><button className="row dch" onClick={() => go('player', p.id)}><PFace p={p} cls="L" /><span className="g"><b className="el">{nm(p)}</b><span className="row dcs"><PosTag p={p.pos} /><Ovr p={p} /><small>{p.age} years</small></span></span><Crest c={t} s={42} /></button>
    <p><b>{t.name}</b> {b.kind === 'loan' ? <>want him on loan until the end of the season. They pay <b>{eur(b.fee)}</b> and his wages.</> : <>offer <b>{eur(b.fee)}</b>. {d > 1.08 ? 'That is more than he is worth.' : d < 0.92 ? `He is worth about ${eur(v)}.` : 'That is about what he is worth.'}</>}{foe ? ` It is ${w.foe!.name} again.` : ''}{lose}</p>
    <div className="dcb"><button className="btn s p" onClick={() => say('yes')}>{b.kind === 'loan' ? 'Let him go on loan' : `Sell for ${eur(b.fee)}`}</button><button className="btn s" onClick={() => say('more')}>Ask for more</button><button className="btn s" onClick={() => say('no')}>No</button></div><small className="till">They wait until {hh(Math.min(SHUTS, b.h))}</small></div>
}
/** a man you can still get */
function Chance({ m }: { m: Man }) {
  const w = W(), p = w.P[m.pid], c = w.C[w.user], cost = total(w, m), war = m.st === 'war', by = war ? w.C[m.by ?? -1] : null, left = c.cash - promised(w), best = squad(w, c.id, 0).filter(x => plays(x, p.pos)).sort((a, b) => b.ovr - a.ovr)[0], more = war ? (m.up ?? m.fee) - m.fee : 0
  const yes = () => { const r = goFor(w, p.id); if (r) toast(r, 'bad'); else toast(`${p.l} is on his way to the medical`); commit() }, no = () => { letGo(w, p.id); commit() }
  return <div className={'dcd' + (war ? ' war' : m.st === 'med' ? ' med' : '')}><button className="row dch" onClick={() => go('player', p.id)}><PFace p={p} cls="L" /><span className="g"><b className="el">{nm(p)}</b><span className="row dcs"><PosTag p={p.pos} /><Ovr p={p} /><small>{p.age} years</small></span></span>{p.club >= 0 ? <Crest c={w.C[p.club]} s={42} /> : <small className="mu">Free agent</small>}</button>
    <p>{war && by ? <><b>{by.name}</b> have offered <b>{eur(m.up!)}</b>. {w.foe?.club === by.id ? `It is ${w.foe!.name}. ` : ''}Match it, or he goes there.</> : m.why}{!war && !m.st && best ? (p.ovr + 1 < best.ovr ? ` ${best.l}, ${best.ovr}, is still ahead of him there.` : ` Your best there now is ${best.l}, ${best.ovr}.`) : ''}</p>
    <div className="dcf"><Fact n={m.kind === 'loan' ? 'Loan fee' : 'Fee'} v={m.fee ? eur(m.fee) : 'None'} />{m.kind !== 'loan' && <Fact n="His agent" v={eur(cost - m.fee)} />}<Fact n="Wage" v={`${eur(m.wage)} a week`} /><Fact n={m.kind === 'loan' ? 'Stays' : 'Contract'} v={m.kind === 'loan' ? 'Until the summer' : `${m.yrs} year${m.yrs > 1 ? 's' : ''}`} /></div>
    {m.st === 'med' ? <p className="mdl"><i /><b>He is with the doctor.</b> The answer comes within the hour.</p> : <div className="dcb"><button className="btn s p" onClick={yes}>{war ? `Pay ${eur(more)} more` : m.kind === 'loan' ? 'Take him on loan' : `Sign him for ${eur(cost)}`}</button><button className="btn s" onClick={no}>{war ? 'Let him go' : 'No, thanks'}</button></div>}
    {m.st !== 'med' && <small className="till">{war ? 'You have one hour' : `You can answer until ${hh(Math.min(SHUTS, m.h))}`}. {left > cost ? `It would leave you ${eur(left - cost)}.` : 'You do not have the money for him.'}</small>}</div>
}
/** men you could do without: put them up for sale, and the telephone starts to ring */
function Sell({ d }: { d: Dead }) {
  const w = W(), c = w.C[w.user], [all, set] = useState(false), xi = new Set(c.xi), S = squad(w, c.id).filter(p => !p.loan && (p.sq !== 2 || p.list) && !d.bids.some(b => b.pid === p.id && !b.st)), L = S.filter(p => p.list || !xi.has(p.id)).sort((a, b) => (b.list ? 1 : 0) - (a.list ? 1 : 0) || b.wage - a.wage), T = all ? L : L.slice(0, 4)
  const flip = (p: Player) => { p.list = p.list ? 0 : 1; toast(p.list ? `Every club knows now that ${p.l} can go` : `${p.l} stays`); commit() }
  return <div className="pn t"><div style={{ padding: '14px 14px 4px' }}><H r={`${L.filter(p => p.list).length} for sale`}>Anybody you don't need?</H></div>{T.map(p => <PRow key={p.id} p={p} sub={<>Rated {p.ovr} · {eur(worth(w, p))} · {eur(p.wage)} a week</>} ctl={<button className={'btn s' + (p.list ? ' p' : '')} aria-pressed={!!p.list} onClick={() => flip(p)}>{p.list === 2 ? 'On the loan list' : p.list ? 'For sale' : 'Sell'}</button>} />)}{L.length > 4 && <button className="li ct mre" onClick={() => set(!all)}><span className="g b">{all ? 'Show fewer' : `Show all ${L.length}`}</span></button>}{!L.length && <p className="mu sm" style={{ padding: '0 14px 14px', margin: 0 }}>You need every man you have.</p>}</div>
}
const IC: Record<Dead['log'][number]['k'], string> = { you: 'check', deal: 'swap', word: 'mic', foe: 'eye' }
/** what the reporters have, the newest hour first */
function Wire({ d }: { d: Dead }) {
  const by = new Map<number, Dead['log']>(); for (const l of d.log) by.set(l.h, [...(by.get(l.h) ?? []), l])
  return <div className="pn wire"><h3>What the reporters know</h3>{[...by].map(([h, L]) => <div key={h} className={'wh' + (h === d.h ? ' now' : '')}><b className="num">{hh(h)}</b><div>{L.map((l, i) => <button key={i} className={'wl ' + l.k} disabled={l.p < 0 && l.c < 0} onClick={() => (l.p > 0 && W().P[l.p] ? go('player', l.p) : go('club', l.c))}><Ic n={IC[l.k]} s={17} /><span>{l.t}</span></button>)}</div></div>)}</div>
}
/** eleven at night: what the day has brought */
function Done({ d }: { d: Dead }) {
  const w = W(), s = sum(w), c = w.C[w.user], Row = ({ id, t }: { id: number; t: string }) => { const p = w.P[id]; return p ? <PRow p={p} sub={t} right={<Ovr p={p} />} /> : null }
  return <><div className="pn t"><div style={{ padding: '14px 14px 4px' }}><H r={`${s.into.length} in, ${s.out.length} out`}>Your day</H></div>{s.into.map(m => <Row key={'i' + m.pid} id={m.pid} t={m.kind === 'loan' ? `In, on loan for ${eur(m.fee)}` : m.fee ? `In, for ${eur(m.fee)}` : 'In, on a free transfer'} />)}{s.out.map(b => <Row key={'o' + b.id} id={b.pid} t={b.kind === 'loan' ? `Out on loan to ${w.C[b.to].name}` : `Out, to ${w.C[b.to].name} for ${eur(b.fee)}`} />)}{!s.into.length && !s.out.length && <p className="mu" style={{ padding: '0 14px 14px', margin: 0 }}>Nobody came and nobody went. Some days the best deal is the one you leave alone.</p>}</div>
    <div className="pn"><h3>The money</h3><div className="dcf"><Fact n="Spent today" v={eur(s.spent)} /><Fact n="Came in today" v={eur(s.got)} c={s.got ? 'good' : ''} /><Fact n="Balance" v={eur(c.cash)} c={c.cash < 0 ? 'bad' : ''} /><Fact n="At the season's end" v={eur(s.look.end)} c={s.look.end < 0 ? 'bad' : ''} /></div><p className="mu sm" style={{ margin: '10px 0 0' }}>The last figure is a guess without prize money, if nothing changes.{s.look.end < 0 ? ' It is below nought, so ask your assistant what to do about it.' : ''}</p></div>
    {s.foe.length > 0 && <button className="pn row foebx" onClick={() => go('foe')}><Ic n="eye" s={24} /><span className="g"><b>{s.foe[0].t}</b></span><Ic n="arr" s={18} /></button>}</>
}

/** the last day of the window, one hour at a time */
export function DeadPage() {
  useGame(); const w = W(), d = w.dd, on = onNow(w), [run, setRun] = useState(false), live = useRef(true), c = w.C[w.user]
  useEffect(() => { live.current = true; return () => { live.current = false } }, []); useEffect(() => { if (d?.end) document.querySelector('.scroll')?.scrollTo({ top: 0 }) }, [d?.end])
  if (!d) return <div className="emp"><Ic n="cal" s={40} /><b>No deadline today</b><p>The last day of each transfer window is played hour by hour.</p><button className="btn full" style={{ marginTop: 14 }} onClick={() => setTab('home')}>Back</button></div>
  /** one hour later; true when something new wants an answer */
  const step = () => { const was = new Set(table(w)), n = d.log[0], h = d.h; hour(w); const mine = d.log.slice(0, n ? d.log.indexOf(n) : 0).find(l => l.k === 'you' && l.h > h); if (mine) toast(mine.t); bump(); return !!d.end || !!mine || table(w).some(k => !was.has(k)) }
  const next = () => { step(); commit() }
  const all = async () => { setRun(true); while (live.current && !step()) await wait(620); if (live.current) setRun(false); commit() }
  const B = openBids(w), M = openMen(w), wants = B.length + M.filter(m => m.st !== 'med').length, pr = promised(w), look = outlook(w, c)
  return <div className="ddp"><Clock d={d} />
    {d.end ? <Done d={d} /> : <><div className="pn dcm"><div className="dcf"><Fact n="Balance" v={eur(c.cash)} c={c.cash < 0 ? 'bad' : ''} /><Fact n="Promised today" v={eur(pr)} c={pr ? 'warn' : ''} /><Fact n="At the season's end" v={eur(look.end - pr)} c={look.end - pr < 0 ? 'bad' : ''} /></div></div>
      <div className="ddg"><div>
        {B.length > 0 && <><H r={`${B.length} on the line`}>They want your men</H>{B.map(b => w.P[b.pid] && <Call key={b.id} b={b} />)}</>}
        <H r={M.length ? `${M.length} today` : ''}>You can still get</H>{M.map(m => w.P[m.pid] && <Chance key={m.pid} m={m} />)}{!M.length && <div className="pn mu">Nobody at the moment. Agents ring all day, so somebody may come up in the next hour.</div>}
        <Sell d={d} />
        <button className="pn row look" onClick={() => setTab('market', 'find')}><Ic n="scout" s={24} /><span className="g"><b>Look for somebody yourself</b><small>The clock waits while you search. Tap the gold button to come back.</small></span><Ic n="arr" s={18} /></button>
      </div><Wire d={d} /></div></>}
    {d.end && <Wire d={d} />}
    <Foot>{on ? <><button className="btn" disabled={run} onClick={() => void all()}><Ic n="next" s={20} />{run ? 'Waiting for news' : 'Until something happens'}</button><button className="btn go" disabled={run} onClick={next}>{d.h + 1 === SHUTS ? 'The last hour' : 'Next hour'}{wants > 0 && <i className="wnt" aria-label={`${wants} waiting for your answer`}>{wants}</i>}</button></> : <button className="btn go wide" onClick={() => setTab('home')}>Go home for the night<Ic n="arr" s={20} /></button>}</Foot></div>
}
