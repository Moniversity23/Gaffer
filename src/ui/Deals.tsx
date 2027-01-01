import { type ReactNode, useState } from 'react'
import { commit, go, toast, useGame, W } from '../state/store'
import { advice, called, comeHome, dealsOf, ending, GROWN, hand, homeWage, later, letGo, lost, mine, ours, type Row, settle, waiting, youthEnd } from '../world/deals'
import { fixXI } from '../world/game'
import { endLoan, eur, nm } from '../world/market'
import { mate } from '../world/orders'
import { place } from '../world/quick'
import { canTrade } from '../world/season'
import type { Player } from '../world/types'
import { avg } from '../world/youth'
import { ask, flag, H, Ic, More, Ovr, PFace, PosTag, Seg, Sheet, sheet } from './bits'
import { Terms } from './Player'
import './deals.css'

/** the paper for a new deal, on top of whatever page you are on */
export const paper = (p: Player) => sheet(<Sheet close={() => sheet(null)}><Terms p={p} fee={0} sellOn={0} renew /></Sheet>)
const where = (p: Player) => (p.club < 0 ? 'No club' : p.loan ? `On loan at ${W().C[p.club].name}` : p.sq === 2 ? 'Youth team' : p.sq === 1 ? 'Reserves' : 'First team')
const did = (p: Player) => { const w = W(), y = p.sq === 2 && !p.loan && w.yt?.club === w.user && w.yt.yr === w.yr ? w.yt.st[p.id] : undefined, ap = y?.ap ?? p.st.ap, r = y?.ap ? avg(y) : p.st.ap ? p.st.rt / p.st.ap : 0; const o = [...p.hist, ...(p.yh ?? [])].filter(h => h.yr === w.yr - 1).reduce((a, h) => a + h.ap, 0); return ap ? `${ap} game${ap === 1 ? '' : 's'}, ${r.toFixed(1)}` : o ? `${o} game${o === 1 ? '' : 's'} last season` : 'no games yet' }
const Who = ({ p, r }: { p: Player; r?: ReactNode }) => <button className="dlwho" onClick={() => go('player', p.id)}><PFace p={p} /><span className="g"><b className="el">{p.f[0]}. {p.l}</b><small className="el">{flag(p.nat)} {p.age} · {where(p)} · {did(p)}</small></span><PosTag p={p.pos} />{r ?? <Ovr p={p} />}</button>

/** a man whose deal ends this season, with everything you can do about it under his name */
function Man({ r }: { r: Row }) {
  const w = W(), p = r.p, h = mate(w), a = advice(w, p), boy = p.sq === 2 && !p.loan, f = h?.name.split(' ')[0]
  const up = () => { toast(place(w, p, 0)); commit() }, give = (on: boolean) => { hand(w, [p.id], on); toast(on ? `${f} talks to ${p.l} and writes to you` : `${p.l} is back in your hands`); commit() }
  const free = () => { letGo(w, [p.id]); toast(`${p.l} leaves in the summer`); commit() }
  return <div className={'dl ' + r.st}><Who p={p} />
    <p>{r.why}{h && (r.st === 'open' || r.st === 'no') && a.v === 'sign' && <> <em>{f} would sign him for {eur(a.wage)} a week, until {w.yr + a.yrs}.</em></>}{h && r.st === 'open' && a.v === 'go' && <> <em>{f} would let him go. {a.why}</em></>}</p>
    <div className="dlb">{r.st === 'go' ? <button className="btn s" onClick={() => { letGo(w, [p.id], false); commit() }}>Think again</button> : <>
      {boy && <button className="btn s p" onClick={up}>Move him up</button>}
      <button className={'btn s' + (boy ? '' : ' p')} onClick={() => paper(p)}>New deal</button>
      {r.st === 'hand' ? !w.help?.renew && <button className="btn s" onClick={() => give(false)}>Take him back</button> : h && r.st !== 'no' && !w.help?.renew && <button className="btn s" onClick={() => give(true)}>Hand to {f}</button>}
      {p.loan && canTrade(w) && <button className="btn s" onClick={() => { endLoan(w, p); fixXI(w); toast(`${p.l} is back`); commit() }}>Call him back</button>}
      {r.st !== 'safe' && <button className="btn s o" onClick={p.ovr >= w.C[w.user].str ? () => ask(`Let ${nm(p)} leave for nothing in the summer?`, 'Let him go', free) : free}>Let him go</button>}
    </>}<More p={p} /></div></div>
}
/** a short row for a man who needs nothing from you now */
const Line = ({ p, t, c = '' }: { p: Player; t: ReactNode; c?: string }) => <div className="li dll"><Who p={p} r={<span className={'num ' + c}>{t}</span>} /><More p={p} /></div>

