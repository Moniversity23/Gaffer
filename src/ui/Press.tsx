import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { music } from '../audio/music'
import { commit, go, setTab, useGame, W } from '../state/store'
import { eur, nm } from '../world/market'
import { bonus, CROWN, enter, fxText, line, onward, say, seenNight, NIGHT, skip } from '../world/press'
import { ord } from '../world/life'
import { dateStr, seasonName } from '../world/season'
import type { Player, Review, World } from '../world/types'
import { Crest, Fact, Foot, HeroShot, Face, Ic, Mini, PFace, Stat, pose } from './bits'
import { Cup } from './Player'

const vars = (a: string, b: string) => ({ '--h1': a, '--h2': b }) as CSSProperties
const PAPER = ['Daily Whistle', 'Touchline', 'Sunday Terrace', 'Final Third TV']
/** the head coach behind the table, in front of the club's wall */
function Stage({ w, t }: { w: World; t: string }) {
  const c = w.C[w.user], m = w.me
  return <section className="prm" style={vars(c.kit.a, c.kit.b)}><div className="wall" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <span key={i}>{(i + (i >> 2)) % 2 ? <b>{PAPER[(i * 5 + (i >> 2)) % 4]}</b> : <Crest c={c} s={34} />}</span>)}</div>
    <i className="flsh a" /><i className="flsh b" /><i className="flsh c" />
    <Face p={{ id: m.seed, grp: m.grp, age: m.age, h: 181, w: 80 }} kit={{ a: '#1b2230', b: '#1b2230', c: '#e9edf3', pat: 0, shorts: '#111', socks: '#111', num: '#fff' }} cls="B" big />
    <div className="dsk"><svg viewBox="0 0 200 60" aria-hidden="true">{[[62, 26, -14], [84, 18, -6], [116, 18, 6], [138, 26, 14]].map(([x, y, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}><rect x="-1.500" y="12" width="3" height="40" fill="#39435a" /><rect x="-5" y="-6" width="10" height="20" rx="5" fill={['#e2434f', '#1c2536', '#2b86ff', '#ffc62e'][i]} /><path d="M-5 3h10" stroke="rgba(255,255,255,.55)" strokeWidth="1.500" /></g>)}</svg><div><small>{t}</small><b>{m.name}</b></div></div></section>
}
/** questions, your answers, and what each one did. A letter, the night itself, or a big match brings you here. */
export function PressRoom({ id }: { id: number }) {
  useGame(); const w = W(), one = useRef(true), [end, setEnd] = useState<{ h: string; n: number } | null>(null)
  if (one.current) { one.current = false; if (w.room?.m !== id) enter(w, id, id < -1 ? w.fx.find(f => f.id === -1 - id) : undefined) }
  useEffect(() => { document.querySelector('.scroll')?.scrollTo({ top: 0 }) }, [w.room?.i, !!end])
  const r = w.room, leave = () => (id < -1 ? history.back() : setTab('home'))
  if (end) return <div className="prs"><Stage w={w} t="Thank you, everybody" /><div className="hdl"><small>Tomorrow in the papers</small><h1>{end.h}</h1><p>{end.n > 1 ? `${end.n} questions answered.` : 'One question, one answer.'} The headline is in the News.</p></div><Foot><button className="btn go wide" onClick={leave}>{id < -1 ? 'On to the match' : 'Leave the room'}<Ic n="arr" s={20} /></button></Foot></div>
  if (!r) return <div className="emp"><Ic n="mic" s={40} /><b>The room is empty</b><p>The reporters have gone home.</p><button className="btn full" style={{ marginTop: 14 }} onClick={leave}>Back</button></div>
  const q = r.L[r.i], got = r.got[r.i], a = got === undefined ? null : q.a[got], who = q.who ? w.P[q.who] : null, last = r.i === r.L.length - 1
  const pick = (i: number) => { if (say(w, i)) commit() }
  const next = () => { const n = r.L.length; if (!onward(w)) setEnd({ h: w.news[0]?.t ?? '', n }); commit() }
  return <div className="prs"><Stage w={w} t={r.t} />
    <div className="qn"><div className="row"><span className="ict"><Ic n="mic" s={22} /></span><div className="g"><b>{q.by}</b><small>{q.of}</small></div>{r.L.length > 1 && <span className="qi" aria-label={`Question ${r.i + 1} of ${r.L.length}`}>{r.L.map((_, i) => <i key={i} className={i < r.i ? 'y' : i === r.i ? 'n' : ''} />)}</span>}</div>
      <div className="row qt">{who && !q.vote && <PFace p={who} cls="L" />}<h2>{q.q}</h2></div></div>
    {a ? <div className="did"><p className="you"><small>You said</small>{a.t}</p><p>{a.r}</p><div className="fxs">{a.fx.map((f, i) => { const x = fxText(w, f); return <span key={i} className={'chip ' + (x.ok ? 'good' : 'bad')}>{x.t} <b>{x.v > 0 ? '+' : '−'}{Math.abs(x.v)}</b></span> })}</div></div>
      : <div className={'ans' + (q.vote ? ' v' : '')}>{q.a.map((x, i) => { const p = x.who ? w.P[x.who] : null; return <button key={i} onClick={() => pick(i)}>{p ? <><PFace p={p} /><span className="g"><b>{nm(p)}</b><small>{w.C[p.club]?.name}</small><small>{line(p)}</small></span>{p.club >= 0 && <Crest c={w.C[p.club]} s={30} />}</> : <><span className="g"><b>{x.t}</b></span><Ic n="arr" s={20} /></>}</button> })}</div>}
    {a && <Foot><button className="btn go wide" onClick={next}>{last ? 'Finish' : 'Next question'}<Ic n="arr" s={20} /></button></Foot>}</div>
}

