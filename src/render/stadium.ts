import * as THREE from 'three'
import { hash, makeRng, rnd, range } from '../core/rng'
import { clamp, lerp } from '../core/math'
import { tex } from './assets'

export interface StadiumSpec { seed: number; cap: number; home: string; home2: string; away: string; name: string; fill: number; seatA: string; seatB: string; wet: number }
export interface Quality { crowd: number; shadows: 0 | 1 | 2; /** picture resolution: the lowest, the first and the highest number of drawn pixels per screen point */ px: [number, number, number]; map: number; aa: boolean; glow: boolean; hi: boolean }
export const QUALITY: Record<string, Quality> = {
  saver: { crowd: 6500, shadows: 0, px: [0.75, 1.15, 1.35], map: 0, aa: false, glow: false, hi: false },
  balanced: { crowd: 17500, shadows: 1, px: [0.9, 1.75, 2.6], map: 1536, aa: true, glow: true, hi: false },
  ultra: { crowd: 26000, shadows: 2, px: [1, 2.25, 3], map: 2048, aa: true, glow: true, hi: true },
}
const HL = 52.5, HW = 34
const canvasTex = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void, rep = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }

/** Rounded-rectangle ring at a given offset from the touchlines. t in 0..1, starting at the middle of the near side (+z). */
function ring(off: number, rad: number, n: number, out: [number, number, number, number][]) {
  const lx = HL + off, lz = HW + off, r = Math.min(rad + off * 0.35, lz - 2), sx = lx - r, sz = lz - r
  const seg = [2 * sx, (Math.PI / 2) * r, 2 * sz, (Math.PI / 2) * r, 2 * sx, (Math.PI / 2) * r, 2 * sz, (Math.PI / 2) * r], L = seg.reduce((a, b) => a + b, 0)
  out.length = 0
  for (let i = 0; i <= n; i++) {
    let d = (i / n) * L + sx; d %= L
    let k = 0; while (d > seg[k]) { d -= seg[k]; k = (k + 1) % 8 }
    const u = d / seg[k]; let x = 0, z = 0, nx = 0, nz = 0
    const arc = (cx: number, cz: number, a0: number) => { const a = a0 + (u * Math.PI) / 2; nx = Math.cos(a); nz = Math.sin(a); x = cx + nx * r; z = cz + nz * r }
    if (k === 0) { x = -sx + u * 2 * sx; z = lz; nz = 1 } else if (k === 1) { const a = Math.PI / 2 - (u * Math.PI) / 2; nx = Math.cos(a); nz = Math.sin(a); x = sx + nx * r; z = sz + nz * r }
    else if (k === 2) { x = lx; z = sz - u * 2 * sz; nx = 1 } else if (k === 3) { const a = -(u * Math.PI) / 2; nx = Math.cos(a); nz = Math.sin(a); x = sx + nx * r; z = -sz + nz * r }
    else if (k === 4) { x = sx - u * 2 * sx; z = -lz; nz = -1 } else if (k === 5) { const a = -Math.PI / 2 - (u * Math.PI) / 2; nx = Math.cos(a); nz = Math.sin(a); x = -sx + nx * r; z = -sz + nz * r }
    else if (k === 6) { x = -lx; z = -sz + u * 2 * sz; nx = -1 } else { const a = Math.PI - (u * Math.PI) / 2; nx = Math.cos(a); nz = Math.sin(a); x = -sx + nx * r; z = sz + nz * r }
    void arc; out.push([x, z, nx, nz])
  }
  return L
}
/** sweep a (offset,height) profile round the ring */
function sweep(profile: [number, number][], rad: number, n: number, uvScale: [number, number], skip?: (x: number, z: number, o: number) => boolean): THREE.BufferGeometry {
  const P: number[] = [], U: number[] = [], I: number[] = [], r: [number, number, number, number][] = []; let v = 0, mid: number | undefined
  profile.forEach(([o, y], j) => { if (j) v += Math.hypot(o - profile[j - 1][0], y - profile[j - 1][1]); const L = ring(o, rad, n, r); mid ??= Math.max(1, Math.round((L + (profile.length > 1 ? 6.2 * (profile[profile.length - 1][0] - o) * 0.5 : 0)) / uvScale[0])); for (let i = 0; i <= n; i++) { P.push(r[i][0], y, r[i][1]); U.push((i / n) * mid, v / uvScale[1]) } })
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (skip && skip(P[a * 3], P[a * 3 + 2], profile[j][0])) continue; I.push(a, b, c, b, d, c) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g
}

