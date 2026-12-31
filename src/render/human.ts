import * as THREE from 'three'
import { type Look, WARPS } from './identity'
import { mkCanvas, type Pack, tex } from './assets'
import { tailor } from './tailor'
import { CUTS, HAIRLINE, HASH, hairGeometry, type HairSpec, scalpOf, strandMaterial } from './hair'

/** `suit`: evening dress instead of a football kit. Then a is the cloth, b the tie, c the shirt and `socks` the shoes */
export interface Kit { a: string; b: string; c: string; pat: number; shorts: string; socks: string; num: string; suit?: 1 }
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
      const v = H.id[q], w = (H.w[q] / 255) * sc.firm; fw[v] = 1
      for (let c = 0; c < 3; c++) { const a = v * 3 + c, b = pk.pos[a] + (c === 1 ? jy : c === 2 ? jz : 0); let d = 0; for (let h = 0; h < 3; h++) d += H.d[h][q * 3 + c] * sc.w[h]; const plain = pos[a] + own[a] * sc.own; pos[a] = plain + (b + d * H.s + own[a] * sc.own - plain) * w }
    }
    for (let v = 0; v < n; v++) if (!fw[v]) for (let c = 0; c < 3; c++) pos[v * 3 + c] += own[v * 3 + c]
    // his own bones: pushes that fade out smoothly, so lids, lips and nostrils travel together
    const B = pk.pos; for (let q = 0; q < H.id.length; q++) { const v = H.id[q] * 3, x = Math.abs(B[v]), y = B[v + 1], z = B[v + 2], s = B[v] < 0 ? -1 : 1; if (y < 1.5) continue
      WARPS.forEach((p, i) => { const k = look.warp[i]; if (!k) return; const r2 = ((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (p[3] * p[3]); if (r2 > 4) return; const f = Math.exp(-r2 * 1.6) * k * 0.001 * (H.w[q] / 255); pos[v] += p[4] * f * s * (p[4] ? Math.min(1, x / 0.006) : 1); pos[v + 1] += p[5] * f; pos[v + 2] += p[6] * f }) }
  }
  // head sits a touch smaller than the base mesh: athletes are roughly 7.6 heads tall
  const hx = J[15], hy = J[16], hz = J[17], hs = 0.985
  const si = pk.shared.si.array as Uint8Array, sw = pk.shared.sw.array as Uint8Array
  for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si[i * 4 + k] === 5) w = sw[i * 4 + k] / 255; if (w > 0) { const s = 1 + (hs - 1) * w; pos[i * 3] = hx + (pos[i * 3] - hx) * s; pos[i * 3 + 1] = hy + (pos[i * 3 + 1] - hy) * s; pos[i * 3 + 2] = hz + (pos[i * 3 + 2] - hz) * s } }
  fit(pk, pos, J)
  const nor = normals(pos, pk.lod[0], pk.weld), edge = scalpOf(pk).edge
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), sh = pk.shared
  const geo = pk.index.map(ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('uv', sh.uv); g.setAttribute('aPid', sh.pid); g.setAttribute('aAo', sh.ao); g.setAttribute('aRest', sh.rest); g.setAttribute('aEdge', edge); g.setAttribute('skinIndex', sh.si); g.setAttribute('skinWeight', sh.sw); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); return g })
  const delta = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) delta[i] = pos[i] - pk.pos[i]
  return { geo, joints: J, delta, look }
}
const sst = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** the shared tailoring, and shoulders that come in to an athlete's width */
function fit(pk: Pack, pos: Float32Array, J: Float32Array) {
  const q = pk.pos, n = pk.h.n, o = tailor(pk), inn = (x: number) => Math.sign(x) * 0.016 * sst(0.07, 0.2, Math.abs(x))
  for (let i = 0; i < n * 3; i += 3) { pos[i] += o[i]; pos[i + 1] += o[i + 1]; pos[i + 2] += o[i + 2]; if (q[i + 1] > 0.9) pos[i] -= inn(q[i]) * sst(0.95, 1.2, q[i + 1]) }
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
/** hair, eyes, lashes: each vertex hangs off three face vertices, so it follows any face */
function proxy(pk: Pack, key: string, b: Body, cell?: [number, number, number, number], grow = 0): { p: Float32Array; uv: Float32Array; ix: Uint16Array } {
  const d = pk.h.px[key], p = Float32Array.from(pk.i16(d.pos), v => v / 16384), uv = Float32Array.from(pk.i16(d.uv), v => v / 16384), ref = pk.u16(d.ref), rw = pk.i16(d.rw), ix = pk.u16(d.tri).slice()
  for (let i = 0; i < p.length / 3; i++) for (let c = 0; c < 3; c++) { let v = 0, sw = 0; for (let k = 0; k < 3; k++) { const w = Math.min(1, Math.max(0.02, rw[i * 3 + k] / 8192)); v += b.delta[ref[i * 3 + k] * 3 + c] * w; sw += w } p[i * 3 + c] += v / sw }
  if (grow) { const c = [0, 1.63, 0.03]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] = c[k] + (p[i + k] - c[k]) * (1 + grow) }
  if (cell) for (let i = 0; i < uv.length; i += 2) { uv[i] = cell[0] + uv[i] * cell[2]; uv[i + 1] = cell[1] + uv[i + 1] * cell[3] }
  return { p, uv, ix }
}
const hairSpec = (L: Look): HairSpec => ({ cut: L.hair, col: L.hairCol, rec: L.rec, len: L.hairLen, flip: L.flip })
export interface HeadParts { hair: THREE.InstancedBufferGeometry | null; face: THREE.BufferGeometry }
export function buildHead(pk: Pack, b: Body): HeadParts {
  const L = b.look, W = 2048, H = 1536
  const cell = (x: number, y: number, s: number): [number, number, number, number] => [x / W, 1 - (y + s) / H, s / W, s / H]
  const parts = [proxy(pk, 'eyes', b, cell((L.eye % 4) * 512, Math.floor(L.eye / 4) * 512, 512)), proxy(pk, 'lash', b, cell(1024, 1280, 256))]
  // eyeballs sit back behind the scanned lids
  if (L.scan && pk.heads) { const w = L.scan.w, back = (0.0036 * w[0] + 0.005 * w[1] + 0.0016 * w[2]) * L.scan.firm, e = parts[0].p; for (let i = 2; i < e.length; i += 3) e[i] -= back }
  const nv = parts.reduce((a, q) => a + q.p.length / 3, 0), P = new Float32Array(nv * 3), U = new Float32Array(nv * 2), K = new Float32Array(nv), I: number[] = []; let o = 0
  parts.forEach((q, k) => { P.set(q.p, o * 3); U.set(q.uv, o * 2); K.fill(k * 2, o, o + q.p.length / 3); for (const i of q.ix) I.push(i + o); o += q.p.length / 3 })
  const face = new THREE.BufferGeometry(), ia = new Uint16Array(I)
  face.setAttribute('position', new THREE.BufferAttribute(P, 3)); face.setAttribute('uv', new THREE.BufferAttribute(U, 2)); face.setAttribute('aKind', new THREE.BufferAttribute(K, 1)); face.setAttribute('normal', new THREE.BufferAttribute(normals(P, ia), 3)); face.setIndex(new THREE.BufferAttribute(ia, 1))
  const at = b.geo[0].attributes, hair = L.hair ? hairGeometry(pk, at.position.array as Float32Array, at.normal.array as Float32Array, hairSpec(L)) : null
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
  float pull=rid(vec2(d.x*6.+r.z*9.,d.y*21.)+s*3.7)*smoothstep(.05,.16,ax)*smoothstep(1.02,1.2,r.y)*(1.-smoothstep(1.38,1.46,r.y));
  float waist=rid(vec2(r.x*7.+r.y*3.+r.z*6.,r.y*24.+ax*6.+r.z*3.))*(1.-smoothstep(1.02,1.16,r.y))*smoothstep(.79,.86,r.y);
  float hang=rid(vec2(r.x*19.+r.z*17.,r.y*2.6))*(1.-smoothstep(.95,1.3,r.y));
  return pull*.9+waist*.75+hang*.6;}
