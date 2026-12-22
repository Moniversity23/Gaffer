import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { cached, faceKey, portrait } from '../render/portraits'
import type { Kit } from '../render/human'
import { bump, go, S, W } from '../state/store'
import { face as faceStats, tier } from '../world/ratings'
import { type Club, COUNTRY, type Player, TRAITS } from '../world/types'
import { known, seen } from '../world/life'
import { eur } from '../world/market'
import type { Pos } from '../engine/types'

export const flag = (n: string) => COUNTRY[n]?.[1] ?? '🏳️'
const luma = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255 }
export const onCol = (h: string) => (luma(h) > 0.56 ? '#10131a' : '#ffffff')
/** the interface wears your club's colours; dark shirts are lifted until they read on a dark screen */
export function accent(c: Club | undefined): CSSProperties { let a = c?.kit.a ?? '#ffb020'; const sat = (h: string) => { const n = parseInt(h.slice(1), 16), v = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...v) - Math.min(...v) + luma(h) * 40 }; if (c && luma(a) < 0.2 && sat(a) < 120) a = [c.kit.b, c.kit.c].filter(x => luma(x) > 0.25).sort((x, y) => sat(y) - sat(x))[0] ?? '#ffb020'; if (luma(a) < 0.24) { const n = parseInt(a.slice(1), 16), k = 0.34; const f = (v: number) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); a = '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255) } let t = a; for (let i = 0; i < 12 && luma(t) < 0.52; i++) { const n = parseInt(t.slice(1), 16), f = (v: number) => Math.round(v + (255 - v) * 0.13).toString(16).padStart(2, '0'); t = '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255) } return { '--ac': a, '--on': onCol(a), '--at': t } as CSSProperties }
export function Crest({ c, s = 34 }: { c: Club; s?: number }) {
  const k = c.kit, v = c.seed % 5, m = (c.seed >> 4) % 4, id = 'c' + c.id, sh = ['M32 3 58 11v22c0 15-11 23-26 28C17 56 6 48 6 33V11z', 'M32 2a30 30 0 1 0 0 60 30 30 0 0 0 0-60z', 'M8 6h48v28c0 14-11 22-24 28C19 56 8 48 8 34z', 'M32 2 60 18v28L32 62 4 46V18z', 'M6 10c10 0 18-3 26-7 8 4 16 7 26 7v22c0 16-12 24-26 30C18 56 6 48 6 32z'][v]
  return <svg width={s} height={s} viewBox="0 0 64 64" style={{ flex: 'none' }} role="img" aria-label={c.name}><defs><clipPath id={id}><path d={sh} /></clipPath></defs><g clipPath={`url(#${id})`}><rect width="64" height="64" fill={k.a} />{m === 0 && <path d="M0 0h32v64H0z" fill={k.b} />}{m === 1 && <path d="M12 0h8v64h-8zM28 0h8v64h-8zM44 0h8v64h-8z" fill={k.b} />}{m === 2 && <path d="M0 14 64 50v14L0 28z" fill={k.b} />}{m === 3 && <path d="M0 0h64v22H0z" fill={k.b} />}<rect y="27" width="64" height="16" fill="#0c0f15" opacity=".86" /></g><path d={sh} fill="none" stroke={k.c} strokeWidth="3" /><text x="32" y="40" textAnchor="middle" fontFamily="Barlow Condensed" fontWeight="800" fontSize="15" fill="#fff">{c.code}</text></svg>
}
const PLAIN: Kit = { a: '#2b3341', b: '#2b3341', c: '#fff', pat: 0, shorts: '#222', socks: '#222', num: '#fff' }
export const kitOf = (p: Player) => (p.club >= 0 ? (p.pos === 'GK' ? W().C[p.club].gk : W().C[p.club].kit) : PLAIN)
export function Face({ p, kit, cls = '', big }: { p: { id: number; grp: string; age: number; h: number; w: number }; kit: Kit; cls?: string; big?: boolean }) {
  const k = faceKey(p, kit, big), [u, set] = useState(cached(k)), r = useRef<HTMLSpanElement>(null)
  useEffect(() => { const c = cached(k); if (c) { set(c); return } let live = true, o: IntersectionObserver | null = null; set(undefined); const f = () => portrait(p, kit, big).then(x => live && x && set(x)); if (r.current && 'IntersectionObserver' in window) { o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { o!.disconnect(); f() } }, { rootMargin: '160px' }); o.observe(r.current) } else f(); return () => { live = false; o?.disconnect() } }, [k])
  return <span ref={r} className={'face ' + cls}>{u && <img src={u} alt="" draggable={false} />}</span>
}
export const PFace = ({ p, cls, big }: { p: Player; cls?: string; big?: boolean }) => <Face p={p} kit={kitOf(p)} cls={cls} big={big} />
export const zone = (p: Pos) => (p === 'GK' ? 'GK' : ['CB', 'LB', 'RB'].includes(p) ? 'D' : ['DM', 'CM', 'AM', 'LM', 'RM'].includes(p) ? 'M' : 'F')
export const PosTag = ({ p }: { p: Pos }) => <span className={'pos ' + zone(p)}>{p}</span>
export function Ovr({ p }: { p: Player }) { const [a, b] = seen(W(), p, 90, p.ovr); return <span className={'ov ' + tier({ ...p, ovr: Math.round((a + b) / 2) } as Player)}>{a === b ? a : `${a}-${b}`}</span> }
export const Bar = ({ v, c }: { v: number; c?: string }) => <div className="bar"><i style={{ width: Math.max(2, Math.min(100, v)) + '%', background: c ?? (v > 74 ? 'var(--good)' : v > 48 ? 'var(--warn)' : 'var(--bad)') }} /></div>
export const Form = ({ f }: { f: string[] }) => <span className="fm">{f.slice(-5).map((x, i) => <b key={i} className={x}>{x}</b>)}</span>
/** keeps the chosen tab in sight when a row of tabs is wider than the phone */
export const inView = (e: HTMLElement | null) => { const p = e?.parentElement; if (e && p && p.scrollWidth > p.clientWidth && !p.dataset.s) { p.dataset.s = '1'; p.scrollLeft = e.offsetLeft - p.offsetLeft - p.clientWidth / 2 + e.clientWidth / 2 } }
export const Seg = ({ v, set, o }: { v: string; set: (k: string) => void; o: [string, string][] }) => <div className="seg" role="tablist">{o.map(([k, n]) => <button key={k} ref={v === k ? inView : undefined} role="tab" aria-selected={v === k} className={v === k ? 'on' : ''} onClick={() => set(k)}>{n}</button>)}</div>
export const Sld = ({ v, set, o }: { v: number; set: (k: number) => void; o: [number, string][] }) => <div className="sld">{o.map(([k, n]) => <button key={k} aria-pressed={v === k} className={v === k ? 'on' : ''} onClick={() => set(k)}>{n}</button>)}</div>
export const Stat = ({ v, t, c = '' }: { v: ReactNode; t: string; c?: string }) => <div className="st"><b className={c}>{v}</b><span>{t}</span></div>
export function Sheet({ children, close }: { children: ReactNode; close: () => void }) { return <div className="sheet" onClick={close} role="dialog" aria-modal="true"><div onClick={e => e.stopPropagation()}><div className="hd" />{children}</div></div> }
export const sheet = (n: ReactNode | null) => { S.sheet = n; bump() }
/** a question before something that cannot be undone */
export const ask = (q: string, yes: string, f: () => void) => sheet(<Sheet close={() => sheet(null)}><h2 style={{ marginBottom: 16 }}>{q}</h2><div className="col"><button className="btn d full" onClick={() => { sheet(null); f() }}>{yes}</button><button className="btn full" onClick={() => sheet(null)}>Cancel</button></div></Sheet>)

