import * as THREE from 'three'
import { loadPack } from './assets'
import { Animator, idleActor, type Actor } from './anim'
import { FrameLog, NA, newSample } from './frames'
import { type Human, type Kit, makeHuman, numberEdge, numberSheet } from './human'
import type { Look } from './identity'
import { Beat } from './beat'
import { Sharp, range } from './sharp'
import { bakePitch, QUALITY, type Quality, Stadium, type StadiumSpec } from './stadium'
import { angDiff, clamp, lerp, smooth } from '../core/math'

export type CamMode = 'broadcast' | 'tactical' | 'sideline' | 'goal' | 'ball' | 'player'
export const CAMS: { k: CamMode; name: string }[] = [{ k: 'broadcast', name: 'Broadcast' }, { k: 'tactical', name: 'Tactical' }, { k: 'sideline', name: 'Sideline' }, { k: 'goal', name: 'Behind goal' }, { k: 'ball', name: 'Follow ball' }, { k: 'player', name: 'Player' }]
export interface Cast { key: string; name: string; num: number; look: Look; foot: 0 | 1; gk: boolean; boots: string; capt?: boolean }
export interface ViewSetup { stadium: StadiumSpec; quality: string; kits: [Kit, Kit]; gk: [Kit, Kit]; cast: [Cast[], Cast[]]; refLook: Look }

/** the look of the broadcast: the film curve, then a little more colour and bite, cool in the shade and warm in the light. Part of drawing each point, so it costs no extra pass over the picture */
const GRADE = `vec3 CustomToneMapping(vec3 color){vec3 c=ACESFilmicToneMapping(color);c=max(vec3(0.),mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.08));vec3 g=sqrt(c);g=mix(g,g*g*(3.-2.*g),.26);g+=(1.-g)*g*vec3(-.012,.0,.022)*(1.-2.*g);return g*g;}`
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\([^}]*}/, GRADE)

