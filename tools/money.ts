// how money goes over the years: npx tsx tools/money.ts <club or own> <seasons> <lazy|busy> <seed>
import { advance, fixXI, newCareer, today } from '../src/world/game'
import { advanceComp, book, rosters, squad, quick, windowOpen, usual } from '../src/world/season'
import { position } from '../src/world/life'
import { agentFee, askPrice, eur, interest, movePlayer, wantWage } from '../src/world/market'
import { bill, outlook, turnover } from '../src/world/books'
import { CAMPS, campBar, campCost, campFit, expect, openShop, sellPasses, shopCost, signDeal, startCamp, winBonus, SHOP } from '../src/world/biz'
import type { Slot } from '../src/world/types'
import { MINE } from './season'
const who = process.argv[2] ?? '0', yrs = +(process.argv[3] ?? 6), busy = process.argv[4] === 'busy', seed = +(process.argv[5] ?? 7), own = who === 'own', lvl = +(process.argv[6] ?? 3)
const w = newCareer({ name: 'Test', nat: 'NGA', grp: 'nga', look: 1, club: own ? 0 : +who, diff: 3, style: 'balanced', seed, own: own ? MINE : undefined }); const me = () => w.C[w.user]
console.log(who, busy ? 'busy' : 'lazy', me().name, 'rep', me().rep, 'aim', me().aim, 'cash', eur(me().cash), 'wages', eur(bill(w, me())), 'turnover', eur(turnover(w, me())))
for (let y = 0; y < yrs; y++) {
  const y0 = w.yr, start = me().cash; let n = 0, low = me().cash, pos = 0, spent = 0, red = 0, sk = 0, wage = 0, wk = 0
  while (w.yr === y0 && n++ < 1500) {
    const s = advance(w), c = me(), b = c.biz!; low = Math.min(low, c.cash)
    if (s === 'match') { const f = today(w)!; fixXI(w); c.mgr.lvl = lvl; quick(w, f, rosters(w)); c.mgr.lvl = 0; const u = f.h === w.user ? f.hs - f.as : f.as - f.hs; if (u > 0 && w.comps[f.c].k === 'league') winBonus(w); c.board = Math.min(100, Math.max(0, c.board + (u > 0 ? 1.4 : u < 0 ? -1.7 : 0))); if (u > 0) w.me.w++; else if (u < 0) w.me.l++; else w.me.d++; book(w, f); if (w.comps[f.c].k !== 'league' && w.comps[f.c].k !== 'friendly') advanceComp(w, w.comps[f.c]) }
    if (s === 'sacked') { sk++; w.over = 0; c.board = 60 } if (w.day > 280) pos = position(w, c)
    if (w.day % 7 === 1 && s !== 'match') {
      wage += bill(w, c); wk++; if (c.cash < 0) red++
      for (const p of squad(w, c.id)) if (!p.loan && p.until <= w.yr + 1 && p.ovr > c.str - 9) { p.wage = Math.max(p.wage, wantWage(p, c)); p.until = w.yr + 3 }
      for (const s of Object.keys(b.offers) as Slot[]) { const L = b.offers[s]!.L; signDeal(w, s, busy ? L.map((d, i) => [expect(c, d), i]).sort((a, b) => b[0] - a[0])[0][1] : 0) }
      if (busy && w.day > 6) {
        if (!b.pass && w.day < 30) sellPasses(w, 1); c.ticket = usual(c); if (b.shop < SHOP && c.cash > shopCost(w, c) * 6) openShop(w)
        for (const k in CAMPS) if (!campBar(w, k) && campFit(w, k) >= 0.95 && c.cash > campCost(w, c, k) * 6) startCamp(w, k)
        const o = outlook(w, c); if (windowOpen(w.day) && o.safe > 0 && c.cash > 0 && n % 2) { // buy the best player the books can carry
          const L = w.P.filter(p => p && p.club !== c.id && !p.loan && p.ovr > c.str + 1 && p.ovr < c.str + 7 && p.age < 30 && interest(w, p, c).v > 0.45).map(p => ({ p, fee: p.club < 0 ? 0 : askPrice(w, p, c), wg: wantWage(p, c) })).filter(x => x.fee + agentFee(x.p, x.wg, x.fee) + x.wg * o.left < o.safe + o.prize * 0.5).sort((a, b) => b.p.ovr - a.p.ovr); const x = L[0]
          if (x) { movePlayer(w, x.p, c.id, x.fee, x.wg, 4); c.cash -= agentFee(x.p, x.wg, x.fee); spent += x.fee; const S = squad(w, c.id).sort((a, b) => a.ovr - b.ovr); if (S.length > 28) { const q = S.find(q => q.age > 23)!; const to = w.C.find(k => k.id !== c.id && Math.abs(k.str - q.ovr) < 4 && k.cash > q.val); if (to) movePlayer(w, q, to.id, Math.round(q.val * 0.7), q.wage, 3) } }
        }
      }
    }
  }
  const c = me(), F = c.fin.last; console.log(`y${y + 1} pos ${pos} t${c.tier} rep ${c.rep.toFixed(0)} str ${c.str.toFixed(0)} n ${squad(w, c.id).length} ${eur(start)} → ${eur(c.cash)} low ${eur(low)} red ${red}wk sack ${sk} wages/wk ${eur(wage / Math.max(1, wk))} spent ${eur(spent)} pull ${c.biz!.pull.toFixed(2)} fans ${c.fans.toFixed(0)} | ${Object.entries(F).map(([k, v]) => `${k} ${eur(v)}`).join(', ')}`)
}
const q = (L: number[]) => { L.sort((a, b) => a - b); return [0, 0.1, 0.5, 0.9, 1].map(k => eur(L[Math.floor((L.length - 1) * k)])).join(' / ') }
console.log('other clubs, cash low/10%/mid/90%/high', q(w.C.filter(c => c.id !== w.user).map(c => c.cash)), 'weeks of income mid', (() => { const L = w.C.filter(c => c.id !== w.user).map(c => c.cash / turnover(w, c)).sort((a, b) => a - b); return [L[25], L[128], L[230]].map(x => x.toFixed(0)).join('/') })(), 'neg', w.C.filter(c => c.cash < 0).length)
