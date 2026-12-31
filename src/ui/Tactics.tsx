import { type ButtonHTMLAttributes, Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ABOUT, baseOf, familiarity, FORMATIONS, GROUPS, keyOf, layout, type Letter, LETTER, LETTERS, letterOf } from '../engine/tactics'
import { type Way, wayOff, wayOn, waysOff, waysOn } from '../engine/shapes'
import type { Tactics } from '../engine/types'
import { useSub } from '../state/store'
import { BALL, LEVERS, order, orders, outlook, place, plain, PLANS, planOf, stand, told } from '../world/board'
import { eff, fit } from '../world/season'
import type { Player } from '../world/types'
import { held as hold, HOLD, Ic, kitOf, onCol, PFace, Seg, Sld } from './bits'

// The tactics page: who plays where, how each man moves, and how the team plays. The Squad page and the touchline use the same one.

/** the board is a pitch seen from the stand behind your own goal, so the far end is a little narrower */
const taper = (y: number) => 0.8 + y * 0.002, line = (...q: [number, number][]) => 'M' + q.map(([x, y]) => `${(40 + (x - 40) * taper(y)).toFixed(2)} ${y}`).join('L')
export const PitchLines = () => <svg viewBox="0 0 80 100" preserveAspectRatio="none" fill="none" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <path key={i} d={line([0, i * 10], [80, i * 10], [80, i * 10 + 10.1], [0, i * 10 + 10.1]) + 'z'} fill={i % 2 ? '#1b5f31' : '#20703a'} />)}<g stroke="rgba(255,255,255,.42)" strokeWidth=".45"><path d={line([3.5, 3], [76.5, 3], [76.5, 97], [3.5, 97]) + 'z' + line([3.5, 50], [76.5, 50]) + line([20, 3], [20, 17], [60, 17], [60, 3]) + line([20, 97], [20, 83], [60, 83], [60, 97]) + line([31, 3], [31, 8], [49, 8], [49, 3]) + line([31, 97], [31, 92], [49, 92], [49, 97])} /><ellipse cx="40" cy="50" rx="8.6" ry="7.4" /></g></svg>
/** push men who stand too close together apart, a little at a time: beside each other if they are level, up and down if not */
function apart(L: [number, number][], w: number, h: number, from = 1) {
  for (let n = 0; n < 24; n++) for (let i = from; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (dx > w - 0.2 || dy > h - 0.2) continue
    if (dy > h * 0.2) { const k = (h - dy) / 4, u = a[1] > b[1] ? 1 : -1; a[1] += k * u; b[1] -= k * u } else { const k = (w - dx) / 4, u = a[0] > b[0] ? 1 : -1; a[0] += k * u; b[0] -= k * u }
  }
  return L
}
/** where every place stands on the board, nudged apart so that no name covers another man's face or rating */
const spots = new Map<string, [number, number][]>()
export function slots(f: string): [number, number][] {
  let L = spots.get(f); if (!L) spots.set(f, (L = apart(FORMATIONS[f].map(s => { const y = s.pos === 'GK' ? 91.5 : 74.5 - s.x * 62.5; return [50 + s.z * 42 * taper(y), y] as [number, number] }), 16.6, 14.8))); return L
}
const grade = (v: number) => (v >= 80 ? 'a' : v >= 70 ? 'b' : v >= 60 ? 'c' : 'd')
/** a man on the board: his face, his rating in that place, and how fresh he is */
export function Man({ p, q, pos, cls = '', alt, ...o }: { p?: Player; q: number; pos: string; cls?: string; alt?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...o} className={'pl ' + cls}>{p ? <><b className={'q ' + (alt ? 'alt' : grade(q))}>{Math.round(q)}</b><PFace p={p} /><span className="n">{p.l}</span><i className="cn"><i style={{ width: Math.max(6, p.cond) + '%', background: p.cond > 74 ? '#35c97a' : p.cond > 55 ? '#ffb224' : '#ff5a52' }} /></i></> : <><span className="face plus">+</span><span className="n">{pos}</span></>}</button>
}