const Gold = Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37 + 11) % 100}%`, animationDelay: `${((i * 53) % 24) / 10}s`, animationDuration: `${2.6 + ((i * 29) % 17) / 10}s`, background: ['#ffd75e', '#fff3c4', '#ffb811', '#f2f5fb'][i % 4] }) as CSSProperties)
export const Crown = ({ s = 60 }: { s?: number }) => <svg width={s} height={s * 0.78} viewBox="0 0 100 78" aria-hidden="true"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b0" /><stop offset=".45" stopColor="#ffc62e" /><stop offset="1" stopColor="#c47f0a" /></linearGradient></defs><path d="M8 22 29 40 50 10 71 40 92 22 84 60H16z" fill="url(#cg)" stroke="#8f5c05" strokeWidth="1.500" strokeLinejoin="round" /><rect x="15" y="62" width="70" height="11" rx="3" fill="url(#cg)" stroke="#8f5c05" strokeWidth="1.500" /><g fill="#fff6d2" stroke="#8f5c05"><circle cx="8" cy="19" r="5" /><circle cx="50" cy="7" r="5.500" /><circle cx="92" cy="19" r="5" /></g><g><circle cx="50" cy="67.500" r="3.200" fill="#e2434f" /><circle cx="32" cy="67.500" r="2.600" fill="#2b86ff" /><circle cx="68" cy="67.500" r="2.600" fill="#2b86ff" /></g></svg>
/** the night of the award: fifth to second, a held breath, and the winner */
export function CrownNight({ id }: { id: number }) {
  useGame(); const w = W(), g = w.gala, [n, set] = useState(g?.out ? 5 : 0)
  useEffect(() => { if (!g?.win) return; if (!g.out) music.ready('roll', 'fan'); const p = w.P[g.win]; if (p) pose(p) }, [])
  useEffect(() => { if (!g?.win || g.out) return; const t = setTimeout(() => set(n + 1), n === 0 ? 1300 : n < 4 ? 1500 : 2700); if (n === 4) music.sting('roll'); return () => clearTimeout(t) }, [n])
  useEffect(() => { if (n >= 5 && g?.win && !g.out) { music.sting('fan'); skip(w, id); seenNight(w); commit() } }, [n])
  if (!g?.win || g.L.some(x => !w.P[x.id])) return <div className="emp"><Ic n="crown" s={40} /><b>The hall is dark</b><p>The ceremony is on {dateStr(NIGHT, w.yr, true)}.</p><button className="btn full" style={{ marginTop: 14 }} onClick={() => setTab('home')}>Back</button></div>
  const on = n >= 5, p = w.P[g.win], c = w.C[g.L[0].club], own = c.id === w.user
  return <div className="nite"><section className={'gal' + (on ? ' on' : '')} style={vars(c.kit.a, c.kit.b)}><i className="bm a" /><i className="bm b" /><i className="bm c" />{on && Gold.map((s, i) => <i key={i} className="cnf" style={s} />)}
    <header><small>{seasonName(g.yr)}</small><h1>{CROWN}</h1></header>
    {on ? <div className="win"><HeroShot p={p} cls="big" /><div className="wn"><Crown s={74} /><small>The best player in the world</small><h2>{nm(p)}</h2><p><Crest c={c} s={24} />{c.name}</p><p>{line(p)}</p><b className="chip gold">{g.L[0].pts.toLocaleString()} points</b></div></div> : <div className="env" key={n >= 4 ? 'w' : 'n'}><Crown s={n >= 4 ? 118 : 92} /><b>{n === 0 ? 'Good evening, and welcome' : n < 4 ? 'The votes of 256 coaches' : 'And the winner is…'}</b></div>}</section>
    {on && own && <div className="pn row"><span className="ict"><Ic n="coin" s={24} /></span><span className="g">Your man is the best in the world. The sponsors pay the club</span><b className="good num" style={{ fontSize: 22 }}>{eur(bonus(c))}</b></div>}
    <div className="rnk">{g.L.map((x, i) => ({ x, i })).slice(1).map(({ x, i }) => { const q: Player = w.P[x.id], up = n >= 5 - i; return <div key={i} className={up ? 'up' : ''}><b className="no">{i + 1}</b>{up ? <><PFace p={q} /><span className="g"><b className="el">{nm(q)}</b><small className="el">{w.C[x.club]?.name}{g.vote === x.id ? ' · your vote' : ''}</small></span><b className="pt">{x.pts.toLocaleString()}</b></> : <span className="g hid" />}</div> })}</div>
    {on && g.vote === g.win && <p className="ct mu sm">You voted for the winner.</p>}
    <Foot>{on ? <><button className="btn" onClick={() => setTab('home')}><Ic n="home" s={20} />Home</button>{!g.said && <button className="btn go" onClick={() => go('room', 0)}><Ic n="mic" s={22} />Meet the press</button>}</> : <button className="btn" onClick={() => set(5)}><Ic n="next" s={20} />Skip to the winner</button>}</Foot></div>
}

const gap = (r: Review) => r.aim - r.pos
/** the season on one page, the moment it is over */
export function SeasonReview({ fresh }: { fresh?: boolean }) {
  useGame(); const w = W(), r = w.rev; if (!r) return <div className="emp"><Ic n="cal" s={40} /><b>No season behind you yet</b><p>Your first review comes when this season ends.</p></div>
  const c = w.C[r.club], g = w.P[r.goals[0]], b = w.P[r.best[0]], k = w.C[r.coachClub], cr = w.P[r.crown], d = r.cash[1] - r.cash[0], n = r.w + r.d + r.l, pt = r.w * 3 + r.d, two = !!b && g === b && r.goals[1] > 0
  return <div className="rvw"><section className="pb clp" style={vars(c.kit.a, c.kit.b)}><span className="wm"><Crest c={c} s={250} /></span><Crest c={c} s={86} /><div className="who"><small>{seasonName(r.yr)} season</small><h1>{r.pos === 1 ? 'Champions' : `${r.pos}${ord(r.pos)} place`}</h1><p>{r.move === 'up' ? 'Promoted! The whole town is out on the streets.' : r.move === 'down' ? 'Relegated. Next season starts with a promise to come back.' : gap(r) >= 2 ? `The board hoped for ${r.aim}${ord(r.aim)}. You beat that.` : r.pos === 1 ? 'The title is yours, and the board got just what it asked for.' : gap(r) >= -1 ? 'About what the board expected.' : `The board hoped for ${r.aim}${ord(r.aim)}.`}{r.was > 0 && r.move === '' && r.was !== r.pos ? ` ${r.was}${ord(r.was)} the year before.` : ''}</p></div></section>
    {r.tro.length > 0 && <div className="pn"><h3>Trophies</h3><div className="cab">{r.tro.map((t, i) => <div key={i}><Cup s={44} /><b>{t}</b></div>)}</div></div>}
    <div className="pn"><h3>The numbers</h3><div className="kp"><Stat v={r.w} t="Won" /><Stat v={r.d} t="Drawn" /><Stat v={r.l} t="Lost" /><Stat v={r.gf} t="Goals for" /><Stat v={r.ga} t="Goals against" /><Stat v={n ? (pt / n).toFixed(2) : '–'} t="Points a match" /></div>{n > 0 && <div className="ob" style={{ marginTop: 13 }}><i style={{ flex: r.w }} /><i style={{ flex: r.d }} /><i style={{ flex: r.l }} /></div>}{r.win && <div className="fcts" style={{ marginTop: 9 }}><Fact n="Best win" v={r.win} w /></div>}</div>
    <div className="two">{(g || b) && <div className="pn"><h3>Your players</h3><div className="duo">{b && <div><Mini p={b} /><small>Player of the season{two && ' and top scorer'}</small><b>{r.best[1].toFixed(2)} average{two && `, ${r.goals[1]} goals`}</b></div>}{g && !two && r.goals[1] > 0 && <div><Mini p={g} /><small>Top scorer</small><b>{r.goals[1]} goals</b></div>}</div></div>}
      <div className="pn"><h3>Off the pitch</h3><div className="fcts"><Fact n="Money in the bank" v={eur(r.cash[1])} /><Fact n="Over the season" v={`${d >= 0 ? '+' : '−'}${eur(Math.abs(d))}`} c={d >= 0 ? 'good' : 'bad'} /><Fact n="Coach of the season" v={r.mine ? <span className="ac">You, {w.me.name}!</span> : <>{r.coach} <small>{k?.name}</small></>} w />{cr && <Fact n={CROWN} v={<>{nm(cr)}</>} w />}</div></div></div>
    {fresh && <Foot><button className="btn go wide" onClick={() => setTab('home')}>Start {seasonName(r.yr + 1)}<Ic n="arr" s={20} /></button></Foot>}</div>
}
