/** the scout on a thread of its own, so that looking ahead never costs the picture a frame */
import type { MatchSetup, MatchState } from '../engine/types'
import { type Brief, Scout } from './scout'
let set: MatchSetup, job = 0
const post = (m: any) => (self as any).postMessage(m)
self.onmessage = (e: MessageEvent<{ set?: MatchSetup; id: number; s?: MatchState; n0?: number; b?: Brief }>) => {
  const q = e.data; if (q.set) set = q.set; job = q.id; if (!q.s || !q.b) return
  const S = Scout.from(set, q.s, q.n0!, q.b), id = q.id, on = () => { if (id !== job) return; const f = S.run(25); if (f) post({ id, f }); else setTimeout(on, 0) }; on()
}