// ───────────────────────── pitch ─────────────────────────
const PW = 2 * HL + 22, PH = 2 * HW + 18, NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08;}
float vw(vec2 p,vec2 n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=mod(i,n),b=mod(i+1.,n);return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y);}
`
/** mown stripes, patchy colour and wear: painted once into a picture, because working them out again for every point of every frame is what slows a big screen most */
const TURF = `varying vec2 v;uniform float uPat,uWear,uHue;${NOISE}
void main(){vec2 p=(v-.5)*vec2(${PW.toFixed(1)},${PH.toFixed(1)});vec2 a=abs(p);
float s;float e=.10;
if(uPat<.5){s=smoothstep(-e,e,sin(p.x*3.14159/5.25));}
else if(uPat<1.5){s=.5*(smoothstep(-e,e,sin(p.x*3.14159/5.25))+smoothstep(-e,e,sin(p.y*3.14159/5.67)));}
else{s=.62*smoothstep(-e,e,sin(p.x*3.14159/5.25))+.38*smoothstep(-e,e,sin((p.x+p.y)*3.14159/9.));}
float ins=1.-smoothstep(0.,.6,max(a.x-54.5,a.y-36.));s=mix(.35,s,ins);
float n1=fbm(p*.23),n2=fbm(p*1.7);
vec3 lo=vec3(.017,.074,.018),hi=vec3(.046,.138,.031);float n4=fbm(p*5.2+11.),st=vn(p*vec2(5.5,.22))*.6+vn(p*vec2(13.,.5)+3.)*.4;vec3 c=mix(lo,hi,s*.66+.14);
// long faint streaks where the mower's roller has passed, clumps, and dry patches
c*=.62+n1*.34+n2*.24+n4*.16+st*.16;c*=mix(vec3(1.),vec3(1.30,1.05,.62),clamp(uHue*.30+n2*.60+n4*.30-.40,0.,.6));
// the floodlights meet in the middle: the edges fall away a little
c*=mix(1.12,.74,smoothstep(.25,1.12,length(p/vec2(58.,43.))));
// wear: goalmouths, centre, the assistant's line
float w=0.;w+=1.-smoothstep(1.2,5.2,length((a-vec2(50.6,0.))*vec2(1.25,.62)));w+=.42*(1.-smoothstep(1.,4.4,length(p)));w+=.45*(1.-smoothstep(.3,2.6,length((a-vec2(41.5,0.))*vec2(1.,1.))));w+=.30*(1.-smoothstep(.2,1.3,abs(a.y-35.2)))*(.4+n1);
w=clamp(w*uWear*(.35+n2*1.15)-.12,0.,.86);
gl_FragColor=vec4(sqrt(c*4.),w);}`
/** the grain of the grass, eight metres of it, repeated: two sizes of blade, and two more for how the light catches them */
const GRAIN = `varying vec2 v;${NOISE}
void main(){vec2 p=v*8.;gl_FragColor=vec4(vw(p*vec2(61.,37.),vec2(488.,296.))*.6+vw(p*vec2(140.,96.),vec2(1120.,768.))*.4,vw(p*vec2(23.,9.),vec2(184.,72.)),vw(p*40.,vec2(320.)),vw(p*vec2(44.,38.)+9.,vec2(352.,304.)));}`
export function makePitch(spec: StadiumSpec, hi: boolean): THREE.Mesh {
  const g = new THREE.PlaneGeometry(PW, PH, 1, 1); g.rotateX(-Math.PI / 2)
  const m = new THREE.MeshLambertMaterial({ color: '#fff' }), r = makeRng(hash(spec.seed, 5)), pat = Math.floor(rnd(r) * 3)
  const u = { uPat: { value: pat }, uWear: { value: range(r, 0.35, 0.9) }, uWet: { value: spec.wet }, uHue: { value: range(r, -1, 1) }, uTurf: { value: null as THREE.Texture | null }, uGrain: { value: null as THREE.Texture | null }, uSheen: { value: 0.026 } }
  m.userData = { u, hi }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vP;uniform float uWet,uSheen;uniform sampler2D uTurf,uGrain;
float ln(float d,float w,float a){return 1.-smoothstep(w*.5-a*.6,w*.5+a*.6,abs(d));}
`).replace('#include <map_fragment>', `
vec2 p=vP;vec2 a=abs(p);
vec4 B=texture2D(uTurf,p/vec2(${PW.toFixed(1)},${PH.toFixed(1)})+.5),N=texture2D(uGrain,p*.125,-.7);float fine=N.r,n3=N.g,w=B.a;
vec3 c=B.rgb*B.rgb*.25;{float nr=1.-smoothstep(16.,46.,length(vViewPosition));c*=mix(.76+.32*fine+.16*n3,.50+.70*fine+.34*n3,nr);}c=mix(c,mix(vec3(.13,.105,.05),vec3(.085,.062,.034),n3),w*.85);
// markings: every line sits next to grass that is flat for metres, so one measure of how big a pixel is serves them all across, and one along
vec2 px=fwidth(p);float L=0.;
if(a.x<52.8&&a.y<34.3){
  vec2 q=abs(vec2(a.x-44.25,p.y))-vec2(8.25,20.16),g=abs(vec2(a.x-49.75,p.y))-vec2(2.75,9.16);
  L=max(ln(a.x-52.5,.12,px.x),ln(a.y-34.,.12,px.y));L=max(L,ln(p.x,.12,px.x));
  L=max(L,max(ln(q.x,.12,px.x)*step(q.y,.06),ln(q.y,.12,px.y)*step(q.x,.06)));L=max(L,max(ln(g.x,.12,px.x)*step(g.y,.06),ln(g.y,.12,px.y)*step(g.x,.06)));
  float r=length(p),k=length(vec2(a.x-41.5,p.y)),f=length(a-vec2(52.5,34.));
  L=max(L,ln(r-9.15,.12,dot(px,a/max(r,.01))));L=max(L,1.-smoothstep(.11,.14,r));L=max(L,1.-smoothstep(.11,.14,k));
  L=max(L,ln(k-9.15,.12,dot(px,abs(vec2(a.x-41.5,p.y))/max(k,.01)))*step(a.x,36.));L=max(L,ln(f-1.,.12,dot(px,abs(a-vec2(52.5,34.))/max(f,.01))));
}
c=mix(c,vec3(.66,.70,.64),L*(.80-.28*w)*(.76+.3*fine));
// technical-area carpet and run-off
float ro=smoothstep(57.,57.2,a.x)+smoothstep(39.,39.2,a.y);c=mix(c,vec3(.022,.05,.026)*(.8+.4*n3),clamp(ro,0.,1.));
// the pale sheen that floodlit grass has. It goes in with the colour, because working out a shine for every lamp and every point is a third of the whole picture's work
float gz=1.-saturate(abs(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))));diffuseColor.rgb=c+uSheen*(1.+uWet*.6)*(.72+.75*gz*gz);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{float k=1.-smoothstep(12.,60.,length(vViewPosition));normal=normalize(normal+vec3(N.b-.5,0.,N.a-.5)*${hi ? '.42' : '.28'}*k);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{float g=1.-saturate(dot(normal,normalize(vViewPosition)));reflectedLight.directDiffuse*=.94+.42*g*g*g;}`)
  }
  const q = new THREE.Mesh(g, m); q.receiveShadow = true; return q
}
/** paint the turf and its grain on the graphics chip. Needed again if the device ever takes the 3D picture away and gives it back */
export function bakePitch(R: THREE.WebGLRenderer, pitch: THREE.Mesh) {
  const { u, hi } = (pitch.material as THREE.Material).userData, S = new THREE.Scene(), C = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), was = R.getRenderTarget()
  const paint = (w: number, h: number, frag: string, wrap: THREE.Wrapping) => {
    const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: 8 })
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)
    q.frustumCulled = false; S.add(q); R.setRenderTarget(t); R.render(S, C); S.remove(q); m.dispose(); q.geometry.dispose(); return t
  }
  u.uTurf.value = u.uGrain.value = null; const a = paint(hi ? 2048 : 1536, hi ? 1386 : 1040, TURF, THREE.ClampToEdgeWrapping), b = paint(1024, 1024, GRAIN, THREE.RepeatWrapping); R.setRenderTarget(was)
  u.uTurf.value = a.texture; u.uGrain.value = b.texture; pitch.userData.free = () => { a.dispose(); b.dispose() }
}

