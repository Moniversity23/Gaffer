import { type ReactNode, useState } from 'react'
import { FORMATIONS } from '../engine/tactics'
import { commit, go, S, toast, useGame, W } from '../state/store'
import { daysLeft, extraWhy, inExtra, promise, startExtra, stopExtra } from '../world/extra'
import { trade } from '../world/help'
import { hope, known } from '../world/life'
import { endLoan, eur, nm, worth } from '../world/market'
import { MAN, mate, order, orderOn, word } from '../world/orders'
import { buyers, list, loanClubs, payOff, place, release, seat, sellTo, sendOn, spot, type Taker } from '../world/quick'
import { canTrade, dateStr, eff, fit } from '../world/season'
import type { Player } from '../world/types'
import { avg, TOP_AGE } from '../world/youth'
import { ask, cap, Crest, flag, Ic, Ovr, PFace, PosTag, setQuick, Sheet, sheet } from './bits'
import { Bidding, Terms } from './Player'
import './quick.css'

const over = (n: ReactNode) => sheet(<Sheet close={() => sheet(null)}>{n}</Sheet>)
/** say it, keep it, and close */
const done = (t: string, k = '') => { if (t) toast(t, k as ''); sheet(null); commit() }
const Tile = ({ ic, n, t, on, bad, off, f }: { ic: string; n: string; t?: ReactNode; on?: boolean; bad?: boolean; off?: boolean; f: () => void }) => <button className={'qtl' + (on ? ' on' : '') + (bad ? ' bad' : '') + (off ? ' no' : '')} aria-pressed={on} onClick={f}><Ic n={ic} s={22} /><b>{n}</b>{t && <small>{t}</small>}</button>
const Head = ({ p, back }: { p: Player; back?: () => void }) => { const w = W(), mine = p.club === w.user || p.loan?.from === w.user, y = w.yt?.club === w.user && w.yt.yr === w.yr ? w.yt.st[p.id] : undefined
  return <div className="qh">{back && <button className="ib" aria-label="Back" onClick={back}><Ic n="back" s={22} /></button>}<PFace p={p} /><div className="g"><b className="el">{nm(p)}</b><small className="el">{flag(p.nat)} {p.age} · {p.inj > 0 ? `injured, ${Math.ceil(p.inj / 7)} week${p.inj > 7 ? 's' : ''}` : mine ? p.sq === 2 && y?.ap ? `youth team, ${y.ap} game${y.ap > 1 ? 's' : ''}, ${avg(y).toFixed(1)}` : `${p.st.ap} game${p.st.ap === 1 ? '' : 's'}, ${Math.round(p.cond)}% energy` : p.club >= 0 ? w.C[p.club].name : 'Free agent'}</small></div><PosTag p={p.pos} /><Ovr p={p} /></div> }

