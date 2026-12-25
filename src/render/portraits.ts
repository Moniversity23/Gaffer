import { del, get, keys, put } from '../state/db'
import type { Kit } from './human'
import type { Shot, Sitter, Studio } from './studio'
import type { Answer, Ask } from './studio.worker'

/** Headshots are photographs of the match model: same mesh, same skin, same hair, better light. Cached so each man is only shot once per season and shirt. */
const V = 10, mem = new Map<string, string>(), wait = new Map<string, Promise<string>>(), want = new Map<string, number>()
interface Job { k: string; p: Sitter; kit: Kit; shot: Shot; ok: (s: string) => void; at: number }
/** the newest page goes first, its big pictures before its small ones, and each page from the top down */
const queue: Job[] = []; let page0 = 0, last = -1e9
const next = () => { let b = 0; for (let i = 1; i < queue.length; i++) if (queue[i].at > queue[b].at) b = i; return queue.splice(b, 1)[0] }
/** when you last touched, scrolled or typed: your finger always goes before the next picture */
let busy = -1e9; if (typeof addEventListener !== 'undefined') for (const e of ['pointerdown', 'touchmove', 'wheel', 'scroll', 'keydown']) addEventListener(e, () => { busy = performance.now() }, { capture: true, passive: true })
const nap = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
export const faceKey = (p: Sitter, kit: Kit, big: Shot = false) => `${V}:${p.id}:${p.grp}:${Math.floor(p.age / 2)}:${kit.a}${kit.b}${kit.pat}${big === 'H' ? 'H' + (p.num ?? '') : big ? 'L' : ''}`
export const cached = (k: string) => mem.get(k)
export function portrait(p: Sitter, kit: Kit, big: Shot = false): Promise<string> {
  const k = faceKey(p, kit, big), m = mem.get(k); if (m) return Promise.resolve(m); want.set(k, (want.get(k) ?? 0) + 1); const w = wait.get(k); if (w) { const j = queue.find(x => x.k === k); if (j && j.at < 0) j.at = ++page0 * 1e4; return w }
  const q = (async () => { try { const b = await get<Blob>('faces', k); if (b) { const u = URL.createObjectURL(b); mem.set(k, u); return u } } catch { /* no cache, just draw it */ } return new Promise<string>(ok => { const n = performance.now(); if (n - last > 350) page0++; last = n; queue.push({ k, p, kit, ok, shot: big, at: page0 * 1e4 + (big === 'H' ? 5e3 : 0) - (queue.length % 4e3) }); void run() }) })()
  wait.set(k, q); void q.finally(() => { wait.delete(k); want.delete(k) }); return q
}
/** the place that asked for this picture has left the screen */
export function forget(p: Sitter, kit: Kit, big: Shot = false) { const k = faceKey(p, kit, big), n = want.get(k); if (n) want.set(k, n - 1) }