// ───────────────────────── goals ─────────────────────────
export class Goal {
  group = new THREE.Group(); private hit = { value: new THREE.Vector4(0, 0, 0, 0) }; private tm = { value: 0 }
  constructor(side: 1 | -1) {
    const w = new THREE.MeshStandardMaterial({ color: '#f6f7f8', roughness: 0.35 }), post = new THREE.CylinderGeometry(0.06, 0.06, 2.5, 12)
    for (const z of [-3.72, 3.72]) { const p = new THREE.Mesh(post, w); p.position.set(0, 1.25, z); p.castShadow = true; this.group.add(p) }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.56, 12), w); bar.rotation.x = Math.PI / 2; bar.position.y = 2.5; bar.castShadow = true; this.group.add(bar)
    const net = canvasTex(64, 64, g => { g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64) }, true)
    const m = new THREE.MeshBasicMaterial({ map: net, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, color: '#dfe6ee' })
    m.onBeforeCompile = s => { s.uniforms.uHit = this.hit; s.uniforms.uT = this.tm; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uHit;uniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
float dH=distance(position,uHit.xyz);float amp=uHit.w*exp(-uT*2.4)*(1.-exp(-uT*22.));transformed.x+=amp*exp(-dH*dH*.75)*(1.+.35*sin(uT*17.));transformed+=normal*.012*sin(position.z*3.+uT*2.)*0.;`) }
    const P: number[] = [], U: number[] = [], I: number[] = [], add = (f: (u: number, v: number) => [number, number, number], nu: number, nv: number, lu: number, lv: number) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); U.push(((i / nu) * lu) / 0.13, ((j / nv) * lv) / 0.13) } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i; I.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1) } }
    const sag = (u: number) => Math.sin(u * Math.PI) * 0.05
    add((u, v) => [1.98 + Math.sin(v * 3.1) * 0.06, v * 1.92, lerp(-3.66, 3.66, u)], 26, 9, 7.32, 1.95) // back
    add((u, v) => { const x = v * 1.98; return [x, 2.44 - Math.max(0, x - 0.9) * 0.48 - sag(v), lerp(-3.66, 3.66, u)] }, 26, 7, 7.32, 2.1) // roof
    for (const z of [-3.66, 3.66]) add((u, v) => { const x = u * 1.98; return [x, v * (2.44 - Math.max(0, x - 0.9) * 0.48), z] }, 7, 8, 1.98, 2.3)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals()
    this.group.add(new THREE.Mesh(g, m)); this.group.position.x = side * HL; this.group.scale.x = side
  }
  strike(y: number, z: number, v: number) { this.hit.value.set(1.9, y, z, clamp(v * 0.045, 0.1, 0.95)); this.tm.value = 0 }
  update(dt: number) { this.tm.value += dt }
}

// ───────────────────────── stands, crowd, lights ─────────────────────────
const ADS = ['GAFFER', 'NORTHSTAR AIR', 'PALMWAY', 'KORA BANK', 'ZENRI TYRES', 'VOLTA ENERGY', 'ISLE COLA', 'HARMATTAN TV']
/** rows of seats in a ground with one deck: 9 at the smallest, 22 at 20,000 seats, growing fastest where the ground is small */
export const smallRows = (cap: number) => Math.round(9 + 13 * Math.pow(clamp((cap - 1000) / 19000, 0, 1), 0.62))
export class Stadium {
  group = new THREE.Group(); goals: [Goal, Goal]; pitch: THREE.Mesh; private soft: THREE.Object3D[] = []
  private crowdU = { uT: { value: 0 }, uEx: { value: new THREE.Vector2(0.08, 0.08) }, uMap: { value: null as THREE.Texture | null }, uDim: { value: 0.62 } }
  private led: THREE.CanvasTexture; private led2: THREE.CanvasTexture; private screen: THREE.CanvasTexture; private sctx: CanvasRenderingContext2D
  private smoke: THREE.Mesh[] = []; private smokeA = 0; private onScreen = ''
  lampPos: THREE.Vector3[] = []
  ex = [0.08, 0.08]; private exT = [0.08, 0.08]
  constructor(public spec: StadiumSpec, q: Quality) {
    const r = makeRng(hash(spec.seed, 99)), G = this.group
    const tiers = spec.cap > 52000 ? 3 : spec.cap > 21000 ? 2 : 1, rad = tiers === 1 ? 3 : range(r, 9, 17), bowl = spec.cap > 38000 || rnd(r) < 0.4
    const roof = spec.cap > 12000, towers = spec.cap < 45000 || rnd(r) < 0.35, n = 128
    this.pitch = makePitch(spec, q.hi); G.add(this.pitch)
    this.goals = [new Goal(-1), new Goal(1)]; G.add(this.goals[0].group, this.goals[1].group)
    // surround
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 360).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#15181c' })); ground.position.y = -0.06; G.add(ground)
    // seating: a small ground gets its next rows after every one or two extensions, so the building work can be seen from the pitch
    const rows = tiers === 1 ? [smallRows(spec.cap)] : tiers === 2 ? [18, Math.round(clamp((spec.cap - 21000) / 1500, 12, 24))] : [18, 14, 26]
    const corner = (x: number, z: number, o: number) => !bowl && Math.abs(x) > HL + o * 0.42 && Math.abs(z) > HW + o * 0.42
    // the wall round the pitch wears the club's colour and name
    const wall = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(1024, 128, g => { const h = new THREE.Color(spec.home), sh = (k: number) => '#' + h.clone().multiplyScalar(k).getHexString(), lum = h.r * 0.2 + h.g * 0.7 + h.b * 0.1, a = g.createLinearGradient(0, 0, 0, 128); a.addColorStop(0, sh(0.5)); a.addColorStop(1, sh(0.2)); g.fillStyle = a; g.fillRect(0, 0, 1024, 128); g.fillStyle = lum > 0.4 ? 'rgba(16,20,30,.8)' : 'rgba(255,255,255,.62)'; g.fillRect(0, 8, 1024, 5); g.font = 'italic 800 74px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.5; g.translate(1024, 0); g.scale(-1, 1); g.fillText(spec.name.toUpperCase(), 512, 74, 900) }, true) })
    const conc = new THREE.MeshLambertMaterial({ color: '#4a4f57', side: THREE.DoubleSide }), dark = new THREE.MeshLambertMaterial({ color: '#1c1f25', side: THREE.DoubleSide })
    // the seating carries a painted crowd, so gaps between the animated supporters read as more people and not as empty plastic
    const seatT = canvasTex(512, 512, g => {
      const A = new THREE.Color(spec.seatA), rr = makeRng(7), SK = ['#f0c8a4', '#d9a27a', '#a8714a', '#6d4427', '#3f271a'], css = (h: string, k: number) => { const c = new THREE.Color(h).multiplyScalar(k); return '#' + c.getHexString() }
      g.fillStyle = '#0c0e12'; g.fillRect(0, 0, 512, 512)
      for (let y = 0; y < 20; y++) for (let x = 0; x < 32; x++) {
        const px = x * 16, py = y * 25.6; g.fillStyle = '#' + A.clone().multiplyScalar(0.2 + rnd(rr) * 0.1).getHexString(); g.fillRect(px + 2, py + 11, 12, 12); if (rnd(rr) > spec.fill) continue
        // drawn tall: the slope is seen from below and squashes them back to life size
        const v = rnd(rr), k = 0.2 + rnd(rr) * 0.22, cx = px + 8 + (rnd(rr) - 0.5) * 3, cy = py + 6 + rnd(rr) * 3; g.fillStyle = v < 0.6 ? css(spec.home, k) : v < 0.74 ? css(spec.home2, k) : v < 0.86 ? css('#e8e9ec', k) : css('#2a3040', k + 0.3); g.beginPath(); g.ellipse(cx, cy + 15, 6.4, 11, 0, 0, 7); g.fill(); g.fillStyle = css(SK[Math.floor(rnd(rr) * 5)], 0.34 + rnd(rr) * 0.16); g.beginPath(); g.ellipse(cx, cy, 3, 5.4, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(12,9,8,.85)'; g.beginPath(); g.ellipse(cx, cy - 2, 3, 4.6, 0, Math.PI, 0); g.fill()
      }
    }, true)
    const seat = new THREE.MeshLambertMaterial({ map: seatT, color: new THREE.Color(1.35, 1.35, 1.35), side: THREE.DoubleSide })
    let off = 8.6, y = 1.15; const seats: { off: number; y: number; row: number; tier: number }[] = []
    const prof: { o: number; y: number }[] = []
    rows.forEach((nr, t) => {
      const rise = [0.4, 0.52, 0.62][t], run = 0.8, y0 = y, o0 = off, p: [number, number][] = [[o0, y0]]
      for (let i = 0; i < nr; i++) seats.push({ off: o0 + 0.45 + i * run, y: y0 + i * rise + 0.05, row: i, tier: t })
      p.push([o0 + nr * run, y0 + nr * rise]); G.add(new THREE.Mesh(sweep(p, rad, n, [16, 16], corner), seat))
      G.add(new THREE.Mesh(sweep([[o0 - 0.02, y0 - 1.15], [o0 - 0.02, y0 + 0.75], [o0 + 0.18, y0 + 0.75]], rad, n, t ? [4, 4] : [16, 2.1], corner), t ? dark : wall))
      const topO = o0 + nr * run, topY = y0 + nr * rise; prof.push({ o: topO, y: topY })
      if (t < rows.length - 1) { // concourse, then the next deck hangs over it
        G.add(new THREE.Mesh(sweep([[topO, topY], [topO + 1.2, topY], [topO + 1.2, topY + 3.6]], rad, n, [6, 6], corner), dark))
        off = topO - 3.2; y = topY + 3.4; G.add(new THREE.Mesh(sweep([[off, y - 1.1], [topO + 1.2, topY + 3.0]], rad, n, [6, 6], corner), dark))
      } else G.add(new THREE.Mesh(sweep([[topO, topY], [topO + 0.1, topY + 2.6], [topO + 6, topY + 2.6], [topO + 7.5, 0]], rad, n, [6, 6], corner), dark))
    })
    const top = prof[prof.length - 1], H = top.y
    // glazed boxes strip between the decks
    if (tiers > 1) { const b = new THREE.MeshBasicMaterial({ color: '#ffdca6', map: canvasTex(256, 16, g => { g.fillStyle = '#0a0c10'; g.fillRect(0, 0, 256, 16); for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(255,220,170,${0.12 + ((i * 7) % 5) * 0.07})`; g.fillRect(i * 16 + 2, 3, 12, 10) } }, true), side: THREE.DoubleSide }); G.add(new THREE.Mesh(sweep([[prof[0].o + 1.05, prof[0].y + 0.9], [prof[0].o + 1.05, prof[0].y + 2.6]], rad, n, [24, 1.7], corner), b)) }
    // roof
    if (roof) {
      const o1 = top.o + 6, inner = Math.max(9, top.o - (tiers === 1 ? 8 : 17)), y1 = H + 9 + tiers * 1.6
      const rm = new THREE.MeshLambertMaterial({ color: '#23272e', side: THREE.DoubleSide })
      const skip = (x: number, z: number, o: number) => corner(x, z, o) || (tiers === 1 && z > 30 && false)
      G.add(new THREE.Mesh(sweep([[o1, y1 - 2.4], [inner + 1, y1], [inner, y1 - 0.4], [inner + 1.2, y1 - 1]], rad, n, [8, 8], skip), rm))
      // the underside, which is what you see from the gantry: steel ribs, rows of lights and a wash of the club's colour along the back
      const deep = Math.hypot(o1 - inner - 1.2, 2.4), under = canvasTex(256, 256, g => {
        const a = g.createLinearGradient(0, 0, 0, 256), hc = new THREE.Color(spec.home), t = (k: number, b: number) => '#' + hc.clone().multiplyScalar(k).add(new THREE.Color(b * 0.8, b * 0.95, b * 1.25)).getHexString(); a.addColorStop(0, t(0.2, 0.02)); a.addColorStop(0.35, t(0.05, 0.02)); a.addColorStop(1, t(0.02, 0.055)); g.fillStyle = a; g.fillRect(0, 0, 256, 256)
        g.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 7, 256); g.fillStyle = 'rgba(190,205,235,.16)'; for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 7, 0, 2, 256); g.fillStyle = 'rgba(0,0,0,.3)'; for (const y of [70, 150, 226]) g.fillRect(0, y, 256, 4)
        for (const [y, w, k] of [[112, 26, 0.75], [190, 30, 1]]) for (let i = 0; i < 4; i++) { const cx = i * 64 + 36, b = g.createRadialGradient(cx, y, 0, cx, y, 34); b.addColorStop(0, `rgba(225,235,255,${0.42 * k})`); b.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = b; g.fillRect(cx - 34, y - 34, 68, 68); g.fillStyle = `rgba(250,252,255,${0.95 * k})`; g.fillRect(cx - w / 2, y - 3, w, 6) }
      }, true), um = new THREE.MeshBasicMaterial({ map: under, side: THREE.DoubleSide })
      G.add(new THREE.Mesh(sweep([[inner + 1.2, y1 - 1], [o1, y1 - 3.4]], rad, n, [26, deep], skip), um))
      const rg: [number, number, number, number][] = []; ring(top.o + 3, rad, 40, rg); const col = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.22, y1 - H + 3, 6), conc, 40), mt = new THREE.Matrix4(); let ci = 0
      for (let i = 0; i < 40; i++) if (!corner(rg[i][0], rg[i][1], top.o)) col.setMatrixAt(ci++, mt.makeTranslation(rg[i][0], (y1 + H) / 2 - 1.5, rg[i][1])); col.count = ci; G.add(col)
      // rim: a bright line and the lamp clusters
      G.add(new THREE.Mesh(sweep([[inner - 0.02, y1 - 0.45], [inner - 0.02, y1 - 0.15]], rad, n, [8, 1], skip), new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.home).lerp(new THREE.Color('#ffffff'), 0.35), side: THREE.DoubleSide })))
      const lr: [number, number, number, number][] = []; ring(inner - 0.1, rad, 36, lr); if (!towers) for (let i = 0; i < 36; i++) if (Math.abs(lr[i][1]) > 20 && !corner(lr[i][0], lr[i][1], inner)) this.lampPos.push(new THREE.Vector3(lr[i][0], y1 - 0.9, lr[i][1]))
    }
    const lampT = canvasTex(64, 64, g => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.16, 'rgba(245,250,255,.85)'); a.addColorStop(0.4, 'rgba(200,220,255,.16)'); a.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64) })
    if (towers || !this.lampPos.length) {
      const hT = Math.max(34, H + (roof ? 19 : 14)), bank = new THREE.MeshLambertMaterial({ color: '#2b3038' })
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (HL + Math.min(26, top.o + 4)), z = sz * (HW + Math.min(24, top.o + 3)); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, hT, 8), bank); p.position.set(x, hT / 2, z); G.add(p)
        const f = new THREE.Group(); f.position.set(x, hT, z); f.lookAt(0, 6, 0); const fr = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.6, 0.3), bank); f.add(fr)
        const pts = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 24), m = new THREE.Matrix4(); for (let i = 0; i < 24; i++) pts.setMatrixAt(i, m.makeTranslation(((i % 6) - 2.5) * 1.02, (Math.floor(i / 6) - 1.5) * 1.08, 0.18)); f.add(pts); G.add(f); this.lampPos.push(new THREE.Vector3(x, hT, z))
      }
    }
    if (q.glow) for (const p of this.lampPos) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: this.lampPos.length > 6 ? 0.85 : 1, toneMapped: false })); s.position.copy(p).multiplyScalar(0.995); const k = this.lampPos.length > 6 ? 5.5 : 21; s.scale.set(k, k, 1); G.add(s) }
    // light shafts
    if (q.glow) { const ct = canvasTex(4, 128, g => { const a = g.createLinearGradient(0, 0, 0, 128); a.addColorStop(0, 'rgba(205,220,255,.16)'); a.addColorStop(0.5, 'rgba(190,210,255,.04)'); a.addColorStop(1, 'rgba(180,205,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 4, 128) }); for (const p of this.lampPos.filter((_, i) => this.lampPos.length < 6 || i % 3 === 0)) { const l = 34, c = new THREE.Mesh(new THREE.ConeGeometry(this.lampPos.length > 6 ? 5 : 11, l, 14, 1, true), new THREE.MeshBasicMaterial({ map: ct, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.55 })); c.geometry.translate(0, -l / 2, 0); c.position.copy(p); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-p.x * 0.7, -p.y, -p.z * 0.7).normalize()); G.add(c); this.soft.push(c) } }
    // ribbon boards
    const board = (w: number, list: string[], hue: string) => canvasTex(w, 64, g => { const cell = w / list.length; list.forEach((t, i) => { const d = i % 2 === 0; g.fillStyle = d ? '#0b0e16' : hue; g.fillRect(i * cell, 0, cell, 64); g.fillStyle = d ? '#f3f6ff' : '#ffffff'; g.font = 'italic 800 40px "Barlow Condensed", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(t, i * cell + cell / 2, 35, cell - 16); g.fillStyle = hue; g.fillRect(i * cell, 0, 5, 64) }) }, true)
    const hc = '#' + new THREE.Color(spec.home).multiplyScalar(0.85).getHexString()
    this.led = board(2048, [ADS[0], ...[1, 2, 3, 4, 5].map(i => ADS[1 + ((i + Math.floor(rnd(r) * 7)) % 7)])], hc); this.led2 = board(2048, [spec.name.toUpperCase(), ADS[0], spec.name.toUpperCase(), ADS[5]], hc)
    this.led2.repeat.x = -1; const lm = new THREE.MeshBasicMaterial({ map: this.led, side: THREE.DoubleSide, color: '#c9ced8' }), lb = new THREE.MeshLambertMaterial({ color: '#0c0e12' })
    const bd = (x: number, z: number, len: number, ry: number) => { const g = new THREE.PlaneGeometry(len, 0.92), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / 34); const a = new THREE.Mesh(g, lm); a.position.set(x, 0.5, z); a.rotation.y = ry; a.rotation.order = 'YXZ'; a.rotation.x = -0.1; G.add(a); const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.12), lb); b.position.set(x - Math.sin(ry) * 0.12, 0.46, z - Math.cos(ry) * 0.12); b.rotation.y = ry; G.add(b) }
    bd(0, -HW - 4.4, 2 * HL + 4, 0); bd(0, HW + 6.8, 2 * HL + 4, Math.PI); for (const s of [-1, 1]) for (const z of [-21, 21]) bd(s * (HL + 4.6), z, 26, s > 0 ? -Math.PI / 2 : Math.PI / 2)
    if (tiers > 1) { const o = prof[0].o - 3.25, g = sweep([[o, prof[0].y + 2.35], [o, prof[0].y + 3.45]], rad, n, [52, 1.1], corner); G.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.led2, side: THREE.DoubleSide, color: '#aab0bd' }))) }
    // big screens
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 288; this.sctx = sc.getContext('2d')!; this.screen = new THREE.CanvasTexture(sc); this.screen.colorSpace = THREE.SRGBColorSpace; this.screen.generateMipmaps = false; this.screen.minFilter = THREE.LinearFilter
    if (spec.cap > 9000) for (const s of [-1, 1]) { const g = new THREE.Group(), f = new THREE.Mesh(new THREE.BoxGeometry(13.4, 7.9, 0.4), dark), p = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 7.2), new THREE.MeshBasicMaterial({ map: this.screen, color: '#c8ccd4' })); p.position.z = 0.22; g.add(f, p); g.position.set(s * (HL + top.o * 0.72), H + 4.8, -(HW + top.o * 0.72)); g.lookAt(0, 4, 0); G.add(g) }
    // dugouts, tunnel, photographers
    const glass = new THREE.MeshLambertMaterial({ color: '#9fb4c8', transparent: true, opacity: 0.28 })
    for (const s of [-1, 1]) { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 1.2), new THREE.MeshLambertMaterial({ color: s < 0 ? spec.home : spec.away })); b.position.y = 0.35; const rf = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 9.4, 14, 1, true, 0, Math.PI * 0.62), glass); rf.material.side = THREE.DoubleSide; rf.rotation.z = Math.PI / 2; rf.position.y = 0.55; g.add(b, rf); g.position.set(s * 13, 0, -HW - 6.6); G.add(g) }
    const tun = new THREE.Mesh(new THREE.BoxGeometry(5, 2.7, 5), new THREE.MeshLambertMaterial({ color: new THREE.Color(spec.home).multiplyScalar(0.45) })); tun.position.set(0, 1.35, -HW - 9.6); G.add(tun)
    const mouth = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.3), new THREE.MeshBasicMaterial({ map: canvasTex(128, 64, g => { g.fillStyle = '#07080c'; g.fillRect(0, 0, 128, 64); const a = g.createRadialGradient(64, 40, 0, 64, 40, 46); a.addColorStop(0, 'rgba(255,240,214,.95)'); a.addColorStop(0.3, 'rgba(255,226,180,.42)'); a.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 64); g.fillStyle = 'rgba(6,8,12,.75)'; g.beginPath(); g.moveTo(0, 64); g.lineTo(44, 48); g.lineTo(84, 48); g.lineTo(128, 64); g.fill() }) })); mouth.position.set(0, 1.18, -HW - 7.08); G.add(mouth)
    // corner flags
    const flag = new THREE.MeshLambertMaterial({ color: spec.home, side: THREE.DoubleSide }), pole = new THREE.MeshLambertMaterial({ color: '#f4e04d' }); for (const x of [-HL, HL]) for (const z of [-HW, HW]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), pole); p.position.set(x, 0.75, z); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), flag); f.position.set(x + 0.21 * Math.sign(-x), 1.32, z); G.add(p, f) }
    this.crowd(seats, rad, q, bowl, corner, spec, r)
    if (q.glow && spec.cap > 15000) this.makeSmoke(spec, r)
    // night sky dome
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){float h=clamp(v.y,0.,1.);vec3 c=mix(vec3(.052,.074,.125),vec3(.005,.009,.026),pow(h,.42));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); G.add(sky)
    // the stands behind the people, and the sky behind everything, come last, so that what is hidden anyway is never coloured in
    sky.renderOrder = 0.3; G.traverse(o => { const m = (o as THREE.Mesh).material; if (m === seat || m === dark || m === conc) o.renderOrder = 0.2 })
    this.drawScreen(0, 0, '00:00', 'HOM', 'AWY')
  }
  private crowd(seats: { off: number; y: number; row: number; tier: number }[], rad: number, q: Quality, _bowl: boolean, corner: (x: number, z: number, o: number) => boolean, spec: StadiumSpec, r: { s: number }) {
    const all: number[] = [], rg: [number, number, number, number][] = []
    for (const s of seats) { const L = ring(s.off, rad, 8, rg), n = Math.floor(L / 1.95); ring(s.off, rad, n, rg); for (let i = 0; i < n; i++) { const [x, z, nx, nz] = rg[i]; if (corner(x, z, s.off - 0.5)) continue; if (z < 0 && Math.abs(x) < 3 && s.tier === 0 && s.row < 5) continue; if (i % 13 === 0) continue; if (z > HW + 2 && rnd(r) < 0.45) continue; all.push(x, s.y, z, nx, nz) } }
    const N = all.length / 5, want = Math.min(q.crowd, Math.floor(N * spec.fill)), step = N / want, block: number[][] = Array.from({ length: 14 }, () => [])
    const pos = new Float32Array(want * 4), nrm = new Float32Array(want * 2), cel = new Float32Array(want * 3), colr = new Float32Array(want * 3)
    const hA = new THREE.Color(spec.home), hB = new THREE.Color(spec.home2), aw = new THREE.Color(spec.away), wh = new THREE.Color('#e8e9ec'), c = new THREE.Color()
    // when the phone draws fewer people than there are seats, each one is drawn slightly wider so the stand still looks full
    const wide = clamp(Math.sqrt((N * spec.fill) / want), 1, 2.1)
    for (let i = 0; i < want; i++) {
      const k = Math.min(N - 1, Math.floor((i + rnd(r)) * step)) * 5, x = all[k], z = all[k + 2], away = x > HL - 4 && z < -10 && z > -44
      pos[i * 4] = x + (rnd(r) - 0.5) * 0.1; pos[i * 4 + 1] = all[k + 1]; pos[i * 4 + 2] = z; pos[i * 4 + 3] = rnd(r)
      nrm[i * 2] = -all[k + 3]; nrm[i * 2 + 1] = -all[k + 4]
      cel[i * 3] = Math.floor(rnd(r) * 16); cel[i * 3 + 1] = away ? 1 : 0; cel[i * 3 + 2] = (0.9 + rnd(r) * 0.2) * (1 + (wide - 1) * 0.55)
      const v = rnd(r) * (z > HL ? 1 : 0.97); if (away) c.copy(aw).lerp(wh, v > 0.75 ? 0.8 : 0); else if (v < 0.62) c.copy(hA); else if (v < 0.76) c.copy(hB); else if (v < 0.86) c.copy(wh); else c.setHSL(rnd(r), 0.25, 0.2 + rnd(r) * 0.2)
      const d = 0.7 + rnd(r) * 0.45; colr[i * 3] = c.r * d; colr[i * 3 + 1] = c.g * d; colr[i * 3 + 2] = c.b * d
      block[Math.floor((Math.atan2(z / HW, x / HL) / (Math.PI * 2) + 0.5) * 13.999)].push(i)
    }
    const m = new THREE.ShaderMaterial({
      uniforms: this.crowdU, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iPos;attribute vec2 iN;attribute vec3 iC;attribute vec3 iCol;uniform float uT;uniform vec2 uEx;varying vec2 vUv;flat varying vec3 vC,vS;varying float vL;
void main(){float ex=iC.y>.5?uEx.y:uEx.x;float ph=iPos.w*6.283;float up=step(iPos.w*.98+.01,ex);float wave=.5+.5*sin(uT*(5.+iPos.w*2.)+ph);
vec3 f=vec3(iN.x,0.,iN.y);vec3 rt=normalize(vec3(f.z,0.,-f.x));vec3 toC=normalize(cameraPosition-iPos.xyz);float back=step(dot(toC.xz,iN),-.12);
float row=back>.5?0.:(up>.5?(wave>.52?2.:1.):3.);
float bob=up*abs(sin(uT*(4.6+iPos.w)+ph))*.24+(1.-up)*sin(uT*.9+ph)*.012;
float w=1.95*1.04,h=1.08*iC.z;vec3 p=iPos.xyz+rt*position.x*w*(back>.5?-1.:1.)+vec3(0.,position.y*h+.06+up*.16+bob,0.)-f*position.y*.10;
vUv=uv;vS=vec3(iPos.w,row,ex);vC=iCol;vL=.44+.62*smoothstep(27.,2.,iPos.y)+.1*up;gl_Position=distance(cameraPosition,iPos.xyz)<7.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform sampler2D uMap;uniform float uDim,uT;varying vec2 vUv;flat varying vec3 vC,vS;varying float vL;
void main(){float sx=vUv.x*3.,ci=clamp(floor(sx),0.,2.),fx=sx-ci;float hs=fract(sin((vS.x+ci*.317)*917.13)*4375.5);if(hs>.965)discard;float cell=floor(hs*16.);float jy=fract(hs*37.)*.10;
vec2 fw=max(abs(dFdx(vUv)),abs(dFdy(vUv)))*vec2(192.,96.);float lod=log2(max(max(fw.x,fw.y),1.));
// a phone taken out for a picture: one bright frame somewhere in the stand, many more when something has happened
float fl=fract(sin((vS.x+ci*.71)*613.7+floor(uT*9.+hs*9.)*12.989)*43758.5);vec2 fp=(vec2(fx,vUv.y)-vec2(.5,.74))*vec2(1.,1.7);float flash=step(.99987-vS.z*.0032,fl)*smoothstep(.5,.0,length(fp));
// far away the picture of the next fan along would run into this one, so the edge is left out
float ed=clamp(exp2(lod)*.022,.03,.13);if(flash<.02&&(fx<ed||fx>1.-ed))discard;
vec2 q=vec2((cell+.03+fx*.94)/16.,(vS.y+clamp(vUv.y*1.09-jy,0.,.985)+.004)/4.);vec4 t=textureGrad(uMap,q,dFdx(vUv)*vec2(3./16.,.25),dFdy(vUv)*vec2(3./16.,.25));if(flash<.02&&t.a<max(.06,.42-lod*.135))discard;
float cm=fract(hs*91.);vec3 vCC=cm>.80?vec3(.75):cm>.70?vec3(.05,.06,.09):vC*(.72+cm*.5);float k=clamp((min(t.r,t.b)-t.g)*2.6,0.,1.);float l=max(t.r,t.b);vec3 c=mix(t.rgb*t.rgb*.95,vCC*(.16+l*l*1.05),k);
// the light comes from above: heads and shoulders catch it, laps are in the shade of the row in front
c*=mix(.42,1.14,smoothstep(.12,.72,vUv.y));gl_FragColor=vec4(c*uDim*vL+flash*vec3(2.6,2.8,3.2),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    })
    // One block of the stand at a time: what the camera has its back to is left alone, and that is most of the people most of the time
    const quad = new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3), uv = new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2), blocks: THREE.Mesh[] = []
    for (const L of block) if (L.length) {
      const g = new THREE.InstancedBufferGeometry(), part = (a: Float32Array, k: number) => { const o = new Float32Array(L.length * k); L.forEach((i, j) => { for (let c = 0; c < k; c++) o[j * k + c] = a[i * k + c] }); return new THREE.InstancedBufferAttribute(o, k) }
      g.setAttribute('position', quad); g.setAttribute('uv', uv); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iPos', part(pos, 4)); g.setAttribute('iN', part(nrm, 2)); g.setAttribute('iC', part(cel, 3)); g.setAttribute('iCol', part(colr, 3)); g.instanceCount = L.length
      const box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of L) box.expandByPoint(v.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2])); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 2.4
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; blocks.push(mesh); this.group.add(mesh)
    }
    tex('crowd', false).then(t => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; this.crowdU.uMap.value = t; for (const b of blocks) b.visible = true })
  }
  private makeSmoke(spec: StadiumSpec, r: { s: number }) {
    const t = canvasTex(128, 128, g => { for (let i = 0; i < 46; i++) { const x = 64 + (rnd(r) - 0.5) * 70, y = 64 + (rnd(r) - 0.5) * 70, s = 10 + rnd(r) * 24, a = g.createRadialGradient(x, y, 0, x, y, s); a.addColorStop(0, 'rgba(255,255,255,.10)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128) } })
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color(spec.home).lerp(new THREE.Color('#ffffff'), 0.55) })); m.userData = { p: rnd(r), x: -HL - 16 + rnd(r) * 6, z: (rnd(r) - 0.5) * 26, s: rnd(r) }; m.renderOrder = 5; this.smoke.push(m); this.soft.push(m); this.group.add(m) }
  }
  drawScreen(a: number, b: number, clock: string, hn: string, an: string, msg = '') {
    const key = [a, b, clock, hn, an, msg].join('|'); if (key === this.onScreen) return; this.onScreen = key // painting it and handing it to the graphics chip costs a frame, so only when it says something new
    const g = this.sctx; g.fillStyle = '#070a12'; g.fillRect(0, 0, 512, 288); const gr = g.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, this.spec.home); gr.addColorStop(0.45, '#0a0d16'); gr.addColorStop(0.55, '#0a0d16'); gr.addColorStop(1, this.spec.away); g.fillStyle = gr; g.globalAlpha = 0.55; g.fillRect(0, 0, 512, 288); g.globalAlpha = 1
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
    if (msg) { g.font = 'italic 900 118px "Barlow Condensed", Arial'; g.fillText(msg, 256, 150, 480) } else { g.font = '800 58px "Barlow Condensed", Arial'; g.fillText(hn, 100, 92); g.fillText(an, 412, 92); g.font = '900 120px "Barlow Condensed", Arial'; g.fillText(`${a}-${b}`, 256, 148); g.font = '700 44px "Barlow Condensed", Arial'; g.fillText(clock, 256, 244) }
    this.screen.needsUpdate = true
  }
  /** how loud each end is being, 0..1; decays back to a murmur */
  excite(side: 0 | 1, v: number) { this.exT[side] = Math.max(this.exT[side], v) }
  flare(v: number) { this.smokeA = Math.max(this.smokeA, v) }
  update(t: number, dt: number, cam: THREE.Camera) {
    const u = this.crowdU; u.uT.value = t
    for (const i of [0, 1]) { this.ex[i] += (this.exT[i] - this.ex[i]) * Math.min(1, dt * 3.5); this.exT[i] += (0.07 - this.exT[i]) * Math.min(1, dt * 0.16) }
    u.uEx.value.set(this.ex[0], this.ex[1]); this.led.offset.x = (t * 0.012) % 1; this.led2.offset.x = (-t * 0.008) % 1
    this.goals[0].update(dt); this.goals[1].update(dt); this.smokeA = Math.max(0.22, this.smokeA - dt * 0.03)
    for (const m of this.smoke) { const d = m.userData, k = (t * 0.035 + d.p) % 1; m.position.set(d.x + k * 7, 5 + k * 24, d.z + Math.sin(t * 0.2 + d.p * 9) * 3); const s = 8 + k * 20; m.scale.set(s, s, 1); m.quaternion.copy(cam.quaternion); (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.55 * this.smokeA } }
  /** light shafts and drifting smoke, off when the device cannot spare them */
  haze(on: boolean) { for (const m of this.soft) m.visible = on }
  dispose() { this.pitch.userData.free?.(); this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const a = m.material as THREE.Material | THREE.Material[]; (Array.isArray(a) ? a : a ? [a] : []).forEach(x => { (x as any).map?.dispose?.(); x.dispose() }) }) }
}
