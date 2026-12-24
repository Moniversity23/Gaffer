import * as THREE from 'three'
import type { Look } from './identity'
import { type Pack, tex } from './assets'

export interface Kit { a: string; b: string; c: string; pat: number; shorts: string; socks: string; num: string }
export const PATTERNS = ['Plain', 'Stripes', 'Hoops', 'Halves', 'Sash', 'Pinstripes', 'Band', 'Contrast sleeves']
const col = (s: string) => new THREE.Color(s)

// ───────── geometry: one shared vertex layout, one morphed position/normal set per man ─────────
export interface Body { geo: THREE.BufferGeometry[]; joints: Float32Array; delta: Float32Array; look: Look }
export function buildBody(pk: Pack, look: Look): Body {
  const n = pk.h.n, body = pk.pos.slice(), pos = body, J = new Float32Array(pk.h.joints.flat())
  const sc = pk.heads && look.scan, own = sc ? new Float32Array(n * 3) : pos // `own`: what makes this one face different, apart from build and origin
  for (const k in look.morph) {
    const w = look.morph[k], m = pk.h.morph[k]; if (!w || !m) continue
    const pos = /^(race|muscle|heavy|lean)/.test(k) ? body : own
    const id = pk.u16(m[0]), d = m[3] ? pk.i16(m[1]) : pk.i8(m[1]), s = m[2] * w
    for (let i = 0; i < id.length; i++) { const j = id[i] * 3; pos[j] += d[i * 3] * s; pos[j + 1] += d[i * 3 + 1] * s; pos[j + 2] += d[i * 3 + 2] * s }
    const jm = pk.h.jm[k]; if (jm) for (let i = 0; i < jm.length; i++) for (let c = 0; c < 3; c++) J[i * 3 + c] += jm[i][c] * w
  }
  if (sc) {
    const H = pk.heads!, jy = J[16] - pk.h.joints[5][1], jz = J[17] - pk.h.joints[5][2], fw = new Float32Array(n)
    for (let q = 0; q < H.id.length; q++) {
      const v = H.id[q], w = H.w[q] / 255; fw[v] = 1
      for (let c = 0; c < 3; c++) { const a = v * 3 + c, b = pk.pos[a] + (c === 1 ? jy : c === 2 ? jz : 0); let d = 0; for (let h = 0; h < 3; h++) d += H.d[h][q * 3 + c] * sc.w[h]; const plain = pos[a] + own[a]; pos[a] = plain + (b + d * H.s + own[a] * sc.own - plain) * w }
      // cropped hair has a little depth of its own: it stands off the skull and tapers out at the hairline
      if (sc.crop) { let h = 0; for (let g = 0; g < 3; g++) h += H.h[g][q] / 255 * sc.w[g]; const t = sst(0.35, 1, h) * sc.crop * (0.45 + 0.55 * sst(1.66, 1.76, pk.pos[v * 3 + 1])); if (t) { const x = pos[v * 3], y = pos[v * 3 + 1] - jy - 1.63, z = pos[v * 3 + 2] - jz - 0.01, l = Math.hypot(x, y, z) || 1; pos[v * 3] += (x / l) * t; pos[v * 3 + 1] += (y / l) * t; pos[v * 3 + 2] += (z / l) * t } }
    }
    for (let v = 0; v < n; v++) if (!fw[v]) for (let c = 0; c < 3; c++) pos[v * 3 + c] += own[v * 3 + c]
  }
  // head sits a touch smaller than the base mesh: athletes are roughly 7.6 heads tall
  const hx = J[15], hy = J[16], hz = J[17], hs = 0.985
  const si = pk.shared.si.array as Uint8Array, sw = pk.shared.sw.array as Uint8Array
  for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si[i * 4 + k] === 5) w = sw[i * 4 + k] / 255; if (w > 0) { const s = 1 + (hs - 1) * w; pos[i * 3] = hx + (pos[i * 3] - hx) * s; pos[i * 3 + 1] = hy + (pos[i * 3 + 1] - hy) * s; pos[i * 3 + 2] = hz + (pos[i * 3 + 2] - hz) * s } }
  fit(pk, pos, J)
  const nor = normals(pos, pk.lod[0], pk.weld)
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), sh = pk.shared
  const geo = pk.index.map(ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('uv', sh.uv); g.setAttribute('aPid', sh.pid); g.setAttribute('aAo', sh.ao); g.setAttribute('aRest', sh.rest); g.setAttribute('skinIndex', sh.si); g.setAttribute('skinWeight', sh.sw); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); return g })
  const delta = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) delta[i] = pos[i] - pk.pos[i]
  return { geo, joints: J, delta, look }
}
const sst = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** tailoring: shirt sits over neck and shorts instead of through them, and shoulders come in to an athlete's width */
function fit(pk: Pack, pos: Float32Array, J: Float32Array) {
  const q = pk.pos, n = pk.h.n, inn = (x: number) => Math.sign(x) * 0.016 * sst(0.07, 0.2, Math.abs(x))
  for (let i = 0; i < n; i++) {
    const a = i * 3, x = q[a], y = q[a + 1], z = q[a + 2], id = pk.pid[i]
    if (id === 0 && y > 1.38 && y < 1.53 && Math.abs(x) < 0.13) { // neck skin tucks in under the collar
      const line = 1.504 - 0.041 * sst(-0.03, 0.068, z), k = sst(-0.006, 0.014, line - y) * 0.017, l = Math.hypot(x, z - 0.012) || 1; pos[a] -= (x / l) * k; pos[a + 2] -= ((z - 0.012) / l) * k
    } else if (id === 1) {
      if (y > 1.42 && Math.abs(x) < 0.13) { const line = 1.504 - 0.041 * sst(-0.03, 0.068, z), k = sst(0.045, 0, line - y), l = Math.hypot(x, z - 0.012) || 1; pos[a] += (x / l) * k * 0.005; pos[a + 2] += ((z - 0.012) / l) * k * 0.005; pos[a + 1] += k * 0.005 }
      if (y < 1) { const k = sst(1, 0.8, y) * 0.01, l = Math.hypot(x, z - 0.02) || 1; pos[a] += (x / l) * k; pos[a + 2] += ((z - 0.02) / l) * k }
    } else if (id === 2) { // less balloon in the legs, and slim under the shirt
      const up = sst(0.76, 0.86, y), l = Math.hypot(x, z - 0.02) || 1; pos[a] -= (x / l) * up * 0.016; pos[a + 2] -= ((z - 0.02) / l) * up * 0.016
      const c = Math.sign(x) * 0.135, k = 0.12 * (1 - sst(0.74, 0.84, y)); pos[a] += (c - x) * k; pos[a + 2] += (0.025 - z) * k
    }
    if (y > 0.9) pos[a] -= inn(x) * sst(0.95, 1.2, y)
  }
  for (let b = 6; b < 14; b++) J[b * 3] -= inn(J[b * 3])
}
function normals(p: Float32Array, ix: Uint16Array, weld?: Uint16Array): Float32Array {
  const n = p.length / 3, a = new Float32Array(p.length + 3)
  const w = weld ?? null
  for (let i = 0; i < ix.length; i += 3) {
    const A = ix[i] * 3, B = ix[i + 1] * 3, C = ix[i + 2] * 3
    const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const q of [ix[i], ix[i + 1], ix[i + 2]]) { const j = (w ? w[q] : q) * 3; a[j] += x; a[j + 1] += y; a[j + 2] += z }
  }
  const o = new Float32Array(p.length)
  for (let i = 0; i < n; i++) { const j = (w ? w[i] : i) * 3, l = Math.hypot(a[j], a[j + 1], a[j + 2]) || 1; o[i * 3] = a[j] / l; o[i * 3 + 1] = a[j + 1] / l; o[i * 3 + 2] = a[j + 2] / l }
  return o
}
/** hair, eyes, brows: each vertex hangs off three face vertices, so it follows any face */
function proxy(pk: Pack, key: string, b: Body, cell?: [number, number, number, number], grow = 0): { p: Float32Array; uv: Float32Array; ix: Uint16Array } {
  const d = pk.h.px[key], p = Float32Array.from(pk.i16(d.pos), v => v / 16384), uv = Float32Array.from(pk.i16(d.uv), v => v / 16384), ref = pk.u16(d.ref), rw = pk.i16(d.rw), ix = pk.u16(d.tri).slice()
  for (let i = 0; i < p.length / 3; i++) for (let c = 0; c < 3; c++) { let v = 0, sw = 0; for (let k = 0; k < 3; k++) { const w = Math.min(1, Math.max(0.02, rw[i * 3 + k] / 8192)); v += b.delta[ref[i * 3 + k] * 3 + c] * w; sw += w } p[i * 3 + c] += v / sw }
  if (grow) { const c = [0, 1.63, 0.03]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] = c[k] + (p[i + k] - c[k]) * (1 + grow) }
  if (cell) for (let i = 0; i < uv.length; i += 2) { uv[i] = cell[0] + uv[i] * cell[2]; uv[i + 1] = cell[1] + uv[i + 1] * cell[3] }
  return { p, uv, ix }
}
export interface HeadParts { hair: THREE.BufferGeometry | null; face: THREE.BufferGeometry }
export function buildHead(pk: Pack, b: Body): HeadParts {
  const L = b.look, W = 2048, H = 1536
  const cell = (x: number, y: number, s: number): [number, number, number, number] => [x / W, 1 - (y + s) / H, s / W, s / H]
  const parts = [proxy(pk, 'eyes', b, cell((L.eye % 4) * 512, Math.floor(L.eye / 4) * 512, 512)), proxy(pk, 'brow' + String(L.brow).padStart(2, '0'), b, cell(((L.brow - 1) % 8) * 256, 1024 + Math.floor((L.brow - 1) / 8) * 256, 256)), proxy(pk, 'lash', b, cell(1024, 1280, 256))]
  // eyeballs sit back behind the scanned lids
  if (L.scan && pk.heads) { const w = L.scan.w, back = 0.0036 * w[0] + 0.005 * w[1] + 0.0016 * w[2], e = parts[0].p; for (let i = 2; i < e.length; i += 3) e[i] -= back }
  const nv = parts.reduce((a, q) => a + q.p.length / 3, 0), P = new Float32Array(nv * 3), U = new Float32Array(nv * 2), K = new Float32Array(nv), I: number[] = []; let o = 0
  parts.forEach((q, k) => { P.set(q.p, o * 3); U.set(q.uv, o * 2); K.fill(k, o, o + q.p.length / 3); for (const i of q.ix) I.push(i + o); o += q.p.length / 3 })
  const face = new THREE.BufferGeometry(), ia = new Uint16Array(I)
  face.setAttribute('position', new THREE.BufferAttribute(P, 3)); face.setAttribute('uv', new THREE.BufferAttribute(U, 2)); face.setAttribute('aKind', new THREE.BufferAttribute(K, 1)); face.setAttribute('normal', new THREE.BufferAttribute(normals(P, ia), 3)); face.setIndex(new THREE.BufferAttribute(ia, 1))
  let hair: THREE.BufferGeometry | null = null
  if (L.hair) {
    const q = proxy(pk, 'h_' + L.hair, b, undefined, 0.008); hair = new THREE.BufferGeometry()
    // a lower hairline: the styles were modelled for a much taller forehead
    if (['short01', 'short02', 'side'].includes(L.hair)) for (let i = 0; i < q.p.length; i += 3) { const k = sst(0.03, 0.105, q.p[i + 2]) * (1 - sst(1.70, 1.80, q.p[i + 1])); q.p[i + 1] -= 0.015 * k; q.p[i + 2] += 0.004 * k }
    // hair normals lean outwards from the skull: reads as a mass of strands instead of flat cards
    const nn = normals(q.p, q.ix); for (let i = 0; i < nn.length; i += 3) { const x = q.p[i], y = q.p[i + 1] - 1.62, z = q.p[i + 2] - 0.03, l = Math.hypot(x, y, z) || 1, s = nn[i] * x + nn[i + 1] * y + nn[i + 2] * z < 0 ? -1 : 1; nn[i] = nn[i] * s * 0.35 + (x / l) * 0.65; nn[i + 1] = nn[i + 1] * s * 0.35 + (y / l) * 0.65; nn[i + 2] = nn[i + 2] * s * 0.35 + (z / l) * 0.65 }
    hair.setAttribute('position', new THREE.BufferAttribute(q.p, 3)); hair.setAttribute('uv', new THREE.BufferAttribute(q.uv, 2)); hair.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); hair.setIndex(new THREE.BufferAttribute(q.ix, 1))
  }
  return { hair, face }
}

