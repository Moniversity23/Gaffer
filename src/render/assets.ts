import * as THREE from 'three'
import { drapeWeights, markCollar } from './tailor'

export interface PackHead { n: number; bones: string[]; par: number[]; joints: number[][]; jm: Record<string, number[][]>; sec: Record<string, [number, number]>; lod: [number, number][]; morph: Record<string, [[number, number], [number, number], number, number]>; px: Record<string, Record<'pos' | 'uv' | 'tri' | 'ref' | 'rw', [number, number]>> }
export interface Clip { n: number; T: number; v: number; loop: number; c: number; q: Float32Array; h: Float32Array }
let root = ''
export const base = () => root || import.meta.env.BASE_URL
/** a background worker lives in another folder, so the page tells it where the game's files are */
export const setRoot = (u: string) => { root = u }
/** a canvas, on the page or in a background worker where there is no page */
export function mkCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
async function bin(url: string): Promise<ArrayBuffer> {
  const r = await fetch(base() + url); if (!r.ok) throw new Error(url + ' ' + r.status)
  const b = await r.arrayBuffer(), u = new Uint8Array(b)
  if (u[0] !== 0x1f || u[1] !== 0x8b) return b // the server already unpacked it
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
function unpack<T>(b: ArrayBuffer): { h: T; o: number } { const l = new DataView(b).getUint32(0, true); return { h: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))), o: 4 + l } }