let W: Worker | null = null, own: Studio | null = null, taking: Promise<unknown> = Promise.resolve(), fails = 0, page = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined', proved = false, cut: ((e: Error) => void) | null = null, held = false, running = false, swept = false, idle = 0
const STOP = new Error('stopped')
/** one message to the background photographer and its answer, or an error if it stays silent too long */
const ask = (m: Ask, ms: number) => new Promise<Answer>((ok, no) => {
  const w = W!, t = setTimeout(() => end(new Error('no answer')), ms), end = (e: Error | null, a?: Answer) => { clearTimeout(t); cut = null; w.onmessage = w.onerror = null; e ? no(e) : ok(a!) }
  cut = e => end(e); w.onerror = e => end(new Error(e.message || 'worker')); w.onmessage = e => { const a = e.data as Answer; 'bad' in a ? end(new Error(a.bad)) : end(null, a) }; w.postMessage(m)
})
/** some browsers say they can draw in the background and hand back an empty picture: look at the first one before trusting the rest */
async function seen(b: Blob | null) { if (!b) return false; const i = await createImageBitmap(b), c = document.createElement('canvas'); c.width = 8; c.height = 10; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0, 8, 10); i.close(); const d = g.getImageData(3, 3, 2, 3).data; let a = 0, l = 0; for (let n = 0; n < d.length; n += 4) { a += d[n + 3]; l += d[n] } return a / 6 > 200 && l / 6 > 12 }
async function shoot(j: Job): Promise<Blob | null> {
  if (!page) try {
    if (!W) { W = new Worker(new URL('./studio.worker.ts', import.meta.url), { type: 'module' }); await ask({ root: new URL(import.meta.env.BASE_URL, document.baseURI).href }, 90000) }
    const a = await ask({ k: j.k, p: j.p, kit: j.kit, shot: j.shot }, proved ? 30000 : 60000), b = 'b' in a ? a.b : null
    if (!proved) { if (!(await seen(b))) throw new Error('empty picture'); proved = true } return b
  } catch (e) { W?.terminate(); W = null; if (e === STOP) throw e; console.warn('Pictures are drawn on the page from now on:', (e as Error).message); page = true }
  if (!own) { const s = new (await import('./studio')).Studio(); await s.ready(); own = s } const q = own.shoot(j.p, j.kit, j.shot); taking = q.catch(() => {}); return q
}
async function run() {
  if (running || held) return; if (fails > 2) { while (queue.length) queue.pop()!.ok(''); return } running = true; clearTimeout(idle)
  try {
    while (queue.length && !held) {
      const j = next(); if (!want.get(j.k) || (page && j.at < 0)) { j.ok(''); continue }
      const t0 = performance.now(); let b: Blob | null = null
      try { b = await shoot(j) } catch (e) { if (e === STOP) { if (held) { queue.push(j); break } j.ok(''); continue } j.ok(''); throw e }
      const u = b ? URL.createObjectURL(b) : ''; if (u) { mem.set(j.k, u); put('faces', j.k, b).catch(() => {}) } j.ok(u)
      // leave the graphics chip room for the page: about as long as the last picture took, longer while you are scrolling
      await nap(Math.max(6, Math.min(260, (performance.now() - t0) * (page ? 1.1 : 0.4)))); for (let i = 0; i < 12 && performance.now() - busy < 260; i++) await nap(120)
    }
  } catch (e) { fails++; console.error(e); while (queue.length) queue.pop()!.ok('') }
  running = false; if (queue.length && !held) void run(); else { idle = window.setTimeout(shut, 40000); if (!swept) { swept = true; setTimeout(() => void tidy(), 4000) } }
}
function shut() { cut?.(STOP); W?.terminate(); W = null; const o = own; own = null; if (o) void taking.then(() => o.close()) }
/** give the graphics chip back while a match is on */
export function release() { while (queue.length) queue.pop()!.ok(''); shut() }
/** take these when there is nothing else to do, so a page is already full of faces when you open it. Only beside the page, never on it */
export function prep(l: [Sitter, Kit][]) { if (page || held) return; l.forEach(([p, kit], i) => { const k = faceKey(p, kit); if (mem.has(k) || wait.has(k)) return; want.set(k, 1); const q = (async () => { const b = await get<Blob>('faces', k).catch(() => undefined); if (b) { const u = URL.createObjectURL(b); mem.set(k, u); return u } return new Promise<string>(ok => { queue.push({ k, p, kit, ok, shot: false, at: -i }); void run() }) })(); wait.set(k, q); void q.finally(() => { wait.delete(k); want.delete(k) }) }) }
/** no pictures are taken while the ball is rolling; any that are asked for wait until it stops */
export function hold(on: boolean) { if (held === on) return; held = on; if (on) shut(); else void run() }
/** pictures made by an older version of the game only take up room */
async function tidy() { try { for (const k of await keys('faces')) if (!k.startsWith(V + ':')) await del('faces', k) } catch { /* next time */ } }
