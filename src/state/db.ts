import type { MatchSetup, MatchState, MEvent } from '../engine/types'
import { healAges } from '../world/age'
import { startBiz } from '../world/biz'
import { flows } from '../world/books'
import { makeStaff } from '../world/gen'
import { youthTerms } from '../world/deals'
import { healAll, mend, sick } from '../world/heal'
import { healBuild } from '../world/life'
import { mail } from '../world/mail'
import { eur, newShapes } from '../world/market'
import { rosters, usual } from '../world/season'
import type { Club, World } from '../world/types'

/**
 * Saves. One IndexedDB transaction writes the world and its index card together, so a save is either complete or did not happen.
 * The previous autosave is kept until the new one has landed.
 */
export const VERSION = 2
export interface Meta { slot: string; id?: number; at: number; club: string; mgr: string; yr: number; day: number; v: number; colors: [string, string] }
export interface Live { fx: number; set: MatchSetup; st: MatchState; ev: MEvent[]; mode: string; at: number }
let dbp: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((ok, no) => { const r = indexedDB.open('gaffer', 2); r.onupgradeneeded = () => { const d = r.result; for (const s of ['saves', 'meta', 'faces', 'kv']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s) }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null }; ok(r.result) }; r.onerror = () => { dbp = null; no(r.error) } }))
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const fin = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error ?? new Error('Save was interrupted')) })
export const get = async <T,>(store: string, key: string): Promise<T | undefined> => req((await open()).transaction(store).objectStore(store).get(key) as IDBRequest<T | undefined>)
export async function put(store: string, key: string, v: unknown) { const t = (await open()).transaction(store, 'readwrite'); t.objectStore(store).put(v, key); await fin(t) }
export async function del(store: string, key: string) { const t = (await open()).transaction(store, 'readwrite'); t.objectStore(store).delete(key); await fin(t) }
/** the career as it stood when the game was opened: copied once per visit, because copying the whole world at every save made slower tablets stutter */
let spare = false
export const keys = async (store: string): Promise<string[]> => (await req((await open()).transaction(store).objectStore(store).getAllKeys())) as string[]
export async function save(slot: string, w: World, live: Live | null) {
  if (sick(w)) mend(w) // a broken number never reaches the device
  const c = w.C[w.user], m: Meta = { slot, id: w.seed, at: Date.now(), club: c?.name ?? 'Between jobs', mgr: w.me.name, yr: w.yr, day: w.day, v: VERSION, colors: [c?.kit.a ?? '#333', c?.kit.b ?? '#fff'] }
  const t = (await open()).transaction(['saves', 'meta'], 'readwrite', { durability: 'relaxed' } as IDBTransactionOptions), S = t.objectStore('saves')
  if (slot === 'auto' && !spare) { const g = S.get('auto'); g.onsuccess = () => { if (g.result) S.put(g.result, 'auto-prev'); S.put({ w, live }, slot); t.objectStore('meta').put(m, slot) } } else { S.put({ w, live }, slot); t.objectStore('meta').put(m, slot) }
  await fin(t); if (slot === 'auto') spare = true
}
export async function saveLive(live: Live | null) { await put('kv', 'live', live) }
export async function load(slot: string): Promise<{ w: World; live: Live | null } | null> { let r = await get<{ w: World; live: Live | null }>('saves', slot); if (!r && slot === 'auto') r = await get('saves', 'auto-prev'); return r ? { w: migrate(r.w), live: r.live } : null }
export async function slots(): Promise<Meta[]> { const o = (await open()).transaction('meta').objectStore('meta'); return ((await req(o.getAll())) as Meta[]).sort((a, b) => b.at - a.at) }
export async function remove(slot: string) { const t = (await open()).transaction(['saves', 'meta'], 'readwrite'); t.objectStore('saves').delete(slot); if (slot === 'auto') t.objectStore('saves').delete('auto-prev'); t.objectStore('meta').delete(slot); await fin(t) }
/**
 * Another career takes the place of the one you play. Yours goes into the Load list first, with the match you may be in the middle of, all in one go.
 * With `from` that saved career moves in; one that was put in the list this way leaves it again, so the list holds each career once.
 * Loading older copies of the same career over and over keeps two of them: the one furthest on, and the last one.
 */
export async function swap(from = ''): Promise<boolean> {
  const t = (await open()).transaction(['saves', 'meta', 'kv'], 'readwrite'), S = t.objectStore('saves'), M = t.objectStore('meta'), K = t.objectStore('kv'), end = fin(t), auto = from.startsWith('k'); end.catch(() => {})
  const [old, all, live, r] = await Promise.all([req(S.get('auto')), req(M.getAll()) as Promise<Meta[]>, req(K.get('live')), from ? req(S.get(from)) : null]), rest = all.filter(m => m.slot !== 'auto' && !(auto && m.slot === from)), now = all.find(m => m.slot === 'auto'), id = old?.w.seed
  const kept = !!old && !!now && (!!live || !rest.some(m => m.id === id && m.at >= now.at)), drop = (s: string) => { S.delete(s); M.delete(s) }
  if (kept) {
    const slot = 'k' + Date.now(), m: Meta = { ...now, slot, id }, mine = [...rest.filter(x => x.slot[0] === 'k' && x.id === id), m], far = mine.reduce((a, b) => (b.yr - a.yr || b.day - a.day) > 0 ? b : a)
    S.put({ w: old.w, live: live ?? null }, slot); M.put(m, slot); for (const x of mine) if (x !== m && x !== far) drop(x.slot)
  }
  if (r) { S.put({ w: r.w, live: null }, 'auto'); M.put({ ...all.find(m => m.slot === from)!, slot: 'auto', id: r.w.seed, at: Date.now() }, 'auto'); if (auto) drop(from) }
  K.put(r?.live ?? null, 'live'); await end; return kept
}
/**
 * Careers from before the single balance. Your bank money stays yours, and it is never less than the transfer budget you were shown.
 * Ticket prices are put on the new scale, other clubs lose the mountains of idle money that used to pile up, and you get sponsors to talk to and an assistant.
 */
