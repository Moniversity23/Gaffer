import type { Club } from './types'

/** what every level of a building does, in one place: the game counts with these, and the club page shows the same numbers */
export const does = { train: (l: number) => 0.62 + l * 0.062, youth: (l: number) => 0.62 + l * 0.062, gift: (l: number) => l * 0.795, med: (l: number) => 4.6 + l * 0.32, hurt: (l: number) => 1.18 - l * 0.035, stad: (l: number) => 1 + l * 0.03, scout: (l: number) => 0.6 + l * 0.05 }
/** an extension adds twelve per cent, as the page promises, counted to the nearest ten seats */
export const MORE = 0.12
export const moreSeats = (c: Club) => Math.round((c.cap * (1 + MORE)) / 10) * 10
/** what the next level of a building brings, in words and true numbers */
export function gain(c: Club, k: keyof Club['fac']) {
  const l = c.fac[k], up = (f: (l: number) => number) => Math.max(1, Math.round((f(l + 1) / f(l) - 1) * 100))
  if (k === 'train') return `players of 20 and over improve ${up(does.train)}% faster`
  if (k === 'youth') return `players under 20 improve ${up(does.youth)}% faster, and new academy players can become about one point better`
  if (k === 'med') return `tired legs recover ${up(does.med)}% faster, and injuries are ${Math.max(1, Math.round((1 - does.hurt(l + 1) / does.hurt(l)) * 100))}% shorter`
  if (k === 'stad') return `every supporter spends ${up(does.stad)}% more`
  return `scouts learn ${up(does.scout)}% more every week, about players and about talent`
}
