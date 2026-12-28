import type { Pos } from './types'

/** what a man does away from his place: with the ball (x, z), without it (x, z), and how often he runs in behind (-1 stays, 0 as usual, 1 often) */
export type Move = readonly [ax: number, az: number, dx: number, dz: number, run: number]
export interface Slot { pos: Pos; x: number; z: number; mv?: Move } // x: 0 (deepest outfielder) … 1 (most advanced); z: -1 left … 1 right

// ───────── what you can ask of a man ─────────
const FULL = /^[LR][BM]$/, WIDE = /^[LR][BMW]$/
const HOME: Partial<Record<Pos, number>> = { ST: 0.62, AM: 0.66, CB: 0.62, CM: 0.7, DM: 0.6 }
/** with the ball: how far he goes from his place, and how often he runs */
const WITH: Record<string, (p: Pos, x: number, z: number) => [number, number, number]> = {
  hold: p => [FULL.test(p) ? -0.14 : -0.1, 0, -1],
  up: p => [p === 'CB' ? 0.3 : FULL.test(p) ? 0.14 : 0.18, 0, p === 'CB' ? 0 : 1],
  in: (p, _, z) => (/B$/.test(p) ? [-0.06, -z * 0.55, -1] : [0.03, -z * 0.6, 1]),
  out: (p, _, z) => [0, Math.sign(z) * (HOME[p] ?? 0.98) - z, 0],
  drop: p => [p === 'CM' ? -0.16 : -0.26, 0, -1],
  run: () => [0.04, 0, 1],
  left: () => [0, -0.5, 0], right: () => [0, 0.5, 0],
}
/** without the ball */
const LESS: Record<string, (p: Pos, x: number, z: number) => [number, number]> = {
  back: (p, _, z) => [p === 'ST' || p === 'LW' || p === 'RW' ? -0.24 : p === 'CM' ? -0.12 : p === 'DM' ? -0.16 : -0.2, WIDE.test(p) ? -z * 0.16 : 0],
  high: () => [0.2, 0],
  tuck: (_, __, z) => [0, -z * 0.35],
}
export interface Way { k: string; n: string; t: string; v: readonly number[] }
const w3 = (p: Pos, x: number, z: number, k: string, n: string, t: string): Way => ({ k, n, t, v: WITH[k](p, x, z) }), w2 = (p: Pos, x: number, z: number, k: string, n: string, t: string): Way => ({ k, n, t, v: LESS[k](p, x, z) })
/** everything he can be told to do with the ball. The first is always his normal game. */
export function waysOn({ pos: p, x, z }: Slot): Way[] {
  const W = (k: string, n: string, t: string) => w3(p, x, z, k, n, t), me: Way = { k: '', n: 'Normal', t: 'He plays the way his place asks for.', v: [0, 0, 0] }
  if (p === 'CB') return [me, W('up', 'Steps into midfield', 'One more man to pass to, one less at the back.'), ...(z ? [W('out', 'Goes wide', 'He opens up to the side when you build from the back.')] : [])]
  if (p === 'LB' || p === 'RB') return [me, W('hold', 'Stays back', 'You are safe if the ball is lost.'), W('up', 'Runs past the winger', 'He gives width and crosses. The space behind him is open.'), W('in', 'Comes inside', 'He joins the midfield, so you keep the ball better.')]
  if (p === 'DM') return [me, W('hold', 'Holds his place', 'He guards the space in front of the defence.'), W('drop', 'Drops between the defenders', 'He makes a back three when you have the ball.'), W('up', 'Joins the attack', 'One more man arriving late.')]
  if (p === 'CM') return [me, W('hold', 'Stays deep', 'He keeps the balance behind the ball.'), W('up', 'Runs into the box', 'He arrives late and shoots.'), ...(z ? [W('out', 'Moves wide', 'He helps on the side and stretches them.')] : [])]
  if (p === 'AM') return [me, W('drop', 'Drops to fetch the ball', 'He helps the midfield and pulls a defender out.'), W('run', 'Runs past the striker', 'He goes where nobody marks him.'), ...(Math.abs(z) > 0.1 ? [W('out', 'Moves wide', 'He pulls the defence apart.')] : [W('left', 'Drifts to the left', 'Two men against their right-back.'), W('right', 'Drifts to the right', 'Two men against their left-back.')])]
  if (p === 'ST') return [me, W('run', 'Runs in behind', 'He is always on the shoulder of the last defender.'), W('drop', 'Drops deep', 'He leaves the defenders with nobody to mark and links the play.'), ...(Math.abs(z) > 0.1 ? [W('out', 'Pulls wide', 'He drags his marker away and opens the middle.')] : [W('left', 'Drifts to the left', 'He drags his marker out to the side.'), W('right', 'Drifts to the right', 'He drags his marker out to the side.')])]
  return [me, W('out', 'Stays on the line', 'He stretches them and crosses.'), W('in', 'Cuts inside', 'He comes in to shoot and leaves the side to the full-back.'), W('run', 'Runs in behind', 'He attacks the space behind their full-back.'), W('drop', 'Comes short', 'He drops to fetch the ball and keep it.')].filter(o => o.k !== 'out' || Math.abs(z) < 0.93)
}
/** and without it */
export function waysOff({ pos: p, x, z }: Slot): Way[] {
  const W = (k: string, n: string, t: string) => w2(p, x, z, k, n, t), me: Way = { k: '', n: 'Normal', t: 'He defends his own place.', v: [0, 0] }
  if (p === 'CB') return [me]; if (p === 'LB' || p === 'RB') return [me, W('tuck', 'Tucks inside', 'He closes the middle and leaves them the side.'), W('high', 'Steps up early', 'He meets their winger higher. The space behind is open.')]
  if (p === 'ST') return [me, W('back', 'Helps the midfield', 'One more man to win the ball, but he starts his runs from deeper.'), W('high', 'Waits up front', 'He stays on their last defender, ready for the first ball. One man less to win it back.')]
  return [me, W('back', p === 'DM' ? 'Joins the defenders' : 'Drops back to help', WIDE.test(p) ? 'He helps his full-back. The way to goal is longer afterwards.' : 'You are harder to play through.'), W('high', 'Stays high', 'He is ready for the break, but does not help much.'), ...(WIDE.test(p) ? [W('tuck', 'Tucks inside', 'He closes the middle.')] : [])]
}
const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) < 0.02)
/** the name of what he does now, or nothing if you dragged him to a place of his own */
export const wayOn = (s: Slot): Way | undefined => { const m = s.mv ?? [0, 0, 0, 0, 0], v = [m[0], m[1], m[4]]; return waysOn(s).find(o => near(v, o.v)) }
export const wayOff = (s: Slot): Way | undefined => { const m = s.mv ?? [0, 0, 0, 0, 0], v = [m[2], m[3]]; return waysOff(s).find(o => near(v, o.v)) }