// ───────── carry one man onto another ─────────
/** a place on the board: 0-10 on the pitch, 100 and up on the bench, 200 left out */
export interface Spot { id: number; s: number }
export const same = (a: Spot | null, b: Spot) => !!a && a.s === b.s && a.id === b.id
/** pick two men, or carry one onto the other: they change places */
export function useSwap(swap: (a: Spot, b: Spot) => void, still?: (a: Spot) => void) {
  const f = useRef(swap); f.current = swap; const h = useRef({ f: still, t: 0, at: 0 }); h.current.f = still
  const open = (a: Spot) => { clearTimeout(h.current.t); h.current.at = performance.now(); d.current = null; h.current.f?.(a) }
  const d = useRef<{ a: Spot; x: number; y: number; on: boolean } | null>(null), quiet = useRef(0), ghost = useRef<HTMLDivElement>(null), [held, setHeld] = useState<Spot | null>(null), [over, setOver] = useState(-1)
  useEffect(() => {
    const spot = (x: number, y: number): Spot | null => { const e = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-s]'); return e ? { s: +e.dataset.s!, id: +e.dataset.id! } : null }
    const put = (x: number, y: number) => { if (ghost.current) ghost.current.style.transform = `translate(${x}px,${y}px)` }
    const move = (e: PointerEvent) => { const g = d.current; if (!g) return; if (!g.on) { const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y); if (Math.hypot(dx, dy) >= 9) clearTimeout(h.current.t); if (Math.hypot(dx, dy) < 9 || (g.a.s > 99 && e.pointerType === 'touch' && dx > dy)) return; g.on = true; setHeld(g.a) } put(e.clientX, e.clientY); requestAnimationFrame(() => put(e.clientX, e.clientY)); const t = spot(e.clientX, e.clientY); setOver(t && !same(g.a, t) ? t.s * 1e5 + t.id : -1); const sc = document.querySelector('main.scroll'), r = sc?.getBoundingClientRect(); if (sc && r) { if (e.clientY > r.bottom - 54) sc.scrollBy(0, 9); else if (e.clientY < r.top + 40) sc.scrollBy(0, -9) } }
    const drop = (e: PointerEvent) => { clearTimeout(h.current.t); const g = d.current; d.current = null; if (!g?.on) return; quiet.current = performance.now(); setHeld(null); setOver(-1); const t = e.type === 'pointerup' ? spot(e.clientX, e.clientY) : null; if (t && !same(g.a, t)) f.current(g.a, t) }
    addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop); return () => { clearTimeout(h.current.t); removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop) }
  }, [])
  return { held, ghost, isOver: (a: Spot) => over === a.s * 1e5 + a.id, moved: () => performance.now() - quiet.current < 350, grab: (a: Spot) => ({ 'data-s': a.s, 'data-id': a.id, onPointerDown: (e: React.PointerEvent) => { if (!a.id || e.button) return; d.current = { a, x: e.clientX, y: e.clientY, on: false }; clearTimeout(h.current.t); if (h.current.f && e.pointerType !== 'mouse') h.current.t = window.setTimeout(() => hold(() => open(a)), HOLD) }, onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (a.id && h.current.f && performance.now() - h.current.at > 900) { if (d.current) hold(() => open(a)); else open(a) } } }) }
}

