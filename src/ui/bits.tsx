import { type ButtonHTMLAttributes, type CSSProperties, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cached, faceKey, forget, portrait } from '../render/portraits'
import type { Shot, Sitter } from '../render/studio'
import type { Kit } from '../render/human'
import { bump, commit, go, S, W } from '../state/store'
import { face as faceStats, tier } from '../world/ratings'
import { type Club, COUNTRY, type Player, TRAITS } from '../world/types'
import { shirt } from '../world/game'
import { inExtra } from '../world/extra'
import { known, seen } from '../world/life'
import { eur } from '../world/market'
import type { Pos } from '../engine/types'

export const flag = (n: string) => COUNTRY[n]?.[1] ?? '🏳️'
const luma = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255 }
export const onCol = (h: string) => (luma(h) > 0.56 ? '#10131a' : '#ffffff')
/** the interface wears your club's colours; dark shirts are lifted until they read on a dark screen */
export function accent(c: Club | undefined): CSSProperties { let a = c?.kit.a ?? '#ffb020'; const sat = (h: string) => { const n = parseInt(h.slice(1), 16), v = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...v) - Math.min(...v) + luma(h) * 40 }; if (c && luma(a) < 0.2 && sat(a) < 120) a = [c.kit.b, c.kit.c].filter(x => luma(x) > 0.25).sort((x, y) => sat(y) - sat(x))[0] ?? '#ffb020'; if (luma(a) < 0.24) { const n = parseInt(a.slice(1), 16), k = 0.34; const f = (v: number) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); a = '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255) } let t = a; for (let i = 0; i < 12 && luma(t) < 0.52; i++) { const n = parseInt(t.slice(1), 16), f = (v: number) => Math.round(v + (255 - v) * 0.13).toString(16).padStart(2, '0'); t = '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255) } return { '--ac': a, '--on': onCol(a), '--at': t } as CSSProperties }
export function Crest({ c, s = 34 }: { c: Pick<Club, 'kit' | 'seed' | 'name' | 'code' | 'crest'>; s?: number }) {
  const k = c.kit, v = c.crest?.[0] ?? c.seed % 5, m = c.crest?.[1] ?? (c.seed >> 4) % 4, id = useId(), sh = ['M32 3 58 11v22c0 15-11 23-26 28C17 56 6 48 6 33V11z', 'M32 2a30 30 0 1 0 0 60 30 30 0 0 0 0-60z', 'M8 6h48v28c0 14-11 22-24 28C19 56 8 48 8 34z', 'M32 2 60 18v28L32 62 4 46V18z', 'M6 10c10 0 18-3 26-7 8 4 16 7 26 7v22c0 16-12 24-26 30C18 56 6 48 6 32z'][v]
  return <svg width={s} height={s} viewBox="0 0 64 64" style={{ flex: 'none' }} role="img" aria-label={c.name}><defs><clipPath id={id}><path d={sh} /></clipPath></defs><g clipPath={`url(#${id})`}><rect width="64" height="64" fill={k.a} />{m === 0 && <path d="M0 0h32v64H0z" fill={k.b} />}{m === 1 && <path d="M12 0h8v64h-8zM28 0h8v64h-8zM44 0h8v64h-8z" fill={k.b} />}{m === 2 && <path d="M0 14 64 50v14L0 28z" fill={k.b} />}{m === 3 && <path d="M0 0h64v22H0z" fill={k.b} />}<rect y="27" width="64" height="16" fill="#0c0f15" opacity=".86" /></g><path d={sh} fill="none" stroke={k.c} strokeWidth="3" /><text x="32" y="40" textAnchor="middle" fontFamily="Barlow Condensed" fontWeight="800" fontSize="15" fill="#fff">{c.code}</text></svg>
}
const PLAIN: Kit = { a: '#2b3341', b: '#2b3341', c: '#fff', pat: 0, shorts: '#222', socks: '#222', num: '#fff' }
export const kitOf = (p: Player) => (p.club >= 0 ? (p.pos === 'GK' ? W().C[p.club].gk : W().C[p.club].kit) : PLAIN)
/** one watcher for every picture on the page, telling each when its place comes near the screen and when it leaves */
const spots = new Map<Element, (on: boolean) => void>(); let eye: IntersectionObserver | null = null
function near(e: Element, f: (on: boolean) => void) { if (!('IntersectionObserver' in window)) { f(true); return () => {} } eye ??= new IntersectionObserver(l => { for (const x of l) spots.get(x.target)?.(x.isIntersecting) }, { rootMargin: '120px' }); spots.set(e, f); eye.observe(e); return () => { spots.delete(e); eye!.unobserve(e) } }
/** a picture of this man: asked for when its place comes into sight, given up if you scroll or move on before it is taken */
function useShot(p: Sitter, kit: Kit, shot: Shot, r?: { current: Element | null }) {
  const k = faceKey(p, kit, shot), [u, set] = useState(cached(k))
  useEffect(() => {
    const c = cached(k); set(c); if (c) return
    let on = false, live = true, stop = () => {}; const f = (x: boolean) => { if (x === on || !live) return; on = x; if (x) void portrait(p, kit, shot).then(v => { if (live && v) { set(v); stop() } }); else forget(p, kit, shot) }
    if (r?.current) stop = near(r.current, f); else f(true); return () => { f(false); live = false; stop() }
  }, [k])
  return u
}
export function Face({ p, kit, cls = '', big }: { p: Sitter; kit: Kit; cls?: string; big?: boolean }) {
  const r = useRef<HTMLSpanElement>(null), u = useShot(p, kit, !!big, r)
  return <span ref={r} className={'face ' + cls}>{u && <img src={u} alt="" draggable={false} decoding="async" />}</span>
}
export const PFace = ({ p, cls, big }: { p: Player; cls?: string; big?: boolean }) => <Face p={p} kit={kitOf(p)} cls={cls} big={big} />
export const zone = (p: Pos) => (p === 'GK' ? 'GK' : ['CB', 'LB', 'RB'].includes(p) ? 'D' : ['DM', 'CM', 'AM', 'LM', 'RM'].includes(p) ? 'M' : 'F')
export const PosTag = ({ p }: { p: Pos }) => <span className={'pos ' + zone(p)}>{p}</span>
export function Ovr({ p }: { p: Player }) { const [a, b] = seen(W(), p, 90, p.ovr); return <span className={'ov ' + tier({ ...p, ovr: Math.round((a + b) / 2) } as Player)}>{a === b ? a : `${a}-${b}`}</span> }
export const Bar = ({ v, c }: { v: number; c?: string }) => <div className="bar"><i style={{ width: Math.max(2, Math.min(100, v)) + '%', background: c ?? (v > 74 ? 'var(--good)' : v > 48 ? 'var(--warn)' : 'var(--bad)') }} /></div>
export const Form = ({ f }: { f: string[] }) => <span className="fm">{f.slice(-5).map((x, i) => <b key={i} className={x}>{x}</b>)}</span>
/** keeps the chosen tab in sight when a row of tabs is wider than the phone */
export const inView = (e: HTMLElement | null) => { const p = e?.parentElement; if (e && p && p.scrollWidth > p.clientWidth && !p.dataset.s) { p.dataset.s = '1'; p.scrollLeft = e.offsetLeft - p.offsetLeft - p.clientWidth / 2 + e.clientWidth / 2 } }
export const Seg = ({ v, set, o }: { v: string; set: (k: string) => void; o: [string, string][] }) => <div className={'seg' + (o.length > 6 ? ' many' : o.length > 4 ? ' five' : '')} role="tablist">{o.map(([k, n]) => <button key={k} ref={v === k ? inView : undefined} role="tab" aria-selected={v === k} className={v === k ? 'on' : ''} onClick={() => set(k)}>{n}</button>)}</div>
export const Sld = ({ v, set, o }: { v: number; set: (k: number) => void; o: [number, string][] }) => <div className={'sld' + (o.length > 4 ? ' five' : '')}>{o.map(([k, n]) => <button key={k} aria-pressed={v === k} className={v === k ? 'on' : ''} onClick={() => set(k)}>{n}</button>)}</div>
export const Stat = ({ v, t, c = '' }: { v: ReactNode; t: string; c?: string }) => <div className="st"><b className={c}>{v}</b><span>{t}</span></div>
export function Sheet({ children, close }: { children: ReactNode; close: () => void }) { const c = useRef(close); c.current = close; useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') c.current() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, []); return <div className="sheet" onClick={close} role="dialog" aria-modal="true"><div onClick={e => e.stopPropagation()}><div className="shx"><button aria-label="Close" onClick={close}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>{children}</div></div> }
/** the last step of a page sits in its own bar under the page, so it never lies over what you are reading */
export function Foot({ children }: { children: ReactNode }) { const [e, set] = useState<Element | null>(null); useLayoutEffect(() => set(document.getElementById('foot')), []); return e && createPortal(children, e) }
export const sheet = (n: ReactNode | null) => { S.sheet = n; bump() }
/** a question before something that cannot be undone */
/** are you sure? Red is for things that take something away; `ok` makes it an ordinary yes. */
export const ask = (q: string, yes: string, f: () => void, ok = false) => sheet(<Sheet close={() => sheet(null)}><h2 style={{ marginBottom: 16 }}>{q}</h2><div className="col"><button className={`btn ${ok ? 'p' : 'd'} full`} onClick={() => { sheet(null); f() }}>{yes}</button><button className="btn full" onClick={() => sheet(null)}>Cancel</button></div></Sheet>)

/** the collectable face of a player: same portrait, same numbers the match engine uses */
export function Card({ p, onClick }: { p: Player; onClick?: () => void }) {
  const w = W(), t = tier(p), k = known(w, p), full = k >= 92, kid = p.age <= 20 && p.pot >= 80, icon = w.hof.some(h => h.pid === p.id), [a, b] = seen(w, p, 90, p.ovr), [pa, pb] = seen(w, p, 91, p.pot), u = useShot(p, kitOf(p), true), h = useHold(() => quick(p))
  return <button {...h} className={`card ${icon ? 'icon' : t} ${kid ? 'prospect' : ''}`} onClick={onClick ?? (() => go('player', p.id))} aria-label={`${p.f} ${p.l}, ${p.pos}, rated ${a}`}>
    {u ? <img src={u} alt="" draggable={false} /> : <span className="ph" />}<div className="o">{full ? p.ovr : `${a}-${b}`}<small>{p.pos}</small></div><div className="fl">{flag(p.nat)}<br />{p.club >= 0 && <Crest c={w.C[p.club]} s={20} />}</div>
    <div className="rr">{icon ? 'HALL OF FAME' : t.toUpperCase()}{kid && <><br />PROSPECT</>}{p.caps > 40 && <><br />{p.caps} CAPS</>}{p.trait.slice(0, 1).map(i => <div key={i} style={{ maxWidth: 62, marginLeft: 'auto', lineHeight: 1.05, marginTop: 3, fontWeight: 600 }}>{TRAITS[i]}</div>)}</div>
    <div className="bt"><div className="nm">{p.l}</div><div className="ss">{faceStats(p).map(([n, v], i) => <div key={n}>{full ? v : k > 30 ? seen(w, p, 60 + i, v)[0] : '??'}<span>{n}</span></div>)}</div><div className="vv"><span>{eur(p.val)}</span><span>{p.inj ? 'Injured' : `Fit ${Math.round(p.cond)}%`}</span><span>POT {full && pa === pb ? pa : `${pa}-${pb}`}</span></div></div>
  </button>
}
/** a small shield card for rows of players */
export function Mini({ p }: { p: Player }) {
  const w = W(), [a, b] = seen(w, p, 90, p.ovr), h = useHold(() => quick(p))
  return <button {...h} className={'mc ' + tier(p)} onClick={() => go('player', p.id)} aria-label={`${p.f} ${p.l}, ${p.pos}, rated ${a}`}><span className="in"><PFace p={p} cls="M" big /><b className="o">{a === b ? a : `${a}-${b}`}<small>{p.pos}</small></b><i className="fl">{flag(p.nat)}</i>{p.club >= 0 && <i className="cr"><Crest c={w.C[p.club]} s={17} /></i>}<span className="nm">{p.l}</span></span></button>
}
export const sit = (p: Player): Sitter => ({ id: p.id, grp: p.grp, age: p.age, h: p.h, w: p.w, num: shirt(W(), p) })
/** have his big picture taken before the page needs it, so he walks on without a gap */
export const pose = (p: Player) => void portrait(sit(p), kitOf(p), 'H')
/** the man himself, chest-up in his club shirt */
export function HeroShot({ p, cls, still }: { p: Player; cls: string; still?: boolean }) {
  const kt = kitOf(p), u = useShot(sit(p), kt, 'H'), img = u && <img src={u} alt="" draggable={false} />
  return still ? <span className={'hp ' + cls}>{img}</span> : <button className={'hp ' + cls} onClick={() => go('player', p.id)} aria-label={`${p.f} ${p.l}`}>{img}</button>
}
/** a small heading, with a word or two on its right */
export const H = ({ children, r }: { children: ReactNode; r?: ReactNode }) => <div className="hh"><h3 className="hd">{children}</h3>{r !== undefined && <small>{r}</small>}</div>
/** one fact in a tile: what it is, then what it says */
export const Fact = ({ n, v, w, c = '' }: { n: string; v: ReactNode; w?: boolean; c?: string }) => <div className={'fct' + (w ? ' w' : '')}><small>{n}</small><b className={c}>{v}</b></div>
/** a named bar, for anything out of a hundred */
export const Meter = ({ n, v, t, c }: { n: string; v: number; t?: ReactNode; c?: string }) => <div className="mtr"><div className="row sb"><span>{n}</span><b>{t ?? Math.round(v)}</b></div><Bar v={v} c={c} /></div>
/** what a rating out of ten looks like: green for a fine game, amber for a poor one */
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
export const Mark = ({ v }: { v: number }) => <b className={'mk ' + (v >= 8 ? 'a' : v >= 7 ? 'b' : v >= 6.3 ? 'c' : 'd')}>{v.toFixed(1)}</b>
/** six sides of a player drawn as one shape */
export function Radar({ v }: { v: [string, number][] }) {
  const P = (i: number, r: number) => { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; return [100 + Math.cos(a) * r, 92 + Math.sin(a) * r] }, ring = (r: number) => v.map((_, i) => P(i, r).map(x => x.toFixed(1)).join(' ')).join('L'), R = (x: number) => 8 + Math.max(0, Math.min(1, (x - 20) / 75)) * 58
  return <svg className="rdr" viewBox="0 0 200 186" role="img" aria-label={v.map(([n, x]) => `${n} ${x}`).join(', ')}>{[66, 47, 28].map(r => <path key={r} d={`M${ring(r)}Z`} fill={r === 66 ? 'rgba(150,185,245,.07)' : 'none'} stroke="rgba(150,185,245,.24)" />)}<path d={v.map((_, i) => `M100 92L${P(i, 66).join(' ')}`).join('')} stroke="rgba(150,185,245,.16)" /><path d={`M${v.map(([, x], i) => P(i, R(x)).map(n => n.toFixed(1)).join(' ')).join('L')}Z`} fill="var(--at)" fillOpacity=".34" stroke="var(--at)" strokeWidth="2.4" strokeLinejoin="round" />{v.map(([n, x], i) => { const [a, b] = P(i, 81); return <g key={n} textAnchor="middle"><text x={a} y={b - 1} fill="#9fadc7" fontSize="11" fontWeight="600">{n}</text><text x={a} y={b + 13} fill="#fff" fontSize="15" fontWeight="700" fontFamily="Barlow Condensed">{x}</text></g> })}</svg>
}
/** one button that says what is chosen now; the choices open in a sheet, or with `to` on a page of their own */
export const Pick = ({ ic, n, t, to, onClick }: { ic: ReactNode; n: ReactNode; t: ReactNode; to?: boolean; onClick: () => void }) => <button className="pkr" onClick={onClick}><span className="ic">{ic}</span><span className="g"><b className="el">{n}</b><small className="el">{t}</small></span><Ic n={to ? 'arr' : 'chev'} s={20} /></button>
/** the finger is still down when a menu opens under it: whatever it does when it lifts is not a tap */
function hush() { const stop = (e: Event) => { e.stopPropagation(); e.preventDefault() }, end = () => { removeEventListener('pointerup', late, true); removeEventListener('pointercancel', late, true); removeEventListener('pointerdown', end, true); removeEventListener('click', stop, true) }, late = () => setTimeout(end, 140); addEventListener('click', stop, true); addEventListener('pointerup', late, true); addEventListener('pointercancel', late, true); addEventListener('pointerdown', end, true) }
/** what happens the moment a hold is long enough */
export const held = (f: () => void) => { hush(); try { navigator.vibrate?.(14) } catch { /* a phone that will not buzz */ } f() }
export const HOLD = 420
/** keep a finger or the mouse button still on something, or right-click it, and it opens its menu. Scrolling and an ordinary tap work as before */
export function useHold(f?: () => void) {
  const s = useRef({ t: 0, x: 0, y: 0, f, at: 0 }), end = () => { clearTimeout(s.current.t); s.current.t = 0 }; s.current.f = f; useEffect(() => end, [])
  if (!f) return {}
  const open = () => { end(); s.current.at = performance.now(); s.current.f?.() }
  return {
    onPointerDown: (e: React.PointerEvent) => { end(); if (e.button) return; s.current.x = e.clientX; s.current.y = e.clientY; s.current.t = window.setTimeout(() => held(open), e.pointerType === 'mouse' ? HOLD + 130 : HOLD) },
    onPointerMove: (e: React.PointerEvent) => { if (s.current.t && Math.hypot(e.clientX - s.current.x, e.clientY - s.current.y) > 10) end() },
    onPointerUp: end, onPointerCancel: end, onPointerLeave: end,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (performance.now() - s.current.at > 900) { const finger = !!s.current.t; if (finger) held(open); else open() } },
  }
}
/** a button that does one thing on a tap and another when you hold it */
export function Held({ f, ...o }: { f?: () => void } & ButtonHTMLAttributes<HTMLButtonElement>) { const h = useHold(f); return <button {...h} {...o} /> }
let menu: ((p: Player) => void) | null = null
/** Quick.tsx hands its menu in here, so every row and card can open it */
export const setQuick = (f: (p: Player) => void) => { menu = f }
export const quick = (p: Player) => menu?.(p)
/** the same menu for those who do not think of holding a finger down */
export const More = ({ p }: { p: Player }) => <button className="more" aria-label={`Quick moves for ${p.l}`} onClick={() => quick(p)}><Ic n="dots" s={20} /></button>
/** says once that you can hold a player, until you have done it or closed it */
export function HoldTip() { const w = W(); return w.prefs.hold ? null : <div className="htip"><Ic n="bolt" s={20} /><p><b>Hold a finger on a player</b> for quick moves: loan, sale, contract, training.</p><button className="ib" aria-label="Close this tip" onClick={() => { w.prefs.hold = 1; commit() }}><Ic n="x" s={18} /></button></div> }
export function PRow({ p, right, sub, onClick, ctl, tag = true }: { p: Player; tag?: boolean; right?: ReactNode; sub?: ReactNode; onClick?: () => void; ctl?: ReactNode }) {
  const h = useHold(ctl ? undefined : () => quick(p))
  if (ctl) return <div className="li"><PRow p={p} sub={sub} right={<></>} onClick={onClick} tag={tag} />{ctl}</div>
  return <button className="li" {...h} onClick={onClick ?? (() => go('player', p.id))}><PFace p={p} /><div className="g"><div className="el b">{p.f[0]}. {p.l} {inExtra(W(), p) && <span className="info blt" role="img" aria-label="In intense training" title="In intense training"><Ic n="bolt" s={13} /></span>}{p.inj > 0 && <span className="bad xs">Injured</span>}{p.susp > 0 && <span className="bad xs"> Suspended</span>}{p.loan && <span className="xs mu"> Loan</span>}{p.want === 'leave' ? <span className="warn xs"> Wants out</span> : p.list === 1 ? <span className="info xs"> For sale</span> : p.list === 2 && !p.loan ? <span className="info xs"> For loan</span> : null}</div><div className="mu sm el">{sub ?? <>{flag(p.nat)} {p.age} · {p.club >= 0 ? W().C[p.club].name : 'Free agent'}</>}</div></div>{tag && <PosTag p={p.pos} />}{right ?? <Ovr p={p} />}</button>
}
const I: Record<string, string> = { dots: 'M12 6.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400zm0 7.500a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400zm0 7.500a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400z', bolt: 'M13.500 2 5 13.500h5.500L9 22l9-12.500h-5.800z', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', pen: 'M5 19h14M7 15l9-10 3 2.700-9 9.800-3.700 1z', man: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.400 3.600-7 8-7s8 2.600 8 7z', aide: 'M9 3.500h6v3H9zM9 5H5.500v15.500h13V5H15M8.500 11.500l2 2 4-4M8.500 17h7', home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', squad: 'M8 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 8 11zm8 0a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM2 19c0-3.4 2.6-6 6-6s6 2.6 6 6zm13.5 0c0-2-.7-3.8-1.9-5.2.7-.5 1.5-.8 2.4-.8 3.4 0 6 2.6 6 6z', market: 'M4 7h12l-3-3 1.6-1.4L20.5 8l-5.9 5.4L13 12l3-3H4zm16 8H8l3-3-1.6-1.4L3.5 16l5.9 5.4L11 20l-3-3h12z', world: 'M6 3h12v3h3v3c0 2.5-1.7 4.3-4 4.8A6 6 0 0 1 13 17v2h4v2H7v-2h4v-2a6 6 0 0 1-4-3.2C4.700 13.300 3 11.500 3 9V6h3zm-1 5v1c0 1.200.600 2.100 1.500 2.600A9 9 0 0 1 6 8zm14 0h-1c0 1.300-.200 2.500-.500 3.600C19.400 11.100 19 10.200 19 9z', club: 'M4 20V9l8-5 8 5v11h-6v-5h-4v5z', back: 'M15 5 8 12l7 7', cam: 'M3 7h11v10H3zm13 3 5-3v10l-5-3z', pause: 'M7 5h4v14H7zm6 0h4v14h-4z', play: 'M7 5l12 7-12 7z', snd: 'M4 9h4l5-4v14l-5-4H4zM16 8c2 1.500 2 6.500 0 8M18.500 5.500c3.500 3 3.500 10 0 13', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6m0-6-5 6', gear: 'M3 7h9m6 0h3M3 17h3m6 0h9M15 4.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600zM9 14.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z', swap: 'M7 4v13l-3-3m3 3 3-3M17 20V7l-3 3m3-3 3 3', list: 'M4 6h16M4 12h16M4 18h10', tac: 'M4 4h16v16H4zM8 8l3 3m0-3-3 3M15.500 16.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM8 16c0-2.500 6-2 6-6l-1.500 1.500M14 10l1.500 1.500', scout: 'M7 4h3v3h4V4h3l3.500 9.500A4.200 4.200 0 1 1 13 16.500h-2A4.200 4.200 0 1 1 3.500 13.500zM7.500 14.200a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zm9 0a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z', acad: 'M12 4 1.500 9.200 12 14.400l8-4V16h1.700V9.400zM5.500 13v3.600c1.800 2 4 3 6.500 3s4.700-1 6.500-3V13L12 16.300z', stad: 'M12 5C6.500 5 2 7 2 9.500v5C2 17 6.500 19 12 19s10-2 10-4.500v-5C22 7 17.500 5 12 5zm0 2c4.400 0 7.500 1.400 7.500 2.500S16.400 12 12 12s-7.500-1.400-7.500-2.500S7.600 7 12 7zm-4.800 6.300v3.200c-1.600-.500-2.700-1.200-2.700-2v-2.200c.700.400 1.600.800 2.700 1zm2.300.500c.800.100 1.600.200 2.500.200s1.700-.100 2.500-.200v3.300a21 21 0 0 1-5 0zm7.300-.500c1.100-.200 2-.600 2.700-1v2.200c0 .800-1.100 1.500-2.700 2z', shield: 'M12 2 4 5v6.500c0 5 3.400 8.300 8 10.500 4.600-2.200 8-5.500 8-10.500V5zm0 5 1.500 3.100 3.500.500-2.500 2.400.600 3.500-3.100-1.700-3.100 1.700.600-3.500L7 10.600l3.500-.500z', coin: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zm3.600 12.800c-.900 1-2 1.500-3.300 1.500-2.100 0-3.700-1.300-4.300-3.100H6.700l.500-1.300h.500v-.900h-1l.500-1.300H8c.600-1.800 2.200-3.100 4.300-3.100 1.300 0 2.400.500 3.300 1.400l-1.200 1.300c-.600-.600-1.300-.900-2.100-.900-1.100 0-1.900.500-2.400 1.300h3.800l-.500 1.300H9.500v.900h3.300l-.500 1.300H9.900c.500.900 1.300 1.400 2.400 1.400.800 0 1.500-.300 2.100-.900z', bank: 'M12 3 2.500 8v2h19V8zM4.500 11.500h2.600v6H4.500zm6.200 0h2.600v6h-2.600zm6.200 0h2.600v6h-2.600zM2.500 19h19v2.200h-19z', mail: 'M2.500 5.500h19L12 12.700zM2 7.400l10 7.500 10-7.500v11.100H2z', bell: 'M12 2.500c-3.900 0-6.300 2.900-6.300 6.500 0 4.400-1.700 5.700-2.500 7.500h17.600c-.800-1.800-2.500-3.100-2.500-7.500 0-3.600-2.400-6.500-6.300-6.500zM9.400 18a2.700 2.700 0 0 0 5.200 0z', check: 'M5 12.500 10 17.500 19.500 7', gift: 'M3 8h18v4H3zm1.500 5.500H11V21H4.500zm8.500 0h6.500V21H13zM12 7.500C9 7.500 6.200 6.700 6.200 4.700 6.200 2 10.600 1.900 12 5.400 13.400 1.900 17.800 2 17.800 4.700c0 2-2.800 2.800-5.800 2.800z', arr: 'M4 12h15m-6-6 6 6-6 6', chev: 'M6 9l6 6 6-6', cal: 'M4 6h16v14H4zM4 10.500h16M8 3.500V8m8-4.500V8', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', next: 'M4 5.500 12 12l-8 6.500zM12.500 5.500l8 6.500-8 6.500z', eye: 'M12 5C6.500 5 3 10 2 12c1 2 4.500 7 10 7s9-5 10-7c-1-2-4.500-7-10-7zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z', cog: 'M10 2h4l.600 2.700 1.700.700 2.300-1.500 2.800 2.800-1.500 2.300.700 1.700 2.700.600v4l-2.700.600-.700 1.700 1.500 2.300-2.800 2.800-2.300-1.500-1.700.700L14 24h-4l-.600-2.700-1.700-.700-2.300 1.500-2.800-2.800 1.500-2.300-.700-1.700-2.700-.600v-4l2.700-.600.700-1.700L2.600 6.700l2.800-2.800 2.300 1.500 1.700-.700zm2 6.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400z', star: 'M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500L12 17.300l-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.900z', ball: 'M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zm0 5 4 2.900-1.500 4.700h-5L8 10.400z', mic: 'M12 2.500a3.200 3.200 0 0 0-3.200 3.200v5.100a3.200 3.200 0 0 0 6.400 0V5.700A3.200 3.200 0 0 0 12 2.500zM5.600 10.500a6.400 6.400 0 0 0 5.500 6.340V19.500H8v2h8v-2h-3.100v-2.660a6.400 6.400 0 0 0 5.500-6.340h-1.900a4.500 4.500 0 0 1-9 0z', crown: 'M2.800 7.200 7.400 11 12 4.200l4.600 6.800 4.600-3.800-1.700 9.800h-15zM4.500 18.400h15v2.200h-15z', note: 'M9.200 5.400 19.600 3v12.300a2.900 2.900 0 1 1-1.900-2.700V7.700L11.100 9.200v9a2.900 2.900 0 1 1-1.900-2.700z', off: 'M9.200 5.400 19.600 3v12.300c0 .7-.25 1.300-.65 1.800L17.700 15.800V7.700L11.100 9.200l-1.900-1.900zM3.300 2.300 2 3.600l7.200 7.200v4.700a2.900 2.900 0 1 0 1.900 2.700v-5.500l9.300 9.300 1.300-1.300z' }
export const Ic = ({ n, s = 22 }: { n: string; s?: number }) => { const line = ['up', 'down', 'pen', 'aide', 'back', 'gear', 'swap', 'list', 'mute', 'snd', 'tac', 'check', 'arr', 'chev', 'cal', 'plus', 'x'].includes(n); return <svg width={s} height={s} viewBox="0 0 24 24" fill={line ? 'none' : 'currentColor'} stroke={line ? 'currentColor' : 'none'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fillRule="evenodd" aria-hidden="true"><path d={I[n]} /></svg> }
/** − or +: one step a tap, and it keeps going, faster and faster, while you hold it. `to` answers false when there is nothing more to do */
export function Hold({ to, name, off, children }: { to: () => unknown; name: string; off?: boolean; children: ReactNode }) {
  const go = useRef(to), t = useRef(0), ran = useRef(false); go.current = to
  const end = () => { clearTimeout(t.current); t.current = 0 }; useEffect(() => end, []); useEffect(() => { if (off) { end(); ran.current = false } }, [off])
  const run = (n: number) => { ran.current = true; if (go.current() !== false) t.current = window.setTimeout(run, n > 24 ? 28 : n > 8 ? 55 : 110, n + 1) }
  return <button className="btn step" aria-label={name} disabled={off} onPointerDown={e => { if (e.button) return; end(); ran.current = false; t.current = window.setTimeout(run, 420, 0) }} onPointerUp={end} onPointerLeave={end} onPointerCancel={end} onContextMenu={e => e.preventDefault()} onClick={() => { end(); if (ran.current) ran.current = false; else to() }}>{children}</button>
}
