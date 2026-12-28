import { mail } from './mail'
import { value } from './ratings'
import { END_DAY, seasonName, squad } from './season'
import type { Player, World } from './types'

const names = (L: Player[], n = 4) => { const a = L.slice(0, n).map(p => `${p.l} (${p.age})`), more = L.length - a.length; return a.length < 2 && !more ? a.join('') : more ? `${a.join(', ')} and ${more} more` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` }
export const meanAge = (S: Player[]) => S.reduce((s, p) => s + p.age, 0) / Math.max(1, S.length)
/** The first day of a season is everybody's birthday. One day for all of them, because birthdays that fell in the summer used to be missed. */
export function older(w: World) { w.P.forEach(p => { if (p) p.age++ }) }
/** what a year does to a price, and the letter that says who it matters for */
export function yearLetter(w: World) {
  w.P.forEach(p => { if (p && p.club !== -2) p.val = value(p.ovr, p.age, p.pot, p.until - w.yr) })
  const S = squad(w, w.user).filter(p => p.sq !== 2), by = [...S].sort((a, b) => b.age - a.age || b.ovr - a.ovr); if (S.length < 2) return
  const old = by.filter(p => p.age >= (p.pos === 'GK' ? 35 : 31)), up = by.filter(p => p.age < 24 && p.pot - p.ovr >= 4).sort((a, b) => b.pot - b.ovr - a.pot + a.ovr), t30 = by.filter(p => p.age === 30 && p.pos !== 'GK')
  mail(w, 'year', 'Everybody is a year older', `A new season, and every player in the game has had a birthday. Your squad is now ${meanAge(S).toFixed(1)} years old on average.${old.length ? ` Watch the legs of ${names(old)}: they get slower from here, and clubs pay less for them.` : ''}${t30.length ? ` ${names(t30)} ${t30.length > 1 ? 'have' : 'has'} just turned 30.` : ''}${up.length ? ` ${names(up)} should still get better.` : ''}`, { from: 'Assistant' })
}
/**
 * Careers from before that rule. A season ends on day 316, so a man born after that day never had a birthday.
 * How long he has been around is read from the record book: men are numbered in the order they came into the game,
 * so he was there no later than the first season of anybody with his number or a higher one.
 */
export function healAges(w: World) {
  if (w.ages) return; w.ages = 1; let first = w.yr; const fix: Player[] = []
  for (let i = w.P.length - 1; i > 0; i--) {
    const p = w.P[i]; if (!p) continue; if (p.hist.length) first = Math.min(first, p.hist[0].yr); if (p.bd > 0 && p.bd <= END_DAY) continue
    const n = w.yr - Math.max(first, w.me.start); if (n < 1 || p.club === -2) continue
    p.age += n; p.val = value(p.ovr, p.age, p.pot, p.until - w.yr); if (p.buy) p.buy.age += Math.max(0, p.buy.yr - Math.max(first, w.me.start)); if (p.club === w.user) fix.push(p)
  }
  if (fix.length) mail(w, 'year', 'We had some ages wrong', `Players born in the summer never got older in our books. That is put right: ${names(fix, 6)} ${fix.length > 1 ? 'are' : 'is'} now the right age. From now on everybody gets a year older on the first day of a new season, starting with ${seasonName(w.yr + 1)}.`, { from: 'Assistant' })
}