/** the line-up on the pitch. Once you have picked a man, every other place shows what he would be worth there. */
export function Eleven({ f, men, who, one, D, tap }: { f: string; men: (Player | undefined)[]; who?: Player | null; one: Spot | null; D: ReturnType<typeof useSwap>; tap: (a: Spot) => void }) {
  return <div className="pitch"><PitchLines />{FORMATIONS[f].map((s, i) => { const p = men[i], a = { id: p?.id ?? 0, s: i }, [x, y] = slots(f)[i], fam = p ? (p.pos === s.pos || p.alt.includes(s.pos) ? 1 : familiarity(p.pos, s.pos)) : 1, me = same(one, a); return <Man key={i} p={p} q={who && !me ? eff(who, s.pos) : p ? eff(p, s.pos) : 0} alt={!!who && !me} pos={s.pos} cls={(p && !fit(p) ? 'off' : fam < 0.9 ? 'oop' : '') + (me ? ' sel' : '') + (D.isOver(a) ? ' over' : '')} style={{ left: x + '%', top: y + '%' }} onClick={() => tap(a)} {...D.grab(a)} aria-label={p ? `${p.l} at ${s.pos}` : `Empty place at ${s.pos}`} /> })}</div>
}
/** the man you picked, in the strip under the pitch */
export const Picked = ({ p, t, children, clear }: { p?: Player | null; t: string; children?: ReactNode; clear: () => void }) => <div className="selb pk">{p && <PFace p={p} />}<div className="g"><b className="el">{p ? p.l : 'Empty place'}</b><small className="el">{t}</small></div>{children}<button className="ib" aria-label="Clear the choice" onClick={clear}><Ic n="x" s={20} /></button></div>

// ───────── the shape ─────────
export const Dots = ({ f }: { f: string }) => <svg viewBox="0 0 80 78" aria-hidden="true">{FORMATIONS[f].slice(1).map((s, i) => <circle key={i} cx={40 + s.z * 33} cy={68 - s.x * 58} r="5.6" />)}</svg>
/** every formation with a small drawing of it, by the number of men at the back. `rank` marks the three that suit your players best */
const Shelf = ({ v, set, rank }: { v: string; set: (b: string) => void; rank?: { b: string; v: number }[] }) => <div className="shf">{GROUPS.map(([g, L]) => <Fragment key={g}><h3 className="hd">{g}</h3><div className="shapes">{L.map(b => { const n = rank?.findIndex(r => r.b === b) ?? -1; return <button key={b} aria-pressed={b === v} className={b === v ? 'on' : ''} onClick={() => set(b)}><Dots f={b} /><b>{b}</b>{n > -1 && n < 3 && <em>{n ? 'Good fit' : 'Best fit'}</em>}</button> })}</div></Fragment>)}</div>
/** the shape in one line: which one, which version of it, and what it is like */
const Version = ({ t, open, pick, shape }: { t: Tactics; open: boolean; pick: () => void; shape: (f: string) => void }) => { const b = baseOf(t.formation), l = letterOf(t.formation); return <div className="ver">
  <button className="fld" onClick={pick} aria-expanded={open} aria-label={`Formation ${b}. Tap to change`}><Dots f={t.formation} /><small>Formation</small><b>{b}</b><Ic n="chev" s={18} /></button>
  <div className="abc" role="radiogroup" aria-label="Version of this formation">{LETTERS.map(x => <button key={x} role="radio" aria-checked={x === l} className={x === l ? 'on' : ''} onClick={() => x !== l && shape(keyOf(b, x))} aria-label={`Version ${x}, ${LETTER[x].n}`}><b>{x}</b><small>{LETTER[x].n}</small></button>)}</div>
  <p>{ABOUT[t.formation]}</p></div> }

