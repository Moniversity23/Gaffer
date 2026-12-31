import { Fragment, useMemo, useState } from 'react'
import { baseOf, familiarity, FORMATIONS, keyOf, layout, letterOf, settle } from '../engine/tactics'
import type { AttrKey } from '../engine/types'
import { commit, go, toast, useGame, useSub, W } from '../state/store'
import { ranks } from '../world/board'
import { autoXI } from '../world/game'
import { extraWhy, gains, places, promise, seldom, startExtra, stopExtra, workOf } from '../world/extra'
import { ACADS, acadCost, buildAcad, FOCUS, stars } from '../world/life'
import { eur, games, going, roots, worth } from '../world/market'
import { youthPay } from '../world/biz'
import { at } from '../world/ratings'
import { eff, fit, squad, strength } from '../world/season'
import { bill, turnover } from '../world/books'
import { TOP_AGE } from '../world/youth'
import { ZONES } from './Lines'
import { SUBS } from './subs'
import type { Player } from '../world/types'
import { Bar, cap, Card, flag, H, HoldTip, Ic, More, Ovr, PFace, PRow, quick, Seg, Sld, Stat, zone } from './bits'
import { far, YouthLeague, YouthTeam } from './Youth'
import { Desk, Eleven, Fits, Man, Outlook, Picked, same, type Spot, useSwap } from './Tactics'