function oneBalance(w: World & { C: (Club & { budget?: number; wageCap?: number; moved?: number; told?: number })[] }) {
  const R = rosters(w); for (const c of w.C) {
    const was = Math.max(1, Math.round(Math.min(60, Math.max(4, 8 + c.rep * 0.5)) * (c.nat === 'NGA' ? 0.22 : 1))), mine = c.id === w.user, now = usual(c); if (mine) { c.cash = Math.max(c.cash, c.budget ?? 0); c.ticket = Math.max(1, Math.round((now * Math.min(1.5, Math.max(0.6, (c.ticket || was) / was))))) } else c.ticket = now
    delete c.budget; delete c.wageCap; delete c.moved; delete c.told; if (mine) continue
    const L = flows(w, c, R[c.id]); c.cash = Math.min(c.cash, (L['Television'] + L['Sponsors'] + L['Shirts and shop']) * 58)
  }
  const c = w.C[w.user]; if (!c || w.over) return
  if (!w.staff.some(s => s.kind === 'assistant')) w.staff.unshift(makeStaff(w.rng, w.mid++, 'assistant', 30 + c.rep * 0.5, c.nat, w.yr)); for (let i = 0; i < 4; i++) w.staffPool.push(makeStaff(w.rng, w.mid++, 'assistant', 34 + c.rep * 0.45 + i * 5, c.nat, w.yr))
  startBiz(w, c); mail(w, 'board', 'One balance for everything', `From today the club has one balance: ${eur(c.cash)}. It pays for players, wages, staff and buildings, and there is no separate transfer budget or wage limit any more. You also have an assistant now, and companies want to talk about the front of the shirt.`, { from: 'Chairman' })
}
/** each step takes a save from version n to n+1, so any old career can be opened */
const STEPS: Record<number, (w: any) => void> = { 0: w => { w.sold ??= []; w.tseen ??= {}; w.rel ??= {}; w.past ??= [] }, 1: oneBalance }
export function migrate(w: any): World { let v = w.v ?? 0; if (v > VERSION) throw new Error('This career was saved by a newer version of the game. Update first.'); const P: any[] = []; for (const p of w.P) if (p) P[p.id] = p; w.P = P; while (v < VERSION) { STEPS[v]?.(w); v++ } w.v = VERSION; healAll(w); healBuild(w); healAges(w); newShapes(w); once(w); coachYears(w); if (!w.terms) { w.terms = 1; youthTerms(w) } return w as World }
/** a cup final you played yourself used to be written down twice: keep one of each */
function once(w: World) { const one = <T extends { yr: number; c: string; club?: number }>(L: T[]) => L.filter((x, i) => L.findIndex(y => y.yr === x.yr && y.c === x.c && y.club === x.club) === i); w.me.tro = one(w.me.tro); for (const c of w.C) c.hon = one(c.hon); for (const x of w.me.career) x.tr = [...new Set(x.tr)]; w.hof = greats(w.hof) }
/** a great player who had stopped was put into the Hall of Fame again every summer: keep the first time, and every crown */
const greats = (L: World['hof']) => L.filter((h, i) => (/^\d/.test(h.t) ? !L.some((o, j) => j > i && o.pid === h.pid && o.n === h.n && /^\d/.test(o.t)) : L.findIndex(o => o.pid === h.pid && o.t === h.t) === i))
/** the coach's own award used to be counted without its years: take them from the letters and the last review that are still there */
function coachYears(w: World) { const m = w.me; if (!m.cos || (m.coy?.length ?? 0) >= m.cos) return; const Y = new Map((m.coy ?? []).map(x => [x.yr, x.club])); if (w.rev?.mine) Y.set(w.rev.yr, w.rev.club); for (const x of w.msg) if (x.title === 'You are the coach of the season' && !Y.has(x.yr)) Y.set(x.yr, m.career.find(c => c.yr === x.yr)?.club ?? w.user); m.coy = [...Y].map(([yr, club]) => ({ yr, club })).sort((a, b) => b.yr - a.yr).slice(0, m.cos) }
export async function exportJson(w: World): Promise<Blob> { const s = JSON.stringify({ gaffer: 1, w: { ...w, P: w.P.filter(Boolean) } }); if (typeof CompressionStream === 'undefined') return new Blob([s], { type: 'application/json' }); return new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).blob() }
export async function importJson(f: Blob): Promise<World> { const b = new Uint8Array(await f.arrayBuffer()), t = b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b); let j: any; try { j = JSON.parse(t) } catch { throw new Error('That file is not a Gaffer career.') } if (!j?.gaffer || !j.w?.C) throw new Error('That file is not a Gaffer career.'); return migrate(j.w) }