export function Contracts() {
  useGame(); const w = W(), h = mate(w), f = h?.name.split(' ')[0], [t, T] = useState('now'), [all, A] = useState(false), R = ending(w), G = (st: Row['st'][]) => R.filter(r => st.includes(r.st)), need = G(['open', 'no']), job = !!h && !!w.help?.renew, L = mine(w), boys = L.filter(p => p.sq === 2 && !p.loan).sort((a, b) => b.age - a.age || b.ovr - a.ovr), away = L.filter(p => p.loan).sort((a, b) => a.until - b.until || b.ovr - a.ovr), home = lost(w), next = later(w)
  const ends = (p: Player) => <span className={p.until <= w.yr + 1 ? 'warn' : ''}>{p.until}</span>, sec = (n: string, L: Row[], r?: string) => L.length > 0 && <><H r={r ?? L.length}>{n}</H><div className="pn t">{L.map(x => <Man key={x.p.id} r={x} />)}</div></>
  return <><Seg v={t} set={T} o={[['now', 'This summer'], ['youth', `Youth (${boys.length})`], ['loan', `On loan (${away.length})`], ['all', 'Everybody']]} />
    {t === 'now' && <>
      <div className="pn dlt"><p>{need.length ? <><b>{need.length} {need.length > 1 ? 'men need' : 'man needs'} a word from you.</b> Their contracts end this summer, and then they can leave for nothing.</> : R.length ? <b>Nobody is waiting. Every contract that ends this summer is taken care of.</b> : <b>No contract ends this summer.</b>}</p>
        {h ? <>{need.length > 1 && !job && <button className="btn p full" onClick={() => { hand(w, need.filter(r => r.st === 'open').map(r => r.p.id)); toast(`${f} talks to them and writes to you`); commit() }} disabled={!need.some(r => r.st === 'open')}>Hand all {need.filter(r => r.st === 'open').length || ''} to {f}</button>}
          <button className="dls" aria-pressed={job} onClick={() => { w.help = { ...w.help, renew: job ? undefined : 1 }; commit() }}><span className="g"><b>{f} looks after every contract</b><small>First team, youth team and men on loan, every season. He asks you about those he would let go.</small></span><i className={'sw' + (job ? ' on' : '')}><i /></i></button></> : <p className="mu sm">You have no assistant to hand them to. Hire one under Club, Staff.</p>}</div>
      {sec('Needs you', need)}{sec(`With ${f ?? 'your assistant'}`, G(['hand']))}{sec('You let them go', G(['go']))}{sec('Safe for now', G(['safe']))}
      {home.length > 0 && <><H r={home.length}>Your boys without a club</H><div className="pn t"><p className="mu sm dlp">They grew up with you. Bring one home with no fee and no agent.</p>{home.slice(0, all ? 99 : 6).map(p => <div className="li dll hm" key={p.id}><Who p={p} /><button className="btn s" onClick={() => ask(`Bring ${nm(p)} home for ${eur(homeWage(w, p))} a week?`, 'Bring him home', () => { toast(comeHome(w, p)); fixXI(w); commit() }, true)}>Bring home</button></div>)}{home.length > 6 && !all && <button className="btn o full" onClick={() => A(true)}>Show all {home.length}</button>}</div></>}
      {next.length > 0 && <><H r={next.length}>A year later</H><div className="pn t"><p className="mu sm dlp">Their deals run until {w.yr + 2}. Early talks are cheaper than late ones.</p>{next.slice(0, 8).map(p => <Line key={p.id} p={p} t={p.until} />)}</div></>}
    </>}
    {t === 'youth' && <><p className="mu dlp">Nobody in the youth team can leave before he is {GROWN}. He goes in the summer he turns {GROWN}, unless he has had a first team call-up or a new deal. You hear about it a season ahead.</p><div className="pn t">{boys.map(p => <Line key={p.id} p={p} t={ours(w, p) && called(w, p) ? 'Called up' : `Until ${Math.max(p.until, youthEnd(w, p))}`} c={p.until <= w.yr + 1 && !called(w, p) ? 'warn' : ''} />)}{!boys.length && <p className="mu ct" style={{ padding: 22 }}>Nobody is in the youth team.</p>}</div></>}
    {t === 'loan' && <div className="pn t">{away.map(p => <Line key={p.id} p={p} t={ends(p)} />)}{!away.length && <p className="mu ct" style={{ padding: 22 }}>Nobody is out on loan.</p>}</div>}
    {t === 'all' && <div className="pn t">{L.sort((a, b) => a.until - b.until || b.ovr - a.ovr).map(p => <Line key={p.id} p={p} t={ends(p)} />)}</div>}</>
}
/** the same news on the first page: how many wait, and one tap to hand them over */
export function DealsBox() {
  const w = W(), n = waiting(w), h = mate(w); if (!n) return null; const L = ending(w).filter(r => r.st === 'open' || r.st === 'no')
  return <div className="dlx"><button className="g" onClick={() => go('deals')}><Ic n="pen" s={22} /><span><b>{n} contract{n > 1 ? 's end' : ' ends'} this summer</b><small className="el">{L.slice(0, 4).map(r => r.p.l).join(', ')}{n > 4 ? ` and ${n - 4} more` : ''}</small></span></button>{h && !w.help?.renew && L.some(r => r.st === 'open') ? <button className="btn s" onClick={() => { hand(w, L.filter(r => r.st === 'open').map(r => r.p.id)); toast(`${h.name.split(' ')[0]} talks to them and writes to you`); commit() }}>Hand over</button> : <button className="btn s" onClick={() => go('deals')}>Look</button>}</div>
}
/** the calendar stops once in the last week, so nobody slips away on an evening you pressed Continue */
export function lastWord() {
  const w = W(), h = mate(w), f = h?.name.split(' ')[0], L = ending(w).filter(r => r.st === 'open' || r.st === 'no').map(r => r.p), ids = L.map(p => p.id), one = L.length === 1, end = (t: string) => { dealsOf(w).last = 1; sheet(null); if (t) toast(t); commit() }
  sheet(<Sheet close={() => sheet(null)}><h2>{one ? `${nm(L[0])} leaves in a few days` : `${L.length} contracts end in a few days`}</h2><p className="mu" style={{ margin: '8px 0 14px', lineHeight: 1.45 }}>{L.slice(0, 8).map(p => `${p.l} (${p.age}, ${where(p).toLowerCase()})`).join(', ')}{L.length > 8 ? ` and ${L.length - 8} more` : ''}. When the season ends, {one ? 'he goes' : 'they go'} for nothing.</p>
    <div className="col"><button className="btn p" onClick={() => { sheet(null); go('deals') }}>Show me</button>{h && <button className="btn" onClick={() => { const no = ids.filter(id => settle(w, w.P[id], true)); end(no.length === ids.length ? `${f} could not agree with ${one ? 'him' : 'any of them'}` : no.length ? `${f} signed ${ids.length - no.length} of ${ids.length}` : `${f} signed ${one ? L[0].l : 'all of them'}`) }}>Let {f} sign {one ? 'him' : 'them all'} now</button>}<button className="btn o" onClick={() => { letGo(w, ids); end(`${one ? `${L[0].l} leaves` : 'They leave'} in the summer`) }}>Let {one ? 'him' : 'them'} go</button></div></Sheet>)
}
