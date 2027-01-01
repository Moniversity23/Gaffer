import type { CSSProperties } from 'react'
import { commit, go, toast, useGame, useSub, W } from '../state/store'
import { gain, moreRows, moreSeats } from '../world/build'
import { ACH, DIFF } from '../world/game'
import { buildWeeks, facCost, ord, position, startBuild } from '../world/life'
import { eur } from '../world/market'
import { CROWN } from '../world/press'
import { money, seasonName, squad } from '../world/season'
import { type Club as C, COUNTRY, NATS, PERS, type Staff } from '../world/types'
import { level } from '../world/progress'
import { fame, myAwards, myTrophies, spots } from '../world/honours'
import { ask, Bar, Crest, Fact, Face, flag, Form, H, Ic, Meter, Mini, PFace, Pick, PRow, Seg, Stat } from './bits'
import { FxRow } from './Comps'
import { Jobs } from './Help'
import { Business, Money } from './Money'
import { Cabinet, Cup } from './Cab'
import { Line } from './Player'
import { myFx } from '../world/game'
import { SUBS } from './subs'

const FAC: [keyof C['fac'], string, string, string][] = [['train', 'Training ground', 'How fast players of 20 and over improve', 'tac'], ['youth', 'Youth facilities', 'How fast the young improve and how good they can become', 'acad'], ['med', 'Medical centre', 'Quicker recovery and shorter injuries', 'plus'], ['stad', 'Matchday facilities', 'How much every supporter spends', 'stad'], ['scout', 'Recruitment centre', 'How much your scouts learn in a week', 'scout']]
const KIND: Record<Staff['kind'], string> = { coach: 'Coach', scout: 'Scout', physio: 'Physio', analyst: 'Analyst', youth: 'Youth coach', assistant: 'Assistant' }
function Build() {
  const w = W(), c = w.C[w.user]
  const left = c.build ? Math.max(1, Math.ceil((c.build.day - w.day) / 7)) : 0, all = c.build?.wk ?? 0
  const short = (k: Parameters<typeof facCost>[1]) => (!c.build && c.cash < facCost(c, k) ? `Costs ${eur(facCost(c, k))}, you need ${eur(facCost(c, k) - c.cash)} more` : '')
  return <><div className="grd"><small>Your ground</small><h1>{c.ground}</h1><p><b className="num">{c.cap.toLocaleString()}</b> seats</p><div className="grw"><span><small>Now</small><b className="num">{c.cap.toLocaleString()}</b></span><Ic n="arr" s={20} /><span className="on"><small>After</small><b className="num">{moreSeats(c).toLocaleString()}</b></span><span><small>More</small><b className="num">+{(moreSeats(c) - c.cap).toLocaleString()}</b></span></div><p className="sm">12% more seats, ready in {buildWeeks(c, 'cap')} weeks.{moreRows(c) > 0 && ` In the 3D match you will see ${moreRows(c) === 1 ? 'one more row' : `${moreRows(c)} more rows`} of seats.`}</p><button className="btn full" disabled={!!c.build || c.cash < facCost(c, 'cap')} onClick={() => { const e = startBuild(w, 'cap'); toast(e || 'The cranes are coming', e ? 'bad' : ''); commit() }}>{short('cap') || `Expand for ${eur(facCost(c, 'cap'))}`}</button></div>
    {c.build && <div className="pn row note"><Ic n="cal" s={24} /><span className="g"><b>Work in progress: {c.build.k === 'cap' ? 'stadium expansion' : FAC.find(f => f[0] === c.build!.k)?.[1].toLowerCase()}</b><span className="mu sm" style={{ display: 'block', margin: '2px 0 8px' }}>{left} week{left > 1 ? 's' : ''} left{all ? ` of ${all}` : ''}. The builders carry on through the summer and into the next season.</span>{all > 0 && <Bar v={((all - left) / all) * 100} c="var(--gd)" />}</span></div>}
    <div className="two">{FAC.map(([k, n, t, ic]) => <div className="pn" key={k}><div className="row"><span className="ict"><Ic n={ic} s={24} /></span><div className="g"><b className="nm1">{n}</b><div className="mu sm">{t}</div></div><b className="num" style={{ fontSize: 26 }}>{c.fac[k]}</b></div><div className="pips" role="img" aria-label={`${c.fac[k]} of 10`}>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < c.fac[k] ? 'on' : ''} />)}</div>{c.fac[k] < 10 && <p className="mu sm" style={{ margin: '0 0 9px' }}>Level {c.fac[k] + 1}: {gain(c, k)}. Takes {buildWeeks(c, k)} weeks.{c.build ? ' One job at a time.' : ''}</p>}{c.fac[k] < 10 && <button className="btn s full" disabled={!!c.build || c.cash < facCost(c, k)} onClick={() => { const e = startBuild(w, k); toast(e || 'Work has started', e ? 'bad' : ''); commit() }}>{short(k) || `Upgrade for ${eur(facCost(c, k))}`}</button>}</div>)}</div></>
}
function People() {
  const w = W(), c = w.C[w.user], R = ({ s, b }: { s: Staff; b: any }) => <div className="li"><span className="ict fl2">{flag(s.nat)}</span><div className="g"><b className="el" style={{ display: 'block' }}>{s.name}</b><div className="mu sm">{KIND[s.kind]} · {eur(s.wage)} a week</div><div className="skl"><Bar v={s.skill} c="var(--at)" /><b>{s.skill}</b>{s.kind === 'scout' && <><Bar v={s.pot} c="var(--info)" /><b>{s.pot}</b></>}</div></div>{b}</div>
  return <><Jobs /><H r={`${eur(w.staff.reduce((n, x) => n + x.wage, 0))} a week`}>Your staff</H><div className="pn t">{w.staff.map(s => <R key={s.id} s={s} b={<button className="btn s" onClick={() => ask(`Let ${s.name} go? It costs ${eur(s.wage * 12)}.`, 'Release', () => { money(w, c, 'Staff', -s.wage * 12); w.staff = w.staff.filter(x => x !== s); commit() })}>Release</button>} />)}</div><p className="mu xs" style={{ margin: '-4px 4px 12px' }}>The bar shows ability. A scout's second bar shows how well they judge potential.</p><H>Looking for work</H><div className="pn t">{[...w.staffPool].sort((a, b) => a.kind.localeCompare(b.kind) || b.skill - a.skill).map(s => <R key={s.id} s={s} b={<button className="btn s p" onClick={() => { const n = w.staff.filter(x => x.kind === s.kind).length; if (n >= (s.kind === 'scout' ? 5 : s.kind === 'coach' ? 4 : s.kind === 'assistant' ? 1 : 2)) { toast(s.kind === 'assistant' ? 'You already have an assistant' : `You already have enough ${KIND[s.kind].toLowerCase()}s`, 'bad'); return } w.staff.push(s); w.staffPool = w.staffPool.filter(x => x !== s); toast(`${s.name} joins the staff`); commit() }}>Hire</button>} />)}</div></>
}
export function Career() {
  useGame(); const w = W(), m = w.me, n = m.w + m.d + m.l, A = myAwards(w), hall = fame(w)
  const l = level(m.xp), got = Object.keys(ACH).filter(k => m.ach.includes(k)).length, kt = w.C[w.user]?.kit
  return <><section className="pb mgr" style={{ '--h1': kt?.a ?? '#23324f', '--h2': kt?.b ?? '#3a4d75' } as CSSProperties}><Face p={{ id: m.seed, grp: m.grp, age: m.age, h: 181, w: 80 }} kit={{ a: '#1b2230', b: '#1b2230', c: '#e9edf3', pat: 0, shorts: '#111', socks: '#111', num: '#fff' }} cls="B" big /><div className="who"><small>Level {l.n} manager</small><h1>{m.name}</h1><p>{flag(m.nat)} {COUNTRY[m.nat]?.[0]}, {m.age}<br />{DIFF[m.diff - 1]}</p></div><div className="mbs"><Meter n="Experience" v={(l.xp / l.need) * 100} t={`${l.xp.toLocaleString()} / ${l.need.toLocaleString()}`} c="#3a9bff" /><Meter n="Reputation" v={m.rep} c="var(--gd)" /></div></section>
    <div className="pn"><div className="kp"><Stat v={n} t="Matches" /><Stat v={n ? Math.round((m.w / n) * 100) + '%' : '–'} t="Win rate" /><Stat v={m.tro.length} t="Trophies" /><Stat v={m.gf} t="Goals for" /><Stat v={m.ga} t="Goals against" /><Stat v={m.best} t="Best winning run" /></div>{n > 0 && <><div className="ob" style={{ marginTop: 13 }}><i style={{ flex: m.w }} /><i style={{ flex: m.d }} /><i style={{ flex: m.l }} /></div><div className="ol"><span>{m.w} won</span><span>{m.d} drawn</span><span>{m.l} lost</span></div></>}</div>
    <div className="pn"><h3>Trophy cabinet</h3>{myTrophies(w).length > 0 ? <Cabinet L={myTrophies(w)} /> : <div className="cab off">{[0, 1, 2].map(i => <div key={i}><Cup s={44} off /></div>)}<p>Empty for now. Win a league or a cup and it stands here for good.</p></div>}</div>
    {A.length > 0 && <div className="pn"><h3>Awards</h3><p className="mu sm" style={{ margin: '-4px 0 11px' }}>What you and your players won.</p><Cabinet L={A} /></div>}
    {w.rev && <Pick to ic={<Ic n="cal" s={23} />} n={`${seasonName(w.rev.yr)} in review`} t="Your last season on one page" onClick={() => go('rev')} />}
    {m.career.length > 0 && <div className="pn t"><h3>Season by season</h3><table><thead><tr><th style={{ width: 66 }} /><th /><th>Pos</th><th>W</th><th>D</th><th>L</th></tr></thead><tbody>{[...m.career].reverse().map((s, i) => <tr key={i}><td>{seasonName(s.yr)}</td><td><span className="row" style={{ gap: 7 }}><Crest c={w.C[s.club]} s={20} /><span className="el">{w.C[s.club].name}</span></span></td><td>{s.pos}</td><td>{s.w}</td><td>{s.d}</td><td>{s.l}</td></tr>)}</tbody></table></div>}
    <div className="pn"><div className="row sb" style={{ marginBottom: 10 }}><h3 className="hd" style={{ margin: 0 }}>Achievements</h3><b className="num ac">{got} / {Object.keys(ACH).length}</b></div><div className="ach">{Object.entries(ACH).sort((a, b) => +m.ach.includes(b[0]) - +m.ach.includes(a[0])).map(([k, [t, d]]) => { const y = m.ach.includes(k); return <div key={k} className={y ? 'y' : ''}><Cup off={!y} /><span><b>{t}</b><small>{d}</small></span></div> })}</div></div>
    {Object.keys(w.rec).length > 0 && <div className="pn col"><h3>Records</h3>{w.rec.win && <Line n="Biggest win" v={w.rec.win.t} />}{w.rec.loss && <Line n="Heaviest defeat" v={w.rec.loss.t} />}{w.rec.fee && <Line n="Record transfer" v={w.rec.fee.t} />}{w.rec.goals && <Line n="Most goals in a season" v={w.rec.goals.t} />}</div>}
    {hall.length > 0 && <div className="pn t"><h3>Hall of Fame</h3>{hall.slice(0, 30).map(h => <button className="li" key={h.pid + h.n} onClick={() => w.P[h.pid] && go('player', h.pid)}>{w.P[h.pid] && <PFace p={w.P[h.pid]} />}<span className="g"><b className="el blk">{h.n}</b>{h.yrs.length > 0 && <small className="mu sm blk">{CROWN} {h.yrs.map(seasonName).join(', ')}</small>}{h.end && <small className="mu sm blk">Retired. {h.end}</small>}</span>{h.yrs.length > 1 && <b className="num tms">×{h.yrs.length}</b>}</button>)}</div>}</>
}
export function Club() {
  useGame(); const w = W(), c = w.C[w.user], [t, T] = useSub('club', 'car'); return <><Seg v={t} set={T} o={SUBS.club} />{t === 'fin' ? <Money /> : t === 'biz' ? <Business /> : t === 'fac' ? <Build /> : t === 'staff' ? <People /> : t === 'car' ? <Career /> : <ClubPage id={c.id} />}</>
}
export function ClubPage({ id }: { id: number }) {
  useGame(); const w = W(), c = w.C[id], S = squad(w, id).filter(p => p.sq !== 2).sort((a, b) => b.ovr - a.ovr), L = myFx(w, id), n = L.findIndex(f => !f.done), lg = NATS[c.nat]
  const top = S.slice(0, 8), pos = position(w, c), at = n < 0 ? L.length : n
  return <><section className="pb clp" style={{ '--h1': c.kit.a, '--h2': c.kit.b } as CSSProperties}><span className="wm"><Crest c={c} s={250} /></span><Crest c={c} s={86} /><div className="who"><small>{flag(c.nat)} {c.tier === 1 ? lg.l1 : lg.l2}</small><h1>{c.name}</h1><p>{pos}{ord(pos)} in the table</p><Form f={c.form} /></div></section>
    <div className="pn"><div className="fcts"><Fact n="Manager" v={c.mgr.name} /><Fact n="Usual shape" v={c.tac.formation} /><Fact n="Stadium" v={c.ground} /><Fact n="Seats" v={c.cap.toLocaleString()} /><Fact n="Reputation" v={Math.round(c.rep)} /><Fact n="Rival" v={w.C[c.rival]?.name ?? '–'} /></div></div>
    {c.hon.length > 0 && <div className="pn"><h3>Honours</h3><Cabinet L={spots(c.hon.map(h => ({ n: h.c, yr: h.yr, club: id })))} /></div>}
    <H>Best players</H><div className="rail pg">{top.map(p => <Mini key={p.id} p={p} />)}</div>
    <H>Results and next games</H><div className="pn t">{L.slice(Math.max(0, at - 3), at + 3).map(f => <FxRow key={f.id} f={f} />)}</div><H r={`${S.length} players`}>Squad</H><div className="pn t">{S.map(p => <PRow key={p.id} p={p} sub={`${flag(p.nat)} ${p.age} · ${eur(p.val)}`} />)}</div></>
}
void PERS