// ───────── materials ─────────
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`
const CLOTH = `
float rid(vec2 p){float n=vn(p)*.72+vn(p*2.1+4.7)*.28;return smoothstep(.18,.82,n);}
// drapery: long soft folds that fan out from the armpits and gather at the waist
float drape(vec3 r){float s=sign(r.x),ax=abs(r.x);vec2 p=vec2(ax,r.y);
  vec2 d=vec2(p.x*.80+p.y*.60,-p.x*.60+p.y*.80);d+=.03*vec2(vn(r.xy*9.),vn(r.yx*9.+7.));
  float pull=rid(vec2(d.x*6.,d.y*21.)+s*3.7+step(0.,r.z)*11.)*smoothstep(.05,.16,ax)*smoothstep(1.02,1.2,r.y)*(1.-smoothstep(1.38,1.46,r.y));
  float waist=rid(vec2(r.x*7.+r.y*3.,r.y*24.+r.x*s*6.)+step(0.,r.z)*5.)*(1.-smoothstep(1.02,1.16,r.y))*smoothstep(.79,.86,r.y);
  float hang=rid(vec2(r.x*19.+r.z*17.,r.y*2.6))*(1.-smoothstep(.95,1.3,r.y));
  return pull*.9+waist*.75+hang*.6;}
