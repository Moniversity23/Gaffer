// Renders the supporters' sprite sheet from the same human generator the players use. Clothing is keyed magenta and tinted per seat at run time.
import * as THREE from 'three'
import { loadPack } from '../src/render/assets'
import { makeLook } from '../src/render/identity'
import { makeHuman, numberSheet } from '../src/render/human'
import { Animator, idleActor } from '../src/render/anim'
const CW = 64, CH = 96, N = 16, ROWS = 4
const R = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false })
R.setSize(CW * N * 2, CH * ROWS * 2); R.setClearColor(0, 0); R.toneMapping = THREE.NoToneMapping
const S = new THREE.Scene(); S.add(new THREE.HemisphereLight('#ffffff', '#8890a0', 1.9)); const d = new THREE.DirectionalLight('#ffffff', 1.9); d.position.set(1.5, 5, 4); S.add(d)
const pk = await loadPack(), an = new Animator(pk), sheet = numberSheet([], '#fff', '#000')
const G = ['eng', 'nga', 'spa', 'fra', 'ger', 'waf', 'ita', 'por', 'nor', 'nga', 'ara', 'jpn', 'eng', 'sla', 'por', 'nld']
const dark = ['#1b1d26', '#2a2320', '#30343f', '#15181d', '#3b2f2a', '#22304a']
const cam = new THREE.OrthographicCamera(-0.46, 0.46, 1.98, 0.6, 0.1, 20); cam.position.set(0, 0, 8)
R.autoClear = false; R.setScissorTest(true)
for (let r = 0; r < ROWS; r++) for (let i = 0; i < N; i++) {
  const fan = i % 4 !== 3, k = fan ? '#ff00ff' : dark[i % 6]
  const L = makeLook(5000 + i * 13 + (r === 3 ? 99 : 0), G[i], 18 + ((i * 11) % 38), 168 + ((i * 7) % 20), 74); L.scale = 0.94 + (i % 5) * 0.02
  const h = await makeHuman(pk, L, { a: k, b: k, c: fan && i % 3 === 0 ? '#ffffff' : k, pat: 0, shorts: '#23252e', socks: '#111', num: '#fff' }, sheet, 0, {})
  h.setLod(0); const J = h.body.joints
  const a = { ...idleActor(i, i * 0.7) }
  if (r === 1) { a.act = 'celebrate'; a.at = [0.55, 1.9, 0.75, 2.6][i % 4]; a.ad = 9; a.id = [0, 0, 3, 2][i % 4] } else if (r === 2) { a.mood = 1; a.fwd = 3.4; a.id = 1 + 3 * (i % 2); a.phase = i / 16 }
  an.pose(a, J, h.mats); h.commit(); h.group.rotation.y = r === 3 ? Math.PI + (i % 5 - 2) * 0.12 : (i % 5 - 2) * 0.16
  S.add(h.group); const x = i * CW * 2, y = (ROWS - 1 - r) * CH * 2; R.setViewport(x / 1, y, CW * 2, CH * 2); R.setScissor(x, y, CW * 2, CH * 2); R.clear(); R.render(S, cam); S.remove(h.group)
}
;(window as any).png = (document.getElementById('c') as HTMLCanvasElement).toDataURL('image/png'); document.title = 'ready'
