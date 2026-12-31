import { useState } from 'react'
import { FORMATIONS } from '../engine/tactics'
import { commit, go, toast, useGame, W } from '../state/store'
import { forDay, restDays, swaps, takers, trade } from '../world/help'
import { tier } from '../world/ratings'
import { eff, fit } from '../world/season'
import type { Player } from '../world/types'
import { Bar, Held, Ic, PFace, PosTag, quick, zone } from './bits'

/** the four parts of a team, back to front */
export const ZONES: [string, string][] = [['GK', 'Goalkeeper'], ['D', 'Defence'], ['M', 'Midfield'], ['F', 'Attack']]
export const Rate = ({ p, v }: { p: Player; v: number }) => <span className={'ov ' + tier({ ...p, ovr: Math.round(v) })}>{Math.round(v)}</span>
export const ZoneHead = ({ z, n, r }: { z: string; n: string; r?: string }) => <div className={'znh ' + z}><b>{n}</b>{r && <small>{r}</small>}</div>
/** your team part by part: tap a man, see who can take his place, tap again and they change */
export function Lines() {
  useGame(); const w = W(), c = w.C[w.user], F = FORMATIONS[c.tac.formation], [open, sO] = useState(-1), n = restDays(w), see = forDay(w, n), X = n && w.help?.team ? [] : swaps(w)
  const put = (i: number, p: Player) => { const off = w.P[c.xi[i]]; trade(w, i, p.id); toast(off ? `${p.l} in for ${off.l}` : `${p.l} comes in`); sO(-1); commit() }
  return <div className="lns">{n > 0 && <p className="mu sm lnn">Energy and ratings are for match day, after {n} more day{n > 1 ? 's' : ''} of rest.</p>}{ZONES.map(([z, name]) => {
    const men = F.map((s, i) => ({ s, i })).filter(x => zone(x.s.pos) === z), sub = c.bench.map(i => w.P[i]).filter(p => p && zone(p.pos) === z).map(see)
    return <section key={z} className={'zns ' + z}><ZoneHead z={z} n={name} r={sub.length ? `${sub.length} on the bench` : 'Nobody on the bench'} />
      {men.map(({ s, i }) => { const real = w.P[c.xi[i]] as Player | undefined, p = real && see(real), v = p ? eff(p, s.pos) : 0, x = X.find(q => q.i === i), on = open === i, T = on ? takers(w, i, see).slice(0, 5) : []
        return <div key={i} className={'zr' + (on ? ' on' : '')}><Held className="li" aria-expanded={on} f={real && (() => quick(real))} onClick={() => sO(on ? -1 : i)}><PosTag p={s.pos} />{p ? <PFace p={p} /> : <span className="face plus">+</span>}<div className="g"><div className="el b">{p ? <>{p.f[0]}. {p.l}</> : 'Empty place'}{p && !fit(p) ? <span className="bad xs"> {p.inj > 0 ? 'Injured' : 'Suspended'}</span> : real && real.inj > 0 && <span className="good xs"> Fit again by then</span>}</div>{p && <div className="row zen">{p.pos !== s.pos && !p.alt.includes(s.pos) && <span className="warn xs nw">Usually {p.pos}</span>}<span className="en"><Bar v={p.cond} c={p.cond > 74 ? 'var(--good)' : p.cond > 55 ? 'var(--warn)' : 'var(--bad)'} /></span><span className="mu xs nw">{Math.round(p.cond)}%</span></div>}</div>{x && !on && <span className="chip warn nw">Change?</span>}{p && <Rate p={p} v={v} />}<Ic n="chev" s={18} /></Held>
          {on && <div className="tks"><p>{T.length ? `Who can play here, best first${p ? `. ${p.l} rates ${Math.round(v)}` : ''}` : 'Nobody else is fit to play here.'}</p>{T.map(t => { const d = Math.round(t.v) - Math.round(v); return <Held key={t.p.id} className="li" f={() => quick(w.P[t.p.id])} onClick={() => put(i, t.p)}><PFace p={t.p} /><div className="g"><div className="el b">{t.p.f[0]}. {t.p.l} <PosTag p={t.p.pos} /></div><div className="mu xs">{Math.round(t.p.cond)}% energy{t.bench ? '' : ', not on the bench'}</div></div>{p && <span className={'num nw ' + (d > 0 ? 'good' : d < 0 ? 'bad' : 'mu')}>{d > 0 ? '+' : ''}{d}</span>}<Rate p={t.p} v={t.v} /><span className="swi"><Ic n="swap" s={18} /></span></Held> })}{p && <button className="btn s full" onClick={() => go('player', p.id)}>Open {p.l}'s page</button>}</div>}</div> })}
      {sub.length > 0 && <div className="zb"><small>Bench</small>{sub.map(p => { const best = men.map(({ s, i }) => ({ i, d: eff(p, s.pos) - (w.P[c.xi[i]] ? eff(see(w.P[c.xi[i]]), s.pos) : 0) })).sort((a, b) => b.d - a.d)[0]; return <Held key={p.id} disabled={!best} f={() => quick(w.P[p.id])} onClick={() => sO(best.i)}><PosTag p={p.pos} /><b>{p.l}</b><i>{Math.round(eff(p, p.pos))}</i></Held> })}</div>}
    </section>
  })}</div>
}
