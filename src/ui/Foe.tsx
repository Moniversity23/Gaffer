import { useState } from 'react'
import { commit, go, useGame, W } from '../state/store'
import { comp } from '../world/game'
import { foeClub, foeWhen, HANDS, meet, mood, nextFoe } from '../world/foe'
import { ord, position } from '../world/life'
import { dateStr, seasonName } from '../world/season'
import type { Fixture } from '../world/types'
import { Bar, Crest, Face, H, Ic, Stat } from './bits'

const SUIT = { a: '#2a1c1c', b: '#2a1c1c', c: '#f0e9e9', pat: 0, shorts: '#111', socks: '#111', num: '#fff' }
/** his face */
export const FoeFace = ({ cls = 'L' }: { cls?: string }) => { const F = W().foe; return F ? <Face p={{ id: F.seed, grp: F.grp, age: 44 + (F.seed % 14), h: 181, w: 82 }} kit={SUIT} cls={cls} big={cls !== ''} /> : null }
const MC: Record<string, string> = { Calm: 'var(--good)', Cold: 'var(--info)', Bitter: 'var(--warn)', 'Open war': 'var(--bad)' }
/** what the grudge costs you at this level, in plain words */
const DOES: [number, string][] = [[18, 'He talks to the papers before you meet'], [35, 'He rings for your men when they are not happy'], [40, 'His team is prepared for you better than for anybody else'], [40, 'He bids for the men you want'], [60, 'He pins your words to his dressing room wall']]

/** the coach who has it in for you: how things stand, what he remembers, and the story so far */
export function FoePage() {
  useGame(); const w = W(), F = w.foe, c = foeClub(w), old = w.foes ?? []
  if (!F) return <>{!old.length && <div className="emp"><Ic n="shield" s={40} /><b>Nobody has it in for you</b><p>Not yet. Beat the wrong coach, or say the wrong thing about him, and that will change.</p></div>}<Past /></>
  const me = w.C[w.user], m = mood(F.heat), n = nextFoe(w), pos = (x: typeof me) => { const p = position(w, x); return `${p}${ord(p)}` }, same = c && c.nat === me.nat && c.tier === me.tier, played = w.comps.some(x => x.k === 'league' && x.teams.includes(me.id) && x.table.some(r => r.p > 0))
  return <div className="fop"><section className="fhr" style={{ '--h1': c?.kit.a ?? '#3a4152', '--h2': c?.kit.b ?? '#232a3a' } as any}><FoeFace cls="B" /><div className="g"><small>{c ? 'Your rival' : 'Your rival, out of work'}</small><h1>{F.name}</h1>{c ? <button className="row fcl" onClick={() => go('club', c.id)}><Crest c={c} s={30} /><b className="el">{c.name}</b></button> : <span className="mu">Waiting for a new job</span>}<span className="chip mdd" style={{ color: MC[m] }}>{m}</span></div></section>
    <div className="pn"><div className="row sb" style={{ marginBottom: 7 }}><b>How bad it is between you</b><b style={{ color: MC[m] }}>{Math.round(F.heat)}%</b></div><Bar v={F.heat} c={MC[m]} />
      <ul className="dos">{DOES.map(([h, t]) => <li key={t} className={F.heat >= h ? 'y' : ''}><Ic n={F.heat >= h ? 'check' : 'x'} s={15} />{t}</li>)}</ul><p className="mu sm" style={{ margin: '9px 0 0' }}>Beating him, or answering him in the papers, makes it worse and your fans love it. Shaking his hand and kind words calm it down.</p></div>
    <div className="pn"><h3>Between the two of you</h3><div className="grid3">{([['You won', F.h[0], 'good'], ['Drawn', F.h[1], ''], ['He won', F.h[2], 'bad']] as const).map(([t, v, k]) => <Stat key={t} v={v} t={t} c={k} />)}</div>
      {same && played && <p className="ct" style={{ margin: '12px 0 0' }}>You are <b>{pos(me)}</b> and he is <b>{pos(c)}</b> in the league.</p>}
      {n ? <p className="mu ct sm" style={{ margin: '8px 0 0' }}>Next time: {dateStr(n.day, w.yr, true)}, {n.n ? 'on neutral ground' : n.h === w.user ? 'at your place' : 'at his place'}. {comp(w, n).name}.</p> : <p className="mu ct sm" style={{ margin: '8px 0 0' }}>You do not meet again this season, as far as the fixtures go.</p>}
      {(() => { const y = c && w.yt?.yr === w.yr ? w.yt : null, G = y?.g.filter(g => (g.h === c!.id && g.a === w.user) || (g.a === c!.id && g.h === w.user)) ?? []; return G.length ? <p className="ct sm" style={{ margin: '8px 0 0' }}>Your youth teams met too: {G.map(g => { const a = g.h === w.user ? g.hg : g.ag, b = g.h === w.user ? g.ag : g.hg; return `${a > b ? 'you won' : a < b ? 'he won' : 'a draw,'} ${Math.max(a, b)}-${Math.min(a, b)}` }).join(', then ')}.</p> : y?.table.some(r => r.t === c!.id) ? <p className="mu ct sm" style={{ margin: '8px 0 0' }}>His under-20s play in the same youth league as your boys.</p> : null })()}</div>
    {F.said.length > 0 && <div className="pn"><h3>What you said, and he wrote down</h3>{F.said.slice(0, 6).map((s, i) => <blockquote key={i} className="nbk">"{s.t}"<small>{seasonName(s.yr)}</small></blockquote>)}</div>}
    <div className="pn"><h3>The story so far</h3><div className="tln">{F.log.slice(0, 18).map((l, i) => <div key={i} className={l.g > 0 ? 'up' : l.g < 0 ? 'dn' : ''}><i /><span className="g">{l.t}</span><small>{foeWhen(w, l)}</small></div>)}</div></div>
    <Past /></div>
}
function Past() { const w = W(), L = w.foes ?? []; return L.length ? <div className="pn t"><div style={{ padding: '14px 14px 4px' }}><H>Old rivals</H></div>{L.map((f, i) => <div key={i} className="li"><span className="ict"><Ic n="shield" s={22} /></span><div className="g"><b>{f.name}</b><div className="mu sm">{f.how}, {seasonName(f.yr)}</div></div><small className="nw">{f.h[0]} won, {f.h[1]} drawn, {f.h[2]} lost</small></div>)}</div> : null }