`
export interface NumberSheet { tex: THREE.Texture; cols: number; rows: number }
/** one sheet per team: number and name for every shirt */
export function numberSheet(list: { num: number; name: string }[], color: string, outline: string): NumberSheet {
  const cols = 5, rows = 5, c = document.createElement('canvas'); c.width = 1024; c.height = 1024
  const g = c.getContext('2d')!, w = 1024 / cols, h = 1024 / rows
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
  list.slice(0, 25).forEach((p, i) => {
    const x = (i % cols) * w + w / 2, y = Math.floor(i / cols) * h
    g.fillStyle = color; g.strokeStyle = outline
    const nm = p.name.toUpperCase(); let s = 30; g.font = `700 ${s}px "Barlow Condensed", Arial Narrow, Arial, sans-serif`; while (g.measureText(nm).width > w - 16 && s > 14) { s -= 2; g.font = `700 ${s}px "Barlow Condensed", Arial Narrow, Arial, sans-serif` }
    g.fillText(nm, x, y + 26)
    g.font = '800 150px "Barlow Condensed", Arial Narrow, Arial, sans-serif'; g.lineWidth = 9; g.strokeText(String(p.num), x, y + 124); g.fillText(String(p.num), x, y + 124)
  })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter
  return { tex: t, cols, rows }
}
export interface BodyMatOpts { look: Look; kit: Kit; sheet: NumberSheet; cell: number; hi?: boolean; gk?: boolean; boots?: string; skinA: THREE.Texture; skinB: THREE.Texture; mask: THREE.Texture; capt?: boolean }
export function bodyMaterial(o: BodyMatOpts): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide })
  const L = o.look, K = o.kit, u: Record<string, { value: unknown }> = {
    tA: { value: o.skinA }, tB: { value: o.skinB }, tM: { value: o.mask }, tN: { value: o.sheet.tex }, uMix: { value: L.skin[2] }, uTint: { value: new THREE.Vector3(...L.tint) },
    uHair: { value: new THREE.Color(...L.hairCol) }, uBuzz: { value: L.buzz }, uBeard: { value: new THREE.Vector3(L.beard, L.goatee, L.stubble) }, uScan: { value: L.scan ? 1 : 0 }, uLum: { value: new THREE.Vector3(...(L.scan?.lum ?? [1, 1, 1])) },
    uKa: { value: col(K.a) }, uKb: { value: col(K.b) }, uKc: { value: col(K.c) }, uPat: { value: K.pat }, uSh: { value: col(K.shorts) }, uSo: { value: col(K.socks) }, uBo: { value: col(o.boots ?? '#f4f4f4') },
    uCell: { value: new THREE.Vector4((o.cell % o.sheet.cols) / o.sheet.cols, 1 - (Math.floor(o.cell / o.sheet.cols) + 1) / o.sheet.rows, 1 / o.sheet.cols, 1 / o.sheet.rows) }, uWet: { value: 0.25 }, uCap: { value: o.capt ? 1 : 0 },
  }
  m.userData.u = u
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPid;attribute float aAo;attribute vec3 aRest;varying float vPid;varying float vAo;varying vec3 vRest;varying vec2 vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPid=aPid;vAo=aAo;vRest=aRest;vU=uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tA,tB,tM,tN;uniform float uMix,uBuzz,uPat,uWet,uCap,uScan;uniform vec3 uLum,uTint,uHair,uBeard,uKa,uKb,uKc,uSh,uSo,uBo;uniform vec4 uCell;
varying float vPid;varying float vAo;varying vec3 vRest;varying vec2 vU;${NOISE}${CLOTH}
float gRough;float gBump;vec3 gSss;
`).replace('#include <map_fragment>', `
int pid=int(vPid+.5);vec3 c;gRough=.75;gBump=0.;gSss=vec3(0.);
float aa=fwidth(vRest.x)+fwidth(vRest.y);
if(pid==0){
  vec4 a4=texture2D(tA,vU),b4=texture2D(tB,vU);vec3 a=a4.rgb,b=b4.rgb;vec3 mk=texture2D(tM,vU).rgb;
  c=mix(a,b,uMix)*uTint;float cr=uScan*clamp((1.-mix(a4.a,b4.a,uMix))/.6,0.,1.);
  float n=h21(floor(vU*${o.hi ? '2300.' : '512.'}))*.55+vn(vU*${o.hi ? '900.' : '260.'})*.6;
  float sc=mk.r*uBuzz;float d=smoothstep(.08,.72,sc*(.7+n*.5));float hl=dot(c,vec3(.3,.6,.1));if(uScan>.5){d=smoothstep(.05,.5,cr*uBuzz*(.86+n*.2));n=clamp((n-.55)*.45+.42+(hl/max(dot(uLum,vec3(.3,.6,.1)),.01)-.8)*.9,.0,1.1);}
  c=mix(c,uHair*(.6+n*.9),d*.97*step(.02,uBuzz));
  // clean-shaven or bald over a skin that has painted hair
  c=mix(c,mix(c,texture2D(tB,vec2(.93,.30)).rgb*uTint,uMix),mk.r*(1.-d)*step(.35,uMix)*(1.-uScan));
  c*=mix(vec3(1.),vec3(.66,.68,.72),mk.g*uBeard.z*(.8+vn(vU*700.)*.25));float be=max(mk.g*uBeard.x,mk.b*uBeard.y);float bd=smoothstep(.06,1.05,be*(.68+n*.62));
  c=mix(c,uHair*(.7+n*.8)+.004,bd*(.55+.4*max(uBeard.x,uBeard.y)));
  gRough=mix(mix(.60,.55,uMix)+(vn(vU*60.)-.5)*.10,.9,max(d,bd))-uWet*.08;
  gSss=c*vec3(1.,.36,.22)*(1.-max(d,bd));
  gBump=(vn(vU*900.)*.5+vn(vU*430.))*.00022*(1.-d)+n*max(d,bd)*.0009;
}else if(pid==1){
  float x=vRest.x,y=vRest.y,z=vRest.z;if(y<.836+.012*cos(x*9.))discard;float ax=abs(x);float at=vU.x*1.4-.3;float seam=.158+max(0.,1.46-y)*.25;bool sl=ax>seam;
  c=uKa;float s=0.;
  if(uPat<.5){}else if(uPat<1.5){s=smoothstep(-aa,aa,cos(x*62.8)*.02);if(sl)s=0.;}
  else if(uPat<2.5){s=smoothstep(-aa,aa,cos((sl?at*.42:y)*52.)*.02);}
  else if(uPat<3.5){s=smoothstep(-aa,aa,x);}
  else if(uPat<4.5){s=sl?0.:1.-smoothstep(.052-aa,.052+aa,abs((y-1.23)*.72-x*.72));}
  else if(uPat<5.5){s=(1.-smoothstep(.0016,.0016+aa,abs(fract(x*28.)-.5)/28.))*.75*(sl?0.:1.);}
  else if(uPat<6.5){s=sl?0.:1.-smoothstep(.055-aa,.055+aa,abs(y-1.24));}
  else{s=sl?1.:0.;}
  c=mix(c,uKb,s);
  float trim=smoothstep(1.478,1.482,y-ax*.12)*step(ax,.12);trim=max(trim,smoothstep(.70,.705,at));
  c=mix(c,uKc,trim);
  if(z<.0&&ax<.16){vec2 q=vec2(-x/.30+.5,(y-1.055)/.36);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec4 t=texture2D(tN,uCell.xy+vec2(q.x,q.y)*uCell.zw);c=mix(c,t.rgb/max(t.a,.001),t.a);}}
  if(z>.0){vec2 q=vec2((x+.075)/.1+.5,(y-1.275)/.11);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<.8){vec4 t=texture2D(tN,uCell.xy+vec2(q.x,q.y)*uCell.zw);c=mix(c,t.rgb/max(t.a,.001),t.a);}
    vec2 k=(vec2(x,y)-vec2(.082,1.318))/vec2(.024,.030);float sd=k.y>0.?max(abs(k.x),k.y*1.05):max(length(vec2(k.x,k.y*.86)),abs(k.x));c=mix(c,uKc,1.-smoothstep(.9,1.,sd));c=mix(c,uKb,1.-smoothstep(.55,.68,sd));}
  if(uCap>.5&&x>.0&&at>.42&&at<.62)c=vec3(.85,.75,.05);
  float fo=sl?rid(vec2(at*7.+z*5.+vn(vRest.xy*8.)*.9,z*13.-y*9.))*.7:drape(vRest);
  c*=.91+.11*fo;c*=1.-.25*(1.-smoothstep(.0,.0025,abs(y-.852-.012*cos(x*9.))));c*=1.-.14*(1.-smoothstep(.0005,.005,abs(ax-seam)))*step(1.25,y)*step(y,1.47);
  gRough=.86;gBump=fo*.0065+vn(vec2(x*7.,y*6.+z*5.))*.006+vn(vRest.xy*vec2(1500.,1100.))*.00009;
}else if(pid==2){c=uSh;float ax=abs(vRest.x);c=mix(c,uKc,1.-smoothstep(.006,.008,abs(vRest.z+.012)+step(ax,.13)));float ay=vRest.y;float fo=rid(vec2(ax*15.+vRest.z*13.,ay*3.+ax*2.))*.7+rid(vec2(ax*8.-ay*9.,ay*17.+vRest.z*5.)+3.)*smoothstep(.70,.86,ay)*.8;c*=.88+.15*fo;gRough=.84;gBump=fo*.0065+vn(vRest.xy*vec2(1300.,900.))*.00008;}
else if(pid==3){c=uSo;float y=vRest.y;c=mix(c,uKc,smoothstep(.4,.401,y)*(1.-smoothstep(.424,.425,y)));gRough=.9;gBump=sin(vRest.y*900.)*.0002;}
else{float y=vRest.y,z=vRest.z,ax=abs(vRest.x);float mid=ax-(.196+z*.045);
  vec3 dk=mix(uBo*.18,vec3(.02),.4);c=uBo;
  // heel counter and toe wrap in a darker panel, a swept accent line on both flanks, laces up the tongue, moulded sole
  c=mix(c,dk,1.-smoothstep(-.012,-.002,z+.35*(y-.05)));c=mix(c,dk,smoothstep(.165,.178,z+y*.35));
  float sw=abs((y-.035)-(.055-(z-.02)*.42)*.8);c=mix(c,dk,(1.-smoothstep(.0035,.005,sw))*step(.012,abs(mid))*step(.0,z)*step(z,.15));
  float tong=(1.-smoothstep(.010,.014,abs(mid)))*step(.055,y)*step(.045,z)*step(z,.15);c=mix(c,dk*.8,tong);c=mix(c,vec3(.75),tong*step(.45,fract(z*95.)));
  c=mix(c,vec3(.72,.74,.76),step(y,.017));c=mix(c,vec3(.04),step(y,.010));
  gRough=.46;gBump=vn(vec2(z*260.,(y+ax)*260.))*.00018;}
float ao=mix(.42,1.,smoothstep(0.,.85,vAo));
diffuseColor.rgb=c*mix(ao,1.,.15);
`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.2,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 vp=-vViewPosition;vec3 sx=dFdx(vp),sy=dFdy(vp);float bx=dFdx(gBump),by=dFdy(gBump);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;vec3 gr=sign(dt)*(bx*r1+by*r2);vec3 nn=abs(dt)*normal-gr;if(dot(nn,nn)>1e-20)normal=normalize(nn);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5);reflectedLight.indirectDiffuse+=gSss*(.05+fr*.10)*${o.hi ? '1.0' : '.6'};}`)
  }
  m.customProgramCacheKey = () => 'body' + (o.hi ? 'H' : 'L')
  return m
}
export function hairMaterial(t: THREE.Texture, c: [number, number, number], hi = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, side: THREE.DoubleSide, alphaTest: hi ? 0.28 : 0.4 })
  m.color.setRGB(Math.min(1, c[0] * 1.2), Math.min(1, c[1] * 1.2), Math.min(1, c[2] * 1.2))
  // hair swallows light: keep its own colour, let only a thin sheen through, darken towards the roots
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
float hl=dot(diffuseColor.rgb,vec3(.3,.59,.11));float tl=dot(texture2D(map,vMapUv).rgb,vec3(.3,.59,.11));diffuseColor.rgb=diffuse*mix(.35,1.45,smoothstep(.08,.75,tl));`)
      .replace('#include <opaque_fragment>', 'outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(.12+diffuse*.6)+totalEmissiveRadiance;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'hair'
  if (hi) m.alphaToCoverage = true
  return m
}
export function faceMaterial(t: THREE.Texture, hair: [number, number, number], brow = 1): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, alphaTest: 0.3, side: THREE.DoubleSide })
  const u = { uH: { value: new THREE.Color(...hair) }, uBr: { value: brow } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind;varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aKind;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;uniform vec3 uH;uniform float uBr;').replace('#include <map_fragment>', `
vec4 tx=texture2D(map,vMapUv);if(vK<.5){diffuseColor=vec4(tx.rgb*.82,tx.a<.4?0.:1.);}else if(vK<1.5){diffuseColor=vec4(mix(uH*(.7+tx.rgb*.6),vec3(.16,.09,.06),.22),tx.a*.95*uBr);}else{diffuseColor=vec4(vec3(.012),tx.a*1.1);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK<.5?.12:.75;')
  }
  m.alphaToCoverage = true
  m.customProgramCacheKey = () => 'face'
  return m
}

