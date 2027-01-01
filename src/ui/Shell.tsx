import { useEffect, useState } from 'react'
import { go, S, setTab, toast, useGame, W } from '../state/store'
import { hh, onNow } from '../world/deadline'
import { waiting } from '../world/deals'
import { today } from '../world/game'
import { eur } from '../world/market'
import { dateStr, tradeDays, canTrade } from '../world/season'
import { DAILY_XP, dailyView, level } from '../world/progress'
import { Crest, Held, Ic, Sheet, sheet } from './bits'
import { SUBS } from './subs'

const lgName = () => { const w = W(); return w.comps.find(x => x.k === 'league' && x.teams.includes(w.user))?.name ?? '' }
/** letters nobody has opened, and the ones that wait for a yes or no */
export const post = () => { const m = W().msg; return { mail: m.filter(x => !x.read).length, ask: m.filter(x => x.act && !x.act.done).length, end: waiting(W()) } }
const Dot = ({ n }: { n: number }) => (n > 0 ? <span className="bdg">{n > 9 ? '9+' : n}</span> : null)
export function Level({ wide }: { wide?: boolean }) { const l = level(W().me.xp); return <button className="lv" onClick={() => setTab('club', 'car')} aria-label={`Manager level ${l.n}, ${l.xp} of ${l.need} experience`}><span className="sh"><Ic n="shield" s={wide ? 38 : 30} /></span><span className="g"><b>LV. {l.n}</b><span className="xp"><em>XP</em> {l.xp.toLocaleString()} / {l.need.toLocaleString()}</span><i className="xb"><i style={{ width: (l.xp / l.need) * 100 + '%' }} /></i></span></button> }
/** one balance for everything: tap it to see where it comes from and where it goes */
export const Money = () => { const c = W().C[W().user], d = c.fin.wk[c.fin.wk.length - 1]?.[1] ?? 0; return <button className="mny" onClick={() => setTab('club', 'fin')} aria-label={`Balance ${eur(c.cash)}`}><span className="gold"><Ic n="coin" s={25} /></span><span><b className={c.cash < 0 ? 'bad' : ''}>{eur(c.cash)}</b><small>{Math.abs(d) >= 1 ? <>Balance <em className={d < 0 ? 'bad' : 'good'}>{d < 0 ? '−' : '+'}{eur(Math.abs(d))}</em></> : 'Balance'}</small></span></button> }
export const Bells = () => { const p = post(); return <><button className="ib" aria-label={`Inbox, ${p.mail} unread`} onClick={() => go('inbox')}><Ic n="mail" s={25} /><Dot n={p.mail} /></button><button className="ib" aria-label={`${p.ask} waiting for your answer`} onClick={() => go('inbox', undefined, 'act')}><Ic n="bell" s={24} /><Dot n={p.ask} /></button><button className="ib" aria-label={`Contracts, ${p.end} waiting for a word from you`} onClick={() => go('deals')}><Ic n="pen" s={23} /><Dot n={p.end} /></button></> }
const clubMenu = () => { const w = W(), c = w.C[w.user], X = ({ n, t, f }: { n: string; t: string; f: () => void }) => <button className="li" onClick={() => { sheet(null); f() }}><Ic n={n} /><span className="g b">{t}</span></button>; sheet(<Sheet close={() => sheet(null)}><div className="row" style={{ marginBottom: 12 }}><Crest c={c} s={48} /><div className="g"><h2>{c.name}</h2><div className="mu sm">{lgName()}</div></div></div><div className="pn t"><X n="club" t="Club page" f={() => setTab('club', 'info')} /><X n="cal" t="Fixtures and results" f={() => go('fx')} /><X n="world" t="Your career and trophies" f={() => setTab('club', 'car')} /><X n="swap" t="Save, load or start another career" f={() => go('set')} /></div></Sheet>) }
export const ClubBtn = () => { const w = W(), c = w.C[w.user]; return <button className="cb" onClick={clubMenu} aria-label={`${c.name}, club menu`}><Crest c={c} s={44} /><span className="g"><b className="el">{c.name}</b><small className="el">{lgName()}</small></span><Ic n="chev" s={20} /></button> }

/** across the top on a wide screen */
export const TopBar = () => <header className="tbar"><button className="brand" onClick={() => setTab('home')} aria-label="Home"><span className="gold"><Ic n="ball" s={34} /></span><span><b>The Gaffer</b><small>Build • Compete • Win</small></span></button><ClubBtn /><Level wide /><Money /><span className="g" /><Bells /><button className="ib" aria-label="Settings" onClick={() => go('set')}><Ic n="cog" s={24} /></button></header>

const MENU: [string, string, string, string][] = [['home', 'Home', 'home', ''], ['squad', 'Squad', 'squad', 'list'], ['tac', 'Tactics', 'squad', 'tac'], ['market', 'Transfers', 'market', 'find'], ['scout', 'Scouting', 'market', 'scout'], ['acad', 'Academy', 'squad', 'acad'], ['world', 'Competitions', 'world', ''], ['stad', 'Stadium', 'club', 'fac'], ['shield', 'Club', 'club', 'info'], ['bank', 'Money', 'club', 'fin'], ['coin', 'Business', 'club', 'biz']]
const FIRST: Record<string, string> = { squad: 'tac', market: 'find', club: 'car' }
/** down the side on a wide screen */
export function Side() {
  const s = useGame(), top = s.stack[s.stack.length - 1], cur = s.sub[s.tab] || FIRST[s.tab] || ''
  return <nav className="side" aria-label="Main menu">{MENU.map(([i, n, t, sub]) => { const on = !top && s.tab === t && (sub ? cur === sub : true); return <button key={n} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => setTab(t, sub)}><Ic n={i} s={26} />{n}</button> })}<button className={top?.k === 'set' ? 'on' : ''} onClick={() => go('set')}><Ic n="cog" s={26} />Settings</button></nav>
}