// ───────── the shapes ─────────
/** position:x:z:what he does with the ball/without it */
const S = (s: string): Slot[] => s.trim().split(/\s+/).map(t => {
  const [p, x, z, m = ''] = t.split(':'), [a, d] = m.split('/'), o: Slot = { pos: p as Pos, x: +x, z: +z }; if (!a && !d) return o
  const u = a ? WITH[a](o.pos, o.x, o.z) : [0, 0, 0], v = d ? LESS[d](o.pos, o.x, o.z) : [0, 0]; o.mv = [u[0], u[1], v[0], v[1], u[2]]; return o
})
export type Letter = 'A' | 'B' | 'C' | 'D'
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D']
export const LETTER: Record<Letter, { n: string; t: string }> = {
  A: { n: 'Classic', t: 'The shape as everybody knows it' }, B: { n: 'Attack', t: 'More men forward, more room behind' },
  C: { n: 'Control', t: 'A spare man in midfield, keep the ball' }, D: { n: 'Solid', t: 'Closed at the back, quick on the break' },
}
const B4 = 'CB:0:-.3 CB:0:.3', B3 = 'CB:0:-.48 CB:-.03:0 CB:0:.48', B3up = 'CB:0:-.5 CB:-.03:0:up CB:0:.5', D3 = 'CB:0:-.44 CB:-.03:0 CB:0:.44'
/** Four versions of every shape: the men, and in one line what it is like. Index 0 is the goalkeeper, 10 always plays up front, and a man keeps his number from one version to the next. */
const BOOK: [string, string, Record<Letter, [string, string]>][] = [
  ['4-3-3', 'Four at the back', {
    A: ['LB:.1:-.86 ' + B4 + ' RB:.1:.86 DM:.32:0 CM:.5:-.42 CM:.5:.42 LW:.88:-.86 ST:1:0 RW:.88:.86', 'Two wingers, one striker and a guard in front of the defence. It suits almost every team.'],
    B: ['LB:.14:-.88:up ' + B4 + ' RB:.14:.88:up DM:.3:0:hold CM:.52:-.36:up AM:.62:.34:run/high LW:.92:-.74:in/high ST:1:0:run/high RW:.92:.74:in/high', 'The full-backs give the width and the wingers come inside to score. Leaves two men at the back.'],
    C: ['LB:.12:-.84:in ' + B4 + ' RB:.1:.84 DM:.28:0 CM:.44:-.36 CM:.48:.38 LW:.86:-.9:out ST:.97:0:drop RW:.86:.9:out', 'The striker drops and the left-back steps inside, so there is always a free man to pass to.'],
    D: ['LB:.1:-.82:hold ' + B4 + ' RB:.1:.82:hold DM:.3:0 CM:.48:-.38 CM:.48:.38 LW:.85:-.84:run/back ST:1:0:run/back RW:.85:.84:run/back', 'The wingers come back to help the full-backs, then run into the space when you win the ball.'],
  }],
  ['4-2-3-1', 'Four at the back', {
    A: ['LB:.1:-.86 ' + B4 + ' RB:.1:.86 DM:.34:-.28 DM:.34:.28 LW:.76:-.84 AM:.7:0 RW:.76:.84 ST:1:0', 'Two men guard the defence so three can create behind the striker. Safe and dangerous at once.'],
    B: ['LB:.14:-.88:up ' + B4 + ' RB:.14:.88:up DM:.33:-.24:hold CM:.42:.26 LW:.82:-.78:in/high AM:.78:0:run/high RW:.82:.78:in/high ST:1:0:/high', 'The number ten plays almost as a second striker and both full-backs go forward.'],
    C: ['LB:.12:-.86 ' + B4 + ' RB:.12:.84:in DM:.3:-.22 CM:.42:.28 LW:.74:-.9:out AM:.64:0:drop RW:.76:.9:out ST:.98:0', 'The number ten comes to fetch the ball and the right-back joins the midfield. Patient and tidy.'],
    D: ['LB:.1:-.82:hold ' + B4 + ' RB:.1:.82:hold DM:.32:-.25 DM:.32:.25 LW:.73:-.84:run/back AM:.67:0:run/back RW:.73:.84:run/back ST:1:0:run/back', 'Two rows of four in front of your goal, and three quick men once the ball is won.'],
  }],
  ['4-4-2', 'Four at the back', {
    A: ['LB:.08:-.84 ' + B4 + ' RB:.08:.84 LM:.55:-.84 CM:.42:-.26 CM:.42:.26 RM:.55:.84 ST:1:-.24 ST:.94:.24', 'Two rows of four and two strikers. Easy to learn and hard to surprise.'],
    B: ['LB:.12:-.86:up ' + B4 + ' RB:.12:.86:up LM:.62:-.9:in CM:.4:-.2:hold CM:.5:.26:up RM:.62:.9:in ST:1:-.18:run/high ST:1:.18:/high', 'The wide men come inside, the full-backs run past them, and the box is always full.'],
    C: ['LB:.12:-.86 ' + B4 + ' RB:.12:.86 LM:.54:-.72:in CM:.34:-.22 CM:.44:.24 RM:.54:.72:in ST:1:-.18 ST:.88:.18:drop', 'Four men in the middle and one striker who drops. They will not get near the ball.'],
    D: ['LB:.08:-.8:hold ' + B4 + ' RB:.08:.8:hold LM:.52:-.8:/back CM:.4:-.22 CM:.4:.22 RM:.52:.8:/back ST:1:-.2:run/back ST:.88:.2:run/back', 'Two tight rows close together. You wait, you win it, and the strikers are gone.'],
  }],
  ['4-1-4-1', 'Four at the back', {
    A: ['LB:.08:-.84 ' + B4 + ' RB:.08:.84 DM:.28:0 LM:.62:-.85 CM:.54:-.32 CM:.54:.32 RM:.62:.85 ST:1:0', 'One man guards the defence and four stand across the middle. Good in every part of the pitch.'],
    B: ['LB:.12:-.86:up ' + B4 + ' RB:.12:.86:up DM:.26:0:hold LM:.74:-.84:in CM:.58:-.3:up CM:.58:.3:up RM:.74:.84:in ST:1:0:/high', 'Both midfielders run into the box. Five men attack at the same time.'],
    C: ['LB:.1:-.84:in ' + B4 + ' RB:.1:.84:in DM:.24:0 LM:.62:-.92:out CM:.5:-.34 CM:.5:.34 RM:.62:.92:out ST:.95:0:drop', 'The full-backs step inside and the wide men stay on the line. You always have more in midfield.'],
    D: ['LB:.08:-.82:hold ' + B4 + ' RB:.08:.82:hold DM:.26:0:/back LM:.59:-.84:run/back CM:.52:-.3 CM:.52:.3 RM:.59:.84:run/back ST:1:0:run/back', 'The guard drops in as a fifth defender when they come. Very hard to break down.'],
  }],
  ['4-3-1-2', 'Four at the back', {
    A: ['LB:.14:-.88 ' + B4 + ' RB:.14:.88 DM:.3:0 CM:.46:-.5 CM:.46:.5 AM:.72:0 ST:1:-.28 ST:1:.28', 'A diamond in midfield behind two strikers. Strong in the middle, thin on the sides.'],
    B: ['LB:.18:-.92:up ' + B4 + ' RB:.18:.92:up DM:.28:0:hold CM:.5:-.46:up CM:.48:.46 AM:.8:0:run/high ST:1:-.3:out/high ST:1:.3:run/high', 'The strikers pull their men wide and the number ten runs through the hole they leave.'],
    C: ['LB:.14:-.88 ' + B4 + ' RB:.14:.88 DM:.26:0:drop CM:.44:-.42 CM:.44:.42 AM:.64:0 ST:1:-.22 ST:.9:.22:drop', 'The guard drops between the defenders to start every attack. Calm all the way up the pitch.'],
    D: ['LB:.14:-.84:hold ' + B4 + ' RB:.14:.84:hold DM:.28:0 CM:.44:-.48 CM:.44:.48 AM:.69:0:run/back ST:1:-.24:run/back ST:1:.24:run/back', 'Everybody helps to close the middle, and two quick strikers wait for the long ball.'],
  }],
  ['4-4-1-1', 'Four at the back', {
    A: ['LB:.06:-.82 CB:0:-.28 CB:0:.28 RB:.06:.82 LM:.52:-.82 CM:.38:-.26 CM:.38:.26 RM:.52:.82 AM:.76:.06 ST:1:0', 'Like a 4-4-2, but one striker plays behind the other and links the team.'],
    B: ['LB:.12:-.86:up CB:0:-.28 CB:0:.28 RB:.12:.86:up LM:.64:-.82:in CM:.36:-.22:hold CM:.46:.26:up RM:.64:.82:in AM:.8:.2:run/high ST:1:-.06:/high', 'The man behind the striker keeps running past him. The full-backs give the width.'],
    C: ['LB:.1:-.84 CB:0:-.28 CB:0:.28 RB:.1:.84 LM:.54:-.74:in CM:.34:-.24 CM:.44:.24 RM:.54:.88:out AM:.68:0:drop ST:.98:0', 'One wide man inside, one on the line, and the link man always free between their rows.'],
    D: ['LB:.06:-.78:hold CB:0:-.28 CB:0:.28 RB:.06:.78:hold LM:.49:-.8:/back CM:.36:-.22 CM:.36:.22 RM:.49:.8:/back AM:.73:.04:run/back ST:1:0:run/back', 'Nine men behind the ball. Two break away as soon as it is yours.'],
  }],
  ['4-2-2-2', 'Four at the back', {
    A: ['LB:.13:-.88 ' + B4 + ' RB:.13:.88 DM:.32:-.27 DM:.32:.27 AM:.68:-.56 AM:.68:.56 ST:1:-.24 ST:1:.24', 'Pairs all the way up the middle. The full-backs give you the width.'],
    B: ['LB:.18:-.9:up ' + B4 + ' RB:.18:.9:up DM:.31:-.22:hold CM:.42:.24 AM:.78:-.52:run/high AM:.76:.52:/high ST:1:-.26:run/high ST:1:.26:/high', 'Four men attack the last line together. Brave, and open to a quick break.'],
    C: ['LB:.13:-.88 ' + B4 + ' RB:.13:.86:in DM:.28:-.22 CM:.4:.26 AM:.62:-.48:drop AM:.64:.48 ST:1:-.2 ST:.92:.2:drop', 'Two creators between their rows and a striker who joins them. Made for short passes.'],
    D: ['LB:.13:-.84:hold ' + B4 + ' RB:.13:.84:hold DM:.3:-.25 DM:.3:.25 AM:.65:-.68:run/back AM:.65:.68:run/back ST:1:-.22:run/back ST:.95:.22:run/back', 'The creators come back beside the guards, and both strikers stay ready to run.'],
  }],
  ['4-2-4', 'Four at the back', {
    A: ['LB:.08:-.84 ' + B4 + ' RB:.08:.84 DM:.34:-.26 CM:.4:.26 LW:.86:-.88 ST:1:-.24 ST:1:.24 RW:.86:.88', 'Four forwards. Goals at both ends: use it when you must score.'],
    B: ['LB:.14:-.88:up ' + B4 + ' RB:.14:.88:up DM:.33:-.2:hold CM:.42:.24 LW:.9:-.92:in/high ST:1:-.15:run/high ST:1:.15:/high RW:.9:.92:in/high', 'Everybody forward. The bravest set-up there is.'],
    C: ['LB:.12:-.84:in ' + B4 + ' RB:.12:.84:in DM:.3:-.2 CM:.42:.22 LW:.84:-.94 ST:.94:-.2:drop ST:1:.22 RW:.84:.94', 'Full-backs inside, wingers on the line: they must cover the whole pitch.'],
    D: ['LB:.08:-.82:hold ' + B4 + ' RB:.08:.82:hold DM:.32:-.24 DM:.38:.24 LW:.83:-.86:run/back ST:.92:-.2:run/back ST:1:.2:run/back RW:.83:.86:run/back', 'A 4-4-2 when they have the ball, four runners when you win it.'],
  }],
  ['4-5-1', 'Four at the back', {
    A: ['LB:.06:-.84 ' + B4 + ' RB:.06:.84 LM:.58:-.88 CM:.46:-.36 DM:.34:0 CM:.46:.36 RM:.58:.88 ST:1:0', 'Five across the middle. Little room for them, and one man alone up front.'],
    B: ['LB:.1:-.86:up ' + B4 + ' RB:.1:.86:up LM:.7:-.86:in CM:.52:-.32:up DM:.31:0:hold AM:.62:.32:run/high RM:.7:.86:in ST:1:0:/high', 'The midfielders take turns to join the striker, so he is never alone.'],
    C: ['LB:.08:-.84 ' + B4 + ' RB:.08:.84 LM:.58:-.92:out CM:.44:-.34 DM:.26:0:drop CM:.46:.34 RM:.58:.92:out ST:.96:0:drop', 'Width from both sides and three to keep the ball in the middle. Tires them out.'],
    D: ['LB:.06:-.8:hold ' + B4 + ' RB:.06:.8:hold LM:.55:-.84:run/back CM:.44:-.32 DM:.32:0 CM:.44:.32 RM:.55:.84:run/back ST:1:0:run/back', 'Nine men behind the ball and one on the halfway line. For holding on to a lead.'],
  }],
  ['4-3-2-1', 'Four at the back', {
    A: ['LB:.13:-.88 ' + B4 + ' RB:.13:.88 CM:.42:-.46 DM:.32:0 CM:.42:.46 AM:.74:-.32 AM:.74:.32 ST:1:0', 'The Christmas tree: two creators close behind one striker.'],
    B: ['LB:.18:-.9:up ' + B4 + ' RB:.18:.9:up CM:.44:-.44 DM:.3:0:hold CM:.5:.44:up AM:.82:-.38:run/high AM:.82:.38:run/high ST:1:0:/high', 'The two creators keep running past the striker and the full-backs go high.'],
    C: ['LB:.12:-.88 ' + B4 + ' RB:.12:.86:in CM:.4:-.42 DM:.27:0 CM:.4:.4 AM:.74:-.2:drop AM:.72:.34 ST:.99:0:drop', 'Six men close together in the middle. The ball goes round and round.'],
    D: ['LB:.13:-.84:hold ' + B4 + ' RB:.13:.84:hold CM:.4:-.5 DM:.3:0 CM:.4:.5 AM:.71:-.2:run/back AM:.71:.2:run/back ST:1:0:run/back', 'Three guards, and the creators defend first. They break in threes.'],
  }],
  ['4-1-3-2', 'Four at the back', {
    A: ['LB:.08:-.84 ' + B4 + ' RB:.08:.84 DM:.28:0 LM:.6:-.8 AM:.64:0 RM:.6:.8 ST:1:-.24 ST:1:.24', 'Three behind two strikers, with one guard. Attacking, but still in order.'],
    B: ['LB:.12:-.86:up ' + B4 + ' RB:.12:.86:up DM:.26:0:hold LM:.6:-.94:in AM:.76:0:run/high RM:.6:.94:in ST:1:-.18:run/high ST:1:.18:/high', 'Five men go for goal and one stays. Win it back at once or run a long way.'],
    C: ['LB:.12:-.84:in ' + B4 + ' RB:.1:.86 DM:.26:0 LM:.56:-.86 CM:.54:0:hold RM:.5:.8:in ST:1:-.2 ST:.92:.2:drop', 'A ring of men around the ball in midfield, with one striker who joins it.'],
    D: ['LB:.08:-.82:hold ' + B4 + ' RB:.08:.82:hold DM:.26:0:/back LM:.57:-.8:/back CM:.46:0 RM:.57:.8:/back ST:1:-.22:run/back ST:.92:.22:run/back', 'The guard becomes a fifth defender. Two strikers stay up for the break.'],
  }],
  ['3-5-2', 'Three at the back', {
    A: [B3 + ' LM:.44:-.95 DM:.3:0 CM:.5:-.36 CM:.5:.36 RM:.44:.95 ST:1:-.24 ST:.96:.24', 'Three defenders, two men who own the sides, and two strikers.'],
    B: [B3 + ' LM:.56:-.95:up DM:.3:0:hold CM:.52:-.34 AM:.64:.3:run/high RM:.56:.95:up ST:1:-.26:run/high ST:1:.26:/high', 'The wide men play as wingers. Six attack and three wait behind.'],
    C: [B3up + ' LM:.46:-.96 DM:.32:.2 CM:.44:-.3 CM:.52:.44 RM:.46:.96 ST:1:-.2 ST:.92:.2:drop', 'The middle defender walks into midfield with the ball. Four against three, every time.'],
    D: [D3 + ' LM:.41:-.92:hold/back DM:.28:0 CM:.48:-.36 CM:.48:.36 RM:.41:.92:hold/back ST:1:-.22:run/back ST:1:.22:run/back', 'Five at the back when they come, and two strikers ready for the long ball.'],
  }],
  ['3-4-3', 'Three at the back', {
    A: [B3 + ' LM:.46:-.92 CM:.4:-.24 CM:.4:.24 RM:.46:.92 LW:.88:-.64 ST:1:0 RW:.88:.64', 'Three forwards, and the width comes from midfield. Pins them back.'],
    B: [B3 + ' LM:.54:-.94:up CM:.38:-.2:hold CM:.46:.24:up RM:.54:.94:up LW:.92:-.52:run/high ST:1:0:/high RW:.92:.52:run/high', 'Five men along their last line. Few teams can mark all of them.'],
    C: [B3up + ' LM:.48:-.96 CM:.38:-.26 CM:.42:.26 RM:.48:.96 LW:.84:-.42:drop ST:1:0 RW:.84:.42:drop', 'The wingers come inside and short, and make a square in midfield.'],
    D: [D3 + ' LM:.43:-.9:hold/back CM:.38:-.22 CM:.38:.22 RM:.43:.9:hold/back LW:.85:-.66:run/back ST:1:0:run/back RW:.85:.66:run/back', 'Seven behind the ball without it, three fast men with it.'],
  }],
  ['3-4-1-2', 'Three at the back', {
    A: [B3 + ' LM:.46:-.94 CM:.38:-.24 CM:.38:.24 RM:.46:.94 AM:.72:0 ST:1:-.26 ST:1:.26', 'A free man behind two strikers. The middle of the pitch is yours.'],
    B: [B3 + ' LM:.56:-.95:up CM:.36:-.2:hold CM:.44:.24:up RM:.56:.95:up AM:.8:0:run/high ST:1:-.28:/high ST:1:.28:run/high', 'The number ten becomes a third striker and the wide men cross for them.'],
    C: [B3up + ' LM:.48:-.96 CM:.36:-.26 CM:.4:.26 RM:.48:.96 AM:.64:0:drop ST:1:-.2 ST:.94:.2:drop', 'Two men drop to help the midfield. You keep it until a gap opens.'],
    D: [D3 + ' LM:.43:-.92:hold/back CM:.36:-.22 CM:.36:.22 RM:.43:.92:hold/back AM:.69:0:run/back ST:1:-.24:run/back ST:1:.24:run/back', 'Nine men behind the ball, and three who break when you win it.'],
  }],
  ['3-4-2-1', 'Three at the back', {
    A: [B3 + ' LM:.48:-.94 CM:.38:-.24 CM:.38:.24 RM:.48:.94 AM:.78:-.36 AM:.78:.36 ST:1:0', 'Two creators behind one striker. Hard to mark, because they stand between the rows.'],
    B: [B3 + ' LM:.58:-.95:up CM:.36:-.2:hold CM:.44:.22:up RM:.58:.95:up AM:.86:-.38:run/high AM:.86:.38:run/high ST:1:0:/high', 'The creators run past the striker and the wide men stay high.'],
    C: [B3up + ' LM:.48:-.96 CM:.36:-.26 CM:.4:.26 RM:.48:.96 AM:.72:-.34:drop AM:.74:.34 ST:.98:0:drop', 'A square in midfield that they cannot get out of. Calm football.'],
    D: [D3 + ' LM:.45:-.92:hold/back CM:.36:-.22 CM:.36:.22 RM:.45:.92:hold/back AM:.75:-.44:run/back AM:.75:.44:run/back ST:1:0:run/back', 'A back five with four in front of it. Three men carry the ball away.'],
  }],
  ['3-2-4-1', 'Three at the back', {
    A: [B3 + ' DM:.32:-.24 DM:.32:.24 LM:.66:-.9 AM:.66:-.3 AM:.66:.3 RM:.66:.9 ST:1:0', 'Five in attack, five behind them. For teams that expect to have the ball.'],
    B: [B3 + ' DM:.31:-.2:hold CM:.4:.22 LM:.76:-.9:up AM:.76:-.32:run/high AM:.76:.32:run/high RM:.76:.9:up ST:1:0:/high', 'Six men in the last thirty metres. Lose the ball and there is a lot of grass behind you.'],
    C: [B3 + ' DM:.28:-.22 DM:.28:.22 LM:.64:-.96 AM:.6:-.3:drop AM:.62:.3 RM:.64:.96 ST:.96:0:drop', 'A square in the middle and two men on the lines. Made to pass them to sleep.'],
    D: [D3 + ' DM:.3:-.24 DM:.3:.24 LM:.63:-.9:/back AM:.63:-.46:run/back AM:.63:.46:run/back RM:.63:.9:/back ST:1:0:run/back', 'The wide men and the creators all come back, and only one man stays high.'],
  }],
  ['5-3-2', 'Five at the back', {
    A: ['LB:.1:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.1:.92 CM:.42:-.42 DM:.34:0 CM:.42:.42 ST:1:-.24 ST:.94:.24', 'Five defenders and two strikers. Safe, and never without a way out.'],
    B: ['LB:.2:-.94:up CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.2:.94:up CM:.46:-.38 DM:.32:0:hold CM:.5:.38:up ST:1:-.26:run/high ST:1:.26:/high', 'The full-backs play as wingers. A back five that attacks.'],
    C: ['LB:.14:-.94 CB:0:-.48 CB:-.03:0:up CB:0:.48 RB:.14:.94 CM:.42:-.34 DM:.32:.18 CM:.48:.46 ST:1:-.2 ST:.92:.2:drop', 'The middle defender steps forward with the ball, so five at the back is four in midfield.'],
    D: ['LB:.1:-.9:hold ' + D3 + ' RB:.1:.9:hold CM:.4:-.4 DM:.32:0 CM:.4:.4 ST:1:-.2:run/back ST:.9:.2:run/back', 'Eight men in front of your goal. Bring patience and a fast striker.'],
  }],
  ['5-4-1', 'Five at the back', {
    A: ['LB:.06:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.06:.92 LM:.5:-.74 CM:.36:-.24 CM:.36:.24 RM:.5:.74 ST:1:0', 'Nine men defend. Hard to beat, and hard to win with.'],
    B: ['LB:.18:-.94:up CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.18:.94:up LM:.66:-.6:run CM:.38:-.2:hold CM:.46:.24:up RM:.66:.6:run ST:1:0:/high', 'Full-backs outside, wide men inside: five at the back turns into five in attack.'],
    C: ['LB:.14:-.94 CB:0:-.48 CB:-.03:0:up CB:0:.48 RB:.14:.94 LM:.54:-.56 CM:.35:-.24 CM:.4:.24 RM:.54:.56 ST:.96:0:drop', 'Everybody close to the ball. Boring to watch, terrible to chase.'],
    D: ['LB:.06:-.9:hold ' + D3 + ' RB:.06:.9:hold LM:.47:-.74:run/back CM:.34:-.22 CM:.34:.22 RM:.47:.74:run/back ST:1:0:run/back', 'The wall. For the last ten minutes, or for a team much better than yours.'],
  }],
  ['5-2-3', 'Five at the back', {
    A: ['LB:.12:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.12:.92 CM:.38:-.24 CM:.38:.24 LW:.86:-.62 ST:1:0 RW:.86:.62', 'Five to defend and three to attack. The two in the middle run all day.'],
    B: ['LB:.2:-.94:up CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.2:.94:up CM:.36:-.2:hold CM:.44:.22:up LW:.92:-.52:run/high ST:1:0:/high RW:.92:.52:run/high', 'Three in the middle of the attack, full-backs flying on the outside.'],
    C: ['LB:.14:-.94 CB:0:-.48 CB:-.03:0:up CB:0:.48 RB:.14:.94 CM:.37:-.26 CM:.4:.26 LW:.82:-.44:drop ST:1:0 RW:.82:.44:drop', 'The wingers come short and the middle defender steps up. Suddenly you have five in midfield.'],
    D: ['LB:.12:-.9:hold ' + D3 + ' RB:.12:.9:hold CM:.36:-.23 CM:.36:.23 LW:.83:-.64:run/back ST:1:0:run/back RW:.83:.64:run/back', 'Nine defend and three break. Best with real speed up front.'],
  }],
  ['5-2-1-2', 'Five at the back', {
    A: ['LB:.12:-.92 CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.12:.92 DM:.34:-.24 CM:.38:.24 AM:.7:0 ST:1:-.26 ST:1:.26', 'A number ten and two strikers in front of a safe back five.'],
    B: ['LB:.2:-.94:up CB:0:-.46 CB:-.03:0 CB:0:.46 RB:.2:.94:up DM:.32:-.2:hold CM:.44:.24:up AM:.8:0:run/high ST:1:-.28:/high ST:1:.28:run/high', 'Three men through the middle and crosses from both sides.'],
    C: ['LB:.14:-.94 CB:0:-.48 CB:-.03:0:up CB:0:.48 RB:.14:.94 DM:.31:-.24 CM:.38:.24 AM:.7:0:drop ST:1:-.2 ST:.94:.2', 'The number ten runs the game, and the middle defender helps him.'],
    D: ['LB:.12:-.9:hold ' + D3 + ' RB:.12:.9:hold DM:.32:-.23 DM:.36:.23 AM:.67:0:run/back ST:1:-.24:run/back ST:1:.24:run/back', 'Seven stay behind the ball. The two strikers live on long passes.'],
  }],
]
/** version A keeps the bare name, so careers from before the versions carry on as they were */
export const keyOf = (base: string, l: Letter) => (l === 'A' ? base : `${base} ${l}`)
export const baseOf = (f: string) => f.replace(/ [A-D]$/, '')
export const letterOf = (f: string) => (/ ([B-D])$/.exec(f)?.[1] ?? 'A') as Letter
export const BASES: string[] = BOOK.map(b => b[0])
export const GROUPS: [string, string[]][] = [...new Set(BOOK.map(b => b[1]))].map(g => [g, BOOK.filter(b => b[1] === g).map(b => b[0])])
export const FORMATIONS: Record<string, Slot[]> = {}
export const ABOUT: Record<string, string> = {}
for (const [n, , V] of BOOK) for (const l of LETTERS) { FORMATIONS[keyOf(n, l)] = S('GK:0:0 ' + V[l][0]); ABOUT[keyOf(n, l)] = V[l][1] }
