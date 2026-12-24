import * as THREE from 'three'
import type { Pack } from './assets'

/** Hair grows from the man's own scalp: thin layers of strands, each a little further out, combed and curled as the cut asks.
    The root of every strand is fixed to the skin, so a hairline thins out strand by strand instead of ending at an edge. */
export interface Cut {
  /** length in metres on top, and at the sides */
  top: number; side: number
  /** heights on the skull between which the sides grow out to the top */
  y0: number; y1: number
  /** extra length at the front, and how far the front stands up */
  front?: number; lift?: number
  /** which way it is combed, and how flat it lies */
  comb: 'fwd' | 'back' | 'part' | 'fall' | 'up'; lay: number
  /** curl radius (in strand cells) and turns, how much strands gather into locks and how wide a lock is */
  curl?: number; turns?: number; clump?: number; lock?: number
  /** strand spacing, how uneven the ends are */
  cell?: number; rag?: number
  /** strands and locks stretched along the comb */
  ani?: [number, number]
  /** plaited rows */
  rows?: boolean
}
export const CUTS: Record<string, Cut> = {
  buzz: { top: 0.0035, side: 0.0025, y0: 1.62, y1: 1.7, comb: 'fall', lay: 0.3, cell: 0.0011 },
  fade: { top: 0.0075, side: 0.0012, y0: 1.645, y1: 1.7, comb: 'fwd', lay: 0.35, curl: 0.5, turns: 1.2, cell: 0.0014 },
  waves: { top: 0.006, side: 0.002, y0: 1.64, y1: 1.695, comb: 'fwd', lay: 0.9, clump: 0.35, lock: 5, cell: 0.0013, ani: [1, 1.6] },
  curls: { top: 0.021, side: 0.0014, y0: 1.66, y1: 1.712, front: 0.12, comb: 'fall', lay: 0.25, curl: 1.05, turns: 2.3, clump: 0.62, lock: 4.6, cell: 0.0019, rag: 0.4 },
  afro: { top: 0.03, side: 0.02, y0: 1.6, y1: 1.7, comb: 'up', lay: 0.1, curl: 0.95, turns: 3.2, clump: 0.4, lock: 3.6, cell: 0.0019, rag: 0.28 },
  twists: { top: 0.03, side: 0.0016, y0: 1.665, y1: 1.705, comb: 'fall', lay: 0.62, curl: 0.35, turns: 3, clump: 0.85, lock: 5.2, cell: 0.0017, rag: 0.22 },
  rows: { top: 0.0075, side: 0.0065, y0: 1.6, y1: 1.7, comb: 'back', lay: 0.5, cell: 0.0014, rows: true },
  crop: { top: 0.02, side: 0.0032, y0: 1.65, y1: 1.712, front: 0.15, comb: 'fwd', lay: 1.05, clump: 0.45, lock: 5, cell: 0.0017, rag: 0.3, ani: [1, 2.2] },
  part: { top: 0.032, side: 0.006, y0: 1.65, y1: 1.712, front: 0.25, lift: 0.5, comb: 'part', lay: 1.25, clump: 0.42, lock: 6, cell: 0.0016, rag: 0.3, ani: [2.4, 1] },
  quiff: { top: 0.027, side: 0.004, y0: 1.655, y1: 1.712, front: 0.5, lift: 0.9, comb: 'back', lay: 0.95, clump: 0.5, lock: 6, cell: 0.0016, rag: 0.32, ani: [1, 2.4] },
  slick: { top: 0.026, side: 0.012, y0: 1.62, y1: 1.7, comb: 'back', lay: 1.9, clump: 0.3, lock: 6, cell: 0.0014, rag: 0.2, ani: [1, 3] },
  messy: { top: 0.03, side: 0.012, y0: 1.62, y1: 1.71, front: 0.15, comb: 'fall', lay: 1.05, clump: 0.62, lock: 6.5, cell: 0.0018, rag: 0.45 },
}

const sst = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
// height of a natural hairline, walking round the head from the middle of the forehead to the nape
const LINE: [number, number][] = [[0, 1.7045], [14, 1.704], [28, 1.7035], [38, 1.7], [45, 1.692], [51, 1.677], [57, 1.662], [62, 1.649], [66, 1.635], [70, 1.62], [74, 1.611], [80, 1.608], [90, 1.608], [100, 1.606], [108, 1.603], [120, 1.595], [135, 1.587], [155, 1.58], [180, 1.577]]
const lineAt = (a: number) => { let i = 1; while (i < LINE.length - 1 && LINE[i][0] < a) i++; const [a0, y0] = LINE[i - 1], [a1, y1] = LINE[i]; return y0 + (y1 - y0) * sst(a0, a1, a) * 0.5 + (y1 - y0) * 0.5 * Math.min(1, Math.max(0, (a - a0) / (a1 - a0))) }

