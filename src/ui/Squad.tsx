import { type ButtonHTMLAttributes, Fragment, useEffect, useRef, useState } from 'react'
import { FORMATION_NAMES, FORMATIONS, MENTALITY, familiarity } from '../engine/tactics'
import type { AttrKey, Pos, Tactics } from '../engine/types'
import { commit, go, toast, useGame, useSub, W } from '../state/store'
import { autoXI } from '../world/game'
import { ACADS, acadCost, buildAcad, FOCUS, stars } from '../world/life'
import { eur, games, going, roots, worth } from '../world/market'
import { youthPay } from '../world/biz'
import { at } from '../world/ratings'
import { eff, fit, squad, strength } from '../world/season'
import { bill, turnover } from '../world/books'
import { ZONES } from './Lines'
import type { Player } from '../world/types'
import { Bar, cap, Card, flag, H, Ic, Ovr, PFace, PRow, Seg, Sheet, sheet, Sld, Stat, zone } from './bits'

/** the board is a pitch seen from the stand behind your own goal, so the far end is a little narrower */
const taper = (y: number) => 0.8 + y * 0.002, line = (...q: [number, number][]) => 'M' + q.map(([x, y]) => `${(40 + (x - 40) * taper(y)).toFixed(2)} ${y}`).join('L')
export const PitchLines = () => <svg viewBox="0 0 80 100" preserveAspectRatio="none" fill="none" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <path key={i} d={line([0, i * 10], [80, i * 10], [80, i * 10 + 10.1], [0, i * 10 + 10.1]) + 'z'} fill={i % 2 ? '#1b5f31' : '#20703a'} />)}<g stroke="rgba(255,255,255,.42)" strokeWidth=".45"><path d={line([3.5, 3], [76.5, 3], [76.5, 97], [3.5, 97]) + 'z' + line([3.5, 50], [76.5, 50]) + line([20, 3], [20, 17], [60, 17], [60, 3]) + line([20, 97], [20, 83], [60, 83], [60, 97]) + line([31, 3], [31, 8], [49, 8], [49, 3]) + line([31, 97], [31, 92], [49, 92], [49, 97])} /><ellipse cx="40" cy="50" rx="8.6" ry="7.4" /></g></svg>
/** where every place stands on the board, nudged apart so that no name covers another man's face or rating */
const spots = new Map<string, [number, number][]>()
export function slots(f: string): [number, number][] {
  const had = spots.get(f); if (had) return had
  const L = FORMATIONS[f].map(s => { const y = s.pos === 'GK' ? 91.5 : 74.5 - s.x * 62.5; return [50 + s.z * 42 * taper(y), y] as [number, number] })
  for (let n = 0; n < 24; n++) for (let i = 1; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (dx > 16.4 || dy > 14.6) continue
    if (dy > 3) { const k = (14.8 - dy) / 4, u = a[1] > b[1] ? 1 : -1; a[1] += k * u; b[1] -= k * u } else { const k = (16.6 - dx) / 4, u = a[0] > b[0] ? 1 : -1; a[0] += k * u; b[0] -= k * u }
  }
  spots.set(f, L); return L
}
const grade = (v: number) => (v >= 80 ? 'a' : v >= 70 ? 'b' : v >= 60 ? 'c' : 'd')
/** a man on the board: his face, his rating in that place, and how fresh he is */
export function Man({ p, q, pos, cls = '', alt, ...o }: { p?: Player; q: number; pos: string; cls?: string; alt?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...o} className={'pl ' + cls}>{p ? <><b className={'q ' + (alt ? 'alt' : grade(q))}>{Math.round(q)}</b><PFace p={p} /><span className="n">{p.l}</span><i className="cn"><i style={{ width: Math.max(6, p.cond) + '%', background: p.cond > 74 ? '#35c97a' : p.cond > 55 ? '#ffb224' : '#ff5a52' }} /></i></> : <><span className="face plus">+</span><span className="n">{pos}</span></>}</button>
}
/** every formation with a small drawing of it */
export const Shapes = ({ v, set }: { v: string; set: (f: string) => void }) => <div className="shapes">{FORMATION_NAMES.map(f => <button key={f} aria-pressed={f === v} className={f === v ? 'on' : ''} onClick={() => set(f)}><svg viewBox="0 0 80 78" aria-hidden="true">{FORMATIONS[f].slice(1).map((s, i) => <circle key={i} cx={40 + s.z * 33} cy={68 - s.x * 58} r="5.6" />)}</svg><b>{f}</b></button>)}</div>
export function Levers({ t, set }: { t: Tactics; set: (x: Partial<Tactics>) => void }) {
  // A plain call, not a component: a component made in here would be new on every match tick, and its buttons would swallow taps.
  const R = (n: string, k: keyof Tactics, o: [number, string][]) => <div key={k} className="lvr"><div className="sm mu">{n}</div><Sld v={t[k] as number} set={v => set({ [k]: v })} o={o} /></div>
  return <div className="lvrs">{[R('Mentality', 'mentality', MENTALITY.map((m, i) => [i - 2, m])), R('Pressing', 'press', [[0, 'Stand off'], [1, 'Balanced'], [2, 'Press hard']]), R('Tempo', 'tempo', [[0, 'Slow'], [1, 'Normal'], [2, 'Fast']]), R('Defensive line', 'line', [[0, 'Deep'], [1, 'Normal'], [2, 'High']]), R('Passing', 'passing', [[0, 'Short'], [1, 'Mixed'], [2, 'Direct']]), R('Width', 'width', [[0, 'Narrow'], [1, 'Normal'], [2, 'Wide']]), R('Attack through', 'focus', [[-1, 'Middle'], [0, 'Mixed'], [1, 'Wings']]), R('Tackling', 'tackling', [[0, 'Stay on feet'], [1, 'Normal'], [2, 'Get stuck in']]), R('When you win the ball', 'counter', [[0, 'Keep it'], [1, 'Counter fast']]), R('Corners', 'corners', [[0, 'Near post'], [1, 'Mixed'], [2, 'Far post']]), R('Free kicks', 'freekicks', [[0, 'Cross'], [1, 'Mixed'], [2, 'Shoot']]), R('Late in games', 'timewaste', [[0, 'Keep playing'], [1, 'Waste time']])]}</div>
}
/** a place on the board: 0-10 on the pitch, 100 and up on the bench, 200 left out */
interface Spot { id: number; s: number }
const same = (a: Spot | null, b: Spot) => !!a && a.s === b.s && a.id === b.id
/** pick two men, or carry one onto the other: they change places */
function useSwap(swap: (a: Spot, b: Spot) => void) {
  const f = useRef(swap); f.current = swap
  const d = useRef<{ a: Spot; x: number; y: number; on: boolean } | null>(null), quiet = useRef(0), ghost = useRef<HTMLDivElement>(null), [held, setHeld] = useState<Spot | null>(null), [over, setOver] = useState(-1)
  useEffect(() => {
    const spot = (x: number, y: number): Spot | null => { const e = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-s]'); return e ? { s: +e.dataset.s!, id: +e.dataset.id! } : null }
    const put = (x: number, y: number) => { if (ghost.current) ghost.current.style.transform = `translate(${x}px,${y}px)` }
    const move = (e: PointerEvent) => { const g = d.current; if (!g) return; if (!g.on) { const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y); if (Math.hypot(dx, dy) < 9 || (g.a.s > 99 && e.pointerType === 'touch' && dx > dy)) return; g.on = true; setHeld(g.a) } put(e.clientX, e.clientY); requestAnimationFrame(() => put(e.clientX, e.clientY)); const t = spot(e.clientX, e.clientY); setOver(t && !same(g.a, t) ? t.s * 1e5 + t.id : -1); const sc = document.querySelector('main.scroll'), r = sc?.getBoundingClientRect(); if (sc && r) { if (e.clientY > r.bottom - 54) sc.scrollBy(0, 9); else if (e.clientY < r.top + 40) sc.scrollBy(0, -9) } }
    const drop = (e: PointerEvent) => { const g = d.current; d.current = null; if (!g?.on) return; quiet.current = performance.now(); setHeld(null); setOver(-1); const t = e.type === 'pointerup' ? spot(e.clientX, e.clientY) : null; if (t && !same(g.a, t)) f.current(g.a, t) }
    addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop); return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop) }
  }, [])
  return { held, ghost, isOver: (a: Spot) => over === a.s * 1e5 + a.id, moved: () => performance.now() - quiet.current < 350, grab: (a: Spot) => ({ 'data-s': a.s, 'data-id': a.id, onPointerDown: (e: React.PointerEvent) => { if (a.id && !e.button) d.current = { a, x: e.clientX, y: e.clientY, on: false } }, onContextMenu: (e: React.MouseEvent) => e.preventDefault() }) }
}
export function Board() {
  useGame(); const w = W(), c = w.C[w.user], F = FORMATIONS[c.tac.formation], [sel, setSel] = useState<Spot | null>(null), S = squad(w, c.id).filter(p => p.sq !== 2 || c.xi.includes(p.id) || c.bench.includes(p.id)), rest = S.filter(p => !c.xi.includes(p.id) && !c.bench.includes(p.id)).sort((a, b) => b.ovr - a.ovr), st0 = strength(w, c.xi, c.tac.formation), ms = F.map((s, i) => [s, w.P[c.xi[i]]] as const).filter(([s, p]) => p && ['DM', 'CM', 'AM', 'LM', 'RM'].includes(s.pos)), st = { d: st0.def, a: st0.att, m: ms.reduce((a, [s, p]) => a + eff(p, s.pos), 0) / Math.max(1, ms.length) }
  const swap = (a: Spot, b: Spot) => {
    for (const [on, off] of [[a, b], [b, a]]) if (on.s < 100 && off.s >= 100 && off.id && !fit(w.P[off.id])) { toast(`${w.P[off.id].l} is not available`, 'bad'); setSel(null); return }
    const xi = [...c.xi], be = [...c.bench], put = (s: number, id: number) => { if (s < 100) xi[s] = id; else if (s < 200) be[s - 100] = id }; put(a.s, b.id); put(b.s, a.id); c.xi = xi; c.bench = be.filter(x => x > 0); setSel(null); commit()
  }
  const D = useSwap(swap), one = D.held ?? sel, who = one?.id ? w.P[one.id] : null, tap = (a: Spot) => { if (D.moved()) return; if (!sel) setSel(a); else if (same(sel, a)) setSel(null); else swap(sel, a) }
  const mark = (a: Spot) => (same(one, a) ? ' sel' : '') + (D.isOver(a) ? ' over' : ''), rail = (L: Player[], s: (i: number) => number) => <div className="bench grp">{ZONES.map(([z, n]) => { const G = L.map((p, i) => ({ p, i })).filter(x => zone(x.p.pos) === z).sort((a, b) => b.p.ovr - a.p.ovr); return G.length > 0 && <div key={z} className={'bz ' + z}><small>{n}</small><div>{G.map(({ p, i }) => { const a = { id: p.id, s: s(i) }; return <Man key={p.id} p={p} q={eff(p, p.pos)} pos={p.pos} cls={(fit(p) ? '' : 'off') + mark(a)} onClick={() => tap(a)} {...D.grab(a)} aria-label={`${p.l}, ${p.pos}, fitness ${Math.round(p.cond)}%${p.inj > 0 ? ', injured' : p.susp > 0 ? ', suspended' : ''}`} /> })}</div></div> })}</div>
  return <div className="tacs">
    <div className="tac1">
      {one ? <div className="selb on">{who ? <PFace p={who} /> : null}<div className="g"><b className="el">{who ? `${who.f} ${who.l}` : 'Empty place'}</b><small className="el">{who ? `${who.pos}, ${Math.round(who.cond)}% fit` : 'Tap the player you want here'}</small></div>{who && <button className="btn s" onClick={() => go('player', who.id)}>Profile</button>}<button className="ib" aria-label="Clear the choice" onClick={() => setSel(null)}><Ic n="x" s={20} /></button></div>
        : <div className="tool"><button className="fld" onClick={() => sheet(<ShapeSheet />)} aria-label={`Formation ${c.tac.formation}. Tap to change`}><small>Formation</small><b>{c.tac.formation}</b><Ic n="chev" s={18} /></button><button className="fld" onClick={() => sheet(<PlanSheet />)} aria-label={`Approach: ${MENTALITY[c.tac.mentality + 2]}. Tap to change`}><small>Approach</small><b className="el">{MENTALITY[c.tac.mentality + 2]}</b><Ic n="chev" s={18} /></button><button className="btn s" onClick={() => { autoXI(w); setSel(null); commit() }}>Best XI</button></div>}
      <div className="pitch"><PitchLines />{F.map((s, i) => { const p = w.P[c.xi[i]] as Player | undefined, a = { id: p?.id ?? 0, s: i }, [x, y] = slots(c.tac.formation)[i], fam = p ? (p.pos === s.pos || p.alt.includes(s.pos) ? 1 : familiarity(p.pos, s.pos)) : 1, me = same(one, a); return <Man key={i} p={p} q={who && !me ? eff(who, s.pos as Pos) : p ? eff(p, s.pos) : 0} alt={!!who && !me} pos={s.pos} cls={(p && !fit(p) ? 'off' : fam < 0.9 ? 'oop' : '') + mark(a)} style={{ left: x + '%', top: y + '%' }} onClick={() => tap(a)} {...D.grab(a)} aria-label={p ? `${p.l} at ${s.pos}` : `Empty place at ${s.pos}`} /> })}</div>
      <div className="selb">{([['Defence', st.d], ['Midfield', st.m], ['Attack', st.a]] as [string, number][]).map(([n, v]) => <span className="tst" key={n}><b>{Math.round(v)}</b><small>{n}</small></span>)}<small className="g r">{one ? who ? <><span className="alt">Yellow:</span> rating in each place. Tap one to swap</> : 'Tap the player you want in this place' : 'Tap two players, or drag one, to swap them'}</small></div>
      <h3 className="hd">Bench</h3>{rail(c.bench.map(id => w.P[id]).filter(Boolean), i => 100 + i)}
      {rest.length > 0 && <><h3 className="hd">Not in the squad</h3>{rail(rest, () => 200)}</>}
    </div>
    <div className="tac2">
      <div className="pn"><h3>Instructions</h3><Levers t={c.tac} set={x => { c.tac = { ...c.tac, ...x }; commit() }} /></div>
      <div className="pn"><h3>Captain and set pieces</h3>{([['cap', 'Captain', 'lea'], ['pen', 'Penalties', 'fin'], ['fk', 'Free kicks', 'fk'], ['cor', 'Corners', 'cro']] as [keyof NonNullable<typeof c.tk>, string, AttrKey][]).map(([k, n, a]) => { const L = c.xi.map(i => w.P[i]).filter(p => p && p.pos !== 'GK' || (p && k === 'cap')).sort((x, y) => at(y, a) - at(x, a)); return <div className="row" key={k} style={{ marginBottom: 8 }}><span className="g">{n}</span><select style={{ width: 190 }} aria-label={n} value={L.some(p => p.id === c.tk?.[k]) ? c.tk![k] : 0} onChange={e => { c.tk = { cap: 0, pen: 0, fk: 0, cor: 0, ...c.tk, [k]: +e.target.value }; commit() }}><option value={0}>Coaches choose</option>{L.map(p => <option key={p.id} value={p.id}>{p.l} ({Math.round(at(p, a))})</option>)}</select></div> })}</div>
    </div>
    {D.held && who && <div className="ghost" ref={D.ghost} aria-hidden="true"><PFace p={who} /></div>}
  </div>
}
function ShapeSheet() { useGame(); const w = W(), c = w.C[w.user]; return <Sheet close={() => sheet(null)}><h2 style={{ marginBottom: 12 }}>Formation</h2><Shapes v={c.tac.formation} set={f => { c.tac = { ...c.tac, formation: f }; autoXI(w); sheet(null); commit() }} /></Sheet> }
function PlanSheet() { useGame(); const c = W().C[W().user]; return <Sheet close={() => sheet(null)}><h2 style={{ marginBottom: 12 }}>How you play</h2><Levers t={c.tac} set={x => { c.tac = { ...c.tac, ...x }; commit() }} /><button className="btn p full" onClick={() => sheet(null)}>Done</button></Sheet> }
const ORD: Record<string, number> = { GK: 0, D: 1, M: 2, F: 3 }
function List() {
  useGame(); const w = W(), [by, setBy] = useState('pos'), [cards, setCards] = useState(false), [z, setZ] = useState(''), [q, setQ] = useState(''), S = squad(w, w.user).filter(p => p.sq !== 2), K: Record<string, (a: Player, b: Player) => number> = { pos: (a, b) => ORD[zone(a.pos)] - ORD[zone(b.pos)] || b.ovr - a.ovr, ovr: (a, b) => b.ovr - a.ovr, cond: (a, b) => a.cond - b.cond, mor: (a, b) => a.mor - b.mor, val: (a, b) => b.val - a.val, until: (a, b) => a.until - b.until }, L = S.sort(K[by]), V = L.filter(p => (!z || (z === 'inj' ? p.inj > 0 || p.susp > 0 : zone(p.pos) === z)) && (!q || `${p.f} ${p.l}`.toLowerCase().includes(q.trim().toLowerCase()))), av = L.reduce((s, p) => s + p.age, 0) / Math.max(1, L.length), wage = bill(w, w.C[w.user]), away = w.P.filter(p => p && p.loan?.from === w.user)
  const R = (p: Player) => by === 'val' ? <span className="num">{eur(p.val)}</span> : by === 'until' ? <span className={'num ' + (p.until - w.yr <= 1 ? 'warn' : '')}>{p.until}</span> : by === 'mor' ? <div style={{ width: 46 }}><Bar v={p.mor} /></div> : by === 'cond' ? <div style={{ width: 46 }}><Bar v={p.cond} /></div> : <Ovr p={p} />
  const row = (p: Player) => <PRow key={p.id} p={p} right={R(p)} sub={<>{flag(p.nat)} {p.age} · {p.st.ap} game{p.st.ap === 1 ? '' : 's'}{p.st.g ? `, ${p.st.g} goal${p.st.g > 1 ? 's' : ''}` : ''}{p.st.as ? `, ${p.st.as} assist${p.st.as > 1 ? 's' : ''}` : ''}{p.st.ap ? ` · ${(p.st.rt / p.st.ap).toFixed(1)}` : ''}</>} />, over = wage > turnover(w, w.C[w.user]) * 0.85
  return <><div className="tool"><label className="srch g"><Ic n="scout" s={20} /><input type="text" placeholder="Search your squad" value={q} onChange={e => setQ(e.target.value)} aria-label="Search your squad" /></label><button className="btn" onClick={() => setCards(!cards)}><Ic n={cards ? 'list' : 'squad'} s={19} />{cards ? 'List' : 'Cards'}</button></div>
    <Seg v={z} set={setZ} o={[['', 'All'], ['GK', 'GK'], ['D', 'DEF'], ['M', 'MID'], ['F', 'FWD'], ['inj', 'Out']]} />
    <div className="srt"><span className="mu sm">{V.length} player{V.length === 1 ? '' : 's'}</span><label>Sort by<select value={by} onChange={e => setBy(e.target.value)} aria-label="Sort by"><option value="pos">Position</option><option value="ovr">Rating</option><option value="cond">Fitness</option><option value="mor">Morale</option><option value="val">Value</option><option value="until">Contract</option></select></label></div>
    {!V.length ? <p className="mu ct" style={{ padding: 20 }}>Nobody fits that.</p> : cards ? <div className="cg">{V.map(p => <Card key={p.id} p={p} />)}</div> : by === 'pos' ? ([['GK', 'Goalkeepers'], ['D', 'Defenders'], ['M', 'Midfielders'], ['F', 'Forwards']] as const).map(([k, n]) => { const G = V.filter(p => zone(p.pos) === k); return G.length > 0 && <Fragment key={k}><H r={G.length}>{n}</H><div className="pn t">{G.map(row)}</div></Fragment> }) : <div className="pn t">{V.map(row)}</div>}
    <div className="pn"><h3>Your squad</h3><div className="kp"><Stat v={L.length} t="Players" /><Stat v={av.toFixed(1)} t="Average age" /><Stat v={eur(wage)} t="Wages a week" c={over ? 'bad' : ''} /></div></div>
    {away.length > 0 && <><H>Out on loan</H><div className="pn t">{away.map(p => <PRow key={p.id} p={p} sub={`${w.C[p.club].name} · ${p.st.ap} apps, ${p.st.g} goals`} />)}</div></>}</>
}
function Training() {
  useGame(); const w = W(), S = squad(w, w.user), g = S.filter(p => p.log.length > 1).map(p => ({ p, d: p.log[p.log.length - 1] - p.log[Math.max(0, p.log.length - 7)] })).filter(x => x.d).sort((a, b) => b.d - a.d)
  return <><div className="pn"><h3>Team focus</h3><div className="opt">{Object.entries(FOCUS).map(([k, f]) => <button key={k} aria-pressed={w.training.focus === k} className={w.training.focus === k ? 'on' : ''} onClick={() => { w.training.focus = k; commit() }}>{f.name}</button>)}</div><div className="mu sm" style={{ margin: '14px 0 5px' }}>Workload</div><Sld v={w.training.load} set={v => { w.training.load = v; commit() }} o={[[0, 'Light'], [1, 'Normal'], [2, 'Intense']]} /><p className="mu sm" style={{ margin: '10px 0 0' }}>{['Players recover quicker but improve slowly.', 'A steady balance of growth and freshness.', 'Faster growth, slower recovery between matches.'][w.training.load]}</p></div>
    {g.length > 0 && <div className="pn t"><h3>Last six months</h3>{g.slice(0, 12).map(({ p, d }) => <PRow key={p.id} p={p} right={<span className={'num ' + (d > 0 ? 'good' : 'bad')} style={{ fontSize: 18 }}>{d > 0 ? '+' : ''}{d}</span>} />)}</div>}
    <div className="pn t"><h3>Individual work</h3>{S.filter(p => p.age < 24 || p.tr).sort((a, b) => b.pot - b.ovr - (a.pot - a.ovr)).slice(0, 16).map(p => <PRow key={p.id} p={p} ctl={<select value={p.tr} style={{ width: 132, flex: 'none' }} onChange={e => { p.tr = e.target.value; commit() }} aria-label={`Training for ${p.l}`}><option value="">With the team</option>{Object.entries(FOCUS).slice(1, 8).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}</select>} />)}</div></>
}
/** the men this club made: what they were, what they are, and what that saves and earns */
function Made() {
  const w = W(), c = w.C[w.user], M = squad(w, c.id).filter(p => p.sq !== 2 && roots(p)).map(p => ({ p, o: roots(p), was: Math.round(p.buy?.ovr ?? p.log[0] ?? p.ovr), like: going(p, c) * 1.05 })).sort((a, b) => b.p.ovr - a.p.ovr), y = youthPay(w, c), save = M.reduce((s, x) => s + Math.max(0, x.like - x.p.wage), 0)
  return <div className="pn t"><h3>Made here</h3><p className="mu sm" style={{ margin: '0 0 4px', padding: '0 12px' }}>{M.length ? `Players you raised or made much better. They ask for less than a stranger would${save > 0 ? `, which saves you about ${eur(save)} a week` : ''}.` : 'Nobody yet. Bring boys up from the youth team, or sign a young man and help him grow: he will ask for a fair wage, not a star\'s.'}</p>
    {M.map(({ p, o, was, like }) => { const d = p.ovr - was; return <PRow key={p.id} p={p} right={<span className="r"><b className={'num ' + (d > 0 ? 'good' : '')} style={{ fontSize: 17 }}>{d > 0 ? `${was} to ${p.ovr}` : p.ovr}</b><small className="mu xs" style={{ display: 'block' }}>worth {eur(worth(w, p))}</small></span>} sub={<>{o === 'ours' ? 'Raised here' : 'Made better here'} · {games(p) ? `${games(p)} game${games(p) > 1 ? 's' : ''}` : 'no games yet'} · {eur(p.wage)} a week{like > p.wage * 1.06 ? `, a signing like him wants ${eur(like)}` : ''}</>} /> })}
    <div className="row sb" style={{ padding: '10px 12px 13px' }}><span className="sm mu g">Youth bonus this season, for {y.n} full game{y.n === 1 ? '' : 's'} by your own boys and players under 21</span><b className="num good">{eur(y.pay)}</b></div></div>
}
function Academy() {
  useGame(); const w = W(), c = w.C[w.user], Y = squad(w, w.user, 2).sort((a, b) => b.pot - a.pot)
  return <><div className="pn t"><h3>Youth team</h3><p className="mu sm" style={{ margin: '0 0 4px', padding: '0 12px' }}>With how far your coaches think each one can go.</p>{Y.map(p => <PRow key={p.id} p={p} sub={<>{flag(p.nat)} {p.age} · {cap(stars(w, p).replace(/^(the very|the|a strong|a) /, '').replace('hard to see as a professional', 'below professional').replace(' player', ''))}</>} />)}{!Y.length && <p className="mu sm" style={{ padding: '4px 12px 14px', margin: 0 }}>No youngsters yet. Your academies recommend new players through the season, with a full intake in March.</p>}</div>
    <Made />
    <H>Academies around the world</H><div className="two">{Object.entries(ACADS).map(([k, a]) => { const l = w.acad[k] ?? 0; return <div className="pn" key={k}><div className="row"><span className="ict"><Ic n="acad" s={24} /></span><div className="g"><b className="nm1">{a.name}</b><div className="mu sm">{a.note}</div></div></div><div className="pips" role="img" aria-label={l ? `Level ${l} of 5` : 'Not built'}>{[1, 2, 3, 4, 5].map(i => <i key={i} className={i <= l ? 'on' : ''} />)}</div>{l < 5 && <button className="btn s full" disabled={c.cash < acadCost(w, k)} onClick={() => { const e = buildAcad(w, k); toast(e || `${a.name} is now level ${w.acad[k]}`, e ? 'bad' : ''); commit() }}>{l ? 'Upgrade' : 'Open academy'} for {eur(acadCost(w, k))}</button>}</div> })}</div></>
}
export function Squad() { useGame(); const [t, T] = useSub('squad', 'tac'); return <><Seg v={t} set={T} o={[['tac', 'Tactics'], ['list', 'Players'], ['train', 'Training'], ['acad', 'Academy']]} />{t === 'tac' ? <Board /> : t === 'list' ? <List /> : t === 'train' ? <Training /> : <Academy />}</> }