/** the collectable face of a player: same portrait, same numbers the match engine uses */
export function Card({ p, onClick }: { p: Player; onClick?: () => void }) {
  const w = W(), t = tier(p), k = known(w, p), full = k >= 92, kid = p.age <= 20 && p.pot >= 80, icon = w.hof.some(h => h.pid === p.id), [a, b] = seen(w, p, 90, p.ovr), [pa, pb] = seen(w, p, 91, p.pot), kt = kitOf(p), kk = faceKey(p, kt, true), [u, set] = useState(cached(kk))
  useEffect(() => { let l = true; portrait(p, kt, true).then(x => l && set(x)); return () => { l = false } }, [kk])
  return <button className={`card ${icon ? 'icon' : t} ${kid ? 'prospect' : ''}`} onClick={onClick ?? (() => go('player', p.id))} aria-label={`${p.f} ${p.l}, ${p.pos}, rated ${a}`}>
    {u ? <img src={u} alt="" draggable={false} /> : <span className="ph" />}<div className="o">{full ? p.ovr : `${a}-${b}`}<small>{p.pos}</small></div><div className="fl">{flag(p.nat)}<br />{p.club >= 0 && <Crest c={w.C[p.club]} s={20} />}</div>
    <div className="rr">{icon ? 'HALL OF FAME' : t.toUpperCase()}{kid && <><br />PROSPECT</>}{p.caps > 40 && <><br />{p.caps} CAPS</>}{p.trait.slice(0, 1).map(i => <div key={i} style={{ maxWidth: 62, marginLeft: 'auto', lineHeight: 1.05, marginTop: 3, fontWeight: 600 }}>{TRAITS[i]}</div>)}</div>
    <div className="bt"><div className="nm">{p.l}</div><div className="ss">{faceStats(p).map(([n, v], i) => <div key={n}>{full ? v : k > 30 ? seen(w, p, 60 + i, v)[0] : '??'}<span>{n}</span></div>)}</div><div className="vv"><span>{eur(p.val)}</span><span>{p.inj ? 'Injured' : `Fit ${Math.round(p.cond)}%`}</span><span>POT {full && pa === pb ? pa : `${pa}-${pb}`}</span></div></div>
  </button>
}
export function PRow({ p, right, sub, onClick }: { p: Player; right?: ReactNode; sub?: ReactNode; onClick?: () => void }) {
  return <button className="li" onClick={onClick ?? (() => go('player', p.id))}><PFace p={p} /><div className="g"><div className="el b">{p.f[0]}. {p.l} {p.inj > 0 && <span className="bad xs">Injured</span>}{p.susp > 0 && <span className="bad xs"> Suspended</span>}{p.loan && <span className="xs mu"> Loan</span>}{p.want === 'leave' && <span className="warn xs"> Wants out</span>}</div><div className="mu sm el">{sub ?? <>{flag(p.nat)} {p.age} · {p.club >= 0 ? W().C[p.club].name : 'Free agent'}</>}</div></div><PosTag p={p.pos} />{right ?? <Ovr p={p} />}</button>
}
const I: Record<string, string> = { home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', squad: 'M8 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 8 11zm8 0a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM2 19c0-3.4 2.6-6 6-6s6 2.6 6 6zm13.5 0c0-2-.7-3.8-1.9-5.2.7-.5 1.5-.8 2.4-.8 3.4 0 6 2.6 6 6z', market: 'M4 7h12l-3-3 1.6-1.4L20.5 8l-5.9 5.4L13 12l3-3H4zm16 8H8l3-3-1.6-1.4L3.5 16l5.9 5.4L11 20l-3-3h12z', world: 'M6 3h12v3h3v3c0 2.5-1.7 4.3-4 4.8A6 6 0 0 1 13 17v2h4v2H7v-2h4v-2a6 6 0 0 1-4-3.2C4.700 13.300 3 11.500 3 9V6h3zm-1 5v1c0 1.200.600 2.100 1.500 2.600A9 9 0 0 1 6 8zm14 0h-1c0 1.300-.200 2.500-.500 3.600C19.400 11.100 19 10.200 19 9z', club: 'M4 20V9l8-5 8 5v11h-6v-5h-4v5z', back: 'M15 5 8 12l7 7', cam: 'M3 7h11v10H3zm13 3 5-3v10l-5-3z', pause: 'M7 5h4v14H7zm6 0h4v14h-4z', play: 'M7 5l12 7-12 7z', snd: 'M4 9h4l5-4v14l-5-4H4zM16 8c2 1.500 2 6.500 0 8M18.500 5.500c3.500 3 3.500 10 0 13', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6m0-6-5 6', gear: 'M3 7h9m6 0h3M3 17h3m6 0h9M15 4.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600zM9 14.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z', swap: 'M7 4v13l-3-3m3 3 3-3M17 20V7l-3 3m3-3 3 3', list: 'M4 6h16M4 12h16M4 18h10' }
export const Ic = ({ n, s = 22 }: { n: string; s?: number }) => { const line = ['back', 'gear', 'swap', 'list', 'mute', 'snd'].includes(n); return <svg width={s} height={s} viewBox="0 0 24 24" fill={line ? 'none' : 'currentColor'} stroke={line ? 'currentColor' : 'none'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={I[n]} /></svg> }