interface Scalp { v: Uint16Array; rest: THREE.BufferAttribute; hl: THREE.BufferAttribute; pq: THREE.BufferAttribute; wt: THREE.BufferAttribute; index: THREE.BufferAttribute[] }
const scalps = new WeakMap<Pack, { edge: THREE.BufferAttribute; scalp: Scalp }>()
/** for every point of the body, how far inside the hairline it is; and the patch of the head that hair grows on */
export function scalpOf(pk: Pack) {
  const had = scalps.get(pk); if (had) return had
  const n = pk.h.n, e = new Float32Array(n).fill(-0.1), q = pk.pos
  for (let i = 0; i < n; i++) {
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2]; if (pk.pid[i] !== 0 || y < 1.54) continue
    const a = Math.abs(Math.atan2(x, z - 0.045) * 57.2958); let d = y - lineAt(a)
    // the hairline runs steeply at the temples: measure across it, not straight down
    d *= 1 - 0.45 * sst(34, 46, a) * (1 - sst(62, 74, a))
    // ears stand proud of the skull and stay bare
    if (a > 60 && a < 125 && y > 1.57 && y < 1.68) { d = Math.min(d, (Math.hypot((y - 1.622) / 0.027, (z - 0.043) / 0.0165) - 1) * 0.018); if (Math.abs(x) > 0.0746) d = Math.min(d, -0.012) }
    e[i] = Math.max(-0.1, d)
  }
  const map = new Int32Array(n).fill(-1), v: number[] = []
  const index = pk.lod.map(L => { const I: number[] = []; for (let i = 0; i < L.length; i += 3) if (e[L[i]] > -0.003 || e[L[i + 1]] > -0.003 || e[L[i + 2]] > -0.003) for (let k = 0; k < 3; k++) { const w = L[i + k]; if (map[w] < 0) { map[w] = v.length; v.push(w) } I.push(map[w]) } return new THREE.BufferAttribute(new Uint16Array(I), 1) })
  const m = v.length, rest = new Float32Array(m * 3), hl = new Float32Array(m), pq = new Float32Array(m * 2), wt = new Float32Array(m), si = pk.shared.si.array as Uint8Array, sw = pk.shared.sw.array as Uint8Array
  // unroll the skull from the crown so strands sit evenly: distance from the crown, and direction
  const ax = new THREE.Vector3(0, 0.94, -0.34).normalize(), ex = new THREE.Vector3(1, 0, 0), ez = new THREE.Vector3().crossVectors(ex, ax), p = new THREE.Vector3()
  for (let i = 0; i < m; i++) {
    const w = v[i]; for (let c = 0; c < 3; c++) rest[i * 3 + c] = q[w * 3 + c]; hl[i] = e[w]
    p.set(rest[i * 3], rest[i * 3 + 1] - 1.655, rest[i * 3 + 2] - 0.03).normalize(); const t = Math.acos(Math.max(-1, Math.min(1, p.dot(ax)))), f = Math.atan2(p.dot(ez), p.dot(ex)); pq[i * 2] = t * Math.cos(f) * 0.095; pq[i * 2 + 1] = t * Math.sin(f) * 0.095
    for (let k = 0; k < 4; k++) if (si[w * 4 + k] === 5) wt[i] += sw[w * 4 + k] / 255
  }
  const B = (a: Float32Array, s: number) => new THREE.BufferAttribute(a, s), out = { edge: B(e, 1), scalp: { v: new Uint16Array(v), rest: B(rest, 3), hl: B(hl, 1), pq: B(pq, 2), wt: B(wt, 1), index } }
  scalps.set(pk, out); return out
}