`
export interface NumberSheet { tex: THREE.Texture; cols: number; rows: number; ink: string; edge: string }
/** an edge for the shirt number, so it still reads where a stripe or a hoop runs under it in its own colour */
export const numberEdge = (k: Kit): string => { if (!k.pat) return 'rgba(0,0,0,0)'; const v = (h: string) => { const n = parseInt(h.length === 4 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }, d = (x: string) => { const p = v(x), q = v(k.num); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }; return d(k.a) > d(k.b) ? k.a : k.b }
/** one sheet per team: number and name for every shirt. It holds only where the ink and its edge are, not their colours, so it is twice as sharp for the same memory and the letters keep a clean rim */
export function numberSheet(list: { num: number; name: string }[], color: string, outline: string): NumberSheet {
  const cols = 5, rows = 5, S = list.length ? 1536 : 40, bare = /^(rgba\(.*, ?0\)|#.{6}00)$/.test(outline), out = new Uint8Array(S * S * 2)
  if (list.length) {
    const c = mkCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D, w = S / cols, h = S / rows, font = (n: number, b: number) => (g.font = `${b} ${n}px "Barlow Condensed", Arial Narrow, Arial, sans-serif`)
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#0f0'; g.fillStyle = '#f00'
    const put = (t: string, x: number, y: number, l: number) => { if (!bare) { g.lineWidth = l; g.strokeText(t, x, y) } g.fillText(t, x, y) }
    list.slice(0, 25).forEach((p, i) => {
      const x = (i % cols) * w + w / 2, y = Math.floor(i / cols) * h, nm = p.name.toUpperCase(); let s = 60; font(s, 700); while (g.measureText(nm).width > w * 0.86 && s > 24) font((s -= 2), 700)
      put(nm, x, y + 40, 8); font(225, 800); put(String(p.num), x, y + 186, 24)
    })
    const d = g.getImageData(0, 0, S, S).data; for (let y = 0; y < S; y++) for (let x = 0, a = y * S * 4, o = (S - 1 - y) * S * 2; x < S; x++, a += 4, o += 2) { out[o] = d[a]; out[o + 1] = d[a + 1] }
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGFormat); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return { tex: t, cols, rows, ink: color, edge: bare ? color : outline }
}
/** evening dress: the shorts and socks fill out into trousers, the short sleeves run down to the wrist */
const SUITCUT = `
{float ax=abs(aRest.x),sg=aRest.x<0.?-1.:1.,ry=aRest.y;vec3 g=vec3(sg,1.,1.),p=transformed;bool sleeve=aPid>.5&&aPid<1.5&&ax>.22;
if(ax<.4&&ry<.86&&(aPid<.5||aPid>1.5)&&aPid<3.5){
  vec3 H=uJt[3]*g,K=uJt[4]*g,F=uJt[5]*g,a=p.y>K.y?mix(K,H,(p.y-K.y)/(H.y-K.y)):mix(F,K,(p.y-F.y)/(K.y-F.y));a.z-=.014*smoothstep(.62,.40,ry)*smoothstep(.12,.3,ry);
  vec2 d=p.xz-a.xz;float l=max(length(d),.001),R=mix(.080,.098,smoothstep(.12,.66,ry));
  transformed.xz+=d/l*((aPid>1.5?mix(R,l,smoothstep(.62,.80,ry))+(aPid<2.5?.0012:-.0012):R)-l);
}else if(aPid<.5&&ry>.95&&ax>.2||sleeve){
  vec3 S=uJt[0]*g,E=uJt[1]*g,W=uJt[2]*g,h=W-E,u=E-S;float t=dot(p-E,h)/dot(h,h),k=dot(p-S,u)/dot(u,u);
  vec3 d=p-(t>0.?E+h*t:S+u*min(k,1.));float l=max(length(d),.001),R=mix(.060,.045,smoothstep(0.,.95,t));
  if(t<.97)transformed+=d/l*((sleeve?mix(l,R+.0015,smoothstep(.1,.62,k)):max(l,R))-l);}}`
const SUIT = `{float x=vRest.x,y=vRest.y,z=vRest.z,ax=abs(x);bool cloth=false;float fd=0.;
  if(pid==0){float arm=dot(vec3(ax,y,z)-vec3(.35,1.27,.02),vec3(.15,-.14,.21))/.0862;
    if(y>.95&&ax>.2){if(arm<.93){cloth=true;fd=vn(vec2(arm*9.,(y+z)*14.));}else if(arm<.985){c=uKc;gRough=.8;gBump=0.;gSss=vec3(0.);}}
    else if(y<.95&&ax<.4){cloth=true;fd=vn(vec2(x*16.+z*9.,y*7.));}}
  else if(pid==1){cloth=true;fd=vn(vec2(ax*7.+z*5.,y*9.));}
  else if(pid==2||pid==3){cloth=true;fd=vn(vec2(x*16.+z*9.,y*7.));}
  else{c=uSo*(y<.017?.5:1.);gRough=.3;gBump=0.;}
  if(cloth){c=uKa*(.88+.2*fd);gRough=.82;gBump=(fd*.004+vn(vRest.xy*vec2(1500.,1100.))*.00006);gSss=vec3(0.);
    if(pid!=1)ao=mix(ao,.92,y<.95?smoothstep(.8,.66,y):1.);else ao=mix(ao,.92,smoothstep(.24,.30,ax));if(pid!=1&&y<.95)c*=1.+.22*(1.-smoothstep(.0,.006,abs(ax-.165-(.6-y)*.11)))*step(0.,z);
    if(pid==1){float cr=y>1.42?min(.0975-length(vec2(x,z-.012)),y-1.504+.041*smoothstep(-.03,.068,z)+.019):-1.;
      if(z>0.){float o=.078*clamp((y-1.17)/.29,0.,1.)*(y>1.17?1.:0.),e=ax-o;float lp=.047*smoothstep(1.17,1.27,y);
        if(e<0.){c=uKc*(.93+.07*fd);gBump=0.;float tw=y>1.435?mix(.019,.013,smoothstep(1.435,1.45,y)):mix(.030,.012,smoothstep(1.17,1.43,y));if(ax<tw)c=uKb*(.86+.2*vn(vec2(x*300.,y*300.)))*(1.-.35*smoothstep(tw-.004,tw,ax));}
        else if(e<lp){c=uKa*1.35+.012;c*=1.-.55*smoothstep(lp-.005,lp,e)-.35*(1.-smoothstep(0.,.004,e));if(abs(y-1.395+e*.6)<.0022)c*=.45;}
        if(y<1.17){c*=1.-.5*(1.-smoothstep(0.,.003,abs(x-.010)));float b=min(length(vec2(x+.006,y-1.125)),length(vec2(x+.006,y-1.03)));c=mix(c,uKa*.35,1.-smoothstep(.0065,.0085,b));}
        vec2 pk=vec2(x-.105,y-1.31);if(abs(pk.x)<.026&&pk.y>0.&&pk.y<.012+.010*(1.-abs(pk.x)/.026))c=uKc*.95;}
      if(cr>0.){c=uKc;gBump=0.;if(z>0.){if(ax<.016)c=uKb*.9;c*=1.-.35*(1.-smoothstep(.001,.004,abs(ax-.012-(1.50-y)*.9)));}}
      else if(z<0.&&y>1.455&&ax<.12)c=uKa*1.25+.01;}
  }}`
export interface BodyMatOpts { look: Look; kit: Kit; sheet: NumberSheet; cell: number; hi?: boolean; gk?: boolean; boots?: string; skinA: THREE.Texture; skinB: THREE.Texture; mask: THREE.Texture; capt?: boolean; joints?: Float32Array }
/** what a man is painted with. `far` is the same man for the wide shot: the same skin, shirt, number and folds, without the pores, eyebrows and threads nobody can see from the stand, and with simpler light */
export function bodyMaterial(o: BodyMatOpts, far?: Record<string, { value: unknown }>): THREE.Material {
  const m = far ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide })
  const L = o.look, K = o.kit, u: Record<string, { value: unknown }> = far ?? {
    tA: { value: o.skinA }, tB: { value: o.skinB }, tM: { value: o.mask }, tN: { value: o.sheet.tex }, uMix: { value: L.skin[2] }, uRa: { value: new THREE.Vector3(...L.ref[0]) }, uRb: { value: new THREE.Vector3(...L.ref[1]) }, uSk: { value: new THREE.Vector4(L.con, L.flush, L.freck, L.mole) }, uLip: { value: new THREE.Vector4(...L.lip) }, uBw: { value: new THREE.Vector4(...L.browP) }, uBc: { value: new THREE.Color(...L.browCol) }, uTint: { value: new THREE.Vector3(...L.tint) },
    uHair: { value: new THREE.Color(...L.hairCol) }, uCut: { value: new THREE.Vector4(L.hair ? CUTS[L.hair].y0 : 1.5, L.hair ? CUTS[L.hair].y1 : 1.51, L.hair ? Math.min(1, 0.42 + CUTS[L.hair].side * 110) : L.buzz, L.hair ? 1 : L.buzz) }, uRec: { value: L.rec }, uBeard: { value: new THREE.Vector3(L.beard, L.goatee, L.stubble) },
    uKa: { value: col(K.a) }, uKb: { value: col(K.b) }, uKc: { value: col(K.c) }, uPat: { value: K.pat }, uSh: { value: col(K.shorts) }, uSo: { value: col(K.socks) }, uBo: { value: col(o.boots ?? '#f4f4f4') }, uNu: { value: col(o.sheet.ink) }, uNe: { value: col(o.sheet.edge) },
    uCell: { value: new THREE.Vector4((o.cell % o.sheet.cols) / o.sheet.cols, 1 - (Math.floor(o.cell / o.sheet.cols) + 1) / o.sheet.rows, 1 / o.sheet.cols, 1 / o.sheet.rows) }, uWet: { value: 0.25 }, uCap: { value: o.capt ? 1 : 0 }, uRim: { value: 0 },
  }
  const J = o.joints; if (K.suit && J) u.uJt = { value: [7, 8, 9, 14, 15, 16].map(b => new THREE.Vector3(J[b * 3], J[b * 3 + 1], J[b * 3 + 2])) }
  m.userData.u = u; const suit = !!u.uJt
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPid;attribute float aAo;attribute float aEdge;varying float vEdge;attribute vec3 aRest;varying float vPid;varying float vAo;varying vec3 vRest;varying vec2 vU;' + (suit ? 'uniform vec3 uJt[6];' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPid=aPid;vAo=aAo;vEdge=aEdge;vRest=aRest;vU=uv;' + (suit ? SUITCUT : ''))
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${far ? '#define FAR' : ''}${suit ? '\n#define SUIT' : ''}
uniform sampler2D tA,tB,tM,tN;uniform float uRim;uniform vec4 uCut;uniform float uRec;varying float vEdge;uniform float uMix,uPat,uWet,uCap;uniform vec3 uRa,uRb;uniform vec4 uSk,uLip,uBw;uniform vec3 uBc;uniform vec3 uTint,uHair,uBeard,uKa,uKb,uKc,uSh,uSo,uBo;uniform vec4 uCell;uniform vec3 uNu,uNe;
varying float vPid;varying float vAo;varying vec3 vRest;varying vec2 vU;${NOISE}${HASH}${HAIRLINE}${CLOTH}
float gRough;float gBump;vec3 gSss;
`).replace('#include <map_fragment>', `
int pid=int(vPid+.5);vec3 c;gRough=.75;gBump=0.;gSss=vec3(0.);
float aa=fwidth(vRest.x)+fwidth(vRest.y);
if(pid==0){
  if(abs(vRest.x)<.27&&(vRest.y>.592&&vRest.y<.8||vRest.y<.405))discard;
  vec3 a=texture2D(tA,vU).rgb,b=texture2D(tB,vU).rgb;vec3 mk=texture2D(tM,vU).rgb;
  // the photographs give the detail, his own tone gives the colour
  vec3 kk=mix(a/uRa,b/uRb,uMix);kk=pow(clamp(kk,.02,3.),vec3(uSk.x));kk=mix(kk,vec3(1.),mk.r*.9);
  vec3 F=vRest;float ax0=abs(F.x);
  c=uTint*kk;
  {float zf=smoothstep(.09,.115,F.z);
  // blood close to the skin: cheeks, end of the nose, ears
  float fl=exp(-dot((vec3(ax0,F.yz)-vec3(.043,1.597,.128))/vec3(.017,.016,.03),(vec3(ax0,F.yz)-vec3(.043,1.597,.128))/vec3(.017,.016,.03)))*.8+exp(-dot((F.xy-vec2(0.,1.594))/vec2(.012,.011),(F.xy-vec2(0.,1.594))/vec2(.012,.011)))*.7*zf+smoothstep(.074,.084,ax0)*step(1.58,F.y)*.6;
  c*=mix(vec3(1.),vec3(1.05,.84,.82),fl*uSk.y*(.75+vn(F.xy*160.)*.5));
#ifndef FAR
  // lips: his own colour, soft at the edges
  float lx=ax0/.0255,ly=(F.y-1.5733)/mix(F.y>1.5733?.0062:.0082,.0022,smoothstep(.25,1.,lx));float lm=(1.-smoothstep(.5,1.12,length(vec2(lx*.96,ly))))*zf;c=mix(c,uTint*uLip.rgb*(.82+.18*kk),lm*uLip.w);
  // eyebrows: hairs that start upright by the nose and lie flat towards the temple
  {float bt=(ax0-.0125)/(.0405*uBw.w),b0=clamp(bt,0.,1.),yc=1.6498+uBw.z+uBw.y*(.0245*b0-.0225*b0*b0),hh=uBw.x*mix(.0036,.0010,smoothstep(.3,1.,b0));
  if(bt>-.15&&bt<1.1&&abs(F.y-yc)<hh*2.5){float th=mix(1.15,.02,smoothstep(0.,.65,b0))*(F.y>yc?.8:1.15);vec2 dr=vec2(cos(th),sin(th)),p=vec2(ax0,F.y);vec2 q=vec2(dot(p,vec2(-dr.y,dr.x))*${o.hi ? '2300.' : '1100.'},dot(p,dr)*300.);float sn=vn(q)*.62+vn(q*vec2(1.9,1.3)+5.)*.38;
  float al=(1.-smoothstep(.35,1.35,abs(F.y-yc)/hh+(sn-.5)*1.1))*smoothstep(-.10,.12,bt+(sn-.5)*.1)*(1.-smoothstep(.86,1.06,bt))*zf;c=mix(c,uBc*(.75+sn*.5),al*(.62+.36*smoothstep(.25,.7,sn)));}}
  // freckles and moles
  if(uSk.z>0.){float f1=vn(F.xy*980.+3.),f2=vn(F.xy*560.+9.);float fz=exp(-pow((F.y-1.604)/.024,2.))*zf*smoothstep(.075,.05,ax0);c*=mix(vec3(1.),vec3(.80,.66,.56),smoothstep(.60,.86,f1*.6+f2*.45)*fz*uSk.z);}
  if(uSk.w>0.){vec2 m1=vec2(fract(uSk.w*.37)-.5,fract(uSk.w*.61))*vec2(.09,.085)+vec2(0.,1.553);c*=mix(vec3(1.),vec3(.35,.26,.22),(1.-smoothstep(.0006,.0012,length(F.xy-m1)))*zf);}
#endif
  }
#ifdef FAR
  float n=.6;
#else
  float n=h21(floor(vU*${o.hi ? '2300.' : '512.'}))*.55+vn(vU*${o.hi ? '900.' : '260.'})*.6;
#endif
  // scalp seen through the hair: thin and grey where the sides are clipped short, solid under length
  float hl=hairline(vRest,vEdge,uRec);float up=smoothstep(uCut.x,uCut.y,vRest.y);
  float d=vEdge<-.03?0.:smoothstep(-.003,.012,hl)*mix(uCut.z*smoothstep(-.006,.04,hl+up*.05),uCut.w,up);d=clamp(d*(.80+n*.32),0.,1.);
  c=mix(c,uHair*(.72+n*.42)+c*.05,d*.95);
#ifdef FAR
  float bn=.5;
#else
  float bn=${o.hi ? 'vn(vec2(vRest.x*2600.+vRest.z*1900.,vRest.y*900.))*.5+vn(vec2(vRest.x*1300.-vRest.z*900.+vRest.y*500.,vRest.y*520.))*.5' : 'n'};
#endif
  c*=mix(vec3(1.),vec3(.66,.68,.72),mk.g*uBeard.z*(.8+vn(vU*700.)*.25));float be=max(mk.g*uBeard.x,mk.b*uBeard.y*(1.-smoothstep(.72,1.12,length(vec2(vRest.x/.0245,(vRest.y-1.561)/.0275)))));float bd=smoothstep(.10,.95,be*(.62+bn*.72));
  c=mix(c,uHair*(.55+bn*.95)+.003,bd*(.62+.34*max(uBeard.x,uBeard.y)));
  gRough=mix(mix(.60,.55,uMix)+(vn(vU*60.)-.5)*.10,.96,max(d,bd))-uWet*.08;
  gSss=c*vec3(1.,.36,.22)*(1.-max(d,bd));
#ifndef FAR
  gBump=(vn(vU*900.)*.5+vn(vU*430.))*.00022*(1.-d)+bn*bd*.0007+n*d*.00025;
#endif
}else if(pid==1){
  float x=vRest.x,y=vRest.y,z=vRest.z;if(y<.836+.012*cos(x*9.))discard;float ax=abs(x);float at=vU.x*1.4-.3;float seam=.158+max(0.,1.46-y)*.25;float sv=smoothstep(-aa*.7,aa*.7,ax-seam),sw=smoothstep(-.007,.007,ax-seam);bool sl=ax>seam;
  c=uKa;float s=0.;
  if(uPat<.5){}else if(uPat<1.5){s=smoothstep(-aa,aa,cos(x*62.8)*.02)*(1.-sv);}
  else if(uPat<2.5){s=mix(smoothstep(-aa,aa,cos(y*52.)*.02),smoothstep(-aa,aa,cos(at*21.84)*.02),sv);}
  else if(uPat<3.5){s=smoothstep(-aa,aa,x);}
  else if(uPat<4.5){s=(1.-sv)*(1.-smoothstep(.052-aa,.052+aa,abs((y-1.23)*.72-x*.72)));}
  else if(uPat<5.5){s=(1.-smoothstep(.0016,.0016+aa,abs(fract(x*28.)-.5)/28.))*.75*(1.-sv);}
  else if(uPat<6.5){s=(1.-sv)*(1.-smoothstep(.055-aa,.055+aa,abs(y-1.24)));}
  else{s=sv;}
  c=mix(c,uKb,s);
  float cr=y>1.42?min(.0975-length(vec2(x,z-.012)),y-1.504+.041*smoothstep(-.03,.068,z)+.019):-1.;float trim=smoothstep(-aa*.5,aa*.5,cr);trim=max(trim,smoothstep(.70,.705,at)*step(.0,ax-seam));
  c=mix(c,uKc,trim);
  if(z<.0&&ax<.16){vec2 q=vec2(-x/.30+.5,(y-1.055)/.36);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec2 t=texture2D(tN,uCell.xy+vec2(q.x,q.y)*uCell.zw).rg;float cv=min(1.,t.x+t.y);c=mix(c,mix(uNe,uNu,t.x/max(cv,.001)),cv);}}
  if(z>.0){vec2 q=vec2((x+.075)/.1+.5,(y-1.275)/.11);if(q.x>0.&&q.x<1.&&q.y>.06&&q.y<.72){vec2 t=texture2D(tN,uCell.xy+vec2(q.x,q.y)*uCell.zw).rg;float cv=min(1.,t.x+t.y);c=mix(c,mix(uNe,uNu,t.x/max(cv,.001)),cv);}
    vec2 k=(vec2(x,y)-vec2(.082,1.318))/vec2(.024,.030);float sd=k.y>0.?max(abs(k.x),k.y*1.05):max(length(vec2(k.x,k.y*.86)),abs(k.x));vec3 bi=distance(uKb,uKc)<.3?uKa*.55:uKb;float bh=.10+fwidth(sd)*.6;c=mix(c,uKc,1.-smoothstep(1.-bh*.5,1.+bh*.5,sd));c=mix(c,bi,1.-smoothstep(.76-bh*.5,.76+bh*.5,sd));float ch=abs(k.y+.06-abs(k.x)*.55);c=mix(c,uKc,(1.-smoothstep(.10,.17,ch))*(1.-smoothstep(.40,.48,abs(k.x))));}
  if(uCap>.5&&x>.0&&at>.42&&at<.62)c=vec3(.85,.75,.05);
#ifdef FAR
  float fo=smoothstep(.18,.82,vn(vec2((ax*.8+y*.6)*6.+z*9.,(y*.8-ax*.6)*21.)))*smoothstep(.05,.16,ax)*.55+smoothstep(.18,.82,vn(vec2(x*7.+z*6.,y*24.+ax*6.)))*(1.-smoothstep(1.02,1.16,y))*.7;
#else
  float fo=0.;if(sw>0.)fo+=sw*rid(vec2(at*7.+z*5.+vn(vRest.xy*8.)*.9,z*13.-y*9.))*.7;if(sw<1.)fo+=(1.-sw)*drape(vRest);
#endif
  c*=${far ? '.86+.18' : '.91+.11'}*fo;c*=1.-.25*(1.-smoothstep(.0,.0025,abs(y-.852-.012*cos(x*9.))));c*=1.-.14*(1.-smoothstep(.0005,.005,abs(ax-seam)))*step(1.25,y)*step(y,1.47);
#ifndef FAR
  gRough=.86;gBump=fo*.0065+vn(vec2(x*7.,y*6.+z*5.))*.006+vn(vRest.xy*vec2(1500.,1100.))*.00009;
#endif
}else if(pid==2){if(vRest.y>.885)discard;c=uSh;float ax=abs(vRest.x);c=mix(c,uKc,1.-smoothstep(.006,.008,abs(vRest.z+.012)+step(ax,.13)));float ay=vRest.y;
#ifdef FAR
  c*=.88+.15*(.25+.5*vn(vec2(ax*15.+vRest.z*13.,ay*3.+ax*2.)));}
#else
  float fo=rid(vec2(ax*15.+vRest.z*13.,ay*3.+ax*2.))*.7+rid(vec2(ax*8.-ay*9.,ay*17.+vRest.z*5.)+3.)*smoothstep(.70,.86,ay)*.8;c*=.88+.15*fo;gRough=.84;gBump=fo*.0065+vn(vRest.xy*vec2(1300.,900.))*.00008;}
#endif
else if(pid==3){c=uSo;float y=vRest.y;c=mix(c,uKc,smoothstep(.4,.401,y)*(1.-smoothstep(.424,.425,y)));
#ifndef FAR
  gRough=.92;gBump=sin(atan(vRest.z,abs(vRest.x)-.19)*46.)*.00022*(1.-smoothstep(.0012,.004,aa));c*=.96+.08*vn(vRest.xy*vec2(40.,9.));
#endif
  }
else{float y=vRest.y,z=vRest.z,ax=abs(vRest.x);float mid=ax-(.196+z*.045);
  vec3 dk=mix(uBo*.18,vec3(.02),.4);c=uBo;
  // heel counter and toe wrap in a darker panel, a swept accent line on both flanks, laces up the tongue, moulded sole
  c=mix(c,dk,1.-smoothstep(-.012,-.002,z+.35*(y-.05)));c=mix(c,dk,smoothstep(.165,.178,z+y*.35));
  float sw=abs((y-.035)-(.055-(z-.02)*.42)*.8);c=mix(c,dk,(1.-smoothstep(.0035,.005,sw))*step(.012,abs(mid))*step(.0,z)*step(z,.15));
  float tong=(1.-smoothstep(.010,.014,abs(mid)))*step(.055,y)*step(.045,z)*step(z,.15);c=mix(c,dk*.8,tong);c=mix(c,vec3(.75),tong*step(.45,fract(z*95.)));
  c=mix(c,vec3(.72,.74,.76),step(y,.017));c=mix(c,vec3(.04),step(y,.010));
#ifndef FAR
  gRough=.46;gBump=vn(vec2(z*260.,(y+ax)*260.))*.00018;
#endif
  }
float ao=mix(.42,1.,smoothstep(0.,.85,vAo));
#ifdef SUIT
${SUIT}
#endif
diffuseColor.rgb=c*mix(ao,1.,.15);
`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRough,.2,1.);')
      .replace('#include <normal_fragment_maps>', far ? '' : `#include <normal_fragment_maps>
{vec3 vp=-vViewPosition;vec3 sx=dFdx(vp),sy=dFdy(vp);float bx=dFdx(gBump),by=dFdy(gBump);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;vec3 gr=sign(dt)*(bx*r1+by*r2);vec3 nn=abs(dt)*normal-gr;if(dot(nn,nn)>1e-20)normal=normalize(nn);}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5);reflectedLight.indirectDiffuse+=gSss*(.05+fr*.10)*${o.hi ? '1.0' : '.6'};
// the lamps behind him draw a bright edge along his head, shoulders and arms, which lifts him off the grass
if(uRim>0.){float up=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz);reflectedLight.${far ? 'directDiffuse' : 'directSpecular'}+=(diffuseColor.rgb*1.5+.05)*vec3(.92,.97,1.1)*fr*smoothstep(-.35,.75,up)*uRim;}}`)
  }
  m.customProgramCacheKey = () => 'body' + (far ? 'F' : o.hi ? 'H' : 'L') + (suit ? 'S' : '')
  return m
}
export function faceMaterial(t: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, alphaTest: 0.3, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind;varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aKind;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <map_fragment>', `
vec4 tx=texture2D(map,vMapUv);if(vK<.5){vec3 e=tx.rgb;float mx=max(e.r,max(e.g,e.b)),mn=min(e.r,min(e.g,e.b)),sa=(mx-mn)/(mx+.001);e=mix(e,vec3(dot(e,vec3(.35,.5,.15))),.34*smoothstep(.2,.7,sa))*mix(vec3(.80,.79,.77),vec3(.62),smoothstep(.12,.5,sa));vec3 en=normalize(vNormal);e*=mix(1.,.42,smoothstep(-.02,.5,en.y));diffuseColor=vec4(e,tx.a<.4?0.:1.);}else{diffuseColor=vec4(vec3(.018,.014,.012),tx.a*.78);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK<.5?.12:.75;')
  }
  m.alphaToCoverage = true
  m.customProgramCacheKey = () => 'face'
  return m
}