const ballMat = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.34, emissive: '#ffffff', emissiveIntensity: 0.12 })
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=normalize(position);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <map_fragment>', `
{vec3 n=normalize(vL);float g=1.618034;float best=-1.,sec=-1.;vec3 bc=vec3(0.);for(int i=0;i<12;i++){int k=i/4;float a=(i%2==0)?1.:-1.,b=((i/2)%2==0)?g:-g;vec3 v=k==0?vec3(0.,a,b):k==1?vec3(a,b,0.):vec3(b,0.,a);float d=dot(n,normalize(v));if(d>best){sec=best;best=d;bc=normalize(v);}else if(d>sec)sec=d;}
float seam=1.-smoothstep(.004,.018,best-sec);vec3 t=normalize(cross(bc,vec3(.31,.72,.62)));vec3 u=cross(bc,t);float an=atan(dot(n,t),dot(n,u));float star=smoothstep(.02,-.02,acos(best)-(.26+.10*cos(an*5.)));vec3 c=mix(vec3(.90,.91,.93),vec3(.06,.07,.20),star);c=mix(c,vec3(.75,.06,.14),smoothstep(.02,-.02,acos(best)-(.11+.05*cos(an*5.))));diffuseColor.rgb=mix(c,vec3(.45),seam*.6);}`) }
  return m
}
const FR = new THREE.Frustum(), MT = new THREE.Matrix4(), MX = new THREE.Matrix4(), SP = new THREE.Sphere(new THREE.Vector3(), 1.6), EASE = [1, 1.5, 2.2]
const V = new THREE.Vector3(), W = new THREE.Vector3(), WHITE = new THREE.Color('#fff')

/** a pale streak behind a ball that has really been hit, so that a shot can be followed on a small screen */
class Streak {
  private n = 14; private P = new Float32Array(this.n * 6); private A = new Float32Array(this.n * 2); private g = new THREE.BufferGeometry(); private a = new Float32Array(9); private b = new Float32Array(9); private d = new THREE.Vector3(); private s = new THREE.Vector3(); mesh: THREE.Mesh
  constructor() {
    const I: number[] = []; for (let i = 0; i < this.n - 1; i++) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    this.g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); this.g.setAttribute('al', new THREE.BufferAttribute(this.A, 1)); this.g.setIndex(I)
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float al;varying float v;void main(){v=al;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(.95,.98,1.,v);}' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4
  }
  update(L: FrameLog, t: number, cam: THREE.Vector3, size: number) {
    const { a, b, d, s, P, A, n } = this; let on = false, live = true; L.ball(t, a)
    for (let i = 0; i < n; i++) {
      L.ball(Math.max(L.first + 0.02, t - (i + 1) * 0.02), b); d.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const v = d.length() / 0.02; if (v > 55) live = false // the picture was cut here
      s.set(cam.x - a[0], cam.y - a[1], cam.z - a[2]).cross(d).normalize().multiplyScalar(size * 0.92 * (1 - i / n)); const al = live ? smooth(13, 27, v) * 0.42 * Math.pow(1 - i / (n - 1), 1.4) : 0; if (al > 0.01) on = true
      for (const k of [0, 1]) { const o = (i * 2 + k) * 3, q = k ? 1 : -1; P[o] = a[0] + s.x * q; P[o + 1] = a[1] + s.y * q; P[o + 2] = a[2] + s.z * q; A[i * 2 + k] = al } a.set(b)
    }
    this.mesh.visible = on; if (on) { this.g.attributes.position.needsUpdate = true; this.g.attributes.al.needsUpdate = true }
  }
}

export class MatchView {
  R: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 0.3, 700)
  stadium!: Stadium; men: (Human | null)[] = []; log = new FrameLog(18); an!: Animator
  private setup!: ViewSetup; private ball!: THREE.Mesh; private streak = new Streak(); private ring!: THREE.Mesh; private ringA = 0; private sun!: THREE.DirectionalLight; private blobs!: THREE.InstancedMesh; private q!: Quality
  private pos = new THREE.Vector3(0, 18, 60); private tgt = new THREE.Vector3(); private fov = 30; private wall = 0; private actor: Actor[] = []; private samp = Array.from({ length: NA }, newSample); private b = new Float32Array(9)
  private spare = new Map<string, Human>(); private vis: string[] = []; mode: CamMode = 'broadcast'; private snap = true
  /** a temporary camera chosen by the match director: close-ups and replay angles */
  special: null | { kind: 'close' | 'goalcam' | 'low' | 'high' | 'reverse' | 'behind' | 'pen'; who?: number; side?: number; t: number } = null
  private yawS = new Float32Array(NA); lift = 0; side = 0
  constructor(public canvas: HTMLCanvasElement) {
    this.R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })
    this.R.toneMapping = THREE.CustomToneMapping; this.R.toneMappingExposure = 1.22; this.R.outputColorSpace = THREE.SRGBColorSpace
  }
  async build(s: ViewSetup, progress: (p: number, t: string) => void, step = 1 / 60) {
    this.beat = new Beat(s.quality === 'saver', step)
    this.setup = s; const q = (this.q = QUALITY[s.quality] ?? QUALITY.balanced)
    const [lo, first, hi] = range(q.px, window.devicePixelRatio || 1, (this.canvas.clientWidth || 1) * (this.canvas.clientHeight || 1)); this.sharp = new Sharp(lo, hi, first, this.beat.goal); this.recall(); this.R.setPixelRatio(this.sharp.px); this.moving = this.R.shadowMap.enabled = q.shadows > 0; this.R.shadowMap.type = THREE.PCFShadowMap
    progress(0.05, 'Opening the turnstiles')
    const pk = await loadPack(); this.an = new Animator(pk); await (document as any).fonts?.ready
    this.stadium = new Stadium(s.stadium, q); this.scene.add(this.stadium.group); const bake = () => bakePitch(this.R, this.stadium.pitch); bake(); this.canvas.addEventListener('webglcontextrestored', bake); progress(0.3, 'Filling the stands')
    this.scene.add(new THREE.HemisphereLight('#c4d4ff', '#2c4424', 1.05))
    this.sun = new THREE.DirectionalLight('#fff8ee', 2.5); this.scene.add(this.sun, this.sun.target)
    const f = new THREE.DirectionalLight('#dbe7ff', 1.35); f.position.set(46, 40, 44); this.scene.add(f); const g = new THREE.DirectionalLight('#cfdcff', 0.8); g.position.set(-50, 36, 40); this.scene.add(g)
    if (q.shadows) { const c = this.sun.shadow; this.sun.castShadow = true; c.mapSize.set(q.map, q.map); const o = c.camera; o.left = -26; o.right = 26; o.top = 24; o.bottom = -24; o.near = 10; o.far = 130; c.bias = -0.0008; c.normalBias = 0.03; c.intensity = 0.72 }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.112, 24, 16), ballMat()); this.ball.castShadow = true; this.scene.add(this.ball, this.streak.mesh)
    // soft contact + the pale crossed shadows floodlights throw
    const bt = document.createElement('canvas'); bt.width = bt.height = 64; const x = bt.getContext('2d')!, a = x.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(0,0,0,1)'); a.addColorStop(0.45, 'rgba(0,0,0,.5)'); a.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = a; x.fillRect(0, 0, 64, 64)
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bt), transparent: true, depthWrite: false, opacity: q.shadows ? 0.22 : 0.3, color: '#000' }), (NA + 1) * 5); this.blobs.frustumCulled = false; this.blobs.renderOrder = 1; this.scene.add(this.blobs)
    // a soft ring in his team's colour under the man on the ball
    const rt = document.createElement('canvas'); rt.width = rt.height = 128; const y = rt.getContext('2d')!; for (const [w, al] of [[15, 0.16], [9, 0.3], [4, 1]]) { y.lineWidth = w; y.strokeStyle = `rgba(255,255,255,${al})`; y.beginPath(); y.arc(64, 64, 52, 0, 7); y.stroke() }
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rt), transparent: true, depthWrite: false, toneMapped: false })); this.ring.renderOrder = 2; this.ring.visible = false; this.scene.add(this.ring)
    this.men = new Array(NA).fill(null)
    let n = 0; const tot = s.cast[0].length + s.cast[1].length
    for (const t of [0, 1] as const) {
      const sheet = numberSheet(s.cast[t].map(c => ({ num: c.num, name: c.name })), s.kits[t].num, numberEdge(s.kits[t])), gks = numberSheet(s.cast[t].map(c => ({ num: c.num, name: c.name })), s.gk[t].num, 'rgba(0,0,0,0)')
      for (let i = 0; i < s.cast[t].length; i++) { const c = s.cast[t][i]; const h = await makeHuman(pk, c.look, c.gk ? s.gk[t] : s.kits[t], c.gk ? gks : sheet, i, { hi: q.hi, boots: c.boots, capt: c.capt, stand: true }); (h.mesh.material as THREE.Material).userData.u.uRim.value = 1.5; this.spare.set(t + ':' + i, h); progress(0.35 + (0.6 * ++n) / tot, 'Players in the tunnel') }
    }
    // The referee wears black unless a team plays in something close to it, then the first bright colour that nobody on the pitch has on
    const rgb = (h: string) => new THREE.Color(h).toArray().map(v => Math.sqrt(v)), gap = (h: string) => Math.min(...[...s.kits, ...s.gk].map(k => { const a = rgb(h), b = rgb(k.a); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }))
    const tops = ['#0d0e12', '#e9d820', '#59c2ee', '#ef6a1f', '#d43a8c'], shirt = tops.find(h => gap(h) > 0.45) ?? tops.sort((a, b) => gap(b) - gap(a))[0]
    const rs = numberSheet([], '#fff', '#fff'); const r = await makeHuman(pk, s.refLook, { a: shirt, b: shirt, c: shirt === '#0d0e12' ? '#e8d21d' : '#0d0e12', pat: 0, shorts: '#0d0e12', socks: '#0d0e12', num: '#fff' }, rs, 24, { boots: '#111', stand: true }); this.men[22] = r; this.scene.add(r.group)
    for (let i = 0; i < NA; i++) this.actor.push(idleActor(i))
    this.resize(); progress(0.97, 'Kick-off')
    // everyone who may play today is made ready now, the bench as well: the first sight of a man must not cost a hiccup in the middle of a move
    const bench = [...this.spare.values()]; for (const h of bench) { h.setLod(1); this.scene.add(h.group) } for (const px of [1, 999]) { for (const h of [...bench, r]) h.setTall(px); await this.R.compileAsync(this.scene, this.cam) } for (const h of bench) this.scene.remove(h.group)
  }
  /** who is standing in each of the 22 places right now */
  lineup(refs: number[]) {
    refs.forEach((r, i) => { const k = (i < 11 ? '0:' : '1:') + r; if (this.vis[i] === k) return; const old = this.men[i]; if (old) this.scene.remove(old.group); const h = this.spare.get(k) ?? null; this.men[i] = h; this.vis[i] = k; if (h) this.scene.add(h.group); const c = this.setup.cast[i < 11 ? 0 : 1][r]; if (c) { this.actor[i].foot = c.foot; this.actor[i].id = i } })
  }
  resize() { const c = this.canvas, w = c.clientWidth || 1, h = c.clientHeight || 1; this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  /** drop or raise the drawing resolution while the match runs; dt is how long the last frame really took */
  private sharp: Sharp | null = null; private cutNow = false
  /** when to draw: evenly spaced, whatever the screen and the device */ beat = new Beat()
  pace(dt: number) {
    const S = this.sharp; if (!S) return; if (S.goal !== this.beat.goal) S.goal = this.beat.goal; const p = S.frame(dt, this.cutNow); this.cutNow = false; if (p) this.use(p)
    if (S.tired) { const px = S.px, l = S.level; S.eased(this.beat.ease(), this.beat.goal); if (S.px !== px || S.level !== l) this.use(S.px) }
  }
  /** what this device held in its last match is where the next one starts, so nobody sits through the search again */
  private get memo() { return `gaffer.draw.${this.setup.quality}.${Math.round(((this.canvas.clientWidth || 1) * (this.canvas.clientHeight || 1)) / 6e4)}` }
  private known = false
  private recall() { try { const [px, level, ms] = JSON.parse(localStorage.getItem(this.memo) ?? '[]') as number[]; if (!(px > 0)) return; while (this.beat.goal * 1000 < ms - 4 && this.beat.ease()); this.sharp!.goal = this.beat.goal; this.sharp!.begin(px, clamp(level | 0, 0, 2)); this.known = true } catch { /* no storage: start from the middle */ } }
  /** keep what worked. A little more is asked for next time, because a warm or busy device does better on another day */
  keep() { const S = this.sharp; if (S) try { localStorage.setItem(this.memo, JSON.stringify([+(S.px * 1.06).toFixed(3), S.level, Math.round(this.beat.goal * 1000)])) } catch { /* no storage */ } }
  private use(p: number) { this.R.setPixelRatio(p); this.resize(); const l = this.sharp!.level; this.stadium.haze(l < 1); const sh = this.q.shadows > 0 && l < 2; if (this.moving !== sh) { this.moving = sh; this.sun.shadow.autoUpdate = sh; this.sun.shadow.intensity = sh ? 0.72 : 0; (this.blobs.material as THREE.MeshBasicMaterial).opacity = sh ? 0.22 : 0.3 } } // turning the light's shadow off would build every shader again, a hitch of its own
  private moving = false
  /** a few trial frames behind the loading screen, so the first kick is already as sharp as this device can hold, and no sharper */
  tune(t: number) {
    const S = this.sharp, gl = this.R.getContext(), one = new Uint8Array(4), t0 = performance.now(); if (!S || this.log.n < 3) return; if (this.known) { this.use(S.px); for (let i = 0; i < 2; i++) this.render(t, 0.0001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); this.cut(); return }
    const shot = () => { const a = performance.now(); this.render(t, 0.0001); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return (performance.now() - a) / 1000 }, take = () => { const a = [shot(), shot(), shot()].sort((x, y) => x - y); return a[1] }
    shot(); const g = this.beat.goal, most = g * 1.1, easy = g * 0.5; let px = S.px, c = shot(); if (c < 0.1) c = take()
    const less = (up: number) => { S.begin(px, Math.min(2, S.level + up)); this.use(S.px) }, late = () => performance.now() - t0 > 1300
    for (let i = 0; i < 5; i++) {
      if (c > most) {
        const was = px, low = px <= S.min + 0.01; if (low && S.level >= 2) break
        px = Math.max(S.min, px * Math.max(0.5, Math.sqrt((most * 0.85) / c))); less(low || c > most * 4 ? 1 : 0); if (late()) break
        shot(); const d = c > 0.1 ? shot() : take(); if (d > c * 0.93 && px < was) less(1); c = d // fewer pixels were not the answer, so do less in each frame too
      } else if (c < easy && px < S.max - 0.01 && !i) { px = Math.min(S.max, px * Math.min(1.4, Math.sqrt(easy / c))); less(0); shot(); c = take() } else break
    }
    this.cut()
  }
  get px() { return this.sharp?.px ?? 1 }
  /** seconds of football in one real second, so the camera and the players' turning keep up when you watch fast */
  rate = 1
  private fresh = true; private orbit = 0
  cut() { this.snap = true; this.fresh = true; this.cutNow = true }
  setMode(m: CamMode) { this.mode = m; this.special = null; this.snap = true }

  /** draw the match as it was at log time t */
  render(t: number, dt: number) {
    const L = this.log; if (L.n < 3) return; this.wall += dt; const b = this.b; L.ball(t, b); const gd = dt * Math.max(1, this.rate)
    this.ball.position.set(b[0], b[1], b[2]); this.ball.quaternion.set(b[3], b[4], b[5], b[6]); const goal = b[8] > 0.5
    this.camera(t, dt)
    const far = this.cam.position.distanceTo(this.ball.position), big = clamp(far / 36, 1, 1.36); this.ball.scale.setScalar(big); this.streak.update(L, t, this.cam.position, 0.112 * big)
    const H = this.canvas.height, k = 1.8 / (2 * Math.tan((this.cam.fov * Math.PI) / 360)), fr = FR.setFromProjectionMatrix(MT.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)), sph = SP
    let bi = 0; const ease = EASE[this.sharp?.level ?? 0], bm = this.blobs, e = MX
    for (let i = 0; i < NA; i++) {
      const h = this.men[i], s = this.samp[i]; if (!h) continue
      L.actor(t, i, s); h.group.visible = s.on > 0.5 && Math.abs(s.z) < 44; if (!h.group.visible) continue
      const a = this.actor[i], dx = b[0] - s.x, dz = b[2] - s.z
      // at a run the hips follow the feet, whatever the eyes are doing: nobody sprints sideways
      const sp = Math.hypot(s.vx, s.vz), yt = sp > 2.2 && (!s.act || s.act === 'touch') ? s.yaw + angDiff(s.yaw, Math.atan2(s.vz, s.vx)) * smooth(2.2, 3.3, sp) : s.yaw
      const y0 = this.yawS[i], yd = angDiff(y0, yt); this.yawS[i] = this.fresh ? yt : y0 + clamp(yd * Math.min(1, gd * 14), -11 * gd, 11 * gd)
      const yaw = this.yawS[i], c = Math.cos(yaw), sn = Math.sin(yaw)
      h.group.position.set(s.x, 0, s.z); h.group.rotation.y = Math.PI / 2 - yaw
      sph.center.set(s.x, 0.9, s.z); sph.radius = 1.6; const seen = fr.intersectsSphere(sph); if (!seen && this.moving) { sph.center.set(s.x + 0.6, 0.6, s.z + 0.7); sph.radius = 2.4; h.group.visible = fr.intersectsSphere(sph); sph.center.set(s.x, 0.9, s.z) } else h.group.visible = seen // out of the picture he is drawn only as long as his shadow may still fall into it
      const d = this.cam.position.distanceTo(sph.center), px = (k / d) * H
      h.setLod(px > 230 * ease ? 0 : px > 74 * ease ? 1 : 2); h.setTall(px / ease)
      if (h.group.visible) {
        a.fwd = s.vx * c + s.vz * sn; a.side = s.vx * sn - s.vz * c; a.phase = s.phase; a.act = s.act; a.at = s.at; a.ad = s.ad; a.ax = s.ax; a.ay = s.ay; a.az = s.az; a.lean = s.lean; a.pitch = s.pitch; a.tired = 1 - s.en; a.time = t; a.gk = i === 0 || i === 11
        if (s.act === 'dive') a.ax = s.ax * -(Math.sin(yaw + Math.PI / 2) > 0 ? 1 : -1) // world side → his own side
        const look = -angDiff(yaw, Math.atan2(dz, dx)), dist = Math.hypot(dx, dz)
        const want = Math.abs(look) < 1.9 && i !== b[7] ? clamp(look, -1.2, 1.2) : 0; a.look += (want - a.look) * Math.min(1, gd * 7); const up = clamp(Math.atan2(b[1] - 1.6, Math.max(1.2, dist)), -0.55, 0.6); a.lookUp += (up - a.lookUp) * Math.min(1, gd * 7)
        a.mood = goal && Math.hypot(s.vx, s.vz) > 3 ? 1 : 0
        this.an.pose(a, h.body.joints, h.mats); h.commit()
      }
      const lie = s.act === 'fall' || s.act === 'injured' || s.act === 'slide' ? 1.5 : 1, air = s.act === 'jump' || s.act === 'header' || s.act === 'dive' ? 0.5 : 1
      bm.setMatrixAt(bi++, e.makeScale(1.05 * lie, 1, 1.05 * lie).setPosition(s.x, 0.012, s.z))
      for (let j = 0; j < 4; j++) { const an = Math.PI / 4 + (j * Math.PI) / 2, cx = Math.cos(an), cz = Math.sin(an), l = 1.9; e.makeRotationY(-an); e.scale(V.set(l, 1, 0.46 * air)); e.setPosition(s.x + cx * l * 0.42, 0.014 + j * 0.001, s.z + cz * l * 0.42); bm.setMatrixAt(bi++, e) }
    }
    const o = b[7], who = o >= 0 && o < 22 ? this.samp[o] : null, rm = this.ring.material as THREE.MeshBasicMaterial, show = !!who && !this.special && !goal && this.mode !== 'player'
    if (show) { if (this.ring.userData.o !== o) { this.ring.userData.o = o; this.ringA = Math.min(this.ringA, 0.25); const c = this.setup.kits[o < 11 ? 0 : 1].a; rm.color.set(c).lerp(WHITE, 0.2) } this.ring.position.set(who!.x, 0.022, who!.z) }
    this.ringA += ((show ? 0.85 : 0) - this.ringA) * Math.min(1, dt * 7); if (this.fresh) this.ringA = 0; rm.opacity = this.ringA; this.ring.visible = this.ringA > 0.02
    const by = clamp(1 - b[1] / 6, 0.25, 1); bm.setMatrixAt(bi++, e.makeScale(0.34 / by, 1, 0.34 / by).setPosition(b[0], 0.016, b[2])); bm.count = bi; bm.instanceMatrix.needsUpdate = true
    if (this.moving) { const tx = this.tgt.x, tz = clamp(this.tgt.z, -26, 26); this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx - 24, 52, tz - 30); this.sun.target.updateMatrixWorld() } else this.sun.position.set(-24, 52, -30)
    this.fresh = false; this.stadium.update(this.wall, dt, this.cam)
    this.R.render(this.scene, this.cam)
  }

  private camera(t: number, dt: number) {
    const b = this.b, asp = this.cam.aspect, tall = asp < 0.8, P = W, T = V; let hf = 30, k = 2.4, kp = 1.9
    const bx = clamp(b[0], -54, 54), bz = clamp(b[2], -36, 36), mode = this.special ? 'special' : this.mode
    // lead the play slightly, the way a camera operator does
    const lead = this.lead; this.log.ball(Math.min(this.log.time - 0.05, t + 0.3), lead); const lx = clamp((lead[0] - b[0]) * 1.4, -7, 7)
    switch (mode) {
      case 'tactical': P.set(bx * 0.72, tall ? 60 : 52, 46); T.set(bx * 0.78, 0, bz * 0.16 + 3); hf = tall ? 37 : 53.5; k = 1.6; kp = 1.3; break
      case 'sideline': P.set(bx - 7, 2.6, 36.8); T.set(bx + lx, 1.1, bz * 0.75); hf = tall ? 31 : 40; k = 3; kp = 2; break
      case 'goal': { const s = bx >= 0 ? 1 : -1; P.set(s * 68, 11.5, 0); T.set(s * 24 + bx * 0.35, 0, bz * 0.6); hf = tall ? 31 : 49.5; k = 2; kp = 1.4; break }
      case 'ball': P.set(b[0] - 7.5, 3.6 + b[1] * 0.4, b[2] + 8.5); T.set(b[0] + lx * 0.3, 0.9 + b[1] * 0.5, b[2]); hf = tall ? 31.5 : 44; k = 6; kp = 3.4; break
      case 'player': { const o = b[7] >= 0 ? b[7] : this.lastOwner, s = this.samp[o] ?? this.samp[9]; if (b[7] >= 0) this.lastOwner = b[7]; const c = Math.cos(s.yaw), n = Math.sin(s.yaw); P.set(s.x - c * 4.6, 2.35, s.z - n * 4.6); T.set(s.x + c * 6, 1.1, s.z + n * 6); hf = tall ? 42 : 66; k = 4; kp = 3; break }
      case 'special': {
        const S = this.special!; S.t += dt; const w = S.who !== undefined ? this.samp[S.who] : null, sd = S.side ?? (bx >= 0 ? 1 : -1); if (w) this.log.actor(t, S.who!, w)
        if (S.kind === 'close' && w) { // a steadicam that travels with him and swings round slowly
          const y = w.yaw + 0.55; this.orbit = this.snap ? y : this.orbit + angDiff(this.orbit, y) * Math.min(1, dt * 1.6); const a = this.orbit + Math.sin(S.t * 0.25) * 0.3, d = 3.7 + S.t * 0.12; P.set(w.x + Math.cos(a) * d, 1.6, w.z + Math.sin(a) * d); T.set(w.x, tall ? 0.98 : 1.32, w.z); hf = tall ? 24 : 28; k = kp = 60 }
        else if (S.kind === 'low') { P.set(sd * 57.5, tall ? 2.4 : 1.25, -11 - S.t * 0.3); T.set(lerp(b[0], sd * 46, 0.25), (tall ? 0.2 : 1) + b[1] * 0.5, b[2]); hf = tall ? 25 : 38; k = 7; kp = 9 }
        else if (S.kind === 'goalcam') { P.set(sd * 54.9, 2.9, 1.2); T.set(b[0], 0.8 + b[1] * 0.4, b[2] * 0.9); hf = tall ? 46 : 74; k = 8; kp = 9 }
        else if (S.kind === 'behind') { // over the shoulder of the move: the ball stays in the middle, the goal opens up beyond it
          const gx = sd * 60 - b[0], gz = -b[2], gl = Math.hypot(gx, gz) || 1, ux = gx / gl, uz = gz / gl, d = tall ? 13 : 14; P.set(b[0] - ux * d, tall ? 6 : 4.6, b[2] - uz * d); T.set(b[0] + ux * 7, 0.5 + b[1] * 0.35, b[2] + uz * 7); hf = tall ? 31 : 46; k = 6; kp = 3.6 }
        else if (S.kind === 'pen') { // behind the man over the ball, a step to one side, with the whole goal in front of him
          P.set(sd * (tall ? 32.4 : 32.8), tall ? 3.6 : 3.05, sd * (tall ? 1.6 : 2.4)); T.set(sd * 52.5, tall ? 0.5 : 0.8, sd * -0.2); hf = (tall ? 32 : 47) - Math.min(2, S.t * 0.4); k = kp = 6 }
        else if (S.kind === 'reverse') { P.set(bx * 0.8, 13, -46); T.set(bx, 0.6, bz); hf = tall ? 25 : 32; k = 4; kp = 3 }
        else { P.set(sd * 40, 27, 26); T.set(bx, 0, bz); hf = tall ? 24 : 32; k = 4; kp = 3 }
        break
      }
      default: { // broadcast: a gantry on the halfway line that slides a little and pans a lot
        const near = smooth(-34, 34, bz), wide = clamp(Math.hypot(lead[0] - b[0], lead[2] - b[2]) * 0.5, 0, 3.5)
        // it stands just in front of the upper deck, so no seat or fan is ever in the way, and closes in as an attack nears the goal
        const box = smooth(22, 40, Math.abs(bx)), snug = tall ? 1 : lerp(0.86, 1, smooth(1.25, 1.95, asp)), high = clamp(b[1] - 2, 0, 9) * 0.16
        P.set(bx * (tall ? 0.56 : 0.62), tall ? 11.6 + near * 3.2 : 14.2 + near * 0.5, tall ? 41 + near * 8 : 51.6 + near * 1.2); T.set(lerp(bx, bx * 0.97, 0.5) + lx + Math.sign(bx) * box * (tall ? 1.2 : 2.6), 0.5 + high, bz * (tall ? (bz < 0 ? 0.93 : 0.88) : 0.64) - (tall ? 0.6 : 0.6)); hf = ((tall ? 15.6 + near * 8.4 : 31.4 + near * 7) * (1 - 0.13 * box) + wide * (tall ? 0.7 : 1) + high) * snug + this.zoom; k = 2.4; kp = 1.8
      }
    }
    if (this.snap) { this.pos.copy(P); this.tgt.copy(T); this.fov = hf; this.snap = false }
    const gd = dt * Math.max(1, this.rate), a = 1 - Math.exp(-k * gd), c = 1 - Math.exp(-kp * gd); this.tgt.lerp(T, a); this.pos.lerp(P, c); this.fov += (hf - this.fov) * (1 - Math.exp(-1.4 * dt))
    // aim above centre when a panel covers the bottom of the screen
    const vf = 2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) / asp); this.cam.fov = clamp((vf * 180) / Math.PI, 8, 82); this.cam.position.copy(this.pos); this.cam.lookAt(this.tgt)
    const free = !this.special || this.special.kind === 'pen'; if (this.lift && free) this.cam.rotateX(-Math.tan(vf / 2) * this.lift * 0.9)
    this.cam.updateProjectionMatrix()
    // and left of centre when a panel stands on the right, as on a phone held sideways: the lens slides, so nothing is bent. Less so at the left goal, which has to stay in the picture
    if (this.side && free) { this.cam.projectionMatrix.elements[8] += this.side * (this.special ? 1 : lerp(0.1, 1, smooth(-36, -6, this.tgt.x))); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert() }
    this.cam.updateMatrixWorld()
  }
  zoom = 0; private lastOwner = 9; private lead = new Float32Array(9)
  /** screen position (0..1) of a man's head, for name tags */
  tag(i: number): [number, number] | null { const s = this.samp[i]; if (!s || s.on < 0.5) return null; V.set(s.x, 2.12, s.z).project(this.cam); return V.z > 1 ? null : [(V.x + 1) / 2, (1 - V.y) / 2] }
  ballPos() { return this.b }
  dispose() { this.keep(); for (const h of this.spare.values()) h.dispose(); this.men[22]?.dispose(); this.stadium?.dispose(); this.blobs?.dispose(); this.R.dispose(); this.R.forceContextLoss() }
}