/** clubs ready to do business now, and the list as the other way */
function Deal({ p, kind, back }: { p: Player; kind: 'loan' | 'sell'; back: () => void }) {
  useGame(); const w = W(), open = canTrade(w), [L] = useState<Taker[]>(() => (kind === 'loan' ? loanClubs(w, p) : buyers(w, p))), v = kind === 'loan' ? 2 : 1, on = p.list === v
  const yes = (x: Taker) => { const f = () => done(kind === 'loan' ? sendOn(w, p, x) : sellTo(w, p, x)); if (kind === 'loan') f(); else ask(`Sell ${nm(p)} to ${x.c.name} for ${eur(x.fee)}?`, 'Sell him', f, true) }
  return <><Head p={p} back={back} /><h2>{kind === 'loan' ? 'Send him on loan' : 'Sell him'}</h2>
    <p className="mu sm">{!open ? `The window opens ${w.day < 147 ? `on ${dateStr(147, w.yr)}` : 'in the summer'}. Put him on the list now, and clubs will call as soon as it does.` : !L.length ? 'No club would take him today. Put him on the list, and wait for a call.' : kind === 'loan' ? 'These clubs take him today, until the summer. They pay his wages.' : `He is worth about ${eur(worth(w, p))}. These clubs pay today. Clubs that call you usually pay more.`}</p>
    <div className="qd">{L.map(x => <button key={x.c.id} className="li" onClick={() => yes(x)}><Crest c={x.c} s={34} /><span className="g"><b className="el">{x.c.name}</b><small className={kind === 'loan' ? ['good', 'warn', 'bad'][x.rank] : 'mu'}>{kind === 'loan' ? x.say : `Will pay ${eur(x.fee)}`}</small></span><span className="r">{kind === 'loan' && <small className="mu">{x.fee ? `Fee ${eur(x.fee)}` : 'No fee'}</small>}<i className="gox">{kind === 'loan' ? 'Send' : 'Sell'}</i></span></button>)}</div>
    <button className={'btn full' + (on ? '' : ' p')} onClick={() => done(list(w, p, on ? 0 : v))}>{on ? `Take him off the ${kind === 'loan' ? 'loan' : 'transfer'} list` : `Put him on the ${kind === 'loan' ? 'loan' : 'transfer'} list`}</button></>
}
/** what the assistant should do with him */
export function Asks({ p, back }: { p: Player; back?: () => void }) {
  useGame(); const w = W(), a = mate(w), o = MAN.map(m => orderOn(w, m.k, p.id)).find(Boolean), give = (k: string, v: string | null) => { toast(order(w, k, p.id, v)); commit() }
  return <>{back && <Head p={p} back={back} />}<h2>What should your assistant do?</h2><p className="mu sm">{!a ? 'You have no assistant. Hire one under Club, Staff.' : o ? word(w, o) : `${a.name} follows this when he picks the team and makes changes, and tells you how it goes.`}</p>
    <div className="qo">{MAN.map(m => { const on = o?.k === m.k; return <div key={m.k} className={on ? 'on' : ''}><button disabled={!a} aria-pressed={on} onClick={() => give(m.k, on ? null : m.v?.[0][0] ?? '')}><span className="g"><b>{m.n}</b><small>{m.d}</small></span><i className={'sw' + (on ? ' on' : '')}><i /></i></button>{on && m.v && <div className="seg">{m.v.map(([k, n]) => <button key={k} className={o!.v === k ? 'on' : ''} onClick={() => give(m.k, k)}>{n}</button>)}</div>}</div> })}</div></>
}
function Extra({ p, back }: { p: Player; back: () => void }) {
  useGame(); const w = W(), on = inExtra(w, p), why = extraWhy(w, p), [f] = useState(() => (on ? null : promise(w, p))), left = w.xt?.find(x => x.pid === p.id)?.left ?? 0
  return <><Head p={p} back={back} /><h2>Intense training</h2><p className="mu sm">{on ? `He is in it for ${left} more week${left === 1 ? '' : 's'}.` : `Six weeks alone with a coach, on top of the normal work. Best for players who seldom play.`}</p>
    {f && <div className="qf"><span><small>With it</small><b className="good">{f.on >= 0 ? '+' : ''}{f.on.toFixed(1)}</b></span><span><small>Without it</small><b>{f.off >= 0 ? '+' : ''}{f.off.toFixed(1)}</b></span><p>on his rating in six weeks, as your coaches see it. He gets tired, may get hurt, and rests four weeks afterwards.</p></div>}
    {on ? <button className="btn full" onClick={() => { stopExtra(w, p.id); done(`${p.l} is back in normal training`) }}>Stop it now</button> : <button className="btn p full" disabled={!!why} onClick={() => { const e = startExtra(w, p); done(e || `${p.l} starts intense training`, e ? 'bad' : '') }}>{why || 'Start it'}</button>}</>
}