export function Board() {
  useGame(); const w = W(), c = w.C[w.user], F = FORMATIONS[c.tac.formation], [sel, setSel] = useState<Spot | null>(null), S = squad(w, c.id).filter(p => p.sq !== 2 || c.xi.includes(p.id) || c.bench.includes(p.id)), rest = S.filter(p => !c.xi.includes(p.id) && !c.bench.includes(p.id)).sort((a, b) => b.ovr - a.ovr), st0 = strength(w, c.xi, c.tac.formation), ms = F.map((s, i) => [s, w.P[c.xi[i]]] as const).filter(([s, p]) => p && ['DM', 'CM', 'AM', 'LM', 'RM'].includes(s.pos)), st = { d: st0.def, a: st0.att, m: ms.reduce((a, [s, p]) => a + eff(p, s.pos), 0) / Math.max(1, ms.length) }
  const men = c.xi.map(id => w.P[id] as Player | undefined), ver = letterOf(c.tac.formation), rank = useMemo(() => ranks(S, ver), [ver, S.map(p => p.id * 100 + p.ovr).join()])
  const swap = (a: Spot, b: Spot) => {
    for (const [on, off] of [[a, b], [b, a]]) if (on.s < 100 && off.s >= 100 && off.id && !fit(w.P[off.id])) { toast(`${w.P[off.id].l} is not available`, 'bad'); setSel(null); return }
    const xi = [...c.xi], be = [...c.bench], put = (s: number, id: number) => { if (s < 100) xi[s] = id; else if (s < 200) be[s - 100] = id }; put(a.s, b.id); put(b.s, a.id); c.xi = xi; c.bench = be.filter(x => x > 0); setSel(null); commit()
  }
  // another version of the same shape keeps your men, each in the place nearest to his own. Another shape needs another eleven.
  const shape = (f: string) => { const was = layout(c.tac), same = baseOf(f) === baseOf(c.tac.formation); c.tac = { ...c.tac, formation: f }; if (same) { const at = settle(was, layout(c.tac), (i, pos) => (men[i] ? familiarity(men[i]!.pos, pos) : 1)), xi = [...c.xi]; c.xi.forEach((id, i) => { xi[at[i]] = id }); c.xi = xi } else autoXI(w); setSel(null); commit() }
  const D = useSwap(swap, a => quick(w.P[a.id])), one = D.held ?? sel, who = one?.id ? w.P[one.id] : null, tap = (a: Spot) => { if (D.moved()) return; if (!sel) setSel(a); else if (same(sel, a)) setSel(null); else swap(sel, a) }
  const mark = (a: Spot) => (same(one, a) ? ' sel' : '') + (D.isOver(a) ? ' over' : ''), rail = (L: Player[], s: (i: number) => number) => <div className="bench grp">{ZONES.map(([z, n]) => { const G = L.map((p, i) => ({ p, i })).filter(x => zone(x.p.pos) === z).sort((a, b) => b.p.ovr - a.p.ovr); return G.length > 0 && <div key={z} className={'bz ' + z}><small>{n}</small><div>{G.map(({ p, i }) => { const a = { id: p.id, s: s(i) }; return <Man key={p.id} p={p} q={eff(p, p.pos)} pos={p.pos} cls={(fit(p) ? '' : 'off') + mark(a)} onClick={() => tap(a)} {...D.grab(a)} aria-label={`${p.l}, ${p.pos}, fitness ${Math.round(p.cond)}%${p.inj > 0 ? ', injured' : p.susp > 0 ? ', suspended' : ''}`} /> })}</div></div> })}</div>
  return <><Desk id="desk" t={c.tac} men={men} rank={rank} shape={shape} set={x => { c.tac = { ...c.tac, ...x }; commit() }}
    team={<><Eleven f={c.tac.formation} men={men} who={who} one={one} D={D} tap={tap} />
      {one ? <Picked p={who} t={who ? `${who.pos}, ${Math.round(who.cond)}% fit. Tap another to swap` : 'Tap the player you want here'} clear={() => setSel(null)}>{who && <button className="btn s" onClick={() => go('player', who.id)}>Profile</button>}</Picked>
        : <div className="selb">{([['Defence', st.d], ['Midfield', st.m], ['Attack', st.a]] as [string, number][]).map(([n, v]) => <span className="tst" key={n}><b>{Math.round(v)}</b><small>{n}</small></span>)}<small className="g">Tap two players, or drag one, to swap them</small><button className="btn s" onClick={() => { autoXI(w); setSel(null); commit() }}>Best XI</button></div>}
      <h3 className="hd">Bench</h3>{rail(c.bench.map(id => w.P[id]).filter(Boolean), i => 100 + i)}
      {rest.length > 0 && <><h3 className="hd">Not in the squad</h3>{rail(rest, () => 200)}</>}</>}
    side={<><Outlook t={c.tac} men={men} /><Fits t={c.tac} rank={rank} use={b => shape(keyOf(b, ver))} /></>}
    more={<div className="pn"><h3>Captain and set pieces</h3>{([['cap', 'Captain', 'lea'], ['pen', 'Penalties', 'fin'], ['fk', 'Free kicks', 'fk'], ['cor', 'Corners', 'cro']] as [keyof NonNullable<typeof c.tk>, string, AttrKey][]).map(([k, n, a]) => { const L = c.xi.map(i => w.P[i]).filter(p => p && p.pos !== 'GK' || (p && k === 'cap')).sort((x, y) => at(y, a) - at(x, a)); return <div className="row" key={k} style={{ marginBottom: 8 }}><span className="g">{n}</span><select style={{ width: 190 }} aria-label={n} value={L.some(p => p.id === c.tk?.[k]) ? c.tk![k] : 0} onChange={e => { c.tk = { cap: 0, pen: 0, fk: 0, cor: 0, ...c.tk, [k]: +e.target.value }; commit() }}><option value={0}>Coaches choose</option>{L.map(p => <option key={p.id} value={p.id}>{p.l} ({Math.round(at(p, a))})</option>)}</select></div> })}</div>} />
    {D.held && who && <div className="ghost" ref={D.ghost} aria-hidden="true"><PFace p={who} /></div>}</>
}
const ORD: Record<string, number> = { GK: 0, D: 1, M: 2, F: 3 }
function List() {
  useGame(); const w = W(), [by, setBy] = useState('pos'), [cards, setCards] = useState(false), [z, setZ] = useState(''), [q, setQ] = useState(''), S = squad(w, w.user).filter(p => p.sq !== 2), K: Record<string, (a: Player, b: Player) => number> = { pos: (a, b) => ORD[zone(a.pos)] - ORD[zone(b.pos)] || b.ovr - a.ovr, ovr: (a, b) => b.ovr - a.ovr, cond: (a, b) => a.cond - b.cond, mor: (a, b) => a.mor - b.mor, val: (a, b) => b.val - a.val, until: (a, b) => a.until - b.until }, L = S.sort(K[by]), V = L.filter(p => (!z || (z === 'inj' ? p.inj > 0 || p.susp > 0 : zone(p.pos) === z)) && (!q || `${p.f} ${p.l}`.toLowerCase().includes(q.trim().toLowerCase()))), av = L.reduce((s, p) => s + p.age, 0) / Math.max(1, L.length), wage = bill(w, w.C[w.user]), away = w.P.filter(p => p && p.loan?.from === w.user)
  const R = (p: Player) => by === 'val' ? <span className="num">{eur(p.val)}</span> : by === 'until' ? <span className={'num ' + (p.until - w.yr <= 1 ? 'warn' : '')}>{p.until}</span> : by === 'mor' ? <div style={{ width: 46 }}><Bar v={p.mor} /></div> : by === 'cond' ? <div style={{ width: 46 }}><Bar v={p.cond} /></div> : <Ovr p={p} />
  const row = (p: Player) => <PRow key={p.id} p={p} ctl={<>{R(p)}<More p={p} /></>} sub={<>{flag(p.nat)} {p.age} · {p.st.ap} game{p.st.ap === 1 ? '' : 's'}{p.st.g ? `, ${p.st.g} goal${p.st.g > 1 ? 's' : ''}` : ''}{p.st.as ? `, ${p.st.as} assist${p.st.as > 1 ? 's' : ''}` : ''}{p.st.ap ? ` · ${(p.st.rt / p.st.ap).toFixed(1)}` : ''}</>} />, over = wage > turnover(w, w.C[w.user]) * 0.85
  return <><div className="tool"><label className="srch g"><Ic n="scout" s={20} /><input type="text" placeholder="Search your squad" value={q} onChange={e => setQ(e.target.value)} aria-label="Search your squad" /></label><button className="btn" onClick={() => setCards(!cards)}><Ic n={cards ? 'list' : 'squad'} s={19} />{cards ? 'List' : 'Cards'}</button></div>
    <Seg v={z} set={setZ} o={[['', 'All'], ['GK', 'GK'], ['D', 'DEF'], ['M', 'MID'], ['F', 'FWD'], ['inj', 'Out']]} />
    <div className="srt"><span className="mu sm">{V.length} player{V.length === 1 ? '' : 's'}</span><label>Sort by<select value={by} onChange={e => setBy(e.target.value)} aria-label="Sort by"><option value="pos">Position</option><option value="ovr">Rating</option><option value="cond">Fitness</option><option value="mor">Morale</option><option value="val">Value</option><option value="until">Contract</option></select></label></div>
    <HoldTip />
    {!V.length ? <p className="mu ct" style={{ padding: 20 }}>Nobody fits that.</p> : cards ? <div className="cg">{V.map(p => <Card key={p.id} p={p} />)}</div> : by === 'pos' ? ([['GK', 'Goalkeepers'], ['D', 'Defenders'], ['M', 'Midfielders'], ['F', 'Forwards']] as const).map(([k, n]) => { const G = V.filter(p => zone(p.pos) === k); return G.length > 0 && <Fragment key={k}><H r={G.length}>{n}</H><div className="pn t">{G.map(row)}</div></Fragment> }) : <div className="pn t">{V.map(row)}</div>}
    <div className="pn"><h3>Your squad</h3><div className="kp"><Stat v={L.length} t="Players" /><Stat v={av.toFixed(1)} t="Average age" /><Stat v={eur(wage)} t="Wages a week" c={over ? 'bad' : ''} /></div></div>
    {away.length > 0 && <><H>Out on loan</H><div className="pn t">{away.map(p => <PRow key={p.id} p={p} sub={`${w.C[p.club].name} · ${p.st.ap} apps, ${p.st.g} goals`} />)}</div></>}</>
}
/** six weeks alone with a coach, one man at a time */
function Intense() {
  const w = W(), all = places(w), X = (w.xt ?? []).filter(x => w.P[x.pid]?.club === w.user), [more, sM] = useState(false), [tab, sT] = useState(-1), all2 = seldom(w), G = [all2.filter(p => p.sq !== 2), all2.filter(p => p.sq === 2)], at = tab < 0 ? (G[0].length ? 0 : 1) : tab, C = G[at].slice(0, 14), key = `${w.day}.${C.map(p => p.id).join()}`, F = useMemo(() => new Map(C.map(p => [p.id, promise(w, p)])), [key]), worthIt = (p: Player) => { const f = F.get(p.id); return f ? f.on - f.off : 0 }, can = C.slice().sort((a, b) => worthIt(b) - worthIt(a)), L = can.slice(0, more ? 14 : 5), full = X.length >= all
  return <div className="pn t"><h3>Intense training</h3><p className="mu sm" style={{ margin: 0, padding: '0 12px 8px' }}>Six weeks alone with a coach, for players who seldom play. They improve much faster, but it tires them, there is a small risk of injury, and they rest for four weeks afterwards.</p>
    <div className="xpl" role="img" aria-label={`${X.length} of ${all} places used`}>{Array.from({ length: all }, (_, i) => <i key={i} className={i < X.length ? 'on' : ''} />)}<small>{all - X.length} of {all} places free{w.staff.filter(s => s.kind === 'coach').length < 3 ? '. More coaches, more places' : ''}</small></div>
    {X.map(x => { const p = w.P[x.pid], g = gains(p, x.from).slice(0, 2); return <PRow key={p.id} p={p} sub={g.length ? `So far: ${g.map(s => `+${s.d} ${s.n}`).join(', ')}` : `Works on ${FOCUS[workOf(p)].name.toLowerCase()}`} ctl={<><span className="xwk"><b>{x.left}</b><small>week{x.left === 1 ? '' : 's'}</small></span><button className="btn s" onClick={() => { stopExtra(w, p.id); toast(`${p.l} is back in normal training`); commit() }}>Stop</button></>} /> })}
    {G[0].length > 0 && G[1].length > 0 && <div className="seg" style={{ margin: '4px 12px 0' }}>{['First team', 'Youth team'].map((n, i) => <button key={n} className={at === i ? 'on' : ''} onClick={() => { sT(i); sM(false) }}>{n}</button>)}</div>}
    {L.length > 0 && <p className="xh">Who would gain most in six weeks</p>}{L.map(p => { const f = F.get(p.id) ?? { on: 0, off: 0 }, why = extraWhy(w, p); return <PRow key={p.id} p={p} sub={<>{p.sq === 2 ? `${p.age} years old` : `${p.st.ap} game${p.st.ap === 1 ? '' : 's'}`} · <b className="good">+{Math.max(0, f.on).toFixed(1)}</b> instead of +{Math.max(0, f.off).toFixed(1)}</>} ctl={<button className="btn s p" disabled={!!why} title={why} onClick={() => { const e = startExtra(w, p); toast(e || `${p.l} starts intense training`, e ? 'bad' : ''); commit() }}>{full ? 'Full' : why ? 'Resting' : 'Start'}</button>} /> })}
    {can.length > 5 && <button className="li ac b" style={{ justifyContent: 'center' }} onClick={() => sM(!more)}>{more ? 'Show fewer' : `Show ${can.length - 5} more`}</button>}{!L.length && !X.length && <p className="mu sm" style={{ padding: '4px 12px 14px', margin: 0 }}>Everybody who could still improve is playing. Well done.</p>}</div>
}
function Training() {
  useGame(); const w = W(), S = squad(w, w.user).filter(p => !p.lad), g = S.filter(p => p.log.length > 1).map(p => ({ p, d: p.log[p.log.length - 1] - p.log[Math.max(0, p.log.length - 7)] })).filter(x => x.d).sort((a, b) => b.d - a.d)
  return <><div className="pn"><h3>Team focus</h3><div className="opt">{Object.entries(FOCUS).map(([k, f]) => <button key={k} aria-pressed={w.training.focus === k} className={w.training.focus === k ? 'on' : ''} onClick={() => { w.training.focus = k; commit() }}>{f.name}</button>)}</div><div className="mu sm" style={{ margin: '14px 0 5px' }}>Workload</div><Sld v={w.training.load} set={v => { w.training.load = v; commit() }} o={[[0, 'Light'], [1, 'Normal'], [2, 'Intense']]} /><p className="mu sm" style={{ margin: '10px 0 0' }}>{['Players recover quicker but improve slowly.', 'A steady balance of growth and freshness.', 'Faster growth, slower recovery between matches.'][w.training.load]}</p></div>
    <Intense />
    {g.length > 0 && <div className="pn t"><h3>Last six months</h3>{g.slice(0, 12).map(({ p, d }) => <PRow key={p.id} p={p} right={<span className={'num ' + (d > 0 ? 'good' : 'bad')} style={{ fontSize: 18 }}>{d > 0 ? '+' : ''}{d}</span>} />)}</div>}
    <div className="pn t"><h3>Individual work</h3>{S.filter(p => p.age < 24 || p.tr).sort((a, b) => b.pot - b.ovr - (a.pot - a.ovr)).slice(0, 16).map(p => <PRow key={p.id} p={p} ctl={<select value={p.tr} style={{ width: 132, flex: 'none' }} onChange={e => { p.tr = e.target.value; commit() }} aria-label={`Training for ${p.l}`}><option value="">With the team</option>{Object.entries(FOCUS).slice(1, 8).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}</select>} />)}</div></>
}
/** every youth you have today, the best first, with his rating */
export function Boys() {
  const w = W(), L = w.P.filter(p => p && ((p.club === w.user && p.sq === 2 && !p.loan) || (p.loan?.from === w.user && p.age <= TOP_AGE))).sort((a, b) => b.ovr - a.ovr || b.pot - a.pot)
  return <><H r={L.length ? `${L.length} boy${L.length > 1 ? 's' : ''}, ${Math.round(L.reduce((n, p) => n + p.ovr, 0) / L.length)} on average` : undefined}>Your youths now</H><div className="pn t">{L.map(p => <PRow key={p.id} p={p} sub={<>{flag(p.nat)} {p.age} · {p.loan ? `at ${w.C[p.club].name}` : far(w, p)}</>} />)}{!L.length && <p className="mu sm" style={{ padding: 14, margin: 0 }}>No boys yet. The next intake comes in March.</p>}</div></>
}
/** the men this club made: what they were, what they are, and what that saves and earns */
function Made() {
  const w = W(), c = w.C[w.user], M = squad(w, c.id).filter(p => p.sq !== 2 && roots(p)).map(p => ({ p, o: roots(p), was: Math.round(p.buy?.ovr ?? p.log[0] ?? p.ovr), like: going(p, c) * 1.05 })).sort((a, b) => b.p.ovr - a.p.ovr), y = youthPay(w, c), save = M.reduce((s, x) => s + Math.max(0, x.like - x.p.wage), 0)
  return <div className="pn t"><h3>Made here</h3><p className="mu sm" style={{ margin: '0 0 4px', padding: '0 12px' }}>{M.length ? `Players you raised or made much better. They ask for less than a stranger would${save > 0 ? `, which saves you about ${eur(save)} a week` : ''}.` : 'Nobody yet. Bring boys up from the youth team, or sign a young man and help him grow: he will ask for a fair wage, not a star\'s.'}</p>
    {M.map(({ p, o, was, like }) => { const d = p.ovr - was; return <PRow key={p.id} p={p} right={<span className="r"><b className={'num ' + (d > 0 ? 'good' : '')} style={{ fontSize: 17 }}>{d > 0 ? `${was} to ${p.ovr}` : p.ovr}</b><small className="mu xs" style={{ display: 'block' }}>worth {eur(worth(w, p))}</small></span>} sub={<>{o === 'ours' ? 'Raised here' : 'Made better here'} · {games(p) ? `${games(p)} game${games(p) > 1 ? 's' : ''}` : 'no games yet'} · {like > p.wage * 1.06 ? `saves ${eur(like - p.wage)}` : `${eur(p.wage)} a week`}</>} /> })}
    <div className="row sb" style={{ padding: '10px 12px 13px' }}><span className="sm mu g">Youth bonus this season, for {y.n} full game{y.n === 1 ? '' : 's'} by your own boys and players under 21</span><b className="num good">{eur(y.pay)}</b></div></div>
}
/** the youth team, its league, and the schools the boys come from */
function Academy() {
  useGame(); const w = W(), c = w.C[w.user], [t, T] = useState(yt), set = (v: string) => { yt = v; T(v) }
  return <><Seg v={t} set={set} o={[['team', 'The boys'], ['lg', 'League'], ['ac', 'Academies']]} />{t === 'team' ? <YouthTeam /> : t === 'lg' ? <YouthLeague /> : <>
    <Boys />
    <Made />
    <H>Academies around the world</H><div className="two">{Object.entries(ACADS).map(([k, a]) => { const l = w.acad[k] ?? 0; return <div className="pn" key={k}><div className="row"><span className="ict"><Ic n="acad" s={24} /></span><div className="g"><b className="nm1">{a.name}</b><div className="mu sm">{a.note}</div></div></div><div className="pips" role="img" aria-label={l ? `Level ${l} of 5` : 'Not built'}>{[1, 2, 3, 4, 5].map(i => <i key={i} className={i <= l ? 'on' : ''} />)}</div>{l < 5 && <button className="btn s full" disabled={c.cash < acadCost(w, k)} onClick={() => { const e = buildAcad(w, k); toast(e || `${a.name} is now level ${w.acad[k]}`, e ? 'bad' : ''); commit() }}>{l ? 'Upgrade' : 'Open academy'} for {eur(acadCost(w, k))}</button>}</div> })}</div></>}</>
}
let yt = 'team'
export function Squad() { useGame(); const [t, T] = useSub('squad', 'tac'); return <><Seg v={t} set={T} o={SUBS.squad} />{t === 'tac' ? <Board /> : t === 'list' ? <List /> : t === 'train' ? <Training /> : <Academy />}</> }
