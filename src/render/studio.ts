import * as THREE from 'three'
import { Animator, idleActor } from './anim'
import { dropTex, loadPack, mkCanvas, type Pack } from './assets'
import { type Human, type Kit, makeHuman, numberEdge, numberSheet } from './human'
import { makeLook } from './identity'

export interface Sitter { id: number; grp: string; age: number; h: number; w: number; num?: number }
/** small headshot, card picture, or a chest-up picture for the front page */
export type Shot = boolean | 'H'
export const SIZE = (s: Shot): [number, number] => (s === 'H' ? [880, 800] : s ? [480, 600] : [224, 280])
/** eyes to the lens: measure where the captured pose points the head, then turn it back most of the way */
export function sit(a: Animator, h: { body: { joints: Float32Array }; mats: Float32Array }, id: number, time: number, stand?: 1 | 3) {
  const i = { ...idleActor(id, time), look: 0, lookUp: 0, stand }, side = (((id * 53) % 21) / 10 - 1) * 0.16; a.pose(i, h.body.joints, h.mats)
  for (let n = 0; n < 2; n++) { const o = 5 * 16; i.look -= Math.atan2(h.mats[o + 8], h.mats[o + 10]) - 0.1 - side; i.lookUp -= Math.asin(Math.max(-1, Math.min(1, h.mats[o + 9]))) - 0.01; a.pose(i, h.body.joints, h.mats) }
}
/** chest-up, seen from a little below: the way a club photographs its stars */
export function frameHero(c: THREE.PerspectiveCamera, y: number) { c.position.set(0.2, y - 0.33, 3.12); c.lookAt(0, y - 0.215, 0) }
export const stance = (id: number) => (id % 2 ? 1 : 3) as 1 | 3

/** The photographer. Works in a background worker or on the page: nothing in here may touch the document. */
export class Studio {
  private R: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(15, 0.8, 0.1, 20)
  private pk!: Pack; private an!: Animator; private blank = numberSheet([], '#fff', '#fff'); private cold = true
  /** the first men photographed stay in the wings. Throwing the last man away would throw the shaders away with him, and building those again for every picture is what froze slower tablets */
  private keep: Human[] = []; private seen = 0; private skins: string[] = []
  constructor() {
    const R = (this.R = new THREE.WebGLRenderer({ canvas: mkCanvas(224, 280) as HTMLCanvasElement, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' })), S = this.scene
    R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; S.add(new THREE.HemisphereLight('#e8eeff', '#6a5a50', 0.95))
    const L = (col: string, i: number, x: number, y: number, z: number) => { const d = new THREE.DirectionalLight(col, i); d.position.set(x, y, z); S.add(d) }; L('#fff3e4', 2.05, 1.6, 2.6, 3); L('#bcd0ff', 0.95, -2.6, 1.4, 2); L('#dfe9ff', 2.2, -1.6, 2.4, -3); L('#ffffff', 1.4, 2.6, 2, -2.4)
  }
  async ready() { this.pk = await loadPack(); this.an = new Animator(this.pk) }
  async shoot(p: Sitter, kit: Kit, shot: Shot): Promise<Blob | null> {
    const { R, scene, cam, an, pk } = this, look = makeLook(p.id, p.grp, p.age, p.h, p.w), hero = shot === 'H'; look.scale = 1
    const nums = hero && p.num ? numberSheet([{ num: p.num, name: '' }], kit.num, numberEdge(kit)) : null, h = await makeHuman(pk, look, kit, nums ?? this.blank, nums ? 0 : 24, { hi: true, small: !shot })
    h.setLod(0); sit(an, h, p.id, 1 + ((p.id * 37) % 17) * 0.1, hero ? stance(p.id) : undefined); h.commit(); scene.add(h.group); const y = an.joint(5)[1] + 0.045
    if (hero) frameHero(cam, y); else { cam.position.set(0.16, y + 0.012, shot ? 1.66 : 1.5); cam.lookAt(0.006, y - (shot ? 0.022 : 0.006), 0.03) }
    const [W, H] = SIZE(shot); cam.aspect = W / H; cam.updateProjectionMatrix(); R.setSize(W, H, false); if (this.cold) { this.cold = false; await R.compileAsync(scene, cam) } R.render(scene, cam); scene.remove(h.group)
    const c = R.domElement as HTMLCanvasElement & { convertToBlob?: (o: { type: string; quality: number }) => Promise<Blob> }, b = await (c.convertToBlob ? c.convertToBlob({ type: 'image/webp', quality: 0.9 }) : new Promise<Blob | null>(ok => c.toBlob(ok, 'image/webp', 0.9)))
    const n = R.info.programs?.length ?? 0; if (n > this.seen) { this.seen = n; this.keep.push(h) } else h.dispose(); nums?.tex.dispose()
    // a full-size skin takes 22 MB of picture memory: hold a handful, not all of them
    if (shot) for (const s of [look.skin[0], look.skin[1]]) { this.skins = [...this.skins.filter(x => x !== s), s]; if (this.skins.length > 5) dropTex(this.skins.shift()! + '2') }
    return b
  }
  close() { for (const h of this.keep) h.dispose(); this.R.dispose(); this.R.forceContextLoss() }
}
