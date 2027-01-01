import { useState } from 'react'
import { go, useGame, W } from '../state/store'
import { spots } from '../world/honours'
import { nm } from '../world/market'
import { dateStr } from '../world/season'
import { FINAL, leading, LEAGUE, lines, YAWARDS, type YLine, youth } from '../world/youth'
import { Crest, H, Mark, PFace, PosTag, PRow, Seg, Stat } from './bits'
import { Cup, Prizes } from './Cab'

/** the best eight of something, the first one in gold, as on the pages of the big leagues */
const Top = ({ n, L, f, show }: { n: string; L: YLine[]; f: (x: YLine) => number; show?: (x: YLine) => string }) => { const w = W(), R = [...L].sort((a, b) => f(b) - f(a) || a.ap - b.ap || b.p.ovr - a.p.ovr).slice(0, 8).filter(x => f(x) > 0); return R.length ? <div className="pn t tp"><h3>{n}</h3>{R.map((x, i) => <PRow key={x.p.id} p={x.p} sub={`${x.me ? `${x.p.age} years old` : w.C[x.club].name} · ${x.ap} game${x.ap === 1 ? '' : 's'}`} right={<span className={'num tpn' + (i ? '' : ' one')}>{show ? show(x) : f(x)}</span>} />)}</div> : null }
/** how the youth team and every boy in its league are doing, and the four small trophies they play for */
export function YouthStats() {
  useGame(); const w = W(), y = youth(w), [all, sA] = useState(false); if (!y) return null
  const r = y.table.find(x => x.t === w.user)!, E = lines(w, y), L = E.filter(x => all || x.me), over = y.win !== undefined, D = leading(w, y), mine = E.filter(x => x.me).sort((a, b) => b.ap - a.ap || b.av - a.av), cs = y.g.filter(g => (g.h === w.user && !g.ag) || (g.a === w.user && !g.hg)).length, past = spots(w.awards.filter(a => YAWARDS.some(z => z.n === a.t)).map(a => ({ n: a.t, yr: a.yr, club: a.club, pid: a.pid, x: a.x })))
  return <><div className="pn"><h3>Our season in the {LEAGUE}</h3><div className="kp"><Stat v={r.w} t="Won" /><Stat v={r.d} t="Drawn" /><Stat v={r.l} t="Lost" /><Stat v={r.gf} t="Goals for" /><Stat v={r.ga} t="Goals against" /><Stat v={cs} t="Clean sheets" /></div></div>
    <H r={over ? 'Winners' : y.rd ? 'Who leads now' : undefined}>Youth awards</H><div className="pn t yaw">{D.map(({ a, x }) => <button key={a.k} className="li" disabled={!x} onClick={() => x && go('player', x.p.id)}><Cup s={30} off={!over} /><span className="g"><b className="el blk">{a.n}</b><small className="mu sm blk">{x ? <>{nm(x.p)}{x.me ? '' : `, ${w.C[x.club].name}`}: {a.say(x)}</> : a.t}</small></span>{x && <PFace p={x.p} />}</button>)}
      <p className="mu sm">{over ? 'The prizes were given out the evening after the final.' : `The prizes are given out the evening after the final, on ${dateStr(FINAL, w.yr)}.`}</p></div>
    {y.rd > 0 ? <><Seg v={all ? 'a' : 'm'} set={v => sA(v === 'a')} o={[['m', 'Our boys'], ['a', 'Whole league']]} />
      <div className="two"><Top n="Goals" L={L} f={x => x.g} /><Top n="Assists" L={L} f={x => x.as} /><Top n="Average rating" L={L.filter(x => x.ap >= Math.max(1, y.rd * 0.35))} f={x => x.av} show={x => x.av.toFixed(2)} /><Top n="Clean sheets" L={L.filter(x => ['GK', 'CB', 'LB', 'RB'].includes(x.p.pos))} f={x => x.cs} />{!all && <Top n="Best on the pitch" L={L} f={x => x.mom} />}</div>
      {!all && <><H r={`${mine.length} played`}>Every boy this season</H><div className="pn t yst"><div className="yr0"><span className="g" /><span>Games</span><span>Goals</span><span>Assists</span><span>Average</span></div>{mine.map(x => <button key={x.p.id} className="li" onClick={() => go('player', x.p.id)}><PosTag p={x.p.pos} /><span className="g el b">{x.p.f[0]}. {x.p.l}</span><span className="num">{x.ap}</span><span className="num">{x.g}</span><span className="num">{x.as}</span><Mark v={x.av} /></button>)}</div></>}</>
      : <p className="mu ct" style={{ padding: 16 }}>The first game is on {dateStr(19, w.yr)}. From then on you see every goal, assist and rating here.</p>}
    {past.length > 0 && <><H>Winners so far</H><div className="pn t"><Prizes L={past} /></div></>}</>
}
