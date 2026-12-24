import { Component, type ReactNode, useEffect } from 'react'
import * as db from '../state/db'
import { back, bump, commit, flush, go, S, setTab, toast, useGame } from '../state/store'
import { advance, changeJob, nextFx, today, vacancies } from '../world/game'
import { eur } from '../world/market'
import { daily } from '../world/progress'
import { dateStr, seasonName } from '../world/season'
import { NATS } from '../world/types'
import { accent, Crest, Ic } from './bits'
import { ClubPage, Club } from './Club'
import { Comps, MyFixtures } from './Comps'
import { Home, Inbox, News, openMsg } from './Home'
import { Market } from './Market'
import { MatchScreen, Pre, Report } from './Match'
import { Player } from './Player'
import { Settings } from './Settings'
import { Bells, Dock, Side, TopBar } from './Shell'
import { Squad } from './Squad'
import { Title } from './Title'

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** days pass until something needs you */
export async function cont() {
  const w = S.w; if (!w || S.busy) return; if (today(w)) { go('pre'); return } S.busy = 'on'; S.stack = []; bump(); let r = 'day', n = 0; const id0 = w.msg[0]?.id ?? 0
  while (r === 'day' && n++ < 21) { r = advance(w); bump(); await wait(70) }
  S.busy = ''; commit(); if (r === 'match') go('pre'); else if (r === 'season') { toast(`Welcome to ${seasonName(w.yr)}`); setTab('home') } else if (r === 'mail') { const m = w.msg.find(m => m.id > id0 && ((m.act && !m.act.done) || ['board', 'scout', 'youth'].includes(m.k))); if (m) openMsg(m) }
}
function Sacked() {
  const w = S.w!, L = vacancies(w)
  return <div className="app"><div className="scroll" style={{ paddingTop: 'calc(30px + var(--sat))' }}><h1>You have been dismissed</h1><p className="mu">{w.msg.find(m => m.title.startsWith('You have been dismissed'))?.body} Your reputation is {Math.round(w.me.rep)}. These clubs would talk to you.</p><div className="pn t">{L.map(c => <button className="li" key={c.id} onClick={() => { changeJob(w, c.id); toast(`Welcome to ${c.name}`); setTab('home'); commit() }}><Crest c={c} s={40} /><div className="g"><div className="b">{c.name}</div><div className="mu sm">{c.tier === 1 ? NATS[c.nat].l1 : NATS[c.nat].l2}</div></div><span className="num">{eur(c.budget)}</span></button>)}{!L.length && <p className="ct mu" style={{ padding: 20 }}>The phone isn't ringing. Wait a week and look again.</p>}</div><button className="btn full" onClick={() => { w.day += 7; if (w.day > 300) w.day = 1; w.me.rep = Math.min(100, w.me.rep + 2); commit() }}>Wait a week</button></div></div>
}
class Net extends Component<{ children: ReactNode }, { e: Error | null }> { state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e } } componentDidCatch(e: Error) { console.error(e) } render() { return this.state.e ? <div className="pn"><h3>This screen hit a problem</h3><p className="mu">Your career is safe. {this.state.e.message}</p><button className="btn full" onClick={() => { this.setState({ e: null }); S.sheet = null; setTab('home') }}>Go home</button></div> : this.props.children } }
const NAME: Record<string, string> = { player: 'Player', club: 'Club', inbox: 'Inbox', pre: 'Match day', report: 'Full-time', set: 'Settings', fx: 'Fixtures', news: 'News', prep: 'Prepare' }
export function App() {
  const s = useGame(), w = s.w, sheetEl = s.sheet && <Net key="s">{s.sheet}</Net>, t = s.toast && <div className={'toast ' + s.toast.k} role="status">{s.toast.t}</div>; useEffect(() => { if (!w || s.match || w.over) return; const had = w.daily, x = daily(w); if (x) toast(`Daily challenge done: +${x} XP`); if (x || had !== w.daily) commit() }); useEffect(() => { document.title = w ? `${w.C[w.user]?.name ?? 'The Gaffer'} – The Gaffer` : 'The Gaffer' }, [w])
  if (!w) return <Net><Title />{sheetEl}{t}</Net>
  if (s.match) return <Net><div style={accent(w.C[w.user])}><MatchScreen />{t}</div></Net>
  if (w.over) return <Net><Sacked />{t}</Net>
  const c = w.C[w.user], top = s.stack[s.stack.length - 1], f = today(w), nx = nextFx(w), un = w.msg.filter(m => !m.read || (m.act && !m.act.done)).length, play = () => void cont(), key = top ? top.k + top.id : s.tab + (s.sub[s.tab] ?? ''), title = top ? NAME[top.k] : { home: c.name, squad: 'Squad', market: 'Transfers', world: 'Competitions', club: 'Club' }[s.tab]
  return <div className={'app sh' + (!top && s.tab === 'home' ? ' ish' : '')} style={accent(c)}>
    <TopBar />
    <header className="top">{top ? <button className="back" aria-label="Back" onClick={() => history.back()}><Ic n="back" s={25} /></button> : <Crest c={c} s={36} />}<div className="g"><h2>{title}</h2><div className="mu sm">{dateStr(w.day, w.yr, true)}</div></div>{!top && <><Bells /><button className="ib" aria-label="Settings" onClick={() => go('set')}><Ic n="cog" s={23} /></button></>}</header>
    <Side />
    <main className="scroll" key={key}><div className="crumb">{top && <button className="back" aria-label="Back" onClick={() => history.back()}><Ic n="back" s={25} /></button>}<h1>{title}</h1><span className="mu">{dateStr(w.day, w.yr, true)}</span></div><Net key={key}>{top ? top.k === 'player' ? <Player id={top.id!} /> : top.k === 'club' ? <ClubPage id={top.id!} /> : top.k === 'inbox' ? <Inbox /> : top.k === 'news' ? <News /> : top.k === 'pre' ? f ? <Pre f={f} /> : <Home play={play} /> : top.k === 'prep' ? nx ? <Pre f={nx} early={!f} /> : <Home play={play} /> : top.k === 'report' ? <Report /> : top.k === 'set' ? <Settings /> : top.k === 'fx' ? <MyFixtures /> : null : s.tab === 'home' ? <Home play={play} /> : s.tab === 'squad' ? <Squad /> : s.tab === 'market' ? <Market /> : s.tab === 'world' ? <Comps /> : <Club />}</Net></main>
    {top?.k !== 'pre' && (top?.k === 'report' ? <Dock onPlay={play}><button className="btn go wide" onClick={() => setTab('home')}>Continue<Ic n="arr" s={20} /></button></Dock> : s.resume && f?.id === s.resume.fx ? <Dock onPlay={play}><div className="g sm nxt"><b>Match in progress</b><div className="mu">Pick up where you left it</div></div><button className="btn go" onClick={() => { const l = s.resume!; void import('../audio/audio').then(({ sound }) => { sound.unlock(); sound.setVol({ master: w.prefs.vol, crowd: w.prefs.crowd, com: w.prefs.com }); S.match = { f, live: l, mode: l.mode === 'instant' ? 'extended' : l.mode }; S.stack = []; bump() }) }}><Ic n="play" s={20} />Resume</button></Dock> : <Dock onPlay={play} />)}
    <nav className="tabs">{([['home', 'Home'], ['squad', 'Squad'], ['market', 'Transfers'], ['world', 'World'], ['club', 'Club']] as const).map(([k, n]) => <button key={k} className={s.tab === k && !top ? 'on' : ''} aria-current={s.tab === k && !top ? 'page' : undefined} onClick={() => setTab(k)}><Ic n={k} />{n}{k === 'home' && un > 0 && <span className="dot">{un > 9 ? '9+' : un}</span>}</button>)}</nav>
    {sheetEl}{t}</div>
}
void db; void flush
