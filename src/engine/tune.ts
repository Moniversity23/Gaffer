/**
 * Behavioural constants of the match engine. They were fitted by tools/fit.ts so that simulated matches reproduce
 * the statistics of top-level football (shots, xG, passing, territory, fouls, corners, offsides, distance covered).
 */
export const T = {
  loftPen: 0.01402, loftMar: 0.76966, fwdW: 0.008, openW: 0.3903, lossC: 0.006376, lossK: 0.432, carryW: 0.007, carryB: 0.6528, shotK: 1.162, shotB: 0.0007495, lonB: 0.0214, crossK: 1.164, thruK: 0.746, thruM: 0.05264, vAmp: 0.2185, vSlope: 0.0123, gap: 2.199, react: 0.4, tight: 2.588, lineTop: -7, pressH: -9.898, think: 0.15, tackle: 0.4739, foul: 0.583, zone: 0.1832, runs: 0.8506, lag: 1.511, headD: 0.27486, move: 1.057, aim: 0.4602, hands: 2.231, luck: 1.731, rise: 1.692, back: 0.5515, tail: 0.6699, chase: 0.8058, card: 2.309, drive: 1.182, zip: 2.49, beat: 1.374, tire: 0.689, gulf: 2.2, far: 26,
}
export type Tune = typeof T
/**
 * The match clock runs this much faster than the play. Every second of football is really played and really shown:
 * a half is 45 minutes on the scoreboard and a little under three minutes on the pitch, with men who move at natural speeds.
 */
export const PACE = 14
/** extra time goes by quicker still: a tired half of fifteen minutes takes about forty seconds */
export const paceIn = (half: number) => (half > 2 ? PACE * 2.1 : PACE)