// ───────── how they move ─────────
/** the part of the pitch each drawing shows, in metres from the halfway line, bottom and top */
const SEE = [[-36, 34], [-22, 48]], MW = 68
const Grass = ({ lo, hi }: { lo: number; hi: number }) => <svg viewBox={`0 0 ${MW} ${hi - lo}`} preserveAspectRatio="none" fill="none" aria-hidden="true">{Array.from({ length: 21 }, (_, i) => i * 5 - 52.5).map((x, i) => <rect key={i} x="0" y={hi - x - 5} width={MW} height="5.1" fill={i % 2 ? '#1b5f31' : '#20703a'} />)}<g stroke="rgba(255,255,255,.4)" strokeWidth=".32"><path d={`M1 ${hi - 52.5}V${hi + 52.5}M67 ${hi - 52.5}V${hi + 52.5}M1 ${hi}H67M1 ${hi - 52.4}H67M1 ${hi + 52.4}H67M13.8 ${hi - 52.5}V${hi - 36}H54.2V${hi - 52.5}M13.8 ${hi + 52.5}V${hi + 36}H54.2V${hi + 52.5}M24.8 ${hi - 52.5}V${hi - 47}H43.2V${hi - 52.5}`} /><circle cx="34" cy={hi} r="9.15" /></g></svg>
/** the arrow on the little badge: which way his orders send him, or that he holds or keeps running */
const Badge = ({ dx, dz, run }: { dx: number; dz: number; run: number }) => { const far = Math.hypot(dx, dz) > 1.2; return <i className={'mbg' + (run < 0 && !far ? ' h' : '')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" style={far ? { transform: `rotate(${Math.round((Math.atan2(dz, dx) * 180) / Math.PI)}deg)` } : undefined}><path d={far ? 'M12 20V4M5 11l7-7 7 7' : run < 0 ? 'M6 12h12' : 'M5 12l7-7 7 7M5 20l7-7 7 7'} /></svg></i> }
/** The team drawn where the match will really put it, with the ball or without. Tap a man, or carry him to a place of his own. */
function Flow({ t, men, ball, one = -1, tap, set, dots }: { t: Tactics; men: (Player | undefined)[]; ball: boolean; one?: number; tap?: (i: number) => void; set?: (i: number, x: number, z: number) => void; dots?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [[w, h], size] = useState([360, 420]), d = useRef<{ i: number; x: number; y: number; on: boolean; e: HTMLElement } | null>(null), quiet = useRef(0), put = useRef(set); put.current = set
  useLayoutEffect(() => { const e = box.current; if (!e) return; const f = () => size(o => (Math.abs(o[0] - e.clientWidth) + Math.abs(o[1] - e.clientHeight) > 1 && e.clientWidth ? [e.clientWidth, e.clientHeight] : o)); f(); if (typeof ResizeObserver === 'undefined') return; const r = new ResizeObserver(f); r.observe(e); return () => r.disconnect() }, [])
  const big = w > 380 && innerWidth > 759 && innerHeight > 860, [lo, hi] = SEE[+ball], S = stand(t, ball), L = layout(t), px = (q: readonly [number, number]): [number, number] => [w / 2 + (q[1] / MW) * w, ((hi - q[0]) / (hi - lo)) * h], raw = S.at.map(px), at = apart(raw.map(q => [...q] as [number, number]), dots ? 25 : big ? 62 : 45, dots ? 25 : big ? 62 : 46), from = S.home.map(px), y0 = px([S.line, 0])[1], y1 = Math.max(18, px([S.press, 0])[1]), room = Math.round(S.line + 52.5), spot = [73, w - 73, w / 2].findIndex(x => !at.some((q, i) => i && Math.abs(q[1] - y1 + 12) < 40 && Math.abs(q[0] - x) < 92)), tx = [11, w - 11, w / 2][Math.max(0, spot)]
  const now = useRef({ w, h, lo, hi, raw, at }); now.current = { w, h, lo, hi, raw, at }
  useEffect(() => {
    const move = (e: PointerEvent) => { const g = d.current; if (!g) return; const x = e.clientX - g.x, y = e.clientY - g.y; if (!g.on) { if (Math.hypot(x, y) < 8) return; g.on = true; g.e.style.transition = 'none'; g.e.style.zIndex = '6' } g.e.style.transform = `translate(calc(-50% + ${x}px),calc(-50% + ${y}px))` }
    const drop = (e: PointerEvent) => { const g = d.current; d.current = null; if (!g?.on) return; quiet.current = performance.now(); g.e.style.transform = g.e.style.zIndex = ''; setTimeout(() => { g.e.style.transition = '' }, 80); if (e.type !== 'pointerup') return; const n = now.current, [x, y] = [n.at[g.i][0] + e.clientX - g.x, n.at[g.i][1] + e.clientY - g.y]; put.current?.(g.i, n.hi - (y / n.h) * (n.hi - n.lo), ((x - n.w / 2) / n.w) * MW) }
    addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop); return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop) }
  }, [])
  const kit = men.find((p, i) => i && p), K = kit ? kitOf(kit) : null
  return <div ref={box} className={'pitch flw' + (dots ? ' dts' : '')}><Grass lo={lo} hi={hi} />
    <div className="rm" style={{ top: Math.min(h - 26, y0 + (dots ? 14 : 26)) }}><span>{ball ? `${room} m of open grass behind your defenders` : `${room} m from your defenders to your goal`}</span></div>
    <svg className="arw" viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><defs><marker id="ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" /></marker></defs>
      {!ball && <><path className="prl" d={`M8 ${y1}H${w - 8}`} />{!dots && (spot < 0 ? <text y={y1 - 20}><tspan x="11">Pressing</tspan><tspan x="11" dy="14">starts here</tspan></text> : <text x={tx} y={y1 - 6} textAnchor={['start', 'end', 'middle'][spot] as 'start'}>Pressing starts here</text>)}</>}
      {!dots && L.map((s, i) => { if (!i || !men[i]) return null; const a = from[i], b = at[i], D = Math.hypot(b[0] - a[0], b[1] - a[1]), run = ball && s.mv?.[4] === 1; return <g key={i} className={i === one ? 'on' : ''}>{s.mv && D > 12 && Math.hypot(raw[i][0] - a[0], raw[i][1] - a[1]) > 9 && <><circle cx={a[0]} cy={a[1]} r="5" /><path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} /></>}{run && <path className="run" d={`M${b[0]} ${b[1] - 20}V${Math.max(6, b[1] - 20 - (w > 520 ? 46 : 32))}`} markerEnd="url(#ah)" />}</g> })}
    </svg>
    <i className="bl" style={{ left: '50%', top: px([BALL[+ball], 0])[1] }} />
    {L.map((s, i) => { const p = men[i]; if (!i || !p) return null; const m = s.mv, dx = m ? (ball ? m[0] * 43 : m[2] * 23) : 0, dz = m ? (ball ? m[1] * 27 : m[3] * 18) : 0, run = ball && m ? m[4] : 0
      return <button key={i} disabled={!tap} className={'tk2' + (i === one ? ' sel' : '')} style={{ left: at[i][0], top: at[i][1], ...(dots && K ? { background: K.a, color: onCol(K.a) } : {}) }} onClick={() => performance.now() - quiet.current > 350 && tap?.(i)} onPointerDown={e => { if (set && !e.button) d.current = { i, x: e.clientX, y: e.clientY, on: false, e: e.currentTarget } }} onContextMenu={e => e.preventDefault()} aria-label={`${p.l}, ${s.pos}`}>{dots ? s.pos : <><PFace p={p} />{(Math.hypot(dx, dz) > 1.2 || run !== 0) && <Badge dx={dx} dz={dz} run={run} />}<span>{p.l}</span></>}</button> })}
  </div>
}
/** what one man does, in a tap: only what makes sense for his place */
function Orders({ t, men, ball, one, clear, set }: { t: Tactics; men: (Player | undefined)[]; ball: boolean; one: number; clear: () => void; set: (x: Partial<Tactics>, say: string) => void }) {
  const L = layout(t), s = L[one], p = men[one], n = orders(t), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (one > 0) box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) }, [one, ball]) // on a phone his orders open under the pitch
  if (!s || !p) { const did = L.map((s, i) => ({ s, p: men[i], w: ball ? wayOn(s) : wayOff(s) })).filter((q, i) => i && q.p && (!q.w || q.w.k)); return <div className={'pn ord' + (did.length ? '' : ' idle')}><h3>{ball ? 'When you have the ball' : 'When they have the ball'}</h3><p className="mu sm how">Tap a player to choose what he does, or drag him to the place you want him in.</p>
    {did.length > 0 && <ul className="dwh">{did.map(q => <li key={q.p!.id}><b>{q.p!.l}</b><span>{q.w?.n ?? 'A place of his own'}</span></li>)}</ul>}
    {n > 0 && <button className="btn s full" onClick={() => set(plain(t), 'You take back your orders')}>Undo my {n > 1 ? `${n} changes` : 'change'}</button>}</div> }
  const W = ball ? waysOn(s) : waysOff(s), now = ball ? wayOn(s) : wayOff(s), m = told(t, one), mine = !!t.moves?.[t.formation]?.[one], go = (w: Way) => set(order(t, one, ball ? [w.v[0], w.v[1], m[2], m[3], w.v[2]] : [m[0], m[1], w.v[0], w.v[1], m[4]]), `${p.l}: ${w.n.toLowerCase()}`)
  return <div ref={box} className="pn ord on"><div className="row"><PFace p={p} /><div className="g"><b className="nm1">{p.l}</b><small>{s.pos}, {ball ? 'with the ball' : 'without the ball'}</small></div>{mine && <button className="btn s" onClick={() => set(order(t, one, null), `${p.l} goes back to his usual job`)}>Undo</button>}<button className="ib" aria-label="Done" onClick={clear}><Ic n="x" s={20} /></button></div>
    <div className="wys" role="radiogroup" aria-label={`What ${p.l} does`}>{W.map(w => <button key={w.k} role="radio" aria-checked={now?.k === w.k} className={now?.k === w.k ? 'on' : ''} onClick={() => go(w)}>{w.n}</button>)}{!now && <button role="radio" aria-checked className="on">A place of his own</button>}</div>
    <p className="sm why">{now?.t ?? 'You put him there yourself. Drag him again, or pick one of these.'}</p></div>
}