// ───────── a complete man ─────────
const NK = new THREE.Matrix4()
export class Human {
  group = new THREE.Group()
  mesh: THREE.SkinnedMesh
  hair: THREE.Mesh | null = null; face: THREE.Mesh
  mats: Float32Array; private lod = -1; private near: THREE.Material; private wide = false
  private headM = new THREE.Matrix4()
  constructor(public pk: Pack, public body: Body, head: HeadParts, mat: THREE.Material, hairMat: THREE.Material | null, faceMat: THREE.Material, hi = false, private far: THREE.Material | null = null) {
    this.near = mat; this.layers = hi ? [18, 7, 3] : [12, 6, 3]
    const nb = pk.h.bones.length, bones = Array.from({ length: nb }, () => new THREE.Bone())
    const sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => {}
    this.mesh = new THREE.SkinnedMesh(body.geo[1], mat); this.mesh.bind(sk, new THREE.Matrix4()); this.mesh.bindMode = 'detached'; this.mesh.frustumCulled = false; this.mesh.castShadow = true
    sk.computeBoneTexture(); this.mats = sk.boneMatrices as Float32Array
    this.group.add(this.mesh)
    this.face = new THREE.Mesh(head.face, faceMat); this.face.matrixAutoUpdate = false; this.group.add(this.face)
    if (head.hair && hairMat) { this.hair = new THREE.Mesh(head.hair, hairMat); this.hair.matrixAutoUpdate = false; this.hair.frustumCulled = false; this.group.add(this.hair) }
    this.group.scale.setScalar(body.look.scale)
  }
  setLod(l: number) { if (l === this.lod) return; this.lod = l; this.mesh.geometry = this.body.geo[l]; this.face.visible = l < 2; if (this.hair) { const g = this.hair.geometry as THREE.InstancedBufferGeometry, n = this.layers[l]; g.setIndex(g.userData.index[l]); g.instanceCount = n; (this.hair.material as THREE.Material).userData.u.uN.value = n } }
  /** how tall he stands in the picture, in points: from the stand he wears the lighter paint. A gap between the two limits keeps him from changing to and fro */
  setTall(px: number) { if (this.far && this.wide !== (this.wide ? px < 185 : px < 160)) { this.wide = !this.wide; this.mesh.material = this.wide ? this.far : this.near } }
  /** strand layers when close up, mid pitch and far away */
  layers: number[]
  /** call after writing this.mats */
  commit() {
    this.mesh.skeleton.boneTexture!.needsUpdate = true
    const m = this.mats, o = 5 * 16, e = this.headM.elements
    for (let i = 0; i < 16; i++) e[i] = m[o + i]
    this.face.matrix.copy(this.headM); this.face.matrixWorldNeedsUpdate = true
    if (this.hair) { this.hair.matrix.copy(this.headM); this.hair.matrixWorldNeedsUpdate = true; const k = (this.hair.material as THREE.Material).userData.u.uNk.value as THREE.Matrix4; NK.fromArray(m, 4 * 16); k.copy(this.headM).invert().multiply(NK) }
  }
  dispose() { this.mesh.skeleton.dispose(); this.near.dispose(); this.far?.dispose(); (this.face.material as THREE.Material).dispose(); this.face.geometry.dispose(); if (this.hair) { this.hair.geometry.dispose(); (this.hair.material as THREE.Material).dispose() } for (const g of this.body.geo) g.dispose() }
}
export async function makeHuman(pk: Pack, look: Look, kit: Kit, sheet: NumberSheet, cell: number, opt: { hi?: boolean; gk?: boolean; boots?: string; capt?: boolean; small?: boolean; /** also paint him for the view from the stand */ stand?: boolean } = {}): Promise<Human> {
  const q = opt.hi && !opt.small ? '2' : '1'
  const [a, b, mask, face] = await Promise.all([tex(look.skin[0] + q), tex(look.skin[1] + q), tex('mask', false, 'png'), tex('face')])
  const body = buildBody(pk, look), head = buildHead(pk, body)
  const o = { look, kit, sheet, cell, skinA: a, skinB: b, mask, joints: body.joints, ...opt }, near = bodyMaterial(o)
  return new Human(pk, body, head, near, head.hair ? strandMaterial(hairSpec(look)) : null, faceMaterial(face), opt.hi, opt.stand ? bodyMaterial(o, near.userData.u) : null)
}
