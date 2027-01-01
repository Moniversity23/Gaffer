import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { music } from '../audio/music'
import type { Gala } from '../render/gala'
import { hold, portrait } from '../render/portraits'
import { commit, go, setTab, useGame, W } from '../state/store'
import { eur, nm } from '../world/market'
import { bonus, line, NIGHT, NIGHT_Y, prize, race, seenNight, skip } from '../world/press'
import { ord } from '../world/life'
import { dateStr, seasonName } from '../world/season'
import { speech } from '../world/speech'
import type { Club, Player } from '../world/types'
import { Crest, Foot, HeroShot, Ic, kitOf, PFace, pose, sit } from './bits'
import { Crown, Star } from './Cab'

const vars = (a: string, b: string) => ({ '--h1': a, '--h2': b }) as CSSProperties
const Bits = (C: string[]) => Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37 + 11) % 100}%`, animationDelay: `${((i * 53) % 24) / 10}s`, animationDuration: `${2.6 + ((i * 29) % 17) / 10}s`, background: C[i % 4] }) as CSSProperties), Gold = Bits(['#ffd75e', '#fff3c4', '#ffb811', '#f2f5fb']), Silver = Bits(['#dfe9f6', '#8fd6ff', '#ffffff', '#49a9ea'])
/** a tie in the colour of his club, unless that is white */
const light = (h: string) => { const n = parseInt(h.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 }, tie = (c?: Club) => (c && [c.kit.a, c.kit.b, c.kit.c].find(x => light(x) < 190)) || '#1b2438'
/** the evening, step by step: the welcome, fifth, fourth and third place, the last two, the winner and his walk, his speech, the end */
const WALK = 5, TALK = 6, END = 7

/** the night of an award, the best player's or the best young player's: the five are in their seats, the votes are read out, and the winner walks to the microphone. Every part can be skipped. */
export function CrownNight({ id }: { id: number }) {
  useGame(); const w = W(), y = w.msg.find(m => m.id === id)?.act?.d.y ? 1 : 0, g = race(w, y), T = prize(y), best = y ? 'The best young player in the world' : 'The best player in the world', Sign = y ? Star : Crown, was = useRef(!!g?.out), [n, set] = useState(was.current ? END : 0), [k, setK] = useState(0), cv = useRef<HTMLCanvasElement>(null), st = useRef<Gala | null>(null)
  /** 0 the hall is being made ready, 1 the evening is on in 3D, 2 it is told in pictures */
  const [up, setUp] = useState<0 | 1 | 2>(was.current ? 2 : 0), [run, again] = useState(was.current ? 0 : 1), ok = !!g?.win && g.L.length === 5 && g.L.every(x => w.P[x.id]), tm = useRef(0), say = ok ? (g!.say ?? speech(w, y)) : []
  useEffect(() => { if (!ok) return; if (!g!.out) music.ready('roll', 'fan'); pose(w.P[g!.win]) }, [])
  // the stage: built once per showing, and taken down when you leave
  useEffect(() => {
    if (!ok || !run) return; let dead = false, raf = 0, s: Gala | null = null; const c = cv.current!
    const L = g!.L.map(x => w.P[x.id]), seats = L.slice().sort((a, b) => a.l.localeCompare(b.l) || a.id - b.id), late = setTimeout(() => { if (!s) { dead = true; setUp(2) } }, 16000)
    void (async () => {
      try {
        const file = import('../render/gala'); await Promise.race([Promise.all(L.map(p => portrait(sit(p), kitOf(p)))), new Promise(r => setTimeout(r, 3000))]); hold(true); const { Gala } = await file; if (dead) return
        const v = new Gala(c, seats.map(p => ({ p: sit(p), tie: tie(w.C[p.club]) })), seats.findIndex(p => p.id === g!.win), L.map(p => seats.indexOf(p)), undefined, !!y); try { await v.build() } catch (e) { v.dispose(); throw e } if (dead) { v.dispose(); return }
        s = st.current = v; clearTimeout(late); let last = performance.now(), quiet = 0; const size = () => v.resize(); addEventListener('resize', size); const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size); ro?.observe(c)
        const loop = (t: number) => { if (dead) { removeEventListener('resize', size); ro?.disconnect(); return } const dt = (t - last) / 1000; last = t; try { v.tick(dt) } catch (e) { console.error(e); dead = true; s = st.current = null; v.dispose(); setUp(2); return } quiet = v.over ? quiet + dt : 0; if (quiet < 25) raf = requestAnimationFrame(loop) }
        raf = requestAnimationFrame(loop); setUp(1)
      } catch (e) { console.warn('The ceremony is told in pictures:', e); clearTimeout(late); if (!dead) setUp(2) }
    })()
    return () => { dead = true; clearTimeout(late); cancelAnimationFrame(raf); st.current = null; s?.dispose(); hold(false) }
  }, [run])
  // the clock of the evening
  useEffect(() => {
    if (!ok || !up || n >= END) return; const s = st.current, on = () => set(x => x + 1); s?.show(n as 0); let t = 0
    if (n === 4) music.sting('roll'); if (n > 0 && n < 4) music.clap(1.6, 0.35)
    if (n === WALK) { if (!s) { set(END); return } const at = performance.now(), look = () => { if (st.current?.ready || performance.now() - at > 20000) set(TALK); else t = window.setTimeout(look, 200) }; look() }
    else if (n < WALK) t = window.setTimeout(on, s ? [3600, 3100, 3100, 3100, 3900][n] : n === 0 ? 1300 : n < 4 ? 1500 : 2700)
    tm.current = t; return () => clearTimeout(t || tm.current)
  }, [n, up])
  useEffect(() => { if (n !== TALK || !up) return; if (k >= say.length) { set(END); return } st.current?.say(k); const t = setTimeout(() => setK(k + 1), 1900 + say[k].length * 52); return () => clearTimeout(t) }, [n, k, up])
  useEffect(() => { if (!ok || !up) return; if (n === WALK) { music.sting('fan'); music.clap(7, 0.8) } if (n === END && st.current) { st.current.end(); music.clap(3, 0.6) } if (n >= WALK && !g!.out) { skip(w, id); seenNight(w, y); commit() } }, [n, up])
  if (!g?.win || !ok) return <div className="emp"><Ic n="crown" s={40} /><b>The hall is dark</b><p>The ceremony is on {dateStr(y ? NIGHT_Y : NIGHT, w.yr, true)}.</p><button className="btn full" style={{ marginTop: 14 }} onClick={() => setTab('home')}>Back</button></div>
  const on = n >= WALK, p = w.P[g.win], c = w.C[g.L[0].club], own = c.id === w.user, live = up === 1, two = [g.L[0], g.L[1]].map(x => w.P[x.id]).sort((a, b) => a.l.localeCompare(b.l)), at = n > 0 && n < 4 ? g.L[5 - n] : null, q: Player | null = at ? w.P[at.id] : null, facts = g.x ?? line(p)
  const go2 = () => { if (!up) { again(0); setUp(2) } set(WALK) }, replay = () => { setK(0); set(0); setUp(0); again(x => x + 1); music.ready('roll', 'fan'); document.querySelector('.scroll')?.scrollTo({ top: 0, behavior: 'smooth' }) }
  const tap = () => { if (n === TALK) setK(k + 1); else if (n < 4 && live) { clearTimeout(tm.current); set(n + 1) } }
  return <div className="nite"><section className={'gal' + (y ? ' yg2' : '') + (on && !live ? ' on' : '') + (run ? ' d' : '')} style={vars(c.kit.a, c.kit.b)} onClick={tap}>
    {run > 0 && <canvas key={run} ref={cv} className={'stg' + (live ? ' up' : '')} aria-hidden="true" />}
    {live ? <>
      <div className="stt" key={n < WALK ? n : n === TALK ? 't' + k : n}>{n === 0 ? <><small>{seasonName(g.yr)}</small><h2>{T}</h2><p>Good evening, and welcome</p></>
        : q && at ? <><b className="pl">{5 - n + 1}{ord(5 - n + 1)}</b><div><h2>{nm(q)}</h2><p><Crest c={w.C[at.club]} s={20} />{w.C[at.club]?.name}</p></div><b className="pts">{at.pts.toLocaleString()}</b></>
          : n === 4 ? <><small>And the winner is…</small><h2>{two[0].l} or {two[1].l}?</h2></>
            : n === WALK ? <><small>{best}</small><h2>{nm(p)}</h2><p><Crest c={c} s={20} />{c.name}</p></>
              : n === TALK ? <p className="wds">“{say[k]}”</p> : <><small>{T} {seasonName(g.yr)}</small><h2>{nm(p)}</h2><p>{facts}</p></>}</div>
      {n === TALK && <span className="qi" aria-hidden="true">{say.map((_, i) => <i key={i} className={i < k ? 'y' : i === k ? 'n' : ''} />)}</span>}
    </> : <><i className="bm a" /><i className="bm b" /><i className="bm c" />{on && (y ? Silver : Gold).map((s, i) => <i key={i} className="cnf" style={s} />)}
      <header><small>{seasonName(g.yr)}</small><h1>{T}</h1></header>
      {on ? <div className="win"><HeroShot p={p} cls="big" /><div className="wn"><Sign s={74} /><small>{best}</small><h2>{nm(p)}</h2><p><Crest c={c} s={24} />{c.name}</p><p>{facts}</p><b className="chip gold">{g.L[0].pts.toLocaleString()} points</b></div></div> : <div className="env" key={n >= 4 ? 'w' : 'n'}><Sign s={n >= 4 ? 118 : 92} /><b>{n === 0 ? (up ? 'Good evening, and welcome' : 'The guests take their seats') : n < 4 ? 'The votes of 256 coaches' : 'And the winner is…'}</b></div>}</>}</section>
    {n === END && own && <div className="pn row"><span className="ict"><Ic n="coin" s={24} /></span><span className="g">{y ? 'Your man is the best of his age in the world.' : 'Your man is the best in the world.'} The sponsors pay the club</span><b className="good num" style={{ fontSize: 22 }}>{eur(bonus(c, y))}</b></div>}
    {n === END && say.length > 0 && <div className="pn spk"><div className="row"><PFace p={p} /><h3 className="g">What {p.l} said</h3><button className="btn sm" onClick={replay}><Ic n="next" s={17} />{was.current && run === 0 ? 'Watch it' : 'Watch again'}</button></div>{say.map((x, i) => <p key={i}>{x}</p>)}</div>}
    <div className="rnk">{g.L.map((x, i) => ({ x, i })).slice(1).map(({ x, i }) => { const q: Player = w.P[x.id], up = n >= (i === 1 ? WALK : 5 - i); return <div key={i} className={up ? 'up' : ''}><b className="no">{i + 1}</b>{up ? <><PFace p={q} /><span className="g"><b className="el">{nm(q)}</b><small className="el">{w.C[x.club]?.name}{g.vote === x.id ? ' · your vote' : ''}</small></span><b className="pt">{x.pts.toLocaleString()}</b></> : <span className="g hid" />}</div> })}</div>
    {n === END && g.vote === g.win && <p className="ct mu sm">You voted for the winner.</p>}
    <Foot>{n === END ? <><button className="btn" onClick={() => setTab('home')}><Ic n="home" s={20} />Home</button>{!g.said && <button className="btn go" onClick={() => go('room', y ? id : 0)}><Ic n="mic" s={22} />Meet the press</button>}</> : on ? <button className="btn" onClick={() => set(END)}><Ic n="next" s={20} />Skip the speech</button> : <button className="btn" onClick={go2}><Ic n="next" s={20} />Skip to the winner</button>}</Foot></div>
}