function Menu({ id }: { id: number }) {
  useGame(); const w = W(), p = w.P[id], [v, sV] = useState(''), back = () => sV(''); if (!p) return null
  const page = <Tile ic="man" n="His page" f={() => { sheet(null); go('player', p.id) }} />, mine = p.club === w.user
  if (v === 'loan' || v === 'sell') return <Deal p={p} kind={v} back={back} />; if (v === 'ask') return <Asks p={p} back={back} />; if (v === 'extra') return <Extra p={p} back={back} />
  if (p.loan?.from === w.user) return <><Head p={p} /><p className="mu sm">On loan at {w.C[p.club].name}: {p.st.ap} game{p.st.ap === 1 ? '' : 's'}, {p.st.g} goal{p.st.g === 1 ? '' : 's'}.</p><div className="qg"><Tile ic="pen" n="New contract" t={`Ends ${p.until}, ${eur(p.wage)} a week`} f={() => over(<Terms p={p} fee={0} sellOn={0} renew />)} />{page}<Tile ic="back" n="Bring him back" t={canTrade(w) ? 'He returns today' : 'When the window opens'} off={!canTrade(w)} f={() => { if (!canTrade(w)) { toast('You can bring him back when the window opens', 'bad'); return } endLoan(w, p); done(`${p.l} is back`) }} /></div></>
  if (!mine) { const short = w.short.includes(p.id), sc = w.staff.filter(s => s.kind === 'scout'), on = sc.some(s => s.job?.pid === p.id)
    return <><Head p={p} /><div className="qg"><Tile ic="coin" n={p.club < 0 ? 'Offer a contract' : 'Make an offer'} t={p.club < 0 ? 'He is free' : 'Buy or loan'} f={() => over(p.club < 0 ? <Terms p={p} fee={0} sellOn={0} /> : <Bidding p={p} />)} /><Tile ic="star" n="Shortlist" t={short ? 'He is on it' : 'Remember him'} on={short} f={() => { w.short = short ? w.short.filter(x => x !== p.id) : [...w.short, p.id]; done(short ? `${p.l} is off your shortlist` : `${p.l} is on your shortlist`) }} />
      {known(w, p) < 92 && <Tile ic="scout" n="Send a scout" t={on ? 'One is watching him' : 'Know him better'} on={on} f={() => { const f = sc.find(x => !x.job) ?? sc[0]; if (on || !f) { toast(on ? 'He is being watched already' : 'You have no scouts', 'bad'); return } f.job = { grp: '', pos: '', min: 0, max: 99, pid: p.id, wk: 0 }; done(`${f.name} is on his way`) }} />}{page}{p.club >= 0 && <Tile ic="stad" n="His club" t={w.C[p.club].name} f={() => { sheet(null); go('club', p.club) }} />}</div></> }
  const c = w.C[w.user], at = spot(w, p), job = !!w.help?.team && !!mate(w), o = MAN.map(m => orderOn(w, m.k, p.id)).find(Boolean), x = inExtra(w, p), boy = p.sq === 2, guest = !!p.loan
  const start = () => { const F = FORMATIONS[c.tac.formation]; let b = 0, bv = -1e9; F.forEach((s, i) => { const q = w.P[c.xi[i]], g = eff(p, s.pos) - (q && fit(q) ? eff(q, s.pos) : 0) + eff(p, s.pos) * 0.6; if (g > bv) { bv = g; b = i } }); const off = w.P[c.xi[b]]; trade(w, b, p.id); done(off ? `${p.l} starts, in for ${off.l}` : `${p.l} starts`) }
  return <><Head p={p} />{boy && <p className="mu sm qs">{hope(w, p)}</p>}
    {!boy && (job ? <p className="mu sm qs">Your assistant picks the team. Ask him under “Instructions” if you want to see this man more.</p> : <><label className="f">Next match</label><div className="seg">{(['Starts', 'On the bench', 'Left out'] as const).map((n, i) => <button key={n} className={at === i ? 'on' : ''} disabled={i < 2 && !fit(p)} onClick={() => { if (at === i) return; if (i === 0) start(); else done(seat(w, p, i as 1 | 2)) }}>{n}</button>)}</div></>)}
    <div className="qg">
      {boy && !guest && <Tile ic="up" n="Move him up" t="To the first team" f={() => done(place(w, p, 0))} />}
      {!guest && <Tile ic="market" n="Loan him out" t={p.list === 2 ? 'On the loan list' : canTrade(w) ? 'See who wants him' : 'Window closed'} on={p.list === 2} f={() => sV('loan')} />}
      {!guest && <Tile ic="coin" n="Sell him" t={p.list === 1 ? 'On the transfer list' : `Worth ${eur(worth(w, p))}`} on={p.list === 1} f={() => sV('sell')} />}
      {!guest && <Tile ic="bolt" n="Intense training" t={x ? `${daysLeft(w, p.id)} to go` : extraWhy(w, p) || 'Six weeks alone'} on={x} f={() => sV('extra')} />}
      <Tile ic="aide" n="Instructions" t={o ? MAN.find(m => m.k === o.k)!.n : 'More minutes and more'} on={!!o} f={() => sV('ask')} />
      {!guest && <Tile ic="pen" n="New contract" t={`Ends ${p.until}, ${eur(p.wage)} a week`} f={() => over(<Terms p={p} fee={0} sellOn={0} renew />)} />}
      {guest && p.loan!.opt > 0 && <Tile ic="coin" n="Buy him" t={`For ${eur(p.loan!.opt)}`} f={() => over(<Terms p={p} fee={p.loan!.opt} sellOn={0} />)} />}
      {!boy && !guest && p.age <= TOP_AGE && <Tile ic="down" n="To the youth team" t="He plays every other week" f={() => done(place(w, p, 2))} />}
      {page}
      {!guest && <Tile ic="x" n="Release him" t={`Costs ${eur(payOff(w, p))}`} bad f={() => ask(`Release ${nm(p)}? Paying up his contract costs ${eur(payOff(w, p))}.`, 'Release him', () => done(release(w, p)))} />}
    </div></>
}
setQuick(p => { const w = S.w; if (!w || w.P[p.id]?.id !== p.id || w.P[p.id].club === -2 || w.P[p.id].l !== p.l) return; if (!w.prefs.hold) w.prefs.hold = 1; over(<Menu id={p.id} />) })