export class Pack {
  h!: PackHead; private b!: ArrayBuffer; private o = 0
  pos!: Float32Array; pid!: Uint8Array; weld!: Uint16Array; lod!: Uint16Array[]
  shared!: { uv: THREE.BufferAttribute; pid: THREE.BufferAttribute; ao: THREE.BufferAttribute; rest: THREE.BufferAttribute; si: THREE.BufferAttribute; sw: THREE.BufferAttribute }
  index!: THREE.BufferAttribute[]
  clips: Record<string, Clip> = {}
  /** scanned heads refitted onto this mesh: which vertices, how firmly each follows, and the offsets from the base head */
  heads: { id: Uint16Array; w: Uint8Array; d: Int16Array[]; h: Uint8Array[]; s: number } | null = null
  i16 = (s: [number, number]) => new Int16Array(this.b, this.o + s[0], s[1])
  u16 = (s: [number, number]) => new Uint16Array(this.b, this.o + s[0], s[1])
  u8 = (s: [number, number]) => new Uint8Array(this.b, this.o + s[0], s[1])
  i8 = (s: [number, number]) => new Int8Array(this.b, this.o + s[0], s[1])
  async load() {
    const [a, m] = await Promise.all([bin('assets/human.bin'), bin('assets/moves.bin'), bin('assets/heads.bin').then(b => { const [, k, c] = new Uint32Array(b, 0, 4), o = 16 + c * 2 + (c & 1) * 2; this.heads = { id: new Uint16Array(b, 16, c), d: Array.from({ length: k }, (_, i) => new Int16Array(b, o + i * c * 6, c * 3)), w: new Uint8Array(b, o + k * c * 6, c), h: Array.from({ length: k }, (_, i) => new Uint8Array(b, o + k * c * 6 + c * (1 + i), c)), s: 0.12 / 32767 } }).catch(() => {})])
    const u = unpack<PackHead>(a); this.b = a; this.h = u.h; this.o = u.o
    const H = this.h, p = this.i16(H.sec.pos); this.pos = Float32Array.from(p, v => v / 16384)
    this.pid = this.u8(H.sec.pid); this.weld = this.u16(H.sec.weld); this.lod = H.lod.map(l => this.u16(l))
    this.shared = {
      uv: new THREE.BufferAttribute(markCollar(this, this.u16(H.sec.uv).slice()), 2, true), pid: new THREE.BufferAttribute(Float32Array.from(this.pid), 1), ao: new THREE.BufferAttribute(this.u8(H.sec.ao), 1, true),
      rest: new THREE.BufferAttribute(this.pos, 3), si: new THREE.BufferAttribute(this.u8(H.sec.wi), 4), sw: new THREE.BufferAttribute(this.u8(H.sec.ww), 4, true),
    }
    // the waistband belongs to the hips: thighs lift the legs of the shorts, never the part under the shirt
    const S0 = (p: number) => { const t = Math.min(1, Math.max(0, (p - 0.79) / 0.1)); return t * t * (3 - 2 * t) }, wi = (this.shared.si.array as Uint8Array).slice(), ww = (this.shared.sw.array as Uint8Array).slice()
    for (let i = 0; i < H.n; i++) { if (this.pid[i] !== 2) continue; const k = S0(this.pos[i * 3 + 1]); if (k <= 0) continue; let far = 0; for (let q = 0; q < 4; q++) { ww[i * 4 + q] = Math.round(ww[i * 4 + q] * (1 - k)); if (ww[i * 4 + q] < ww[i * 4 + far]) far = q } let hip = [0, 1, 2, 3].find(q => wi[i * 4 + q] === 0); if (hip === undefined) { hip = far; wi[i * 4 + hip] = 0; ww[i * 4 + hip] = 0 } let sum = 0; for (let q = 0; q < 4; q++) if (q !== hip) sum += ww[i * 4 + q]; ww[i * 4 + hip] = 255 - sum }
    drapeWeights(this, wi, ww)
    this.shared.si = new THREE.BufferAttribute(wi, 4); this.shared.sw = new THREE.BufferAttribute(ww, 4, true)
    this.index = this.lod.map(l => new THREE.BufferAttribute(l, 1))
    const v = unpack<Record<string, any>>(m), d = new Int16Array(m, v.o), nb = H.bones.length
    for (const k in v.h) { const c = v.h[k]; this.clips[k] = { n: c.n, T: c.T, v: c.v, loop: c.loop, c: c.c, q: Float32Array.from(d.subarray(c.q, c.q + c.n * nb * 4), x => x / 32767), h: Float32Array.from(d.subarray(c.h, c.h + c.n * 3), x => x / 8192) } }
    const sw = H.bones.map(b => H.bones.indexOf(b.startsWith('Left') ? b.replace('Left', 'Right') : b.startsWith('Right') ? b.replace('Right', 'Left') : b))
    for (const k of Object.keys(this.clips)) { const c = this.clips[k], q = new Float32Array(c.q.length), h = new Float32Array(c.h.length); for (let f = 0; f < c.n; f++) { for (let j = 0; j < nb; j++) { const a = (f * nb + j) * 4, s = (f * nb + sw[j]) * 4; q[a] = c.q[s]; q[a + 1] = -c.q[s + 1]; q[a + 2] = -c.q[s + 2]; q[a + 3] = c.q[s + 3] } h[f * 3] = -c.h[f * 3]; h[f * 3 + 1] = c.h[f * 3 + 1]; h[f * 3 + 2] = c.h[f * 3 + 2] } this.clips[k + '_m'] = { ...c, q, h } }
    return this
  }
}
const cache = new Map<string, Promise<THREE.Texture>>()
/** without a page there are no image elements: unpack the picture straight to a bitmap, the right way up, and let it go once the graphics chip has it */
async function bitmap(url: string): Promise<THREE.Texture> {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const i = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const t = new THREE.Texture(i as unknown as HTMLImageElement); t.flipY = false; t.needsUpdate = true; t.onUpdate = () => { i.close(); t.onUpdate = null as never }; return t
}
export function tex(name: string, srgb = true, ext = 'webp'): Promise<THREE.Texture> {
  const k = name + ext
  let p = cache.get(k)
  if (!p) { const u = base() + 'assets/tex/' + name + '.' + ext; p = (typeof document === 'undefined' ? bitmap(u) : new THREE.TextureLoader().loadAsync(u)).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t }); p.catch(() => cache.delete(k)); cache.set(k, p) }
  return p
}
export function dropTex(name: string) { const k = name + 'webp', p = cache.get(k); if (p) { cache.delete(k); void p.then(t => t.dispose(), () => {}) } }
let pk: Promise<Pack> | null = null
export const loadPack = () => (pk ??= new Pack().load())
