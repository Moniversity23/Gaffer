import * as THREE from 'three'
import { clamp, lerp, smooth } from '../core/math'
import { type Actor, Animator, idleActor, stride } from './anim'
import { loadPack } from './assets'
import { type Human, type Kit, makeHuman, numberSheet } from './human'
import { makeLook } from './identity'
import type { Sitter } from './studio'

/** The award night in 3D: five men in evening dress on their chairs, one crown on the lectern, and the winner's walk to it. No shadow maps, no big pictures: it costs about a quarter of a match. */
export interface Guest { p: Sitter; tie: string }
/** where the evening has got to: the welcome, fifth to third place, the last two, the winner on his way, his words */
export type Act = 0 | 1 | 2 | 3 | 4 | 5 | 6
const CLOTH = ['#1a2338', '#15161b', '#343a47', '#27202e', '#1c2b2c'], DESK = { x: 1.62, z: 0.5 }, SEAT = (i: number) => ({ x: -2.75 + i * 0.68, z: -0.62 - 0.1 * Math.abs(i - 2) ** 2 * 0.35 })
const UP = 1.9, V = new THREE.Vector3(), LH = 9, RH = 13
interface Shot { at: [number, number, number]; from: [number, number, number]; w: number; h: number }

function crown() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: '#ffc845', metalness: 0.55, roughness: 0.26, emissive: '#6b4200', emissiveIntensity: 0.55, side: THREE.DoubleSide }), red = new THREE.MeshStandardMaterial({ color: '#e2434f', roughness: 0.2, emissive: '#5a0a12' }), blue = new THREE.MeshStandardMaterial({ color: '#2b86ff', roughness: 0.2, emissive: '#06245c' }), wood = new THREE.MeshStandardMaterial({ color: '#15100e', roughness: 0.35 })
  // the band rises to five points and dips between them, as on the drawing of it everywhere else in the game
  const N = 60, P: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, t = Math.abs((((i / N) * 5) % 1) - 0.5) * 2, h = 0.062 + 0.085 * Math.pow(t, 1.3), r = 0.088 + 0.03 * t; P.push(Math.sin(a) * 0.084, 0.06, Math.cos(a) * 0.084, Math.sin(a) * r, 0.06 + h, Math.cos(a) * r); if (i < N) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) } }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); g.add(new THREE.Mesh(b, gold))
  const ring = (y: number, r: number, t: number) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 36), gold); m.rotation.x = Math.PI / 2; m.position.y = y; g.add(m) }; ring(0.064, 0.086, 0.008); ring(0.094, 0.087, 0.006)
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, ball = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 8), gold); ball.position.set(Math.sin(a) * 0.12, 0.215, Math.cos(a) * 0.12); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), i % 2 ? blue : red); gem.position.set(Math.sin(a) * 0.092, 0.08, Math.cos(a) * 0.092); g.add(ball, gem) }
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.092, 0.05, 28), wood); foot.position.y = 0.025; const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.004), gold); plate.position.set(0, 0.026, 0.083); g.add(foot, plate); return g
}
/** the young player's trophy: a silver star on a dark foot, as tall as the crown */
function silver() {
  const g = new THREE.Group(), met = new THREE.MeshStandardMaterial({ color: '#dbe6f4', metalness: 0.6, roughness: 0.24, emissive: '#2c4562', emissiveIntensity: 0.6 }), blue = new THREE.MeshStandardMaterial({ color: '#39b4ff', roughness: 0.15, emissive: '#0a4f86' }), wood = new THREE.MeshStandardMaterial({ color: '#0e141b', roughness: 0.35 })
  const s = new THREE.ExtrudeGeometry(pentagram(0.082, 0.04), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.013, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -0.006), m = new THREE.Mesh(s, met); m.position.y = 0.148; g.add(m)
  for (const z of [0.024, -0.024]) { const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02).scale(1, 1, 0.6), blue); gem.position.set(0, 0.148, z); g.add(gem) }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.024, 0.055, 16), met), ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.006, 8, 30), met), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.082, 0.045, 28), wood), plate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.004), met); stem.position.y = 0.07; ring.rotation.x = Math.PI / 2; ring.position.y = 0.047; foot.position.y = 0.0225; plate.position.set(0, 0.024, 0.074); g.add(stem, ring, foot, plate); return g
}
/** a five-pointed star, one point up */
function pentagram(R: number, r: number) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, q = i % 2 ? r : R; i ? s.lineTo(Math.sin(a) * q, Math.cos(a) * q) : s.moveTo(Math.sin(a) * q, Math.cos(a) * q) } s.closePath(); return s }
/** what the two evenings wear: gold and red for the best player in the world, silver and blue for the best young one */
const LOOKS = [
  { rim: '#ffcf80', edge: '#e8a93c', trim: '#b98a34', seat: '#5d1220', warm: '#ffd58a', cool: '#a9c1ff', desk: '#ffe9c2', pool: '.22,.165,.10', bits: ['#ffd75e', '#fff3c4', '#ffb811', '#f2f5fb'] },
  { rim: '#8fdcff', edge: '#7cc8f2', trim: '#a9b8ca', seat: '#0d4257', warm: '#9be3ff', cool: '#e4efff', desk: '#e2f3ff', pool: '.12,.18,.235', bits: ['#dfe9f6', '#8fd6ff', '#ffffff', '#49a9ea'] },
]
const WALL = `varying vec2 v;uniform float t,on;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
void main(){vec2 p=vec2((v.x-.5)*11.,v.y*4.4);vec3 c=mix(vec3(.016,.026,.075),vec3(.045,.065,.17),smoothstep(0.,3.4,p.y));
float s=abs(fract(p.x*.5+.25)-.5);c+=vec3(.95,.62,.2)*(.0016/(s*s+.0012))*.10*smoothstep(4.4,1.,p.y)*(.75+.25*sin(t*.8+floor(p.x*.5+.25)*1.7));
vec2 q=(p-vec2(-1.15,2.55))/1.02;q.x=abs(q.x);float d=min(min(seg(q,vec2(.68,-.38),vec2(.84,.38)),seg(q,vec2(.84,.38),vec2(.42,.02))),min(seg(q,vec2(.42,.02),vec2(0.,.62)),min(seg(q,vec2(0.,-.38),vec2(.68,-.38)),seg(q,vec2(0.,-.56),vec2(.70,-.56)))));
d=min(d,min(abs(length(q-vec2(0.,.73))-.05),abs(length(q-vec2(.88,.49))-.05)));float g=.0022/(d*d+.0012)+.05/(d+.12);c+=vec3(1.,.72,.26)*g*mix(.20,.36,on)*(.94+.06*sin(t*1.7));
c*=.35+.65*smoothstep(5.8,2.,abs(p.x));gl_FragColor=vec4(c,1.);}`
const WALL_Y = `varying vec2 v;uniform float t,on;
float star(vec2 p,float r,float f){const vec2 a=vec2(.809016994,-.587785252),b=vec2(-.809016994,-.587785252);p.x=abs(p.x);p-=2.*max(dot(a,p),0.)*a;p-=2.*max(dot(b,p),0.)*b;p.x=abs(p.x);p.y-=r;vec2 k=f*vec2(.587785252,.809016994)-vec2(0.,1.);float h=clamp(dot(p,k)/dot(k,k),0.,r);return length(p-k*h)*sign(p.y*k.x-p.x*k.y);}
void main(){vec2 p=vec2((v.x-.5)*11.,v.y*4.4);vec3 c=mix(vec3(.010,.034,.060),vec3(.020,.090,.150),smoothstep(0.,3.4,p.y));
float s=abs(fract(p.x*.5+.25+p.y*.12)-.5);c+=vec3(.25,.68,.92)*(.0016/(s*s+.0012))*.085*smoothstep(4.4,1.,p.y)*(.75+.25*sin(t*.8+floor(p.x*.5+.25)*1.7));
vec2 q=p-vec2(-1.15,2.60);float d=abs(star(q,.80,.42));d=min(d,abs(star(q-vec2(-1.28,-.18),.20,.42)));d=min(d,abs(star(q-vec2(1.28,-.18),.20,.42)));d=min(d,abs(star(q-vec2(-.88,.62),.13,.42)));d=min(d,abs(star(q-vec2(.88,.62),.13,.42)));
float g=.0020/(d*d+.0012)+.045/(d+.12);c+=vec3(.66,.88,1.)*g*mix(.20,.36,on)*(.94+.06*sin(t*1.7));
c*=.35+.65*smoothstep(5.8,2.,abs(p.x));gl_FragColor=vec4(c,1.);}`