// ───────── how the team plays ─────────
const Plans = ({ t, set }: { t: Tactics; set: (x: Partial<Tactics>, say: string) => void }) => { const on = planOf(t); return <div className="pls">{PLANS.map(p => <button key={p.k} aria-pressed={on === p} className={on === p ? 'on' : ''} onClick={() => set(p.x, `New plan: ${p.n.toLowerCase()}`)}><b>{p.n}</b><small>{p.t}</small>{on === p && <Ic n="check" s={18} />}</button>)}</div> }
/** every setting with a line that says what your choice does. `see` tells the drawing which side of the game you are looking at. */
export const Levers = ({ t, set, see, less }: { t: Tactics; set: (x: Partial<Tactics>) => void; see?: (ball: boolean) => void; less?: boolean }) => <>{LEVERS.filter(g => !less || g[1] !== 'set').map(([g, k, L]) => <div className="pn lvg" key={k}><h3>{g}</h3>{L.map(l => { const v = t[l.k] as number; return <div key={l.k} className="lvr"><div className="lvn">{l.n}</div><Sld v={v} set={x => { if (k !== 'set') see?.(k !== 'off'); set({ [l.k]: x }) }} o={l.o.map(([a, n]) => [a, n])} /><p>{l.o.find(o => o[0] === v)?.[2]}</p></div> })}</div>)}</>

