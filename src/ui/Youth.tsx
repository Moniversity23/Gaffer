import { useMemo, useState } from 'react'
import { commit, go, setTab, toast, useGame, W } from '../state/store'
import { ord, stars } from '../world/life'
import { place } from '../world/quick'
import { dateStr, seasonName, sortTable, squad } from '../world/season'
import type { Player, YGame, YStat } from '../world/types'
import { avg, LEAGUE, lately, nextYouth, ready, star, WAYS, youth, youthCoach, youthPos } from '../world/youth'
import { cap, Crest, flag, H, HoldTip, Ic, Mark, More, PRow, Seg } from './bits'
import { Table } from './Comps'

export const far = (w: ReturnType<typeof W>, p: Player) => cap(stars(w, p).replace(/^(the very|the|a strong|a) /, '').replace('hard to see as a professional', 'below professional').replace(' player', '').replace('useful man for this club', 'useful here'))
/** the last few youth games of one boy, newest on the right */
const Form = ({ s }: { s?: YStat }) => <span className="yfm" aria-label={s?.form.length ? `Last games: ${s.form.map(x => x.toFixed(1)).join(', ')}` : 'No games yet'}>{(s?.form ?? []).slice(-4).map((x, i) => <i key={i} className={x >= 7.4 ? 'a' : x >= 6.7 ? 'b' : x >= 6 ? 'c' : 'd'} style={{ height: 5 + Math.max(0, Math.min(5, x - 4.6)) * 3.6 }} />)}</span>
/** one result, with who scored */
function Game({ g }: { g: YGame }) {
  const w = W(), mine = g.h === w.user || g.a === w.user, us = g.h === w.user ? g.hg - g.ag : g.ag - g.hg, sc = (g.pl ?? []).filter(x => x[3] && w.P[x[0]]), m = g.mom !== undefined && g.mom >= 0 ? w.P[g.mom] : null
  return <div className={'yg' + (mine ? us > 0 ? ' w' : us < 0 ? ' l' : ' d' : '')}><div className="row"><span className="el g r">{w.C[g.h].name}</span><Crest c={w.C[g.h]} s={22} /><b className="num">{g.hg}-{g.ag}</b><Crest c={w.C[g.a]} s={22} /><span className="el g">{w.C[g.a].name}</span></div>{mine && (sc.length > 0 || m) && <p>{sc.map(x => `${w.P[x[0]].l}${x[3] > 1 ? ` ${x[3]}` : ''}`).join(', ')}{sc.length > 0 && m ? '. ' : ''}{m ? `Best: ${m.l}` : ''}</p>}</div>
}

