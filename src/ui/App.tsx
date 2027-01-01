import { Component, type ReactNode, useEffect } from 'react'
import * as db from '../state/db'
import { back, bump, commit, flush, go, leave, S, setTab, toast, useGame } from '../state/store'
import { advance, changeJob, nextFx, today, vacancies } from '../world/game'
import { onNow } from '../world/deadline'
import { lastCall } from '../world/deals'
import { eur } from '../world/market'
import { daily } from '../world/progress'
import { dateStr, seasonName } from '../world/season'
import { NATS } from '../world/types'
import { accent, Crest, Ic } from './bits'
import { ClubPage, Club } from './Club'
import { DeadPage } from './Dead'
import { Contracts, lastWord } from './Deals'
import { FoePage } from './Foe'
import { Comps, MyFixtures } from './Comps'
import { Home, Inbox, News, openMsg } from './Home'
import { Market } from './Market'
import { MatchScreen, Pre, Report } from './Match'
import { Player } from './Player'
import { PressRoom, SeasonReview } from './Press'
import { CrownNight } from './Night'
import { Settings } from './Settings'
import { music } from '../audio/music'
import { Bells, Dock, Side, Tabs, TopBar } from './Shell'
import { RescuePage } from './Rescue'
import { Orders } from './Orders'
import './Quick'
import { Squad } from './Squad'
import { Title } from './Title'

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
/** days pass until something needs you */
export async function cont() {
  const w = S.w; if (!w || S.busy) return; if (onNow(w)) { S.stack = []; go('dead'); return } if (today(w)) { go('pre'); return } if (lastCall(w)) { lastWord(); return } S.busy = 'on'; S.stack = []; bump(); let r = 'day', n = 0; const id0 = w.msg[0]?.id ?? 0
  while (r === 'day' && n++ < 21 && !lastCall(w)) { r = advance(w); bump(); await wait(70) }
  S.busy = ''; commit(); if (r === 'day' && lastCall(w)) lastWord(); else if (r === 'match') go('pre'); else if (r === 'dead') go('dead'); else if (r === 'season') { setTab('home'); if (w.rev && !w.over) go('rev', 1); else toast(`Welcome to ${seasonName(w.yr)}`) } else if (r === 'mail') { const m = w.msg.find(m => m.id > id0 && ((m.act && !m.act.done) || ['board', 'scout', 'youth'].includes(m.k))); if (m) openMsg(m) }
}
function Sacked() {
  const w = S.w!, L = vacancies(w)
  return <div className="app"><div className="scroll" style={{ paddingTop: 'calc(30px + var(--sat))' }}><h1>You have been dismissed</h1><p className="mu">{w.msg.find(m => m.title.startsWith('You have been dismissed'))?.body} Your reputation is {Math.round(w.me.rep)}. These clubs would talk to you.</p><div className="pn t">{L.map(c => <button className="li" key={c.id} onClick={() => { changeJob(w, c.id); toast(`Welcome to ${c.name}`); setTab('home'); commit() }}><Crest c={c} s={40} /><div className="g"><div className="b">{c.name}</div><div className="mu sm">{c.tier === 1 ? NATS[c.nat].l1 : NATS[c.nat].l2}</div></div><span className="num">{eur(c.cash)}</span></button>)}{!L.length && <p className="ct mu" style={{ padding: 20 }}>The phone isn't ringing. Wait a week and look again.</p>}</div><button className="btn full" onClick={() => { w.day += 7; if (w.day > 300) w.day = 1; w.me.rep = Math.min(100, w.me.rep + 2); commit() }}>Wait a week</button></div></div>
}
class Net extends Component<{ children: ReactNode }, { e: Error | null }> { state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e } } componentDidCatch(e: Error) { console.error(e) } render() { return this.state.e ? <div className="pn"><h3>This screen hit a problem</h3><p className="mu">Your career is safe. {this.state.e.message}</p><button className="btn full" onClick={() => { this.setState({ e: null }); S.sheet = null; if (S.guest) leave(); setTab('home') }}>Go home</button></div> : this.props.children } }
const NAME: Record<string, string> = { player: 'Player', club: 'Club', inbox: 'Inbox', pre: 'Match day', report: 'Full-time', set: 'Settings', fx: 'Fixtures', news: 'News', prep: 'Prepare', room: 'Press conference', night: 'Award night', rev: 'Season in review', dead: 'Deadline day', foe: 'Your rival', rescue: 'Rescue of the day', ask: 'Instructions', deals: 'Contracts' }
export function App() {
  const s = useGame(), w = s.w, sheetEl = s.sheet && <Net key="s">{s.sheet}</Net>, t = s.toast && <div className={'toast ' + s.toast.k} role="status">{s.toast.t}</div>; useEffect(() => { if (!w || s.match || w.over) return; const had = w.daily, x = daily(w); if (x) toast(`Daily challenge done: +${x} XP`); if (x || had !== w.daily) commit() }); useEffect(() => music.hold(!!s.match && s.match.mode !== 'instant'), [s.match]); useEffect(() => { document.title = w ? `${w.C[w.user]?.name ?? 'The Gaffer'} – The Gaffer` : 'The Gaffer' }, [w])
  if (!w) return <Net><Title />{sheetEl}{t}</Net>
  if (s.match) return <Net><div style={accent(w.C[w.user])}><MatchScreen />{t}</div></Net>
  if (w.over) return <Net><Sacked />{t}</Net>
  const c = w.C[w.user], top = s.stack[s.stack.length - 1], f = today(w), nx = nextFx(w), play = () => void cont(), own = (top?.k === 'pre' && !!f) || top?.k === 'report' || top?.k === 'room' || top?.k === 'dead' || top?.k === 'night' || top?.k === 'rescue' || (top?.k === 'rev' && top.id === 1), half = s.resume && f?.id === s.resume.fx ? s.resume : null, resume = () => { const l = half!; void import('../audio/audio').then(({ sound }) => { sound.unlock(); sound.setVol({ master: w.prefs.vol, crowd: w.prefs.crowd, com: w.prefs.com }); S.match = { f: f!, live: l, mode: l.mode }; S.stack = []; bump() }) }, key = top ? top.k + top.id : s.tab + (s.sub[s.tab] ?? ''), title = top ? NAME[top.k] : { home: c.name, squad: 'Squad', market: 'Transfers', world: 'Competitions', club: 'Club' }[s.tab]
  return <div className={'app sh' + (!top && s.tab === 'home' ? ' ish' : '')} style={accent(c)}>
    <TopBar />
    <header className="top">{top ? <button className="back" aria-label="Back" onClick={() => history.back()}><Ic n="back" s={25} /></button> : <Crest c={c} s={36} />}<div className="g"><h2>{title}</h2><div className="mu sm el">{f && !own ? <><b className="mdc">Match day</b> {dateStr(w.day, w.yr, true).replace(/ \d{4}$/, '')}</> : dateStr(w.day, w.yr, true)}</div></div>{!top && <><Bells /><button className="ib" aria-label="Settings" onClick={() => go('set')}><Ic n="cog" s={23} /></button></>}</header>
    <Side />
    <main className="scroll" key={key}><div className="crumb">{top && <button className="back" aria-label="Back" onClick={() => history.back()}><Ic n="back" s={25} /></button>}<h1>{title}</h1><span className="mu">{dateStr(w.day, w.yr, true)}</span></div><Net key={key}>{top ? top.k === 'player' ? <Player id={top.id!} /> : top.k === 'club' ? <ClubPage id={top.id!} /> : top.k === 'inbox' ? <Inbox /> : top.k === 'deals' ? <Contracts /> : top.k === 'news' ? <News /> : top.k === 'pre' ? f ? <Pre f={f} /> : <Home play={play} /> : top.k === 'prep' ? nx ? <Pre f={nx} early={!f} /> : <Home play={play} /> : top.k === 'report' ? <Report /> : top.k === 'set' ? <Settings /> : top.k === 'dead' ? <DeadPage /> : top.k === 'foe' ? <FoePage /> : top.k === 'rescue' ? <RescuePage /> : top.k === 'ask' ? <Orders /> : top.k === 'fx' ? <MyFixtures /> : top.k === 'room' ? <PressRoom id={top.id ?? 0} /> : top.k === 'night' ? <CrownNight id={top.id ?? 0} /> : top.k === 'rev' ? <SeasonReview fresh={top.id === 1} /> : null : s.tab === 'home' ? <Home play={play} /> : s.tab === 'squad' ? <Squad /> : s.tab === 'market' ? <Market /> : s.tab === 'world' ? <Comps /> : <Club />}</Net></main>
    {/* a page with its own last step puts it here, in the place of the menu */}
    <div id="foot" className="foot" />
    {!own && <><Dock onPlay={play} resume={half ? resume : undefined} /><Tabs onPlay={half ? resume : play} half={!!half} /></>}
    {sheetEl}{t}</div>
}
void db; void flush