/** what the set-up is good at and what it gives away */
export function Outlook({ t, men, name = 'What this set-up does' }: { t: Tactics; men: (Player | undefined)[]; name?: string }) {
  const { good, risk } = outlook(t, men); return <div className="pn otl"><h3>{name}</h3><ul>{good.map(x => <li key={x} className="y"><Ic n="check" s={17} /><span>{x}</span></li>)}{risk.map(x => <li key={x} className="n"><b aria-label="Watch out">!</b><span>{x}</span></li>)}{!good.length && !risk.length && <li><span>Nothing stands out. An even set-up.</span></li>}</ul></div>
}
/** the shapes your own men are best in */
export function Fits({ t, rank, use }: { t: Tactics; rank: { b: string; v: number }[]; use: (b: string) => void }) {
  const b = baseOf(t.formation), n = rank.findIndex(r => r.b === b), me = rank[n]?.v ?? 0, T = rank.filter(r => r.b !== b && r.v > me + 0.05).slice(0, 3)
  return <div className="pn"><h3>Best shapes for your players</h3>{T.length ? <><p className="mu sm" style={{ margin: '0 0 6px' }}>Your best eleven rates {me.toFixed(1)} in a {b}. {T.length > 1 ? 'These suit your players better' : 'This one suits your players better'}:</p>{T.map(r => <div className="fts" key={r.b}><Dots f={r.b} /><span className="g"><b>{r.b}</b><small>{r.v.toFixed(1)}, {(r.v - me).toFixed(1)} more</small></span><button className="btn s" onClick={() => use(r.b)}>Use it</button></div>)}</> : <p className="mu sm" style={{ margin: 0 }}>None is better than your {b}. It fits the players you have.</p>}</div>
}