export class Gala {
  private R: THREE.WebGLRenderer; private S = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60); private an!: Animator
  private men: Human[] = []; private act: Actor[] = []; private at: { x: number; z: number; yaw: number }[] = []; private cr: THREE.Group; private lk: (typeof LOOKS)[number]; private wall!: THREE.ShaderMaterial; private beams: THREE.Mesh[] = []; private bits!: THREE.InstancedMesh; private blob!: THREE.InstancedMesh; private flash: THREE.Mesh[] = []
  private n: Act = 0; private t = 0; private all = 0; private win: number; private v = 0; private leg = 0; private path!: THREE.CatmullRomCurve3; private len = 1; private from: Shot | null = null; private now: Shot | null = null; private mix = 1; private key = ''; private dead = false; private line = 0; private bitT = -1
  /** the winner is behind the microphone and has put the crown down */
  ready = false
  /** the evening is over: after a while the picture may stand still */
  over = false
  private slow = 0; private seen = 0; private fine = 1
  constructor(private canvas: HTMLCanvasElement, private guests: Guest[], winner: number, private order: number[], gl?: WebGL2RenderingContext, private young = false) {
    this.cr = young ? silver() : crown(); this.lk = LOOKS[+young]; this.win = winner; this.R = new THREE.WebGLRenderer({ canvas, ...(gl ? { context: gl } : {}), antialias: true, powerPreference: 'low-power' }); this.R.toneMapping = THREE.ACESFilmicToneMapping; this.R.toneMappingExposure = 1.22; this.R.setClearColor('#04060d')
  }
  async build(man: typeof makeHuman = makeHuman) {
    const S = this.S, pk = await loadPack(), blank = numberSheet([], '#fff', '#fff'); this.an = new Animator(pk)
    S.add(new THREE.HemisphereLight('#dfe5ff', '#6a5038', 1.15)); const L = (c: string, i: number, x: number, y: number, z: number) => { const d = new THREE.DirectionalLight(c, i); d.position.set(x, y, z); S.add(d) }; L('#fff1dc', 2.3, 1.2, 3, 4); L(this.lk.rim, 1.5, -3, 2.6, -2.5); L('#9db8ff', 1.5, 3.4, 2.4, -2.2)
    this.set()
    this.guests.forEach((_, i) => { const s = SEAT(i); this.at.push({ x: s.x, z: s.z, yaw: 0.16 + (4 - i) * 0.03 }) })
    for (let i = 0; i < this.guests.length; i++) {
      const { p, tie } = this.guests[i], look = makeLook(p.id, p.grp, p.age, p.h, p.w), kit: Kit = { a: CLOTH[p.id % 5], b: tie, c: '#f3f4f8', pat: 0, shorts: '#111', socks: '#0b0b0d', num: '#fff', suit: 1 }, h = await man(pk, look, kit, blank, 24, { boots: '#0b0b0d' }); if (this.dead) { h.dispose(); return }
      h.setLod(1); this.men.push(h); S.add(h.group); const a = idleActor(p.id, i * 1.3); a.gala = { sit: 1, clap: 0, hold: 0, lift: 0, talk: 0 }; this.act.push(a)
    }
    const s = this.at[this.win]; this.path = new THREE.CatmullRomCurve3([[s.x, s.z + 0.1], [s.x + 0.22, s.z + 0.62], [lerp(s.x, DESK.x, 0.45), 0.34], [DESK.x - 0.5, 0.16], [DESK.x, DESK.z - 0.42]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); this.len = this.path.getLength()
    this.resize(); this.tick(0); await this.R.compileAsync(S, this.cam)
  }
  private set() {
    const S = this.S, K = this.lk, std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = S) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); to.add(b); return b }
    this.wall = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, on: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: this.young ? WALL_Y : WALL }); const w = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 5), this.wall); w.position.set(-0.4, 2.4, -3.3); S.add(w)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float a=exp(-dot((p.xz-vec2(-1.4,-.2))/vec2(2.2,1.1),(p.xz-vec2(-1.4,-.2))/vec2(2.2,1.1))),b=exp(-dot((p.xz-vec2(1.6,.3))/vec2(.95,.8),(p.xz-vec2(1.6,.3))/vec2(.95,.8)));vec3 c=vec3(.020,.026,.055)+vec3(.12,.10,.085)*a+vec3(' + K.pool + ')*b;c*=.9+.1*step(.02,fract(p.x*.8))*step(.02,fract(p.z*.8));gl_FragColor=vec4(c,1.);}' })); floor.position.z = -0.4; S.add(floor)
    box(14, 0.02, 0.05, new THREE.MeshBasicMaterial({ color: K.edge }), 0, -0.01, 1.62); box(14, 0.5, 0.04, std('#0a0e1c'), 0, -0.27, 1.64)
    const gold = std(K.trim, 0.35, 0.5), red = std(K.seat, 0.85), dark = std('#10131f', 0.45)
    for (let i = 0; i < 5; i++) { const s = SEAT(i), c = new THREE.Group(); c.position.set(s.x, 0, s.z - 0.12); c.rotation.y = 0.16 + (4 - i) * 0.03; box(0.5, 0.08, 0.48, red, 0, 0.42, 0, c); box(0.5, 0.56, 0.07, red, 0, 0.76, -0.25, c); box(0.54, 0.035, 0.08, gold, 0, 1.05, -0.25, c); for (const [x, z] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]]) box(0.035, 0.4, 0.035, gold, x, 0.2, z, c); S.add(c) }
    const d = new THREE.Group(); d.position.set(DESK.x, 0, DESK.z); d.name = 'desk'; box(0.5, 0.05, 0.36, dark, 0, 0.03, 0, d); const col = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.19, 0.98, 4, 1).rotateY(Math.PI / 4), dark); col.position.y = 0.54; col.scale.set(1.15, 1, 0.72); d.add(col); const top = box(0.62, 0.035, 0.42, gold, 0, 1.045, 0, d); top.rotation.x = 0.06
    const sign = this.sign(); sign.position.set(0, 0.66, 0.178); sign.rotation.x = 0.05; d.add(sign); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 6), std('#333')); pole.position.set(-0.17, 1.18, 0.02); pole.rotation.z = -0.25; const mic = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.04, 4, 10), std('#1a1a1c', 0.5)); mic.position.set(-0.13, 1.335, 0); mic.rotation.set(0.9, 0, -0.3); d.add(pole, mic); S.add(d); S.add(this.cr)
    const cone = new THREE.ConeGeometry(0.95, 5.4, 24, 1, true).translate(0, -2.7, 0), beam = (x: number, z: number, c: string) => { const m = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, a: { value: 0.1 } }, vertexShader: 'varying float y;varying vec3 n,e;void main(){y=-position.y/5.4;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: 'varying float y;varying vec3 n,e;uniform vec3 c;uniform float a;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2);gl_FragColor=vec4(c,a*f*pow(1.-y,1.3));}' })); m.position.set(x, 5, z); this.beams.push(m); S.add(m) }
    beam(-3.4, -1.6, K.warm); beam(-1.4, -1.7, K.cool); beam(0.6, -1.7, K.warm); beam(2.7, -1.6, K.cool); beam(DESK.x, 0, K.desk)
    // the hall: heads and shoulders in the dark, in front of the stage
    const seat = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 10, 8).scale(1, 1.2, 1), new THREE.MeshBasicMaterial({ color: '#0a1022' }), 34), body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.18, 3, 8).rotateZ(Math.PI / 2), seat.material as THREE.Material, 34), M = new THREE.Matrix4(); for (let i = 0; i < 34; i++) { const r = i % 2, x = -5 + i * 0.3 + r * 0.07, y = 0.28 - r * 0.2 + ((i * 37) % 11) * 0.007, z = 2.35 + r * 0.85; seat.setMatrixAt(i, M.makeTranslation(x, y, z)); body.setMatrixAt(i, M.makeTranslation(x, y - 0.3, z)) } S.add(seat, body)
    const star = new THREE.PlaneGeometry(0.5, 0.5), sm = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;vec4 q=modelViewMatrix*vec4(0.,0.,0.,1.);q.xy+=position.xy;gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec2 v;uniform float a;void main(){float d=length(v);gl_FragColor=vec4(1.,.97,.9,a*(pow(max(0.,1.-d),4.)*1.6+.03/(abs(v.x*v.y)*60.+.03)*max(0.,1.-d)));}' }); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(star, sm()); m.visible = false; m.frustumCulled = false; this.flash.push(m); S.add(m) }
    this.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(0.,0.,0.,.62*pow(max(0.,1.-length(v)),1.4));}' }), 6); this.blob.frustumCulled = false; S.add(this.blob)
    this.bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.06), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 130); const C = new THREE.Color(); for (let i = 0; i < 130; i++) this.bits.setColorAt(i, C.set(K.bits[i % 4])); this.bits.frustumCulled = false; this.bits.visible = false; S.add(this.bits)
  }
  /** a small gold crown, or a silver star, on the front of the lectern */
  private sign() { if (this.young) return new THREE.Mesh(new THREE.ShapeGeometry(pentagram(0.125, 0.053)), new THREE.MeshBasicMaterial({ color: '#cfe4f8' })); const s = new THREE.Shape(); [[-0.42, -0.22], [-0.46, 0.2], [-0.2, 0.02], [0, 0.34], [0.2, 0.02], [0.46, 0.2], [0.42, -0.22]].forEach(([x, y], i) => (i ? s.lineTo(x * 0.3, y * 0.3) : s.moveTo(x * 0.3, y * 0.3))); return new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#f0b63c' })) }
  /** the evening moves on */
  show(n: Act) { if (n === this.n) return; this.n = n; this.t = 0; if (n === 6) this.settle() }
  /** straight to the microphone, for somebody in a hurry */
  settle() { if (this.leg < 3) { this.leg = 3; this.v = 0; if (this.bitT < 0) this.bitT = this.all; const a = this.act[this.win], g = a.gala!; g.sit = g.hold = g.lift = 0; a.fwd = 0; this.at[this.win] = { x: DESK.x, z: DESK.z - 0.42, yaw: 0 } } this.ready = true }
  /** the last picture: he has said what he wanted to say */
  end() { this.settle(); this.over = true; this.line = 0; this.key = '' }
  /** which sentence he is on: the camera moves a little between them */
  say(i: number) { this.line = i; if (this.n === 6) this.key = '' }
  resize() { const c = this.canvas, w = c.clientWidth || c.width || 1, h = c.clientHeight || c.height || 1, px = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, Math.sqrt(9e5 / (w * h))); this.R.setPixelRatio(Math.max(0.6, px * this.fine)); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  private head(i: number): [number, number, number] { const m = this.men[i], k = m?.group.scale.y ?? 1, g = this.act[i]?.gala; return [this.at[i].x, lerp(1.62, 1.2, g?.sit ?? 1) * k, this.at[i].z] }
  private shot(): [string, Shot] {
    const { n, t, win } = this, tall = this.cam.aspect < 1.25
    if (n === 0) { const u = Math.min(t, 8) * 0.05; return ['wide', { at: [tall ? -0.48 : -0.35, tall ? 1.62 : 1.36, -0.3], from: [0.1 - u, 0.02, 1], w: tall ? 5.05 : 5.4, h: 2.7 }] }
    if (n < 4) { const i = this.order[5 - n], [x, y, z] = this.head(i); return ['m' + n, { at: [x, y - 0.12, z], from: [0.34 - 0.03 * t, 0.03, 1], w: 1.0, h: 0.86 }] }
    if (n === 4) { const i = this.order[t % 1.8 < 0.9 ? 1 : 0], [x, y, z] = this.head(this.guests[this.order[0]].p.id < this.guests[this.order[1]].p.id ? i : this.order[0] + this.order[1] - i); return ['two' + Math.floor(t / 0.9), { at: [x, y - 0.06, z], from: [0.2, 0.02, 1], w: 0.8, h: 0.66 }] }
    const [x, y, z] = this.head(win)
    if (n === 5 && this.leg === 0) return ['up', { at: [x, y - 0.2, z], from: [0.25, 0.02, 1], w: 1.35, h: 1.15 }]
    if (n === 5 && this.leg === 1) return ['walk', { at: [x + 0.25, 1.02, z], from: [0.42, 0.06, 1], w: 2.3, h: 1.9 }]
    if (n === 5) return ['lift', { at: [DESK.x, 1.5 + 0.12 * smooth(1, 2.2, t), DESK.z - 0.3], from: [-0.3, -0.12, 1], w: 1.7, h: 1.75 }]
    const k = this.line % 3; return ['say' + this.line, k === 1 ? { at: [DESK.x - 0.1, 1.44, DESK.z - 0.3], from: [-0.62, 0.02, 1], w: 1.3, h: 1.12 } : k === 2 ? { at: [DESK.x - 0.75, 1.3, DESK.z - 0.7], from: [0.62, 0.1, 1], w: 2.6, h: 1.9 } : { at: [DESK.x, 1.46, DESK.z - 0.3], from: [0.06, -0.02, 1], w: 1.2 - 0.02 * Math.min(4, t), h: 1.05 }]
  }
  private aim(dt: number) {
    const [k, s] = this.shot(); if (k !== this.key) { const soft = (k === 'walk' && this.key === 'up') || (k === 'lift' && this.key === 'walk'); this.from = soft && this.now ? this.now : null; this.mix = soft ? 0 : 1; this.key = k }
    this.mix = Math.min(1, this.mix + dt / 1.1); const u = smooth(0, 1, this.mix), f = this.from, m = (a: number[], b: number[]) => a.map((x, i) => lerp(x, b[i], u)) as [number, number, number], q: Shot = f ? { at: m(f.at, s.at), from: m(f.from, s.from), w: lerp(f.w, s.w, u), h: lerp(f.h, s.h, u) } : s; if (!f || u >= 1) { this.now = s; this.from = null } else this.now = f
    const tan = Math.tan((this.cam.fov * Math.PI) / 360), d = Math.max(q.h / 2 / tan, q.w / 2 / tan / this.cam.aspect); V.set(...q.from).normalize().multiplyScalar(d); this.cam.position.set(q.at[0] + V.x, Math.max(0.35, q.at[1] + V.y), q.at[2] + V.z); this.cam.lookAt(q.at[0], q.at[1], q.at[2])
  }
  /** what the winner does next, from his chair to the microphone */
  private walk(dt: number) {
    const i = this.win, a = this.act[i], g = a.gala!, p = this.at[i], t = this.t; if (this.n !== 5) return
    if (this.leg === 0) { g.sit = 1 - smooth(0.9, UP, t); if (t > UP) { this.leg = 1; this.v = 0 } return }
    if (this.leg === 1) {
      let s = clamp(this.v, 0, 1); const left = (1 - s) * this.len, go = Math.min(1.42, 0.25 + (t - UP) * 1.5, 0.3 + left * 1.5); s = Math.min(1, s + (go * dt) / this.len); this.v = s; const q = this.path.getPointAt(s), d = this.path.getTangentAt(s); p.x = q.x; p.z = q.z
      const to = s > 0.93 ? 0 : Math.atan2(d.x, d.z); p.yaw += clamp(to - p.yaw, -dt * 3.4, dt * 3.4); a.fwd = go; a.phase = (a.phase + (go * dt) / stride(go)) % 1; if (s >= 1) { this.leg = 2; this.t = 0; a.fwd = 0 } return
    }
    if (this.leg === 2) { p.yaw *= Math.max(0, 1 - dt * 5); a.fwd = 0; g.hold = smooth(0.1, 0.7, t) * (1 - smooth(3.9, 4.5, t)); g.lift = smooth(1, 1.7, t) * (1 - smooth(3.1, 3.7, t)); if (t > 1.3 && this.bitT < 0) this.bitT = this.all; if (t > 4.6) { this.leg = 3; this.ready = true } }
  }
  tick(dt: number) {
    if (this.dead || !this.men.length) return; // a phone that cannot keep up gets a slightly softer picture, never a jerky one
    if (dt > 0 && dt < 0.5 && ++this.seen > 12) { this.slow = this.slow * 0.95 + dt * 0.05; if (this.seen > 45 && this.slow > 0.036 && this.fine > 0.6) { this.fine *= 0.8; this.seen = 0; this.slow = 0; this.resize() } }
    dt = Math.min(dt, 0.1); this.t += dt; this.all += dt; this.walk(dt); const won = this.n >= 5, T = this.all, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), O = new THREE.Vector3(1, 1, 1)
    this.aim(dt); const focus = this.n > 0 && this.n < 4 ? this.order[5 - this.n] : this.n >= 5 ? this.win : -1
    this.men.forEach((h, i) => {
      const a = this.act[i], g = a.gala!, me = i === this.win && won, p = this.at[i]; a.time += dt
      if (!me) { const c = won ? 1 - smooth(9, 11, this.n === 5 ? this.t + (this.leg > 1 ? 4 : 0) : 9 + this.t) : this.n > 0 && this.n < 4 && i !== focus ? smooth(0.2, 0.7, this.t) * (1 - smooth(1.7, 2.2, this.t)) : 0; g.clap += clamp(c - g.clap, -dt * 2.5, dt * 2.5) }
      else { const to = this.leg === 3 ? 1 : 0; g.talk += clamp(to - g.talk, -dt * 2, dt * 1.6); g.clap = 0 }
      // eyes: on the man everybody claps for, or on the hall
      const w = won && !me ? this.at[this.win] : !won && focus >= 0 && i !== focus ? this.at[focus] : null, look = w ? clamp(Math.atan2(w.x - p.x, w.z - p.z + (won && this.leg > 0 ? 0 : 0.55)) - p.yaw, -1.1, 1.1) : me ? 0 : 0.14 * Math.sin(T * 0.5 + i * 2); a.look += clamp(look - a.look, -dt * 2.2, dt * 2.2); a.lookUp = me ? 0 : 0.03 * Math.sin(T * 0.7 + i)
      if (me && this.leg === 0) { a.lookUp = -0.35 * smooth(0.1, 0.4, this.t) * (1 - smooth(0.8, 1.3, this.t)); a.gala!.clap = 0 }
      h.setLod(i === focus || this.n === 4 ? 0 : 1); this.an.pose(a, h.body.joints, h.mats); h.commit(); h.group.position.set(p.x, 0, p.z); h.group.rotation.y = p.yaw
      if (i === this.win) { const l = this.an.joint(LH), r = this.an.joint(RH), k = Math.max(g.hold, g.lift), s = h.group.scale.y, c = Math.cos(p.yaw), n = Math.sin(p.yaw), mx = ((l[0] + r[0]) / 2) * s, my = ((l[1] + r[1]) / 2) * s, mz = ((l[2] + r[2]) / 2 + lerp(0.07, 0.0, g.lift)) * s, on = me && this.leg === 2 ? smooth(0.45, 0.75, k) : 0; this.cr.position.set(lerp(DESK.x + 0.19, p.x + mx * c + mz * n, on), lerp(1.066, my + lerp(-0.03, 0.05, g.lift), on), lerp(DESK.z + 0.07, p.z + mz * c - mx * n, on)); this.cr.rotation.y = 0.5 * Math.sin(T * 0.4) * (1 - on) }
      this.blob.setMatrixAt(i, M.compose(P.set(p.x, 0.012, p.z + (g.sit > 0.5 ? 0.16 : 0)), Q.identity(), O.set(1 + g.sit * 0.15, 1, 0.85 + g.sit * 0.35)))
    })
    this.blob.setMatrixAt(5, M.compose(P.set(DESK.x, 0.012, DESK.z), Q.identity(), O.set(1.15, 1, 0.9))); this.blob.instanceMatrix.needsUpdate = true
    this.wall.uniforms.t.value = T; this.wall.uniforms.on.value += ((won ? 1 : 0) - this.wall.uniforms.on.value) * Math.min(1, dt * 2)
    this.beams.forEach((b, i) => { b.rotation.set(0.12 * Math.sin(T * 0.6 + i), 0, i === 4 ? 0 : (won ? 0.5 : 0.32) * Math.sin(T * (won ? 0.9 : 0.5) + i * 1.9)); (b.material as THREE.ShaderMaterial).uniforms.a.value = i === 4 ? 0.2 : won ? 0.17 : 0.1 })
    // cameras in the hall go off when he stands up and when the crown goes up
    const hot = won && (this.leg < 3 || this.t < 1.5) ? 1 : this.n === 4 ? 0.3 : 0.08; this.flash.forEach((f, i) => { const u = (f.material as THREE.ShaderMaterial).uniforms.a; u.value *= Math.exp(-dt * 13); if (u.value < 0.03) { f.visible = false; const h = Math.sin((T * 60 + i * 91) * 12.9898) * 43758.5453, r = h - Math.floor(h); if (dt > 0 && r < hot * dt * 2.2) { u.value = 1; f.visible = true; f.position.set(-4.5 + ((r * 9973) % 1) * 7.5, 0.3 + ((r * 7919) % 1) * 0.35, 2.3) } } })
    const b = T - this.bitT; this.bits.visible = this.bitT >= 0 && b < 9; if (this.bits.visible) { const E = new THREE.Euler(); for (let i = 0; i < 130; i++) { const r = ((i * 0.6180339) % 1), y = 3.4 + r * 2.4 - b * (0.75 + ((i * 0.37) % 1) * 0.45); M.compose(P.set(DESK.x - 2.6 + ((i * 0.754877) % 1) * 4.4 + 0.1 * Math.sin(b * 2 + i), Math.max(0.015, y), -1.2 + ((i * 0.569840) % 1) * 2.4), Q.setFromEuler(y > 0.015 ? E.set(b * 3 + i, i, b * 2.3 + i * 2) : E.set(Math.PI / 2, 0, i)), O.set(1, 1, 1)); this.bits.setMatrixAt(i, M) } this.bits.instanceMatrix.needsUpdate = true }
    this.R.render(this.S, this.cam)
  }
  dispose() { this.dead = true; for (const h of this.men) h.dispose(); this.S.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry?.dispose(); for (const x of [m.material].flat()) (x as THREE.Material)?.dispose?.() } }); this.R.dispose(); this.R.forceContextLoss?.() }
}
