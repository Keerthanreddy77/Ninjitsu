import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { fbm, makeRng } from '../core/rng.ts';
import { tex } from '../world/assets.ts';
import { maskPaint } from '../duel/stage.ts';
import { body, head } from './people.ts';

export interface Look { cloth: number; trim: number; accent: number; skin: number; hair: number; style: 'ninja' | 'robe'; vest?: boolean; head: 'band' | 'hood' | 'hat' | 'hair'; face: 'wrap' | 'fox' | 'bare'; hairShape?: number; /** Whose face, from `tools/people.py`. */ person?: string; tint?: number; tails?: boolean }
type W = [string, number][];
type Ring = { c: THREE.Vector3; a: number; b: number };
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const G = (v: number, c: number, w: number) => Math.exp(-Math.pow((v - c) / w, 2));

/** Collects tailored pieces into one skinned geometry with colour, roughness and metalness per vertex. */
class Tailor {
  p: number[] = []; n: number[] = []; uv: number[] = []; col: number[] = []; mr: number[] = []; si: number[] = []; sw: number[] = []; ix: number[] = []; bones: Map<string, number>;
  constructor(bones: Map<string, number>) { this.bones = bones; }
  private weight(w: W) {
    const s = w.filter(q => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), t = s.reduce((k, q) => k + q[1], 0);
    for (let i = 0; i < 4; i++) { this.si.push(s[i] ? this.bones.get(s[i][0])! : 0); this.sw.push(s[i] ? s[i][1] / t : 0); }
  }
  mesh(g: THREE.BufferGeometry, color: number, rough: number, metal: number, w: (p: THREE.Vector3) => W, keepNormals = true) {
    if (!keepNormals || !g.attributes.normal) g.computeVertexNormals();
    const b = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, c = new THREE.Color(color), v = new THREE.Vector3(), pc = g.attributes.color;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); this.p.push(v.x, v.y, v.z); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.uv.push(U ? U.getX(i) : v.x * 4, U ? U.getY(i) : v.y * 4); const k = pc ? [pc.getX(i), pc.getY(i), pc.getZ(i)] : [1, 1, 1]; this.col.push(c.r * k[0], c.g * k[1], c.b * k[2]); this.mr.push(rough, metal); this.weight(w(v)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(b + i);
  }
  /** Lofted tube with wrinkles. `ax` is the direction the tube runs. */
  loft(rings: Ring[], ax: 'x' | 'y', o: { color: number; rough?: number; metal?: number; w: (p: THREE.Vector3) => W; n?: number; sub?: number; fold?: number; ribs?: number; seed?: number; open?: number; bands?: [number, number]; cap?: boolean }) {
    const n = o.n ?? 20, sub = o.sub ?? 4, R: Ring[] = []; const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < rings.length - 1; i++) { const q = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(rings.length - 1, i + 2)]]; for (let s = 0; s < sub; s++) { const t = s / sub, f = (k: (r: Ring) => number) => cr(k(q[0]), k(q[1]), k(q[2]), k(q[3]), t); R.push({ c: new THREE.Vector3(f(r => r.c.x), f(r => r.c.y), f(r => r.c.z)), a: Math.max(0.001, f(r => r.a)), b: Math.max(0.001, f(r => r.b)) }); } }
    R.push(rings[rings.length - 1]); const seed = o.seed ?? 1, fold = o.fold ?? 0, pos: number[] = [], uv: number[] = [], idx: number[] = [], cl: number[] = []; let len = 0; const gap = o.open ?? 0;
    R.forEach((r, j) => { if (j) len += r.c.distanceTo(R[j - 1].c); for (let i = 0; i <= n; i++) {
      const th = Math.PI / 2 + gap + (i / n) * (Math.PI * 2 - gap * 2), wr = 1 + fold * ((fbm(Math.cos(th) * 1.6 + 5 + seed, Math.sin(th) * 1.6 + len * 9 + seed * 3, 3) - 0.5) * 2 + Math.sin(th * (o.ribs ?? 5) + len * 6 + seed) * 0.3), x = Math.cos(th) * r.a * wr, z = Math.sin(th) * r.b * wr;
      if (ax === 'y') pos.push(r.c.x + x, r.c.y, r.c.z + z); else pos.push(r.c.x, r.c.y + x, r.c.z + z); uv.push(i / n * Math.PI * (r.a + r.b) * 9, len * 9); const s = o.bands ? 0.82 + 0.36 * sm(0.1, 0.35, Math.abs(((len / o.bands[0] + i / n * o.bands[1]) % 1) - 0.5) * 2) : 1; cl.push(s, s, s); } });
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; let out = 0; for (let k = 0; k < N.count; k++) { const r = R[Math.floor(k / (n + 1))]; out += (pos[k * 3] - r.c.x) * N.getX(k) + (pos[k * 3 + 1] - r.c.y) * N.getY(k) + (pos[k * 3 + 2] - r.c.z) * N.getZ(k); }
    if (out < 0) { for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]]; g.setIndex(idx); g.computeVertexNormals(); }
    if (!gap) for (let j = 0; j < R.length; j++) { const a = j * (n + 1), b = a + n, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    this.mesh(g, o.color, o.rough ?? 0.92, o.metal ?? 0, o.w);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aMR', f(this.mr, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); g.setIndex(this.ix); return g;
  }
}
let clothMat: THREE.MeshStandardMaterial | null = null, foxMap: THREE.Texture | null = null;
function cloth() {
  if (clothMat) return clothMat; const m = clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: tex('denim_fabric_n'), normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide, envMapIntensity: 0.9 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMR; varying vec2 vMR; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR = aMR; vRest = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec2 vMR; varying vec3 vRest; float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
    float crease = 1., soft = 0.;`).replace('#include <color_fragment>', `#include <color_fragment>
      soft = vMR.y > .1 ? 0. : vMR.x > .905 ? 1. : abs(vMR.x - .8) < .012 ? .5 : 0.;
      if (soft > 0.) { vec3 q = vRest * vec3(15., 10., 15.); float w = n3(q * .5), arm = smoothstep(.2, .27, abs(vRest.x)), low = smoothstep(1.04, .9, vRest.y) * (1. - arm);
        float body = n3(q * .8 + w) * .7 + n3(q * 2. + w * 2.) * .3, drape = n3(vec3(normalize(vRest.xz + 1e-4) * 5.5 + w, vRest.y * 1.3)) * .75 + n3(vec3(normalize(vRest.xz + 1e-4) * 12., vRest.y * 2.)) * .25, sleeve = n3(vec3(abs(vRest.x) * 30. + w * 3., vRest.yz * 9.)) * .65 + body * .35;
        crease = mix(mix(body, drape, low), sleeve, arm);
        float l = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(vec3(l) * vec3(1.03, 1., .95), diffuseColor.rgb, .74); diffuseColor.rgb *= mix(.62, 1.22, mix(.5, crease, soft)) * (.9 + .2 * n3(vRest * 5.)) * (.93 + .14 * n3(vRest * vec3(420., 90., 420.)));
        float dirt = smoothstep(.75, .08, vRest.y) * smoothstep(.3, .75, n3(vRest * 11.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .078, .05), dirt * .6); }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (soft > 0.) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, normal), R2 = cross(normal, px); float det = dot(px, R1); vec3 g = sign(det) * (dFdx(crease) * R1 + dFdy(crease) * R2); normal = normalize(abs(det) * normal - g * .0044 * soft); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.y;'); };
  return m;
}
export interface Rig { bones: THREE.Bone[]; index: Map<string, number>; at: (n: string) => THREE.Vector3; src: THREE.SkinnedMesh[] }
const short = (s: string) => s.replace(/^DEF-/, '').replace(/\./g, '');
export function readRig(g: GLTF): Rig {
  const src: THREE.SkinnedMesh[] = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) src.push(o as THREE.SkinnedMesh); });
  const sk = src[0].skeleton, index = new Map(sk.bones.map((b, i) => [short(b.name), i])); return { bones: sk.bones, index, src, at: n => sk.bones[index.get(n)!].getWorldPosition(new THREE.Vector3()) };
}
/** Copies the triangles of the base body whose corners pass a test. */
function cut(rig: Rig, keep: (p: THREE.Vector3, bone: string) => boolean, meshes = rig.src) {
  const names = [...rig.index.keys()], out: { g: THREE.BufferGeometry; w: W[] }[] = [];
  for (const m of meshes) {
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, U = m.geometry.attributes.uv, I = m.geometry.index!, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], w: W[] = [], v = new THREE.Vector3();
    const ok = (i: number) => { v.fromBufferAttribute(P, i); return keep(v, names[si.getX(i)]); };
    for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!t.every(ok)) continue; for (const k of t) { if (!map.has(k)) { map.set(k, w.length); pos.push(P.getX(k), P.getY(k), P.getZ(k)); nor.push(N.getX(k), N.getY(k), N.getZ(k)); uv.push(U.getX(k) * 8, U.getY(k) * 8); w.push([[names[si.getX(k)], sw.getX(k)], [names[si.getY(k)], sw.getY(k)], [names[si.getZ(k)], sw.getZ(k)], [names[si.getW(k)], sw.getW(k)]]); } idx.push(map.get(k)!); } }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); out.push({ g, w });
  }
  return out;
}
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; /** Can change expression. */ face?: boolean; /** Simpler shape for a distance. */ far?: THREE.BufferGeometry; speck?: THREE.BufferGeometry }
const cache = new Map<string, Part[]>();
/** A coarser version sharing the same points: nearby points are drawn as one. */
export function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index!, at = new Map<number, number>(), to = new Uint32Array(p.count), out: number[] = []; for (let i = 0; i < p.count; i++) { const k = ((Math.round(p.getX(i) / cell) + 512) * 1024 + Math.round(p.getY(i) / cell) + 256) * 1024 + Math.round(p.getZ(i) / cell) + 512, o = k * 8 + (n.getX(i) > 0 ? 1 : 0) + (n.getY(i) > 0 ? 2 : 0) + (n.getZ(i) > 0 ? 4 : 0); if (!at.has(o)) at.set(o, i); to[i] = at.get(o)!; }
  for (let i = 0; i < ix.count; i += 3) { const a = to[ix.getX(i)], b = to[ix.getX(i + 1)], c = to[ix.getX(i + 2)]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const f = new THREE.BufferGeometry(); for (const k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(out); return f;
}
const fars = (ps: Part[]) => { for (const q of ps) if (q.geo.index) { q.far = coarse(q.geo, q.face ? 0.011 : 0.014); q.speck = coarse(q.geo, q.face ? 0.022 : 0.032); } return ps; };
/** Tailors a full outfit. Identical looks share geometry. */
export function dress(rig: Rig, l: Look): Part[] {
  const key = JSON.stringify(l); const hit = cache.get(key); if (hit) return hit;
  const T = new Tailor(rig.index), who = l.face === 'fox' ? null : body(l), slim = who?.slim ?? 0.94, bare = who?.tone ?? l.skin, arm = 0.85, v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), J = Object.fromEntries(['hips', 'spine001', 'spine002', 'spine003', 'neck', 'head', 'upper_armL', 'forearmL', 'handL', 'thighL', 'shinL', 'footL', 'toeL'].map(n => [n, rig.at(n)]));
  const spine: [string, number][] = [['hips', J.hips.y], ['spine001', J.spine001.y], ['spine002', J.spine002.y], ['spine003', J.spine003.y + 0.03], ['neck', J.neck.y + 0.02], ['head', J.head.y + 0.03]];
  const wSpine = (p: THREE.Vector3): W => { for (let i = 0; i < spine.length - 1; i++) if (p.y < spine[i + 1][1]) { const t = sm(spine[i][1], spine[i + 1][1], p.y); return [[spine[i][0], 1 - t], [spine[i + 1][0], t]]; } return [['head', 1]]; };
  const wTorso = (p: THREE.Vector3): W => { const s = p.x > 0 ? 'L' : 'R', ax = Math.abs(p.x), k = sm(0.1, 0.2, ax) * sm(1.24, 1.4, p.y) * 0.75, u = k * sm(0.15, 0.24, ax) * 0.55; return [...wSpine(p).map(q => [q[0], q[1] * (1 - k)] as [string, number]), ['shoulder' + s, k - u], ['upper_arm' + s, u]]; };
  const ua = J.upper_armL.x, el = J.forearmL.x, ha = J.handL.x;
  const wArm = (p: THREE.Vector3): W => { const s = p.x > 0 ? 'L' : 'R', x = Math.abs(p.x), a = sm(ua - 0.085, ua + 0.055, x), b = sm(el - 0.05, el + 0.05, x), c = sm(ha - 0.02, ha + 0.03, x); return [['shoulder' + s, (1 - a) * 0.8], ['spine003', (1 - a) * 0.2], ['upper_arm' + s, a * (1 - b)], ['forearm' + s, b * (1 - c)], ['hand' + s, c]]; };
  const hy = J.thighL.y, ky = J.shinL.y, fy = J.footL.y;
  const wLeg = (p: THREE.Vector3): W => { const s = p.x > 0 ? 'L' : 'R', a = sm(hy + 0.07, hy - 0.09, p.y), b = sm(ky + 0.06, ky - 0.06, p.y), c = sm(fy + 0.03, fy - 0.02, p.y); return [['hips', 1 - a], ['thigh' + s, a * (1 - b)], ['shin' + s, b * (1 - c)], ['foot' + s, c]]; };
  const wSkirt = (p: THREE.Vector3): W => { const k = sm(hy + 0.06, hy - 0.22, p.y) * 0.82, m = sm(-0.09, 0.09, p.x), b = sm(ky + 0.12, ky - 0.2, p.y) * 0.75; return [['hips', 1 - k], ['thighL', k * m * (1 - b)], ['thighR', k * (1 - m) * (1 - b)], ['shinL', k * m * b], ['shinR', k * (1 - m) * b]]; };
  const wHead = (): W => [['head', 1]], ring = (x: number, y: number, z: number, a: number, b: number): Ring => ({ c: v3(x, y, z), a, b });
  const zs = -0.012, robe = l.style === 'robe';
  // Torso layers.
  T.loft([ring(0, 0.9, zs, 0.168 * slim, 0.128), ring(0, 1.0, zs, 0.15 * slim, 0.118), ring(0, 1.1, zs + 0.006, 0.146 * slim, 0.114), ring(0, 1.22, zs + 0.004, 0.17 * slim, 0.124), ring(0, 1.34, zs - 0.004, 0.187 * slim, 0.126), ring(0, 1.42, zs - 0.016, 0.168 * slim, 0.104), ring(0, 1.468, zs - 0.012, 0.112 * slim, 0.082), ring(0, 1.51, zs - 0.006, 0.07, 0.068)], 'y', { color: l.cloth, w: wTorso, n: 40, sub: 6, fold: 0.03, ribs: 7 });
  if (l.face !== 'bare') T.loft([ring(0, 1.47, zs, 0.07, 0.066), ring(0, 1.51, zs, 0.06, 0.06), ring(0, 1.58, 0, 0.055, 0.06)], 'y', { color: robe || l.face !== 'wrap' ? l.skin : l.trim, w: wSpine, fold: 0.01 });
  if (!l.vest) for (const s of [1, -1]) { const C = new THREE.CatmullRomCurve3([v3(s * 0.07, 1.515, -0.055), v3(s * 0.085, 1.485, 0.03), v3(s * 0.055, 1.4, 0.088), v3(s * 0.012, 1.29, 0.127), v3(-s * 0.05, 1.17, 0.123), v3(-s * 0.09, 1.06, 0.103)]), q: number[] = [], u: number[] = [], id: number[] = []; for (let i = 0; i <= 28; i++) { const p = C.getPoint(i / 28), t = C.getTangent(i / 28), side = v3(0, 0, 1).add(v3(p.x * 4, 0, 0)).normalize().cross(t).normalize().multiplyScalar(0.021), up = v3(p.x * 0.05, 0, s > 0 ? 0.009 : 0.005); q.push(...p.clone().add(side).add(up).toArray(), ...p.clone().sub(side).add(up).toArray()); u.push(0, i / 4, 0.3, i / 4); if (i) { const k = i * 2; id.push(k - 2, k - 1, k, k - 1, k + 1, k); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(id); g.computeVertexNormals(); const N = g.attributes.normal; if (N.getZ(20) < 0) for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); T.mesh(g, l.trim, 0.9, 0, wTorso); }
  if (l.vest) {
    T.loft([ring(0, 1.03, zs, 0.172 * slim, 0.138), ring(0, 1.12, zs, 0.17 * slim, 0.14), ring(0, 1.26, zs, 0.186 * slim, 0.146), ring(0, 1.36, zs - 0.004, 0.19 * slim, 0.143), ring(0, 1.425, zs - 0.012, 0.15 * slim, 0.114), ring(0, 1.462, zs - 0.008, 0.106 * slim, 0.093), ring(0, 1.525, zs - 0.008, 0.086, 0.086)], 'y', { color: l.accent, rough: 0.8, w: wTorso, n: 44, sub: 5, fold: 0.012, open: 0.05 });
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) T.mesh(new THREE.BoxGeometry(0.076, 0.085, 0.03, 3, 3, 1).translate(s * (0.06 + i * 0.078), 1.23, 0.148 - i * 0.022), l.accent, 0.75, 0, wTorso);
  }
  const hem = robe ? 0.16 : 0.68; T.loft(robe ? [ring(0, 1.02, zs, 0.156, 0.124), ring(0, 0.88, zs, 0.2, 0.158), ring(0, 0.6, zs, 0.22, 0.185), ring(0, 0.35, zs, 0.226, 0.2), ring(0, hem, zs, 0.236, 0.212)] : [ring(0, 1.03, zs, 0.158, 0.126), ring(0, 0.93, zs, 0.198, 0.158), ring(0, 0.8, zs, 0.232, 0.19), ring(0, hem, zs - 0.01, 0.256, 0.21)], 'y', { color: l.cloth, w: wSkirt, n: 44, sub: 5, fold: 0.05, ribs: 9, seed: 3, open: robe ? 0.02 : 0.12 });
  T.loft([ring(0, 0.985, zs, 0.166, 0.134), ring(0, 1.01, zs, 0.172, 0.14), ring(0, 1.055, zs, 0.166, 0.135)], 'y', { color: l.trim, w: wSpine, n: 36, fold: 0.012 }); T.mesh(new THREE.TorusGeometry(0.024, 0.012, 8, 14).translate(0.05, 1.02, 0.135), l.trim, 0.9, 0, wSpine);
  // Sleeves, forearm guards, legs.
  for (const s of [1, -1]) {
    const y = J.upper_armL.y, z = J.upper_armL.z, z2 = J.forearmL.z, wide = robe ? 1.65 : 1;
    T.loft([ring(s * 0.085, y - 0.04, z + 0.022, 0.044, 0.058), ring(s * (ua - 0.045), y - 0.03, z + 0.012, 0.05, 0.06), ring(s * (ua + 0.01), y - 0.02, z + 0.004, 0.051, 0.058), ring(s * (ua + 0.09), y - 0.005, z, 0.052, 0.055), ring(s * (el - 0.03), y, z2, 0.056 * arm * (robe ? 1.25 : 1), 0.055 * arm), ring(s * (el + 0.07), y - (robe ? 0.02 : 0), z2, 0.052 * arm * wide, 0.052 * arm), ring(s * (robe ? el + 0.22 : el + 0.11), y - (robe ? 0.04 : 0), z2, robe ? 0.115 : 0.049, robe ? 0.06 : 0.047)], 'x', { color: l.cloth, w: wArm, n: 26, sub: 7, fold: 0.022, ribs: 3, seed: 7 + s });
    T.loft([ring(s * (el + 0.05), y, z2, 0.042, 0.042), ring(s * (el + 0.14), y, z2, 0.042, 0.041), ring(s * (ha - 0.02), y, z2, 0.031, 0.034), ring(s * (ha + 0.015), y, z2, 0.031, 0.037)], 'x', { color: robe ? bare : l.trim, rough: robe ? 0.6 : 0.95, w: wArm, n: 16, bands: robe ? undefined : [0.028, 1] });
    if (!robe) { const g = new THREE.CylinderGeometry(0.047, 0.041, 0.16, 12, 1, true, -1.1, 2.2); g.rotateZ(-s * Math.PI / 2); g.rotateX(-Math.PI / 2 * 1); g.translate(s * (el + 0.15), y + 0.004, z2); T.mesh(g, 0x565c63, 0.38, 0.9, wArm); }
    const lx = J.thighL.x, lz = J.thighL.z, kz = J.shinL.z, az = J.footL.z;
    T.loft([ring(s * lx * 0.75, 0.95, zs, 0.082, 0.095), ring(s * lx, hy - 0.06, lz + 0.005, 0.088, 0.095), ring(s * lx, (hy + ky) / 2, (lz + kz) / 2, 0.087, 0.092), ring(s * lx, ky + 0.03, kz + 0.005, 0.088, 0.09), ring(s * lx, ky - 0.06, kz - 0.005, 0.082, 0.088), ring(s * lx, ky - 0.13, kz - 0.01, 0.056, 0.062)], 'y', { color: l.trim, w: wLeg, n: 24, sub: 5, fold: 0.05, ribs: 5, seed: 12 + s });
    T.loft([ring(s * lx, ky - 0.09, kz - 0.008, 0.055, 0.062), ring(s * lx, ky - 0.17, kz - 0.018, 0.054, 0.061), ring(s * lx, fy + 0.06, az, 0.039, 0.045), ring(s * lx, fy - 0.01, az + 0.004, 0.04, 0.05)], 'y', { color: robe ? 0xd8cdb8 : 0x8c8474, w: wLeg, n: 18, sub: 5, bands: [0.034, 1] });
  }
  const foot = cut(rig, (p, b) => /foot|toe/.test(b) && p.y < 0.17); for (const f of foot) { let i = 0; T.mesh(f.g, 0x1c1a1a, 0.85, 0, () => f.w[i++]); }
  for (const s of [1, -1]) { const g = new THREE.BoxGeometry(0.098, 0.022, 0.26, 2, 1, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.pow(Math.abs(p.getZ(i)) / 0.16, 4) * 0.6)); g.translate(s * J.footL.x, 0.011, J.toeL.z * 0.5 + J.footL.z * 0.5 + 0.03); T.mesh(g, 0x54402a, 0.9, 0, (q): W => [['foot' + (s > 0 ? 'L' : 'R'), 1 - sm(J.toeL.z - 0.02, J.toeL.z + 0.02, q.z)], ['toe' + (s > 0 ? 'L' : 'R'), sm(J.toeL.z - 0.02, J.toeL.z + 0.02, q.z)]]); }
  for (const f of cut(rig, (p, b) => /hand|f_|thumb/.test(b) && Math.abs(p.x) > ha - 0.02)) { let i = 0; T.mesh(f.g, robe ? bare : 0x24211f, robe ? 0.6 : 0.8, 0, () => f.w[i++]); }
  // Head.
  const hc = v3(0, 1.665, 0.012), H = cut(rig, (p, b) => p.y > 1.5 && /head|neck/.test(b)), hg = new THREE.SphereGeometry(0.1, 48, 40), hp = hg.attributes.position, hu = hg.attributes.uv; void H;
  for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const ax = Math.abs(x), front = sm(0, 0.05, z); hu.setXY(i, x / 0.19 + 0.5, z < -0.01 ? 0.98 : y / 0.2 + 0.5); y *= 1.24; if (y < 0) { x *= 1 + y * 2.2; z *= 1 + y * 0.7; } z += front * (0.02 * G(x, 0, 0.014) * G(y, -0.026, 0.026) + 0.006 * G(x, 0, 0.011) * G(y, 0.004, 0.03) - 0.01 * G(ax, 0.034, 0.018) * G(y, 0.004, 0.013) + 0.006 * G(ax, 0.034, 0.03) * G(y, 0.03, 0.01) + 0.005 * G(ax, 0.045, 0.018) * G(y, -0.025, 0.016) + 0.007 * G(x, 0, 0.022) * G(y, -0.071, 0.01) + 0.009 * G(x, 0, 0.022) * G(y, -0.106, 0.016)); if (z < 0) z *= 1.1; hp.setXYZ(i, x * 0.83, y, z); }
  hg.computeVertexNormals(); hg.translate(hc.x, hc.y, hc.z);
  const shell = (r: number, test: (x: number, y: number, z: number) => boolean, wrinkle: number, seed: number, grow = 0) => { const g = new THREE.SphereGeometry(r, 48, 36), p = g.attributes.position, src = p.array.slice(), id: number[] = [], ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(k => test(src[k * 3], src[k * 3 + 1], src[k * 3 + 2]))) id.push(...t); } for (let i = 0; i < p.count; i++) { const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2], f = 1 + (fbm(x * 40 + seed, y * 34 + z * 30, 3) - 0.5) * wrinkle; p.setXYZ(i, x * 0.87 * f, y * 1.22 * f + (y < -0.03 ? -grow : 0), (z < 0 ? z * 1.14 : z) * f); } g.setIndex(id); g.computeVertexNormals(); g.translate(hc.x, hc.y, hc.z); return g; };
  const real = l.face === 'fox' ? null : head(l, (_x, y, z) => { const t = y + 0.35 * z, a = sm(1.525, 1.578, t), b = sm(1.455, 1.51, t), w = [a, (1 - a) * b, (1 - a) * (1 - b), 0]; return { i: [rig.index.get('head')!, rig.index.get('neck')!, rig.index.get('spine003')!, 0], w }; });
  if (real && l.face === 'wrap') T.mesh(real.wrap, l.trim, 0.95, 0, wHead);
  if (l.head === 'hood') { T.mesh(shell(0.122, (x, y, z) => !(z > 0.02 && (x * x) / 0.0056 + (y + 0.004) ** 2 / 0.0078 < 1), 0.12, 9, 0.02), l.cloth, 0.95, 0, wHead); }
  if (l.head === 'band') { const B = real!.band, y = B.y, k = 1; T.loft([ring(0, y - 0.017, B.z, B.a, B.b), ring(0, y, B.z, B.a, B.b), ring(0, y + 0.019, B.z, B.a * 0.985, B.b * 0.98)], 'y', { color: l.accent, w: wHead, n: 30, fold: 0.01 }); const g = new THREE.CylinderGeometry(B.b * k + 0.002, B.b * k + 0.004, 0.034, 14, 1, false, -0.42, 0.84), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * B.a / B.b); g.translate(0, y + 0.001, B.z); T.mesh(g, 0xa9b2ba, 0.3, 1, wHead); }
  if (l.head === 'hat') { const g = new THREE.LatheGeometry([[0.0, 0.135], [0.02, 0.13], [0.1, 0.078], [0.2, 0.022], [0.262, -0.012], [0.255, -0.02], [0.1, 0.055]].map(q => new THREE.Vector2(q[0], q[1])), 40), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), k = 0.75 + 0.3 * Math.abs(Math.sin(r * 160)) + (i % 2) * 0.08; c.set([k, k, k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.scale(0.9, 0.95, 0.9); g.rotateX(-0.09); g.translate(hc.x, hc.y + 0.06, hc.z - 0.004); T.mesh(g, 0xb08d55, 0.9, 0, wHead); }
  if (real) { const res: Part[] = [{ geo: T.build(), mat: cloth() }, { geo: real.skin, mat: real.mats[0], face: true }, { geo: real.hair, mat: real.mats[1], face: true }]; cache.set(key, fars(res)); return res; }
  foxMap ??= maskPaint();   const u = hg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - 0.5) * 0.98 + 0.5, u.getY(i)); hg.translate(0, 0, 0.012); const faceMat = new THREE.MeshPhysicalMaterial({ map: foxMap, roughness: 0.4, clearcoat: 0.4 });
  const F = new Tailor(rig.index); F.mesh(hg, 0xffffff, 0.6, 0, wHead); const faceGeo = F.build(); faceGeo.deleteAttribute('color'); faceGeo.deleteAttribute('aMR');
  const res: Part[] = [{ geo: T.build(), mat: cloth() }, { geo: faceGeo, mat: faceMat }]; cache.set(key, fars(res)); return res;
}
