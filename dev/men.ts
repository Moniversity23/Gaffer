import * as THREE from 'three'
import { loadPack } from '../src/render/assets'
import { makeLook } from '../src/render/identity'
import { makeHuman, numberSheet } from '../src/render/human'
import { Animator, idleActor } from '../src/render/anim'
const q = new URLSearchParams(location.search), mode = q.get('m') ?? 'row'
const R = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true })
const W = +(q.get('w') ?? 1500), Hh = +(q.get('h') ?? 800); R.setSize(W, Hh); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.shadowMap.enabled = true
const S = new THREE.Scene(); S.background = new THREE.Color('#5d7f56')
S.add(new THREE.HemisphereLight('#dfe8ff', '#4c6b3d', 1.5)); const d = new THREE.DirectionalLight('#fff6e8', 2.6); d.position.set(3, 6, 5); S.add(d); const e = new THREE.DirectionalLight('#cfe0ff', 1.6); e.position.set(-5, 4, -4); S.add(e)
const pk = await loadPack(), an = new Animator(pk)
const kits = [{ a: '#c8102e', b: '#ffffff', c: '#ffffff', pat: 7, shorts: '#ffffff', socks: '#c8102e', num: '#fff' }, { a: '#6cabdd', b: '#1c2c5b', c: '#1c2c5b', pat: 0, shorts: '#ffffff', socks: '#6cabdd', num: '#1c2c5b' }, { a: '#111111', b: '#ffffff', c: '#d4af37', pat: 1, shorts: '#111', socks: '#111', num: '#d4af37' }, { a: '#0a7a3b', b: '#ffffff', c: '#ffffff', pat: 2, shorts: '#fff', socks: '#0a7a3b', num: '#fff' }]
const G = ['nga', 'eng', 'jpn', 'por', 'spa', 'waf', 'nor', 'ita', 'fra', 'ger', 'ara', 'nld']
const names = 'Okafor Ashworth Tanaka Almeida Herrera Mensah Larsen Bianchi Diallo Keller Haddad Bakker'.split(' ')
const sheet = numberSheet(names.map((n, i) => ({ num: i + 1, name: n })), '#ffffff', '#00000000')
const cam = new THREE.PerspectiveCamera(mode === "face" ? 16 : 24, W / Hh, 0.1, 100)
if (mode === 'face') {
  const n = +(q.get('n') ?? 12), o = +(q.get('o') ?? 0); const cols = 6
  R.autoClear = false; R.setScissorTest(true)
  for (let i = 0; i < n; i++) { const h = await makeHuman(pk, makeLook(1000 + i + o, G[i % 12], 19 + ((i * 7) % 17), 182, 77), kits[i % 4], sheet, i % 12, { hi: true }); h.setLod(0); an.pose({ ...idleActor(i, 1), look: 0.12 }, h.body.joints, h.mats); h.commit(); S.add(h.group); const w = W / cols, hh = Hh / Math.ceil(n / cols); R.setViewport((i % cols) * w, Hh - hh * (1 + Math.floor(i / cols)), w, hh); R.setScissor((i % cols) * w, Hh - hh * (1 + Math.floor(i / cols)), w, hh); cam.aspect = w / hh; cam.position.set(0.32, 1.68, 1.9); cam.lookAt(0, 1.62, 0.02); cam.updateProjectionMatrix(); R.clear(); R.render(S, cam); S.remove(h.group) }
} else {
  const acts: any[] = mode === 'row' ? [{}, { fwd: 1.4, phase: 0.1 }, { fwd: 3.2, phase: 0.1 }, { fwd: 5, phase: 0.05 }, { fwd: 8.5, phase: 0.05 }, { side: 2.5, phase: 0.2 }, { fwd: -3, phase: 0.2 }, { gk: true }, { act: 'celebrate', at: 1.2, ad: 9 }]
    : [{ act: 'shot', at: 0.1, ad: 0.9 }, { act: 'shot', at: 0.26, ad: 0.9 }, { act: 'shot', at: 0.42, ad: 0.9 }, { act: 'header', at: 0.16, ad: 0.75 }, { act: 'slide', at: 0.4, ad: 1.15 }, { act: 'dive', at: 0.3, ad: 1.3, ax: 1, ay: 1.4, az: 2.4, gk: true }, { act: 'throw', at: 0.3, ad: 1.1 }, { act: 'fall', at: 0.6, ad: 1.9 }, { act: 'despair', at: 2, ad: 6 }, { act: 'hold', at: 1, ad: 9, gk: true }]
  for (let i = 0; i < acts.length; i++) { const h = await makeHuman(pk, makeLook(1000 + i, G[i], 24, 176 + ((i * 5) % 16), 76), kits[i % 4], sheet, i); h.setLod(+(q.get('l') ?? 0)); an.pose({ ...idleActor(i, 1), ...acts[i] }, h.body.joints, h.mats); h.commit(); h.group.position.x = (i - (acts.length - 1) / 2) * 1.25; h.group.rotation.y = +(q.get('r') ?? 0.5); S.add(h.group) }
  const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#3f7a35', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g)
  cam.position.set(0, 1.7, 9.4); cam.lookAt(0, 0.95, 0); R.render(S, cam)
}
document.title = 'ready'
