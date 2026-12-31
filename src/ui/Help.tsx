import { commit, go, setTab, toast, useGame, W } from '../state/store'
import { counsel, follow, JOBS, mate, type Tip, view } from '../world/help'
import type { Msg } from '../world/types'
import { Ic, PFace, Pick } from './bits'

/** open the page a piece of advice is about */
const visit = (t: Tip) => { const o = t.to; if (!o) return; if (o.page) go(o.page, o.id); else if (o.tab) setTab(o.tab, o.sub) }
export function TipRow({ t }: { t: Tip }) {
  const w = W(), p = t.who ? w.P[t.who] : null
  return <div className={'tpr' + (t.n >= 85 ? ' hot' : '')}>{p ? <PFace p={p} /> : <span className="ict"><Ic n={t.ic} s={22} /></span>}<div className="g"><b>{t.t}</b><p>{t.b}</p>{(t.act || t.to) && <div className="tpb2">{t.act && <button className="btn s p" onClick={() => { toast(follow(w, t)); commit() }}>{t.act.n}</button>}{t.to && <button className="btn s" onClick={() => visit(t)}>{t.to.page === 'player' ? 'Open his page' : t.k === 'hire' ? 'Find one' : 'Take me there'}</button>}</div>}</div></div>
}
/** the assistant's advice, all of it or only the kinds a page is about */
export function Tips({ n = 3, only, empty }: { n?: number; only?: (k: string) => boolean; empty?: string }) {
  useGame(); const w = W(), L = counsel(w).filter(t => !only || only(t.k)).slice(0, n); if (!L.length) return empty ? <p className="mu sm" style={{ margin: 0 }}>{empty}</p> : null
  return <div className="tps">{L.map(t => <TipRow key={t.k + t.t} t={t} />)}</div>
}
/** the way to your instructions, and how many there are */
export function AskBox() { const w = W(), n = w.ord?.length ?? 0; return mate(w) ? <Pick to ic={<Ic n="aide" s={24} />} n="Give him instructions" t={n ? `${n} in force. See how they go` : 'More minutes for a player, rest in the cups, and more'} onClick={() => go('ask')} /> : null }
/** the jobs you can hand over */
export function Jobs() {
  useGame(); const w = W(), h = mate(w)
  return <><AskBox /><div className="pn"><h3>Your assistant{h ? `: ${h.name}` : ''}</h3>{h ? <><p className="mu sm" style={{ margin: '0 0 10px' }}>Hand over what you don't want to do yourself. The better the assistant, the better it is done, and you can take any job back at any time.</p>{JOBS.map(([k, n, t]) => { const on = !!w.help?.[k]; return <button key={k} className="jb" role="switch" aria-checked={on} onClick={() => { w.help = { ...w.help }; if (on) delete w.help[k]; else w.help[k] = 1; toast(on ? `${n}: yours again` : `${n}: handed over`); commit() }}><span className="g"><b>{n}</b><small>{t}</small></span><span className={'sw' + (on ? ' on' : '')}><i /></span></button> })}</> : <p className="mu sm" style={{ margin: 0 }}>You have no assistant. Hire one below, and the whole club gets a second pair of eyes.</p>}</div></>
}
/** what the assistant thinks of a letter that needs an answer */
export function Opinion({ m }: { m: Msg }) { const w = W(), v = view(w, m), h = mate(w); return v && h ? <div className="pn row note sm opn"><Ic n="aide" s={22} /><span className="g"><b>{h.name}: </b>{v.t}</span></div> : null }