// ───────── the page ─────────
export interface DeskProps {
  t: Tactics; men: (Player | undefined)[]; set: (x: Partial<Tactics>, say: string) => void; shape: (f: string) => void
  /** the pitch with the line-up, and what belongs under it */ team: ReactNode
  /** beside the line-up */ side?: ReactNode; /** under the settings */ more?: ReactNode; rank?: { b: string; v: number }[]; id: string
}
export function Desk({ t, men, set, shape, team, side, more, rank, id }: DeskProps) {
  const [at, go] = useSub(id, 'team'), [open, sO] = useState(false), [ball, sB] = useState(true), [one, sel] = useState(-1), n = orders(t)
  useEffect(() => { sel(-1) }, [t.formation]); const step = (k: string) => { sO(false); go(k) }
  const T = (k: string, i: number, a: string, b: string) => <button key={k} role="tab" aria-selected={at === k} className={at === k ? 'on' : ''} onClick={() => step(k)}><i>{i}</i><span><small>{a}</small><b className="el">{b}</b></span></button>
  return <div className={'tdk ' + at}>
    <div className="stp" role="tablist" aria-label="Your tactics">{T('team', 1, 'Team', t.formation)}{T('move', 2, 'Movement', n ? `${n} change${n > 1 ? 's' : ''}` : 'Standard')}{T('style', 3, 'Style', planOf(t)?.n ?? 'Your own')}</div>
    {at === 'team' && <Version t={t} open={open} pick={() => sO(!open)} shape={shape} />}
    {at === 'team' && open ? <Shelf v={baseOf(t.formation)} rank={rank} set={b => { sO(false); if (b !== baseOf(t.formation)) shape(keyOf(b, letterOf(t.formation) as Letter)) }} />
    : <div className="tacs"><div className="tac1">
        {at === 'team' ? team : at === 'move' ? <><Seg v={ball ? 'on' : 'off'} set={k => sB(k === 'on')} o={[['on', 'With the ball'], ['off', 'Without the ball']]} /><p className="tip">Tap a player for his orders, or drag him to a new place</p><Flow t={t} men={men} ball={ball} one={one} tap={i => sel(i === one ? -1 : i)} set={(i, x, z) => { sel(i); set(order(t, i, place(t, i, ball, x, z)), `${men[i]?.l} gets a new place`) }} /></>
        : <><Flow t={t} men={men} ball={ball} dots /><div className="flc"><button className={ball ? 'on' : ''} aria-pressed={ball} onClick={() => sB(true)}>With the ball</button><button className={ball ? '' : 'on'} aria-pressed={!ball} onClick={() => sB(false)}>Without it</button></div></>}
      </div><div className="tac2">
        {at === 'team' ? side : at === 'move' ? <><Orders t={t} men={men} ball={ball} one={one} clear={() => sel(-1)} set={set} /><Outlook t={t} men={men} /></>
        : <><div className="pn"><h3>Game plans</h3><Plans t={t} set={set} /></div><Levers t={t} set={x => set(x, 'You change the instructions')} see={sB} />{more}</>}
      </div></div>}
  </div>
}
