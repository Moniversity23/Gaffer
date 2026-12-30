/**
 * Behavioural constants of the match engine. They were fitted by tools/fit.ts so that simulated matches reproduce
 * the statistics of top-level football (shots, xG, passing, territory, fouls, corners, offsides, distance covered).
 */
export const T = {
  loftPen: 0.01402, loftMar: 0.76966, fwdW: 0.00085, openW: 0.65896, lossC: 0.01166, lossK: 0.54881, carryW: 0.00095, carryB: 0.78659, shotK: 0.93172, shotB: 0.027, lonB: 0.0214, crossK: 1.11687, thruK: 1.0307, thruM: 0.20205, vAmp: 0.23549, vSlope: 0.02812, gap: 2.39025, react: 0.37891, tight: 2.05108, lineTop: -12.92681, pressH: -3.00897, think: 0.91872, tackle: 0.63781, foul: 0.42354, zone: 0.42351, runs: 0.92512, lag: 2.40206, headD: 0.27486, move: 1.11401, hurry: 1.08,
}
export type Tune = typeof T