export interface HairSpec { cut: string; col: [number, number, number]; /** temples and forehead pushed back, 0 to 1 */ rec: number; len: number; flip: boolean }
/** strands for one man, on his own skull */
export function hairGeometry(pk: Pack, pos: Float32Array, nor: Float32Array, s: HairSpec): THREE.InstancedBufferGeometry {
  const S = scalpOf(pk).scalp, C = CUTS[s.cut], m = S.v.length, P = new Float32Array(m * 3), N = new Float32Array(m * 3), D = new Float32Array(m * 3), Ln = new Float32Array(m), r = S.rest.array, hl = S.hl.array, fx = s.flip ? -1 : 1
  for (let i = 0; i < m; i++) {
    const w = S.v[i] * 3, a = i * 3, x = r[a] * fx, y = r[a + 1], z = r[a + 2]
    for (let c = 0; c < 3; c++) { P[a + c] = pos[w + c]; N[a + c] = nor[w + c] }
    const up = sst(C.y0, C.y1, y), fr = sst(0.03, 0.11, z) * up
    const mid = (0.55 + 0.45 * sst(0.07, 0.036, Math.abs(x))) * (0.6 + 0.4 * sst(-0.045, 0.01, z))
    let l = (C.side + (C.top * (C.comb === 'up' ? 1 : mid) - C.side) * up) * (1 + (C.front ?? 0) * fr) * s.len
    l *= C.comb === 'up' ? 0.12 + 0.88 * sst(0, 0.034, hl[i]) : 0.4 + 0.6 * sst(-0.002, 0.016, hl[i]); if (hl[i] < 0.03 && z < 0.02) l *= 0.35 + 0.65 * sst(0, 0.03, hl[i]) // the nape tapers
    Ln[i] = l
    // comb: a direction, laid along the skull
    let cx = x * 4, cy = -0.35 * (1 - up), cz = 0
    if (C.comb === 'fwd') { cx = x * 2.2; cz = 1.1 - Math.abs(x) * 5 } else if (C.comb === 'back') { cx = x * 2; cz = -1; cy = -0.5 * (1 - up) }
    else if (C.comb === 'part') { const k = sst(-0.012, 0.012, 0.036 - x); cx = (1 - 2 * k) * 1; cz = -0.35 * k + 0.1; cy = -0.7 * (1 - up) } else if (C.comb === 'fall') { cx = x * 9; cz = (z - 0.0) * 9; cy = -0.6 }
    if (up < 0.6 && C.comb !== 'up') { const k = 1 - up / 0.6; cy -= k; cz -= k * 0.35; cx *= 1 - k }
    cx *= fx
    const nx = N[a], ny = N[a + 1], nz = N[a + 2], dt = cx * nx + cy * ny + cz * nz; cx -= dt * nx; cy -= dt * ny; cz -= dt * nz; const q = Math.hypot(cx, cy, cz) || 1, lay = C.lay * Math.min(1, q * 2) * (1 - 0.75 * (C.lift ?? 0) * fr)
    D[a] = (cx / q) * lay; D[a + 1] = (cy / q) * lay + (C.lift ?? 0) * fr * 0.35; D[a + 2] = (cz / q) * lay
  }
  const g = new THREE.InstancedBufferGeometry(), B = (k: string, v: Float32Array, n: number) => g.setAttribute(k, new THREE.BufferAttribute(v, n))
  B('position', P, 3); B('normal', N, 3); B('aComb', D, 3); B('aLen', Ln, 1); g.setAttribute('aRest', S.rest); g.setAttribute('aHl', S.hl); g.setAttribute('aPq', S.pq); g.setAttribute('aWt', S.wt)
  g.setIndex(S.index[0]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.66, 0.02), 0.25); g.userData.index = S.index; return g
}
/** where the hairline sits on this man: shared by the skin under the hair and the hair itself */
export const HAIRLINE = `
float hairline(vec3 r,float e,float rec){float ax=abs(r.x);float t=exp(-pow((ax-.045)/.022,2.))*smoothstep(.06,.1,r.z);
  return e-rec*(.021*t+.007*smoothstep(.07,.1,r.z))-.0022*(vn2(r.xz*150.+r.y*70.)-.5)-.0035*(vn2(r.xz*46.+r.y*30.)-.5);}
`
export const HASH = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
`
export function strandMaterial(s: HairSpec): THREE.MeshStandardMaterial {
  const C = CUTS[s.cut], m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, alphaToCoverage: true })
  m.color.setRGB(...s.col)
  const u = { uN: { value: 24 }, uNk: { value: new THREE.Matrix4() }, uCurl: { value: new THREE.Vector4(C.curl ?? 0, C.turns ?? 0, C.clump ?? 0, C.lock ?? 5) }, uCell: { value: 1 / (C.cell ?? 0.0017) }, uRag: { value: C.rag ?? 0.25 }, uRec: { value: s.rec }, uAni: { value: new THREE.Vector2(...(C.ani ?? [1, 1])) }, uTip: { value: C.curl ? 0.42 : 0.24 }, uRows: { value: C.rows ? 1 : 0 } }
  m.userData.u = u
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aRest,aComb;attribute vec2 aPq;attribute float aLen,aHl,aWt;uniform float uN;uniform mat4 uNk;varying float vH,vHl,vLen;varying vec2 vPq;varying vec3 vRest,vT;`)
      .replace('#include <beginnormal_vertex>', `vH=(float(gl_InstanceID)+.35)/uN;vPq=aPq;vHl=aHl;vRest=aRest;vLen=aLen;
vec3 objectNormal=mix((uNk*vec4(normal,0.)).xyz,normal,aWt);vec3 cb=mix((uNk*vec4(aComb,0.)).xyz,aComb,aWt);`)
      .replace('#include <begin_vertex>', `vec3 transformed=mix((uNk*vec4(position,1.)).xyz,position,aWt);
float cl=length(cb);transformed+=objectNormal*(aLen*vH*(1.-.52*min(cl,1.2)*vH)+.0004)+cb*aLen*pow(vH,1.5);
vT=normalize(normalMatrix*(objectNormal*(1.-.5*min(cl,1.6)*vH)+cb*1.5*sqrt(vH)));`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 uAni;uniform float uN,uCell,uRag,uRec,uRows,uTip;uniform vec4 uCurl;varying float vH,vHl,vLen;varying vec2 vPq;varying vec3 vRest,vT;float gR;${HASH}${HAIRLINE}`)
      .replace('#include <map_fragment>', `
{ vec2 p=vPq*uCell/uAni;float fw=max(length(dFdx(p)),length(dFdy(p)));
  float hl=hairline(vRest,vHl,uRec);
  // locks: tips lean together
  vec2 g=p/uCurl.w,gi=floor(g),bc=gi;float bd=9.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 o=gi+vec2(i,j);vec2 q=o+.5+.42*(vec2(h2(o),h2(o+17.3))*2.-1.);float d=dot(g-q,g-q);if(d<bd){bd=d;bc=q;}}
  float lk=h2(bc*7.31);vec2 q=bc*uCurl.w+(p-bc*uCurl.w)/(1.-uCurl.z*min(vH,.96));
  float an=vH*uCurl.y*6.283*(.75+.5*lk)+lk*6.283;q+=uCurl.x*vec2(cos(an),sin(an))*smoothstep(0.,.25,vH)*(.6+.8*h2(bc*3.7));
  vec2 id=floor(q);float a=h2(id),b=h2(id+41.7);vec2 f=fract(q)-.5-(vec2(b,h2(id+9.1))-.5)*.34;
  float tall=(1.-uRag*(.45*a+.5*(1.-lk)*uCurl.z+.25*b))*(.72+.28*smoothstep(0.,1.,vn2(p*.11)+.35));
  if(uRows>.5){float rw=abs(fract(vPq.x*62.)-.5)*2.;tall*=smoothstep(.02,.5,1.-rw);tall*=.8+.2*abs(sin(vPq.y*420.+step(.5,fract(vPq.x*62.))*1.57));}
  float edge=smoothstep(.0,.014,hl),fz=smoothstep(.0006,.0052,vLen);
  float t=vH/max(tall,.02);float r0=.74*pow(max(0.,1.-t),uTip)*mix(.5,1.,edge*mix(.35,1.,fz));
  float al=clamp((r0-length(f))/max(fw,.12)+.5,0.,1.);
  // too small to see one by one: a soft mass instead
  al=mix(al,step(t,.86),smoothstep(.75,1.7,fw));
  // the hairline thins out strand by strand
  edge*=mix(.1,1.,fz);al*=mix(smoothstep(a*.6,a*.6+.4,edge),smoothstep(.08,.5,edge),smoothstep(.6,1.5,fw));
  if(t>=1.||al<.04)discard;
  diffuseColor.a=al;gR=b;
  float root=smoothstep(0.,.9,vH);float depth=smoothstep(.0,.014,vLen)*smoothstep(.2,.9,edge);
  diffuseColor.rgb=diffuse*mix(.8,mix(.3,1.25,root),depth)*(.78+.44*a)*mix(1.,.86+.28*lk,uCurl.z)*(1.+vec3(.10,.0,-.08)*(b-.5)); }`)
      .replace('#include <normal_fragment_maps>', `
{ vec3 T=normalize(vT),V=normalize(vViewPosition);float nv=dot(normal,V);normal=normalize(normal+V*max(0.,.12-nv));vec3 side=normalize(V-T*dot(V,T)*.98);normal=normalize(mix(normal,side,.35)+(vec3(h2(vec2(gR,1.3)),h2(vec2(gR,7.7)),.5)-.5)*.5); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(.02+diffuse*.55)*smoothstep(.1,.9,vH)+totalEmissiveRadiance;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'strands'
  return m
}