// ───────── a complete man ─────────
export class Human {
  group = new THREE.Group()
  mesh: THREE.SkinnedMesh
  hair: THREE.Mesh | null = null; face: THREE.Mesh
  mats: Float32Array; private lod = -1
  private headM = new THREE.Matrix4()
  constructor(public pk: Pack, public body: Body, head: HeadParts, mat: THREE.Material, hairMat: THREE.Material | null, faceMat: THREE.Material) {
    const nb = pk.h.bones.length, bones = Array.from({ length: nb }, () => new THREE.Bone())
    const sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => {}
    this.mesh = new THREE.SkinnedMesh(body.geo[1], mat); this.mesh.bind(sk, new THREE.Matrix4()); this.mesh.bindMode = 'detached'; this.mesh.frustumCulled = false; this.mesh.castShadow = true
    sk.computeBoneTexture(); this.mats = sk.boneMatrices as Float32Array
    this.group.add(this.mesh)
    this.face = new THREE.Mesh(head.face, faceMat); this.face.matrixAutoUpdate = false; this.group.add(this.face)
    if (head.hair && hairMat) { this.hair = new THREE.Mesh(head.hair, hairMat); this.hair.matrixAutoUpdate = false; this.hair.castShadow = true; this.group.add(this.hair) }
    this.group.scale.setScalar(body.look.scale)
  }
  setLod(l: number) { if (l === this.lod) return; this.lod = l; this.mesh.geometry = this.body.geo[l]; this.face.visible = l < 2; if (this.hair) this.hair.visible = true }
  /** call after writing this.mats */
  commit() {
    this.mesh.skeleton.boneTexture!.needsUpdate = true
    const m = this.mats, o = 5 * 16, e = this.headM.elements
    for (let i = 0; i < 16; i++) e[i] = m[o + i]
    this.face.matrix.copy(this.headM); this.face.matrixWorldNeedsUpdate = true
    if (this.hair) { this.hair.matrix.copy(this.headM); this.hair.matrixWorldNeedsUpdate = true }
  }
  dispose() { this.mesh.skeleton.dispose(); (this.mesh.material as THREE.Material).dispose(); (this.face.material as THREE.Material).dispose(); this.face.geometry.dispose(); if (this.hair) { this.hair.geometry.dispose(); (this.hair.material as THREE.Material).dispose() } for (const g of this.body.geo) g.dispose() }
}
export async function makeHuman(pk: Pack, look: Look, kit: Kit, sheet: NumberSheet, cell: number, opt: { hi?: boolean; gk?: boolean; boots?: string; capt?: boolean } = {}): Promise<Human> {
  const q = opt.hi ? '2' : '1'
  const [a, b, mask, face, hair] = await Promise.all([tex(look.skin[0] + q), tex(look.skin[1] + q), tex('mask', false, 'png'), tex('face'), look.hair ? tex('h_' + look.hair) : Promise.resolve(null)])
  const body = buildBody(pk, look), head = buildHead(pk, body)
  return new Human(pk, body, head, bodyMaterial({ look, kit, sheet, cell, skinA: a, skinB: b, mask, ...opt }), hair ? hairMaterial(hair, look.hairCol, opt.hi) : null, faceMaterial(face, look.hairCol, look.scan && pk.heads ? 0 : 1))
}
