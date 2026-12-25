import { useId } from 'react'
import type { Kit } from '../render/human'
import { hash } from '../core/rng'
import { makeLook } from '../render/identity'
import { NATS } from '../world/types'
import { code } from '../world/gen'
import { BOTTOM, check, kits, type OwnClub, START } from '../world/own'
import { Crest, Foot, Ic } from './bits'

const SW = ['#c8102e', '#ff6a13', '#f2b705', '#0a7a3b', '#00a36c', '#007a87', '#6cabdd', '#1f4ed8', '#14213d', '#4b2e83', '#d6338a', '#7a1f3d', '#5b3a1e', '#111418', '#8d97a8', '#ffffff']
const NAMED = ['Red', 'Orange', 'Yellow', 'Green', 'Emerald', 'Teal', 'Sky blue', 'Blue', 'Navy', 'Purple', 'Pink', 'Claret', 'Brown', 'Black', 'Silver', 'White']
const PATTERNS = ['Plain', 'Stripes', 'Hoops', 'Halves', 'Sash', 'Pinstripes', 'Band', 'Sleeves']
export const BLANK: OwnClub = { name: '', code: '', ground: '', a: '#0a7a3b', b: '#ffffff', c: '#f2b705', pat: 0, a2: '#ffffff', b2: '#14213d', crest: [0, 1] }

/** the shirt as the pattern picker and the preview show it, cut the same way the 3D kits are */
export function Shirt({ k, s = 96, n = '' }: { k: Kit; s?: number; n?: string }) {
  const id = useId(), sh = 'M34 8 14 16 3 36l14 8 5-7v51h56V37l5 7 14-8-11-20-20-8c-4 6-28 6-32 0z'
  return <svg width={s} height={s} viewBox="0 0 100 96" style={{ flex: 'none' }} aria-hidden="true"><defs><clipPath id={id}><path d={sh} /></clipPath></defs><g clipPath={`url(#${id})`}><rect width="100" height="96" fill={k.a} />
    {k.pat === 1 && [24, 42, 60, 78].map(x => <rect key={x} x={x - 4} width="9" height="96" fill={k.b} />)}{k.pat === 2 && [20, 42, 64, 86].map(y => <rect key={y} y={y - 5} width="100" height="11" fill={k.b} />)}{k.pat === 3 && <rect x="50" width="50" height="96" fill={k.b} />}{k.pat === 4 && <path d="M18 20 32 8l54 66-10 18z" fill={k.b} />}{k.pat === 5 && [22, 30, 38, 46, 54, 62, 70, 78].map(x => <rect key={x} x={x - 0.8} width="1.6" height="96" fill={k.b} />)}{k.pat === 6 && <rect y="38" width="100" height="16" fill={k.b} />}{k.pat === 7 && <path d="M0 0h23v50H0zM77 0h23v50H77z" fill={k.b} />}
    <path d="M34 8c4 6 28 6 32 0" fill="none" stroke={k.c} strokeWidth="5" /></g><path d={sh} fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="1.4" />{n && <text x="50" y="72" textAnchor="middle" fontFamily="Barlow Condensed" fontWeight="800" fontSize="32" fill={k.num}>{n}</text>}</svg>
}
function Colour({ t, v, set }: { t: string; v: string; set: (c: string) => void }) {
  return <><span className="lbl">{t}</span><div className="sws" role="group" aria-label={t}>{SW.map((c, i) => <button key={c} aria-label={NAMED[i]} aria-pressed={v === c} className={v === c ? 'on' : ''} onClick={() => set(c)}><i style={{ background: c }} /></button>)}<label className={'cus' + (SW.includes(v) ? '' : ' on')} aria-label="Any other colour"><i style={SW.includes(v) ? undefined : { background: v }} /><input type="color" value={v} onChange={e => set(e.target.value)} /></label></div></>
}
export const clubCode = (n: string) => (n.trim().length > 2 ? code(n.trim()) : '')
/** the drawing board: name it, dress it, give it a badge */
export function CreateClub({ v, set, next }: { v: OwnClub; set: (o: OwnClub) => void; next: () => void }) {
  const up = (o: Partial<OwnClub>) => set({ ...v, ...o }), K = kits(v), cc = v.code || clubCode(v.name) || 'FC', bad = check({ ...v, code: cc }, null), cr = (crest: [number, number]) => ({ kit: K.kit, seed: 0, name: v.name || 'Your club', code: cc.toUpperCase(), crest })
  return <><div className="hero own" style={{ '--h1': v.a, '--h2': v.b } as any}><div className="row"><Crest c={cr(v.crest)} s={84} /><div className="g"><h1 style={{ fontSize: 27 }}>{v.name.trim() || 'Your club'}</h1><div className="sm" style={{ marginTop: 5 }}>{v.ground.trim() || (v.name.trim() ? v.name.trim().split(' ')[0] + ' Ground' : 'Your ground')}, {START.cap.toLocaleString()} seats</div></div></div><div className="row" style={{ justifyContent: 'center', marginTop: 10, gap: 18 }}><Shirt k={K.kit} n="10" s={108} /><Shirt k={K.kit2} n="10" s={108} /></div></div>
    <label className="f" htmlFor="cn">Club name</label><input id="cn" type="text" value={v.name} maxLength={24} autoComplete="off" placeholder="For example Lawanson Rovers" onChange={e => up({ name: e.target.value })} />
    <div className="grid2"><div><label className="f" htmlFor="cc">Short name</label><input id="cc" type="text" value={v.code} maxLength={4} autoComplete="off" placeholder={clubCode(v.name) || 'LAR'} onChange={e => up({ code: e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() })} /></div><div><label className="f" htmlFor="cg">Ground</label><input id="cg" type="text" value={v.ground} maxLength={26} autoComplete="off" placeholder="Name of your ground" onChange={e => up({ ground: e.target.value })} /></div></div>
    <h3 className="sec">Home shirt</h3><Colour t="Main colour" v={v.a} set={a => up({ a })} /><Colour t="Second colour" v={v.b} set={b => up({ b })} /><Colour t="Trim" v={v.c} set={c => up({ c })} />
    <span className="lbl">Pattern</span><div className="pick" role="group" aria-label="Pattern">{PATTERNS.map((n, i) => <button key={n} className={v.pat === i ? 'on' : ''} aria-pressed={v.pat === i} onClick={() => up({ pat: i })}><Shirt k={{ ...K.kit, pat: i }} s={50} /><span>{n}</span></button>)}</div>
    <h3 className="sec">Away shirt</h3><Colour t="Main colour" v={v.a2} set={a2 => up({ a2 })} /><Colour t="Second colour" v={v.b2} set={b2 => up({ b2 })} />
    <h3 className="sec">Badge</h3><div className="pick c5" role="group" aria-label="Badge shape">{[0, 1, 2, 3, 4].map(i => <button key={i} aria-label={['Shield', 'Circle', 'Square shield', 'Diamond', 'Crown shield'][i]} aria-pressed={v.crest[0] === i} className={v.crest[0] === i ? 'on' : ''} onClick={() => up({ crest: [i, v.crest[1]] })}><Crest c={cr([i, v.crest[1]])} s={44} /></button>)}</div><div className="pick" role="group" aria-label="Badge design" style={{ marginTop: 8 }}>{['Halves', 'Stripes', 'Sash', 'Top band'].map((n, i) => <button key={n} aria-pressed={v.crest[1] === i} className={v.crest[1] === i ? 'on' : ''} onClick={() => up({ crest: [v.crest[0], i] })}><Crest c={cr([v.crest[0], i])} s={44} /><span>{n}</span></button>)}</div>
    <div className="pn" style={{ marginTop: 16 }}><h3>Where you start</h3><p className="mu sm" style={{ margin: 0 }}>{NATS[BOTTOM].flag} {NATS[BOTTOM].l2}, the lowest division in the game. A small ground, almost no money and the weakest squad in the league. Finish in the top three to go up to the {NATS[BOTTOM].l1}, then on to the World Champions Cup.</p></div>
    {bad && v.name.trim().length > 2 && <p className="warn sm" role="alert" style={{ margin: '0 4px 10px' }}>{bad}</p>}<Foot><button className="btn go wide" onClick={next}>Use this club<Ic n="arr" s={20} /></button></Foot></>
}