export function YouthTeam() {
  useGame(); const w = W(), y = youth(w), [by, sBy] = useState<'form' | 'far'>('form'), Y = squad(w, w.user, 2).filter(p => !p.loan), guests = squad(w, w.user).filter(p => p.sq !== 2 && !p.loan && w.yt?.st[p.id]?.ap), key = Y.map(p => p.id * 100 + p.ovr).join(), R = useMemo(() => ready(w).slice(0, 3), [key, w.day]); if (!y) return null
  const S = (p: Player) => y.st[p.id], who = youthCoach(w), n = nextYouth(w), best = star(w, y), last = y.g.filter(g => g.h === w.user || g.a === w.user).at(-1), way = WAYS.find(x => x[0] === y.way)!, L = [...Y].sort((a, b) => (by === 'far' ? b.pot - a.pot : (avg(S(b)) || 1) + Math.min(1, (S(b)?.ap ?? 0) / 3) - (avg(S(a)) || 1) - Math.min(1, (S(a)?.ap ?? 0) / 3) || b.ovr - a.ovr))
  const row = (p: Player) => { const s = S(p); return <PRow key={p.id} p={p} sub={<>{flag(p.nat)} {p.age} · {by === 'far' ? far(w, p) : s?.ap ? `${s.ap} game${s.ap > 1 ? 's' : ''}${s.g ? `, ${s.g} goal${s.g > 1 ? 's' : ''}` : ''}${s.as ? `, ${s.as} assist${s.as > 1 ? 's' : ''}` : ''}` : y.rd ? 'has not played yet' : far(w, p)}</>} ctl={<><Form s={s} />{s?.ap ? <Mark v={avg(s)} /> : <b className="mk n">-</b>}<More p={p} /></>} /> }
  return <><div className="pn yhd"><div className="row"><span className="ypos"><b>{y.rd ? <>{youthPos(w, y)}<sup>{ord(youthPos(w, y))}</sup></> : 'New'}</b><small>{y.rd ? `after ${Math.min(14, y.rd)} of 14` : 'season'}</small></span><div className="g"><b className="nm1">{LEAGUE}</b><p>{n ? `${n.final ? 'The final' : 'Next'}: ${n.home ? 'at home to' : 'away to'} ${n.opp.name}, ${dateStr(n.day, w.yr)}` : y.win !== undefined ? `${w.C[y.win].name} are the champions` : 'The season is over'}</p></div></div>
      {last && <Game g={last} />}
      <div className="ycoach"><small>{who ? `${who.name} picks the team. What should come first?` : 'Nobody coaches the boys full time, so they learn more slowly.'}</small>{who ? <><div className="seg">{WAYS.map(([k, t]) => <button key={k} className={y.way === k ? 'on' : ''} onClick={() => { y.way = k; toast(`${who.name} knows what you want`); commit() }}>{t}</button>)}</div><p>{way[2]}</p></> : <button className="btn s full" onClick={() => setTab('club', 'staff')}>Hire a youth coach</button>}</div></div>
    {R.length > 0 && <><H>Ready for the first team</H><div className="pn t">{R.map(({ p, why }) => <PRow key={p.id} p={p} sub={why} ctl={<button className="btn s p" onClick={() => { toast(place(w, p, 0)); commit() }}>Move up</button>} />)}</div></>}
    <HoldTip />
    <H r={`${Y.length} boys`}>The boys</H><Seg v={by} set={v => sBy(v as 'form')} o={[['form', 'How they play'], ['far', 'How far they can go']]} />
    <div className="pn t">{L.map(row)}{!Y.length && <p className="mu sm" style={{ padding: 14, margin: 0 }}>No boys yet. The next intake comes in March.</p>}</div>
    {guests.length > 0 && <><H r={`${guests.length} ${guests.length > 1 ? 'men' : 'man'}`}>Lent by the first team</H><div className="pn t">{guests.sort((a, b) => avg(S(b)) - avg(S(a))).map(row)}</div></>}
    <p className="mu sm yn">A boy who plays every youth game, and plays well, grows about one and a half times as fast as one who only trains. {best ? `${best.f} ${best.l}${best.sq === 2 ? '' : ', lent by the first team,'} is the best of them so far, ${lately(S(best)).toFixed(1)} on average in his last games.` : ''}</p></>
}
export function YouthLeague() {
  useGame(); const w = W(), y = youth(w), [all, sA] = useState(false); if (!y) return null
  const G = y.g.filter(g => all || g.h === w.user || g.a === w.user).slice().reverse(), days = [...new Set(G.map(g => g.day))]
  return <><div className="pn t"><h3>{LEAGUE}</h3><Table T={sortTable(y.table)} me={w.user} hi={2} /><p className="mu sm" style={{ margin: 0, padding: '9px 12px 12px' }}>Everybody plays everybody twice. The first two meet in a final in May.</p></div>
    <H>Results</H><Seg v={all ? 'a' : 'm'} set={v => sA(v === 'a')} o={[['m', 'Our games'], ['a', 'All games']]} />{days.length ? days.map(d => <div key={d} className="pn ygd"><small>{G.find(g => g.day === d)!.rd >= 14 ? 'The final, ' : ''}{dateStr(d, w.yr)}</small>{G.filter(g => g.day === d).map(g => <Game key={g.h} g={g} />)}</div>) : <p className="mu ct" style={{ padding: 16 }}>No games yet.</p>}
    {!!w.yts?.length && <><H>Earlier seasons</H><div className="pn t">{[...w.yts].reverse().map(s => <button key={s.yr} className="li" onClick={() => go('club', s.club)}><Ic n="cal" s={22} /><span className="g">{seasonName(s.yr)}</span><b className="num">{s.win === s.club ? 'Champions' : `${s.pos}${ord(s.pos)}`}</b></button>)}</div></>}</>
}
