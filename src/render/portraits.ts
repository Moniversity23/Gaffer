import * as THREE from 'three'
import { get, put } from '../state/db'
import { Animator, idleActor } from './anim'
import { loadPack } from './assets'
import { type Kit, makeHuman, numberSheet } from './human'
import { makeLook } from './identity'

/** Headshots are photographs of the match model: same mesh, same skin, same hair, better light. Cached so each man is only shot once per season and shirt. */
export interface Sitter { id: number; grp: string; age: number; h: number; w: number }
const V = 3, mem = new Map<string, string>(), wait = new Map<string, Promise<string>>(), queue: { k: string; p: Sitter; kit: Kit; ok: (s: string) => void; hi: boolean }[] = []
let R: THREE.WebGLRenderer | null = null, scene: THREE.Scene, cam: THREE.PerspectiveCamera, running = false, an: Animator, sheet: ReturnType<typeof numberSheet>, idle = 0
export const faceKey = (p: Sitter, kit: Kit, big = false) => `${V}:${p.id}:${p.grp}:${Math.floor(p.age / 2)}:${kit.a}${kit.b}${kit.pat}${big ? 'L' : ''}`
export const cached = (k: string) => mem.get(k)
export function portrait(p: Sitter, kit: Kit, big = false): Promise<string> {
  const k = faceKey(p, kit, big), m = mem.get(k); if (m) return Promise.resolve(m); const w = wait.get(k); if (w) return w
  const q = (async () => { try { const b = await get<Blob>('faces', k); if (b) { const u = URL.createObjectURL(b); mem.set(k, u); return u } } catch { /* no cache, just draw it */ } return new Promise<string>(ok => { queue.unshift({ k, p, kit, ok, hi: big }); if (queue.length > 90) { const d = queue.pop()!; wait.delete(d.k); d.ok('') } void run() }) })()
  wait.set(k, q); q.finally(() => wait.delete(k)); return q
}
function setup() {
  const c = document.createElement('canvas'); R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12
  scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#e8eeff', '#6a5a50', 1.15)); const L = (col: string, i: number, x: number, y: number, z: number) => { const d = new THREE.DirectionalLight(col, i); d.position.set(x, y, z); scene.add(d) }; L('#fff3e4', 2.5, 1.6, 2.6, 3); L('#bcd0ff', 0.95, -2.6, 1.4, 2); L('#dfe9ff', 2.2, -1.6, 2.4, -3); L('#ffffff', 1.4, 2.6, 2, -2.4)
  cam = new THREE.PerspectiveCamera(15, 0.8, 0.1, 20); cam.position.set(0.22, 1.66, 2.02); sheet = numberSheet([], '#fff', '#fff')
}
async function run() {
  if (running) return; running = true
  try {
    const pk = await loadPack(); an ??= new Animator(pk); if (!R) setup()
    while (queue.length) {
      const j = queue.shift()!, look = makeLook(j.p.id, j.p.grp, j.p.age, j.p.h, j.p.w); look.scale = 1; const h = await makeHuman(pk, look, j.kit, sheet, 24, { hi: true })
      h.setLod(j.hi ? 0 : 0); const s = (j.p.id * 37) % 17; an.pose({ ...idleActor(j.p.id, 1 + s * 0.1), look: 0.06, lookUp: 0.05 }, h.body.joints, h.mats); h.commit(); scene.add(h.group); const y = h.body.joints[16] + 0.045; cam.lookAt(0, y - 0.035, 0.03)
      const W = j.hi ? 480 : 224, H = j.hi ? 600 : 280; R!.setSize(W, H, false); R!.render(scene, cam); scene.remove(h.group)
      const b = await new Promise<Blob | null>(ok => R!.domElement.toBlob(ok, 'image/webp', 0.9)); h.dispose(); const u = b ? URL.createObjectURL(b) : ''; if (u) { mem.set(j.k, u); put('faces', j.k, b).catch(() => {}) } j.ok(u); await new Promise(r => setTimeout(r, 4))
    }
  } catch (e) { console.error(e); while (queue.length) queue.pop()!.ok('') }
  running = false; clearTimeout(idle); idle = window.setTimeout(() => { if (!running && R) { R.dispose(); R.forceContextLoss(); R = null } }, 40000)
}
/** give the GPU back while a match is on */
export function release() { if (!running && R) { R.dispose(); R.forceContextLoss(); R = null } }