/** faces that already wear the hair and beard asked for: the same generator as every other man in the game */
export const HAIR: [string, string][] = [['', 'Any'], ['fade', 'Fade'], ['buzz', 'Buzz cut'], ['waves', 'Waves'], ['curls', 'Curls'], ['afro', 'Afro'], ['twists', 'Twists'], ['rows', 'Cornrows'], ['crop', 'Crop'], ['part', 'Side parting'], ['quiff', 'Quiff'], ['slick', 'Slicked back'], ['messy', 'Tousled'], ['bald', 'Shaved']]
export function findFaces(grp: string, age: number, hair: string, beard: string, page: number, n = 6): number[] {
  const out: number[] = [], fit = (id: number, tight: boolean) => { const L = makeLook(id, grp, age, 181, 80), b = L.beard > 0.2 || L.goatee > 0.3; return (!hair || (hair === 'bald' ? !L.hair : L.hair === hair) || !tight) && (!beard || b === (beard === 'yes')) }
  for (const tight of [true, false]) { let skip = tight ? page * n : 0; for (let i = 0; i < 700 && out.length < n; i++) { const id = 800000 + (hash(i, 17, 91) % 90000); if (out.includes(id) || !fit(id, tight)) continue; if (skip > 0) { skip--; continue } out.push(id) } }
  return out
}
/** which cuts really turn up for this heritage and age, so the list never offers one that finds nobody */
export function hairFor(grp: string, age: number): [string, string][] { const n: Record<string, number> = {}; for (let i = 0; i < 260; i++) { const h = makeLook(800000 + (hash(i, 17, 91) % 90000), grp, age, 181, 80).hair || 'bald'; n[h] = (n[h] ?? 0) + 1 } return HAIR.filter(([k]) => !k || (n[k] ?? 0) >= 4) }
