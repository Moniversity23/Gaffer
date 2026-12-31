import { clamp } from '../core/math'
import type { Club } from './types'

/** what every level of a building does, in one place: the game counts with these, and the club page shows the same numbers */
export const does = { train: (l: number) => 0.62 + l * 0.062, youth: (l: number) => 0.62 + l * 0.062, gift: (l: number) => l * 0.795, med: (l: number) => 4.6 + l * 0.32, hurt: (l: number) => 1.18 - l * 0.035, stad: (l: number) => 1 + l * 0.03, scout: (l: number) => 0.6 + l * 0.05 }
/** an extension adds twelve per cent, as the page promises, counted to the nearest ten seats */
export const MORE = 0.12
export const moreSeats = (c: Club) => Math.round((c.cap * (1 + MORE)) / 10) * 10
/** rows of seats in a ground with one deck: 10 at 1,500 seats, 24 at 21,000. Every twelve per cent counts the same, so a small ground shows its work as well as a big one */
const oneDeck = (cap: number) => Math.max(9, Math.round(10 + (14 * Math.log(cap / 1500)) / Math.log(14)))
/** the rows in every deck of the 3D ground. A second deck grows from 12 rows to 24, a third from 14 to 32, so that an extension shows at any size */
export const deckRows = (cap: number) => (cap <= 21000 ? [oneDeck(cap)] : cap <= 52000 ? [18, Math.round(12 + (12 * (cap - 21000)) / 31000)] : [18, 14, Math.round(14 + clamp((cap - 52000) / 3430, 0, 18))])
/** how many more rows you will see after the next extension */
export const moreRows = (c: Club) => { const n = (cap: number) => deckRows(cap).reduce((a, b) => a + b, 0); return n(moreSeats(c)) - n(c.cap) }
/** what the next level of a building brings, in words and true numbers */
export function gain(c: Club, k: keyof Club['fac']) {
  const l = c.fac[k], up = (f: (l: number) => number) => Math.max(1, Math.round((f(l + 1) / f(l) - 1) * 100))
  if (k === 'train') return `players of 20 and over improve ${up(does.train)}% faster`
  if (k === 'youth') return `players under 20 improve ${up(does.youth)}% faster, and new academy players can become about one point better`
  if (k === 'med') return `tired legs recover ${up(does.med)}% faster, and injuries are ${Math.max(1, Math.round((1 - does.hurt(l + 1) / does.hurt(l)) * 100))}% shorter`
  if (k === 'stad') return `every supporter spends ${up(does.stad)}% more`
  return `scouts learn ${up(does.scout)}% more every week, about players and about talent`
}
