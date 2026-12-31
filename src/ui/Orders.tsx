import { useState } from 'react'
import { commit, setTab, toast, useGame, W } from '../state/store'
import { MAN, mate, order, orderOn, since, TEAM, word } from '../world/orders'
import { squad } from '../world/season'
import type { Player } from '../world/types'
import { Bar, H, Ic, PRow, Seg, Sheet, sheet, zone } from './bits'
import { Asks } from './Quick'

/** choose a man, then say what you want for him */
function Who() {
  const w = W(), [z, sZ] = useState(''), [p, sP] = useState<Player | null>(null), L = squad(w, w.user).filter(p => (z === 'y' ? p.sq === 2 : !p.lad && (!z || (p.sq !== 2 && zone(p.pos) === z)))).sort((a, b) => b.ovr - a.ovr)
  if (p) return <Asks p={p} back={() => sP(null)} />
  return <><h2 style={{ marginBottom: 12 }}>Which player?</h2><Seg v={z} set={sZ} o={[['', 'All'], ['GK', 'GK'], ['D', 'DEF'], ['M', 'MID'], ['F', 'FWD'], ['y', 'Youth']]} /><div className="qd">{L.map(q => <PRow key={q.id} p={q} sub={<>{q.age} · {q.sq === 2 ? 'youth team' : `${q.st.ap} game${q.st.ap === 1 ? '' : 's'} this season`}</>} onClick={() => sP(q)} />)}</div></>
}
/** everything you have told your assistant, and how it goes */
export function Orders() {
  useGame(); const w = W(), a = mate(w), men = (w.ord ?? []).filter(o => o.pid && w.P[o.pid]?.club === w.user), set = (k: string, v: string | null) => { toast(order(w, k, 0, v)); commit() }
  if (!a) return <div className="pn emp"><Ic n="aide" s={34} /><b>You have no assistant</b><p>Instructions need somebody to carry them out.</p><button className="btn p" onClick={() => setTab('club', 'staff')}>Find an assistant</button></div>
  return <><p className="mu sm oin">{a.name} follows these when he picks the team, when he makes changes, and in every match you do not watch. In matches you watch, he reminds you. He writes to you every few weeks with how it goes.</p>
    <H r={men.length ? `${men.length}` : undefined}>For one player</H><div className="pn t">{men.map(o => { const p = w.P[o.pid], m = MAN.find(m => m.k === o.k), s = since(w, o), way = m?.v?.find(v => v[0] === o.v)?.[1]; return <div key={o.pid} className="oro"><PRow p={p} sub={<>{m?.n}{way ? `, ${way.toLowerCase()}` : ''}</>} ctl={<button className="btn s" onClick={() => sheet(<Sheet close={() => sheet(null)}><Asks p={p} back={() => sheet(null)} /></Sheet>)}>Change</button>} />{s.g > 0 && (o.k === 'min' || o.k === 'key') && <div className="row"><Bar v={s.share * 100} /><small className="nw">{Math.round(s.share * 100)}% of the minutes</small></div>}<p>{word(w, o)}</p></div> })}
      <button className="li ac b" onClick={() => sheet(<Sheet close={() => sheet(null)}><Who /></Sheet>)}><Ic n="plus" s={22} /><span className="g">{men.length ? 'Another player' : 'Choose a player'}</span></button></div>
    <H>For the whole team</H><div className="pn qo">{TEAM.map(m => { const o = orderOn(w, m.k), on = !!o; return <div key={m.k} className={on ? 'on' : ''}><button role="switch" aria-checked={on} onClick={() => set(m.k, on ? null : m.v?.[1][0] ?? '')}><span className="g"><b>{m.n}</b><small>{m.d}</small></span><i className={'sw' + (on ? ' on' : '')}><i /></i></button>{on && m.v && <div className="seg">{m.v.map(([k, n]) => <button key={k} className={o!.v === k ? 'on' : ''} onClick={() => set(m.k, k)}>{n}</button>)}</div>}</div> })}</div>
    <button className="btn full" onClick={() => setTab('club', 'staff')}>Hand over whole jobs</button></>
}
