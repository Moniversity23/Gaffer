import { newCareer, advance, today, finishMatch, setupMatch, fixXI, clubStr } from '../src/world/game'
import { makeWorld } from '../src/world/gen'
import { quick, book, advanceComp, rosters, sortTable, squad } from '../src/world/season'
import { position } from '../src/world/life'
import { eur } from '../src/world/market'
const yrs = +(process.argv[2] ?? 4), club = +(process.argv[3] ?? 5); let t = performance.now()
const w = newCareer({ name: 'Test', nat: 'NGA', grp: 'nga', look: 1, club, diff: 3, style: 'x', seed: 7 }, makeWorld(7)); console.log('gen', (performance.now() - t).toFixed(0), 'players', w.P.filter(Boolean).length, 'json', (JSON.stringify(w).length / 1e6).toFixed(1) + 'MB')
{ const L = w.P.filter(p => p && p.club >= 0), q = (a: number) => L.filter(p => p.ovr >= a).length; console.log('start avg', (L.reduce((s, p) => s + p.ovr, 0) / L.length).toFixed(1), q(80), q(85), q(90), 'cash', eur(w.C[w.user].cash), 'bud', eur(w.C[w.user].budget), 'wages', eur(squad(w, w.user).reduce((s, p) => s + p.wage, 0)), w.C.filter(c => c.nat === 'ENG' && c.tier === 1).map(c => c.name + ' ' + c.rep + ' ' + clubStr(w, c).toFixed(0)).join(', ')) }
for (let y = 0; y < yrs; y++) {
  const y0 = w.yr; t = performance.now(); let n = 0; const mails: Record<string, number> = {}; let last = w.mid
  while (w.yr === y0 && n++ < 2000) { const s = advance(w); for (const m of w.msg) if (m.id >= last) mails[m.k] = (mails[m.k] ?? 0) + 1; last = w.mid; for (const p of squad(w, w.user)) if (p.until <= w.yr + 1) p.until = w.yr + 3; if (s === 'match') { const f = today(w)!; fixXI(w); quick(w, f, rosters(w)); const u = f.h === w.user ? f.hs - f.as : f.as - f.hs; if (u > 0) w.me.w++; else if (u < 0) w.me.l++; else w.me.d++; book(w, f); if (w.comps[f.c].k !== 'league' && w.comps[f.c].k !== 'friendly') advanceComp(w, w.comps[f.c]) } if (s === 'sacked') { console.log('SACKED', w.day); w.over = 0; w.C[w.user].board = 60 } }
  const L = w.P.filter(p => p && p.club >= 0), e = w.C.filter(c => c.nat === 'ENG' && c.tier === 1).map(c => clubStr(w, c)), c = w.C[w.user], h = w.me.career.at(-1)
  console.log(y0, (performance.now() - t).toFixed(0) + 'ms', 'pos', h?.pos, `${h?.w}-${h?.d}-${h?.l}`, 'aim', c.aim, 'board', c.board.toFixed(0), 'cash', eur(c.cash), 'bud', eur(c.budget), 'str', c.str.toFixed(1), 'squad', squad(w, w.user).length, '| world n', L.length, 'avg', (L.reduce((s, p) => s + p.ovr, 0) / L.length).toFixed(1), '80+', L.filter(p => p.ovr >= 80).length, '85+', L.filter(p => p.ovr >= 85).length, '90+', L.filter(p => p.ovr >= 90).length, 'ENG', Math.min(...e).toFixed(0) + '-' + Math.max(...e).toFixed(0), 'champ', w.past.slice(0, 40).filter(p => p.yr === y0 && ['Premier Division', 'World Champions Cup', 'Naija Premier League'].includes(p.c)).map(p => w.C[p.w].name).join('/'), 'boot', w.awards.find(a => a.t === 'Golden Boot')?.x, JSON.stringify(mails), 'maxfee', w.rec.fee?.t, 'fin', JSON.stringify(Object.fromEntries(Object.entries(w.C[w.user].fin.last).map(([k,v])=>[k,eur(v)]))), 'neg', w.C.filter(c => c.cash < 0).length)
  if (w.over) { w.over = 0; w.C[w.user].board = 60 }
}
void sortTable; void position; void finishMatch; void setupMatch
