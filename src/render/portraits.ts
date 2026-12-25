import * as THREE from 'three'
import { get, put } from '../state/db'
import { Animator, idleActor } from './anim'
import { loadPack } from './assets'
import { type Kit, makeHuman, numberSheet } from './human'
import { makeLook } from './identity'

/** Headshots are photographs of the match model: same mesh, same skin, same hair, better light. Cached so each man is only shot once per season and shirt. */
export interface Sitter { id: number; grp: string; age: number; h: number; w: number; num?: number }
/** small headshot, card picture, or a chest-up picture for the front page */
export type Shot = boolean | 'H'
const V = 8, mem = new Map<string, string>(), wait = new Map<string, Promise<string>>(), queue: { k: string; p: Sitter; kit: Kit; ok: (s: string) => void; hi: Shot }[] = []
/** when you last touched, scrolled or typed: your finger always goes before the next picture */
let busy = -1e9; if (typeof addEventListener !== 'undefined') for (const e of ['pointerdown', 'touchmove', 'wheel', 'scroll', 'keydown']) addEventListener(e, () => { busy = performance.now() }, { capture: true, passive: true })
const nap = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
/** leave the page room to move between two pictures: about as long as the last one took, longer while you are scrolling */
async function rest(took: number) { await nap(Math.max(6, Math.min(260, took * 1.1))); for (let i = 0; i < 12 && performance.now() - busy < 260; i++) await nap(120); const q = (globalThis as any).requestIdleCallback; if (q) await new Promise<void>(r => q(() => r(), { timeout: 300 })) }
let R: THREE.WebGLRenderer | null = null, quit = false, scene: THREE.Scene, cam: THREE.PerspectiveCamera, running = false, an: Animator, sheet: ReturnType<typeof numberSheet>, idle = 0
export const faceKey = (p: Sitter, kit: Kit, big: Shot = false) => `${V}:${p.id}:${p.grp}:${Math.floor(p.age / 2)}:${kit.a}${kit.b}${kit.pat}${big === 'H' ? 'H' + (p.num ?? '') : big ? 'L' : ''}`
export const cached = (k: string) => mem.get(k)
export function portrait(p: Sitter, kit: Kit, big: Shot = false): Promise<string> {
  const k = faceKey(p, kit, big), m = mem.get(k); if (m) return Promise.resolve(m); const w = wait.get(k); if (w) return w
  const q = (async () => { try { const b = await get<Blob>('faces', k); if (b) { const u = URL.createObjectURL(b); mem.set(k, u); return u } } catch { /* no cache, just draw it */ } return new Promise<string>(ok => { queue.unshift({ k, p, kit, ok, hi: big }); if (queue.length > 90) { const d = queue.pop()!; wait.delete(d.k); d.ok('') } void run() }) })()
  wait.set(k, q); q.finally(() => wait.delete(k)); return q
}
let cold = true
function setup() {
  cold = true;   const c = document.createElement('canvas'); R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12
  scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#e8eeff', '#6a5a50', 0.95)); const L = (col: string, i: number, x: number, y: number, z: number) => { const d = new THREE.DirectionalLight(col, i); d.position.set(x, y, z); scene.add(d) }; L('#fff3e4', 2.05, 1.6, 2.6, 3); L('#bcd0ff', 0.95, -2.6, 1.4, 2); L('#dfe9ff', 2.2, -1.6, 2.4, -3); L('#ffffff', 1.4, 2.6, 2, -2.4)
  cam = new THREE.PerspectiveCamera(15, 0.8, 0.1, 20); cam.position.set(0.22, 1.66, 2.02); sheet = numberSheet([], '#fff', '#fff')
}
/** eyes to the lens: measure where the captured pose points the head, then turn it back most of the way */
export function sit(a: Animator, h: { body: { joints: Float32Array }; mats: Float32Array }, id: number, time: number, stand?: 1 | 3) {
  const i = { ...idleActor(id, time), look: 0, lookUp: 0, stand }, side = (((id * 53) % 21) / 10 - 1) * 0.16; a.pose(i, h.body.joints, h.mats)
  for (let n = 0; n < 2; n++) { const o = 5 * 16; i.look -= Math.atan2(h.mats[o + 8], h.mats[o + 10]) - 0.1 - side; i.lookUp -= Math.asin(Math.max(-1, Math.min(1, h.mats[o + 9]))) - 0.01; a.pose(i, h.body.joints, h.mats) }
}
/** chest-up, seen from a little below: the way a club photographs its stars */
export function frameHero(c: THREE.PerspectiveCamera, y: number) { c.position.set(0.2, y - 0.33, 3.12); c.lookAt(0, y - 0.215, 0) }
export const stance = (id: number) => (id % 2 ? 1 : 3) as 1 | 3
async function run() {
  if (running) return; running = true; quit = false
  try {
    const pk = await loadPack(); an ??= new Animator(pk); if (!R) setup()
    while (queue.length) {
      const j = queue.shift()!, t0 = performance.now(), look = makeLook(j.p.id, j.p.grp, j.p.age, j.p.h, j.p.w); look.scale = 1; const hero = j.hi === 'H', nums = hero && j.p.num ? numberSheet([{ num: j.p.num, name: '' }], j.kit.num, 'rgba(0,0,0,0)') : null, h = await makeHuman(pk, look, j.kit, nums ?? sheet, nums ? 0 : 24, { hi: true })
      h.setLod(0); const s = (j.p.id * 37) % 17; sit(an, h, j.p.id, 1 + s * 0.1, hero ? stance(j.p.id) : undefined); h.commit(); scene.add(h.group); const y = an.joint(5)[1] + 0.045
      if (hero) frameHero(cam, y); else { cam.position.set(0.22, y + 0.02, 2.02); cam.lookAt(0, y - 0.035, 0.03) }
      const W = hero ? 880 : j.hi ? 480 : 224, H = hero ? 800 : j.hi ? 600 : 280; cam.aspect = hero ? 1.1 : 0.8; cam.updateProjectionMatrix(); R!.setSize(W, H, false); if (cold) { cold = false; await R!.compileAsync(scene, cam) } R!.render(scene, cam); scene.remove(h.group)
      const b = await new Promise<Blob | null>(ok => R!.domElement.toBlob(ok, 'image/webp', 0.9)); h.dispose(); nums?.tex.dispose(); const u = b ? URL.createObjectURL(b) : ''; if (u) { mem.set(j.k, u); put('faces', j.k, b).catch(() => {}) } j.ok(u); await rest(performance.now() - t0)
    }
  } catch (e) { console.error(e); while (queue.length) queue.pop()!.ok('') }
  running = false; clearTimeout(idle); if (quit) release(); else idle = window.setTimeout(release, 40000)
}
/** give the GPU back while a match is on */
export function release() { while (queue.length) queue.pop()!.ok(''); if (running) { quit = true; return } if (R) { R.dispose(); R.forceContextLoss(); R = null } }