function Saved() { const [, r] = useState(0); useEffect(() => { const f = () => r(x => x + 1), t = setInterval(f, 20000); addEventListener('saved', f); return () => { clearInterval(t); removeEventListener('saved', f) } }, []); const m = S.saved ? Math.floor((Date.now() - S.saved) / 60000) : -1; return <>{m < 0 ? 'Saves as you play' : m < 1 ? 'Saved just now' : m < 60 ? `Saved ${m}m ago` : `Saved ${Math.floor(m / 60)}h ago`}</> }
/** auto save, notifications, daily challenge and transfer window */
export function Tiles({ onPlay }: { onPlay: () => void }) {
  useGame(); const w = W(), p = post(), d = dailyView(w), o = canTrade(w), n = tradeDays(w)
  return <><button className="tl" onClick={() => go('set')}><span className="ic ok"><Ic n="check" s={20} /></span><span className="g"><b>Auto Save</b><small><Saved /></small></span></button>
    <button className="tl" onClick={() => go('inbox', undefined, p.ask ? 'act' : 'all')}><span className="ic"><Ic n="bell" s={27} /></span><span className="g"><b>Notifications</b><small>{p.ask ? `${p.ask} to answer` : p.mail ? `${p.mail} unread` : 'All caught up'}</small></span><Dot n={p.ask || p.mail} /></button>
    {d && <button className="tl" onClick={() => { if (d.done) toast('A new challenge arrives tomorrow'); else onPlay() }} aria-label={`Daily challenge: ${d.t}, ${d.v} of ${d.n}`}><span className="ic gold"><Ic n="gift" s={27} /></span><span className="g"><b>Daily Challenge</b><small>{d.done ? <span className="good">Done, +{DAILY_XP} XP</span> : <>{d.t} <em>{d.n > 1 ? `${d.v}/${d.n}` : `+${DAILY_XP} XP`}</em></>}</small></span></button>}
    <button className="tl" onClick={() => setTab('market')}><span className={'ic ' + (o ? 'grn' : '')}><Ic n="market" s={27} /></span><span className="g"><b>Transfer Window</b><small className={o ? 'good' : ''}>{o ? n === 1 ? 'Last day today' : n <= 8 ? `Last day in ${n - 1} day${n > 2 ? 's' : ''}` : `Open for ${n} days` : `Opens in ${-n} day${n < -1 ? 's' : ''}`}</small></span></button></>
}
/** the row at the bottom of a wide screen: notices, and the button that moves time on */
export function Dock({ onPlay, resume }: { onPlay: () => void; resume?: () => void }) {
  const s = useGame(), w = W(), f = today(w)
  return <footer className="cont dockb"><div className="tiles"><Tiles onPlay={onPlay} /></div>{resume ? <button className="btn go" onClick={resume}><Ic n="play" s={24} />Resume the match<Ic n="arr" s={20} /></button> : <button className="btn go" disabled={!!s.busy} onClick={onPlay}><Ic n="world" s={26} />{s.busy ? dateStr(w.day, w.yr) : onNow(w) ? `Deadline day, ${hh(w.dd!.h)}` : f ? 'To the match' : 'Continue Career'}<Ic n="arr" s={20} /></button>}</footer>
}
/** the one bar at the bottom of a phone or tablet: the five main pages, and the gold button that moves time on */
/** hold a button of the bottom bar: its pages, one tap away */
function Jump({ k }: { k: 'home' | keyof typeof SUBS }) {
  const to = (f: () => void) => () => { sheet(null); f() }, L: [string, () => void][] = k === 'home' ? [['Letters', () => go('inbox')], ['Fixtures', () => go('fx')], ['News', () => go('news')], ['Settings', () => go('set')]] : SUBS[k].map(([s, n]) => [n, () => setTab(k, s)])
  return <Sheet close={() => sheet(null)}><h2>Go straight to</h2><div className="jmp">{L.map(([n, f]) => <button key={n} className="btn" onClick={to(f)}>{n}</button>)}</div></Sheet>
}
export function Tabs({ onPlay, half }: { onPlay: () => void; half: boolean }) {
  const s = useGame(), w = W(), top = s.stack.length > 0, f = today(w), un = w.msg.filter(m => !m.read || (m.act && !m.act.done)).length, [i, n, a] = s.busy ? ['cal', dateStr(w.day, w.yr), 'Time is passing'] : half ? ['play', 'Resume', 'Resume the match'] : onNow(w) ? ['cal', hh(w.dd!.h), 'Back to deadline day'] : f ? ['ball', 'Match', 'To the match'] : ['next', 'Continue', 'Continue career']
  return <nav className="tabs" aria-label="Main menu">{([['home', 'Home'], ['squad', 'Squad'], ['market', 'Transfers'], ['world', 'World'], ['club', 'Club']] as const).map(([k, n]) => { const on = s.tab === k && !top; return <Held key={k} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} f={() => sheet(<Jump k={k} />)} onClick={() => setTab(k)}><Ic n={k} s={23} /><span>{n}</span>{k === 'home' && un > 0 && <i className="dot">{un > 9 ? '9+' : un}</i>}</Held> })}<button className="gob" disabled={!!s.busy} aria-label={a} onClick={onPlay}><Ic n={i} s={25} /><span>{n}</span></button></nav>
}
