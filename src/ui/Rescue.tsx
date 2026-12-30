import { useEffect, useState } from 'react'
import { sound } from '../audio/audio'
import { viewOf } from '../match/session'
import { release } from '../render/portraits'
import { autosave, bump, commit, go, S, setTab, toast, useGame, W } from '../state/store'
import { canTry, dayNo, kindOf, open, peek, runNow, type Scene, scene, shareText, STAR_XP, take, TRIES, untilNext, WEEK } from '../world/rescue'
import { compLabel } from '../world/season'
import { comp } from '../world/game'
import { Crest, Foot, Ic } from './bits'
import { Aims, Goals, matchKits, MatchHero, Three } from './Match'

/** the scene of a day, built once, and again after it has been played in */
let memo: Scene | null = null
export function sceneOf(n: number): Scene { if (memo?.n !== n) { const w = W(); memo = scene(n, w.me, w.prefs) } return memo }
/** the clock on the page moves on by itself */
function useClock() { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), 30000); return () => clearInterval(t) }, []) }
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`

/** on the home page: what is wrong today, and how you did */
export function RescueCard() {
  useClock(); const w = W(), n = dayNo(), b = peek(w, n), k = kindOf(n), run = runNow(w, n), open1 = canTry(b)
  return <button className={'bx rsc' + (open1 && !b.tries ? ' new' : '')} onClick={() => { S.paid = null; go('rescue') }}><span className="rsm"><b>{k.min}'</b><small>{k.sc[0]}-{k.sc[1]}</small></span><span className="g"><small className="ac b">Rescue of the day</small><b className="rst1">{k.t}</b><small>{open1 ? (b.tries ? `${TRIES - b.tries} of ${TRIES} tries left` : 'Take over a team in trouble') : `The next one comes in ${untilNext()}`}{run > 0 && `, ${days(run)} in a row`}</small></span><Three n={b.best} s={22} /><Ic n="arr" s={20} /></button>
}

const WORDS = ['Not this time. They will still remember that you came.', 'You kept them in it. There was more to be had.', 'What a night. They want to know your name.', 'Everything you could ask for. They are singing about you.']
export function RescuePage() {
  useGame(); useClock(); const w = W(), n = dayNo(), b = peek(w, n), run = runNow(w, n), p = S.paid, [x, setX] = useState<Scene | null>(() => p?.x ?? (memo?.n === n ? memo : null)), [busy, setBusy] = useState(false)
  // the little world takes a slow device a moment: the page comes first
  useEffect(() => { if (x) return; const t = setTimeout(() => setX(sceneOf(n)), 40); return () => clearTimeout(t) }, [x])
  const start = () => {
    if (busy) return; setBusy(true); sound.unlock(); sound.setVol({ master: w.prefs.vol, crowd: w.prefs.crowd, com: w.prefs.com }); release()
    setTimeout(() => {
      try {
        const y = sceneOf(n), nth = take(w, n); if (!nth) { setBusy(false); bump(); return }
        const o = open(y, nth), v = viewOf(w.prefs.view), mode = v === 'instant' ? 'full' : v; memo = null; S.paid = null; S.guest = { x: y, home: w }; S.w = y.w; S.match = { f: y.f, live: { fx: y.f.id, set: o.set, st: o.st, ev: o.ev, mode, at: Date.now() }, mode }; S.stack = []; autosave(true); bump()
      } catch (e) { console.error(e); setBusy(false); toast('This rescue could not start. Your career is safe', 'bad') }
    }, 60)
  }
  const share = async () => { if (!p) return; const text = shareText(p, p.x.kind), url = location.origin + location.pathname; try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied. Paste it to a friend') } } catch (e) { if ((e as Error).name !== 'AbortError') toast('Sharing did not work on this device', 'bad') } }
  if (!x) return <div className="pn ct mu" style={{ padding: 40 }}>Somebody is calling…</div>
  const g = x.w, { f, me, kind } = x, H = g.C[f.h], A = g.C[f.a], T = me ? [kind.sc[1], kind.sc[0]] : kind.sc, d = (f.hs - f.as) * (me ? -1 : 1) || (f.ph - f.pa) * (me ? -1 : 1), more = canTry(b), week = Array.from({ length: 7 }, (_, i) => n - 6 + i), to = WEEK - (run % WEEK)
  return <><MatchHero f={f} H={H} A={A} b={matchKits(H, A)[1].a} still you={me} mid={p ? <><span className={'res ' + (d > 0 ? 'w' : d < 0 ? 'l' : 'd')}>{d > 0 ? 'Victory' : d < 0 ? 'Defeat' : 'Draw'}</span><b className="fs">{f.hs} - {f.as}</b>{(f.ph > 0 || f.pa > 0) && <small>{f.ph}-{f.pa} on penalties</small>}</> : <><span className="res d">{kind.min} minutes gone</span><b className="fs">{T[0]} - {T[1]}</b></>}>{p ? p.feed.length > 0 && <Goals l={p.feed} /> : <div className="sm ct" style={{ opacity: 0.92 }}>{compLabel(comp(g, f), f)}</div>}</MatchHero>
    {p && <div className="pn rsr"><span className={'big3 s' + p.stars}><Three n={p.stars} s={54} /></span><h2>{WORDS[p.stars]}</h2><p className="mu">{p.xp > 0 ? `+${p.xp} XP for you as a manager` : p.stars && p.stars <= p.was ? 'You already had these stars today' : 'No stars, but the day counts'}{p.fresh && p.run > 1 ? `, and ${days(p.run)} in a row` : ''}.</p>{p.gift && <button className="btn full" onClick={() => go('player', p.gift!.id)}><Ic n="gift" s={19} />{p.gift.name} joins your youth team</button>}<button className="btn full" onClick={share}><Ic n="arr" s={18} />{p.stars ? 'Send your stars to a friend' : 'Dare a friend to try it'}</button></div>}
    <div className="two"><div className="pn"><h2>{kind.t}</h2>{!p && <p className="yt"><Crest c={me ? A : H} s={26} /><span>You take over <b>{g.C[g.user].name}</b></span></p>}<p className="stry">{kind.s(g.C[g.user].name, me ? H.name : A.name)}</p><Aims need={kind.need} n={p ? p.stars : b.best} /><p className="mu sm" style={{ margin: '12px 0 0' }}>{more ? `${TRIES - b.tries} of ${TRIES} tries left today.` : b.best >= 3 ? 'Nothing left to win here today.' : 'No tries left today.'} Everybody gets the same match, and the next one comes in {untilNext()}.</p></div>
      <div className="pn"><h3>Your week</h3><div className="wk7">{week.map(i => { const l = b.log.find(l => l.n === i); return <span key={i} className={(l ? 'on' : '') + (i === n ? ' now' : '')}><small>{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][(((i + 3) % 7) + 7) % 7]}</small><Three n={l?.s ?? 0} s={11} /></span> })}</div>
        <p className="sm" style={{ margin: '12px 0 0' }}>{run > 0 ? <><b>{days(run)} in a row.</b> {to === WEEK && b.last === n ? 'A new week starts tomorrow.' : `${days(to)} more, and a young talent knocks on your academy's door.`}</> : `Play one every day. After ${WEEK} days in a row a young talent knocks on your academy's door.`}</p>
        <div className="kv3"><span><b>{b.all}</b><small>{b.all === 1 ? 'star' : 'stars'}</small></span><span><b>{b.days}</b><small>{b.days === 1 ? 'day played' : 'days played'}</small></span><span><b>{b.top}</b><small>longest row</small></span></div><p className="mu xs" style={{ margin: '10px 0 0' }}>One star is worth {STAR_XP[1]} XP, two {STAR_XP[2]}, three {STAR_XP[3]}. Your own club is not touched by any of this.</p></div></div>
    <Foot>{p || !more ? <button className="btn" onClick={() => { S.paid = null; setTab('home'); commit() }}>Back to your club</button> : <button className="btn" onClick={() => setTab('home')}>Not now</button>}{more && <button className="btn go" disabled={busy} onClick={start}><Ic n="play" s={22} />{busy ? 'On your way' : b.tries ? 'Try again' : 'Take over'}</button>}</Foot></>
}