/** a small box for the front page */
export function FoeCard() {
  const w = W(), F = w.foe, c = foeClub(w); if (!F) return null; const m = mood(F.heat), n = nextFoe(w), d = n ? n.day - w.day : 0
  return <button className="row foc" onClick={() => go('foe')}><FoeFace /><span className="g"><b className="nm1 el">{F.name}</b><small className="el">{c?.name ?? 'Out of work'}</small><small><b style={{ color: MC[m] }}>{m}</b>{n ? (d <= 0 ? ', you meet today' : `, you meet in ${d} day${d > 1 ? 's' : ''}`) : ''}</small></span><Ic n="arr" s={18} /></button>
}
/** on the way to a match against him */
export function FoeNote() { const w = W(), F = w.foe!; return <button className="pkr foebx" onClick={() => go('foe')}><FoeFace cls="" /><span className="g"><b className="el">{F.name} again</b><small>{F.said[0] ? `He has not forgotten: "${F.said[0].t}"` : `You won ${F.h[0]}, he won ${F.h[2]}`}</small></span><Ic n="arr" s={20} /></button> }
/** the final whistle has gone, and he comes towards you */
export function Hand({ f }: { f: Fixture }) {
  useGame(); const w = W(), F = w.foe, [out, set] = useState(''); if (!F || (F.hand !== f.id && !out)) return null
  return <div className="pn hnd"><div className="row"><FoeFace /><div className="g"><h3>{F.name} comes towards you</h3><p className="mu" style={{ margin: '5px 0 0' }}>{out || 'The final whistle has gone, and every camera is on the two of you.'}</p></div></div>{!out && <div className="hnb">{HANDS.map(([k, n, t]) => <button key={k} className="btn" onClick={() => { set(meet(w, k)); commit() }}><b>{n}</b><small>{t}</small></button>)}</div>}</div>
}
