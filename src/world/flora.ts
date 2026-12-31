import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { REGIONS, sample, OUTSIDE, LAKE } from '../core/map.ts';
import { fbm, makeRng, type Rng } from '../core/rng.ts';
import { manager, surface } from './assets.ts';
import { riverDistance, type Terrain } from './terrain.ts';

const pic = async (n: string) => { const t = await new THREE.TextureLoader(manager).loadAsync(`${import.meta.env.BASE_URL}tex/leaf/${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function bend(g: THREE.BufferGeometry, cy: number, up: number) {
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), (p.getY(i) - cy) * 0.6 + up, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** Darkens leaves near the middle of the crown, where little light gets in. */
function depth(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number) { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const firLen = (f: number) => 0.31 * Math.pow(1 - f, 0.8) + 0.045;
/** Boughs of real fir sprigs: long and drooping low down, short and lifted at the top. */
function firCrown(rng: Rng, tiers: number, far = false) {
  const out: THREE.BufferGeometry[] = [];
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = 0.13 + f * 0.8, n = far ? 5 : Math.round(8 - f * 3);
    for (let k = 0; k < n; k++) {
      const len = firLen(f) * (0.72 + rng() * 0.5), wide = len * (far ? 0.85 : 0.66), g = new THREE.PlaneGeometry(len, wide, far ? 2 : 4, far ? 1 : 2), p = g.attributes.position; g.translate(len / 2, 0, 0); g.rotateX(-Math.PI / 2 + (rng() - 0.5) * 0.9);
      for (let i = 0; i < p.count; i++) { const q = p.getX(i) / len, side = Math.abs(p.getZ(i)) / wide; p.setY(i, p.getY(i) + len * ((0.14 + f * 0.34) * q - (0.62 - f * 0.3) * q * q - side * side * 0.5)); }
      g.rotateY((k / n) * Math.PI * 2 + t * 1.3 + rng() * 0.7); g.translate(0, y + (rng() - 0.5) * 0.05, 0); out.push(g);
    }
  }
  for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.16, 0.07); g.rotateZ(Math.PI / 2); g.rotateY(k * 1.05); g.translate(0, 0.96, 0); out.push(g); }
  return depth(bend(mergeGeometries(out)!, 0.4, 0.25), (x, y, z) => 0.42 + 0.68 * Math.min(1, Math.hypot(x, z) / firLen(Math.max(0, Math.min(1, (y - 0.13) / 0.8)))));
}
/** Where the leaves of a broad tree gather: one clump at the end of each limb. */
function clumps(seed: number) { const r = makeRng(seed), n = 9 + (seed % 3); return Array.from({ length: n }, (_, i) => { const a = i * 2.4 + r() * 0.8, k = i / (n - 1), out = (0.3 - k * 0.2) * (0.75 + r() * 0.45); return { p: new THREE.Vector3(Math.cos(a) * out, 0.47 + k * 0.38 + (r() - 0.5) * 0.08, Math.sin(a) * out), r: 0.125 + r() * 0.055 }; }); }
function broadCrown(rng: Rng, far = false, seed = 1, sheet = 2) {
  const out: THREE.BufferGeometry[] = [];
  for (const c of clumps(seed)) for (let k = 0; k < (far ? 7 : 26); k++) {
    const a = rng() * 7, e = Math.acos(1 - rng() * 1.75), q = c.r * (0.45 + Math.sqrt(rng()) * 0.65), s = (far ? 0.21 : 0.115) * (0.75 + rng() * 0.55), g = new THREE.PlaneGeometry(s, s, 1, 1), uv = g.attributes.uv, tx = rng() * sheet | 0, ty = rng() * sheet | 0; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + tx) / sheet, (uv.getY(i) + ty) / sheet);
    g.rotateZ(rng() * 7); g.rotateX((rng() - 0.5) * 2.6); g.rotateY(rng() * 7); g.translate(c.p.x + Math.cos(a) * Math.sin(e) * q * 1.25, c.p.y + Math.cos(e) * q * 0.8, c.p.z + Math.sin(a) * Math.sin(e) * q * 1.25); out.push(g);
  }
  return depth(bend(mergeGeometries(out)!, 0.55, 0.15), (x, y, z) => { let d = 9; for (const c of clumps(seed)) d = Math.min(d, Math.hypot(x - c.p.x, (y - c.p.y - 0.03) * 1.2, z - c.p.z) / c.r); return Math.min(1.12, 0.45 + 0.4 * d + 0.35 * (y - 0.45)); });
}
const trunk = (r: number, h: number) => { const g = new THREE.CylinderGeometry(r * 0.35, r, h, 6, 1, true); g.translate(0, h / 2 - 0.03, 0); return g; };
/** A stem that flares at the root, with bare limbs reaching for each clump. */
function limbs(seed: number, fir: boolean) {
  const out: THREE.BufferGeometry[] = [], r = makeRng(seed + 90), tube = (pts: THREE.Vector3[], r0: number, r1: number, n: number, seg: number) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, 1, n), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength(); for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), f = i / seg, w = r0 + (r1 - r0) * Math.pow(f, 0.8) + (r0 > 0.02 ? 0.018 * Math.exp(-f * 16) : 0); for (let k = 0; k <= n; k++) { const j = i * (n + 1) + k; p.setXYZ(j, o.x + (p.getX(j) - o.x) * w, o.y + (p.getY(j) - o.y) * w, o.z + (p.getZ(j) - o.z) * w); uv.setXY(j, k / n * 2, f * L * 3.2); } } g.computeVertexNormals(); out.push(g); };
  const j = () => (r() - 0.5) * 0.03; if (fir) { tube([new THREE.Vector3(0, -0.04, 0), new THREE.Vector3(j() * 0.4, 0.3, j() * 0.4), new THREE.Vector3(0, 0.94, 0)], 0.021, 0.003, 9, 9); for (let i = 0; i < 9; i++) { const a = r() * 7, y = 0.05 + r() * 0.14, l = 0.05 + r() * 0.09; tube([new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.cos(a) * l, y - 0.012 - r() * 0.02, Math.sin(a) * l)], 0.0032, 0.0008, 4, 2); } }
  else { const bend1 = new THREE.Vector3(j(), 0.2, j()), fork = new THREE.Vector3(j() * 1.6, 0.36, j() * 1.6); tube([new THREE.Vector3(0, -0.04, 0), bend1, fork, new THREE.Vector3(j(), 0.76, j())], 0.027, 0.004, 10, 12); for (const c of clumps(seed)) { const y = 0.24 + r() * 0.2, s = new THREE.Vector3(0, y, 0).lerp(fork, y > 0.3 ? 0.6 : 0.2).setY(y); tube([s, s.clone().lerp(c.p, 0.5).add(new THREE.Vector3(j(), 0.025, j())), c.p.clone().add(new THREE.Vector3(0, -0.02, 0))], 0.0105, 0.0022, 5, 5); } }
  return mergeGeometries(out)!;
}
/** Fern fronds arching from one root. */
function fern(rng: Rng) { const out: THREE.BufferGeometry[] = []; for (let k = 0; k < 11; k++) { const L = 0.75 + rng() * 0.5, g = new THREE.PlaneGeometry(0.24, L, 2, 5), p = g.attributes.position, up = 0.5 + rng() * 0.6; g.translate(0, L / 2, 0); for (let i = 0; i < p.count; i++) { const q = p.getY(i) / L, x = p.getX(i); p.setXYZ(i, x, L * (up * q - 0.62 * q * q) - Math.abs(x) * 0.35, L * q * 0.82); } g.rotateY(k * 2.4 + rng()); out.push(g); } return depth(bend(mergeGeometries(out)!, -0.3, 0.6), (x, _y, z) => 0.45 + 0.6 * Math.min(1, Math.hypot(x, z))); }
export const wind = { value: 0 };
/** Sunlight glowing through thin leaves when seen against the light. */
export const LIT = `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float thru = pow(saturate(dot(-geometryViewDir, directionalLights[0].direction)), 3.); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.1, .55) * (directLight.color * .75 + directionalLights[0].color * .1) * thru * .42; }
      #endif`;
/** Leaves nearer to the camera than this dissolve so they never hide the player. */
export const nearClear = { value: 0 };
function sway(m: THREE.Material, amt: number, fill = 0.25) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = wind; sh.uniforms.uClear = nearClear;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .23; transformed.x += (sin(uTime * 1.3 + ph) + sin(uTime * 2.9 + ph * 2. + position.y * 8.) * .35) * ${amt.toFixed(3)} * position.y * position.y;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uClear;').replace('#include <map_fragment>', `#include <map_fragment>\nif (uClear > 0.) { float nd = length(vViewPosition); if (nd < uClear && smoothstep(uClear * .55, uClear, nd) < fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00583))))) discard; }\n{ vec2 mq = vMapUv * vec2(textureSize(map, 0)); float mip = .5 * log2(max(dot(dFdx(mq), dFdx(mq)), dot(dFdy(mq), dFdy(mq))) + 1e-6); diffuseColor.a *= 1. + max(0., mip) * ${fill.toFixed(3)}; }`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n{ vec3 fc = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal = normalize(normalize(vNormal) + fc * .45 * sign(dot(fc, vNormal))); }`).replace('#include <lights_fragment_end>', LIT);
  };
  m.customProgramCacheKey = () => 'sway' + amt + fill;
}
/** A flat picture of a whole tree that always faces the camera, for trees far away. */
export interface Card { mat: THREE.MeshStandardMaterial; parts: [THREE.BufferGeometry, THREE.MeshStandardMaterial][]; w: number; h: number; back: number }
const flat = new THREE.PlaneGeometry(1, 1);
function card(parts: Card['parts'], w: number, h: number, back: number): Card & { geo: THREE.BufferGeometry } {
  const geo = flat.clone(); geo.scale(w, h, 1); geo.translate(0, h / 2 - 0.04, 0); geo.computeBoundingSphere(); const mat = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85 }); sway(mat, 0.03); const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { was(s, r); s.uniforms.uSorted = sortedAt; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uSorted;').replace('#include <beginnormal_vertex>', `vec3 toEye = cameraPosition - instanceMatrix[3].xyz; toEye.y = 0.; toEye = normalize(toEye + vec3(1e-4)); mat3 inv = transpose(mat3(instanceMatrix)); vec3 rl = normalize(inv * vec3(toEye.z, 0., -toEye.x)), fl = normalize(inv * toEye); vec3 objectNormal = normalize(rl * position.x * 2.6 + vec3(0., (position.y - .4) * .6 + .25, 0.) + fl * .22);`).replace('#include <begin_vertex>', 'vec3 transformed = rl * position.x + vec3(0., position.y, 0.); if (distance(instanceMatrix[3].xyz, uSorted.xyz) < uSorted.w) transformed = vec3(0.);'); }; mat.customProgramCacheKey = () => 'card';
  return { geo, mat, parts, w, h, back };
}
/** Photographs each tree once for its far-away picture. */
export function bake(r: THREE.WebGLRenderer, cards: Card[]) {
  const old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); for (const c of cards) {
    const rt = new THREE.WebGLRenderTarget(320, 448, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-c.w / 2, c.w / 2, c.h - 0.04, -0.04, 0.1, 10); cam.position.z = 5; const tmp: THREE.Material[] = [];
    for (const [g, m] of c.parts) { const b = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, side: THREE.DoubleSide, vertexColors: m.vertexColors, color: m.vertexColors ? 0xffffff : 0x9a9088 }); tmp.push(b); s.add(new THREE.Mesh(g, b)); }
    r.setClearColor(c.back, 0); r.setRenderTarget(rt); r.clear(); r.render(s, cam); rt.texture.anisotropy = 4; c.mat.map = rt.texture; c.mat.needsUpdate = true; tmp.forEach(m => m.dispose());
  } r.setRenderTarget(old); r.setClearColor(cc, ca);
}
/** `to`: how far away this shape stops being used. No shape means not drawn. */
type Tier = { geo: THREE.BufferGeometry | null; mat: THREE.Material; to: number; /** Hides itself up close, so the full list never changes. */ rest?: boolean };
/** Where the cards were last sorted from, and how near they start. */
const sortedAt = { value: new THREE.Vector4(0, 0, 0, 0) };
/** One kind of plant across the whole valley, drawn in a few large batches sorted by distance. */
export class Grove {
  meshes: THREE.InstancedMesh[] = []; private n: number; private m: Float32Array; private c: Float32Array; private tiers: Tier[]; private slot: (THREE.InstancedMesh | null)[]; private tint: boolean;
  constructor(spots: { m: THREE.Matrix4; c: THREE.Color }[], tint: boolean, shadow: boolean, tiers: Tier[]) {
    this.n = spots.length; this.tiers = tiers; this.tint = tint; this.m = new Float32Array(this.n * 16); this.c = new Float32Array(this.n * 3); spots.forEach((s, i) => { s.m.toArray(this.m, i * 16); s.c.toArray(this.c, i * 3); });
    this.slot = tiers.map(t => { if (!t.geo) return null; const o = new THREE.InstancedMesh(t.geo, t.mat, this.n); o.instanceMatrix.array.set(this.m); if (tint) o.instanceColor = new THREE.InstancedBufferAttribute(this.c.slice(), 3); o.frustumCulled = false; o.castShadow = shadow && !t.rest; o.receiveShadow = true; this.meshes.push(o); return o; });
  }
  sort(e: THREE.Vector3, k: number) {
    const T = this.tiers, near = T.map((t, i) => (i ? T[i - 1].to * k : 0) ** 2), end = T.map(t => (t.to * k) ** 2), cnt = T.map(() => 0); if (T.length < 2) return;
    for (let i = 0; i < this.n; i++) { const q = i * 16, dx = this.m[q + 12] - e.x, dy = this.m[q + 13] - e.y, dz = this.m[q + 14] - e.z, d = dx * dx + dy * dy + dz * dz; for (let t = 0; t < T.length; t++) { if (d < near[t] || d >= end[t]) continue; const o = this.slot[t]; if (!o || T[t].rest) break; const w = cnt[t]++, M = o.instanceMatrix.array; for (let j = 0; j < 16; j++) M[w * 16 + j] = this.m[q + j]; if (this.tint) { const C = o.instanceColor!.array; C[w * 3] = this.c[i * 3]; C[w * 3 + 1] = this.c[i * 3 + 1]; C[w * 3 + 2] = this.c[i * 3 + 2]; } break; } }
    T.forEach((t, i) => { const o = this.slot[i]; if (!o || t.rest) return; o.count = cnt[i]; o.visible = cnt[i] > 0; const up = (a: THREE.BufferAttribute, w: number) => { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, cnt[i]) * w); a.needsUpdate = true; }; up(o.instanceMatrix, 16); if (o.instanceColor) up(o.instanceColor, 3); });
  }
}
export const CARDS = 17;
export function sortGroves(gs: Grove[], e: THREE.Vector3, k: number) { sortedAt.value.set(e.x, e.y, e.z, CARDS * k); for (const g of gs) g.sort(e, k); }
export async function leafMaterials() {
  const [a, b, c, d] = await Promise.all(['fir', 'leaf', 'shrub', 'fern'].map(pic)), mk = (map: THREE.Texture, alphaTest: number, roughness: number, amt: number, fill = 0.25) => { const m = new THREE.MeshStandardMaterial({ map, alphaTest, side: THREE.DoubleSide, roughness, vertexColors: true, envMapIntensity: 0.8 }); sway(m, amt, fill); return m; };
  return { fir: mk(a, 0.5, 0.8, 0.03, 0.09), leaf: mk(b, 0.4, 0.62, 0.035), shrub: mk(c, 0.4, 0.66, 0.02), fern: mk(d, 0.4, 0.7, 0.012), bark: surface('bark_brown_02'), cards: [] as Card[], groves: [] as Grove[] };
}
export type Leaf = Awaited<ReturnType<typeof leafMaterials>>;
export const crowns = { fir: firCrown, broad: broadCrown, trunk };

export interface PlantOptions { chunk?: number; road?: (x: number, z: number) => number; clear?: (x: number, z: number) => boolean; trees?: (x: number, z: number, r: number) => void; many?: number }
export function plant(scene: THREE.Object3D, t: Terrain, density: number, mats: Leaf, opt: PlantOptions = {}) {
  const rng = makeRng(77), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
  type Spot = { m: THREE.Matrix4; c: THREE.Color };
  const firs: Spot[][] = [[], [], []], broads: Spot[][] = [[], [], []], shrubs: Spot[] = [], ferns: Spot[] = [], rocks: Spot[] = [];
  const add = (list: Spot[], x: number, z: number, s: number, c: THREE.Color, sink = 0.05, sq = 1) => {
    e.set((rng() - 0.5) * 0.08, rng() * 7, (rng() - 0.5) * 0.08); q.setFromEuler(e);
    list.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, t.height(x, z) - sink, z), q, new THREE.Vector3(s * sq, s, s * sq)), c });
  };
  const N = 38000 * density * (opt.many ?? 1);
  for (let i = 0; i < N; i++) {
    const x = (rng() - 0.5) * 212, z = (rng() - 0.5) * 176, y = t.height(x, z); if (y < 0.45) continue;
    const s = sample(x, z), rd = riverDistance(x, z); if (rd < 3) continue; if (opt.road && opt.road(x, z) < 0.9 || opt.clear?.(x, z)) continue;
    const slope = Math.max(Math.abs(t.height(x + 0.8, z) - y), Math.abs(t.height(x, z + 0.8) - y)) / 0.8; if (slope > 1.25) continue;
    const reg = s.id >= 0 ? REGIONS[s.id] : null, clump = fbm(x * 0.11 + 20, z * 0.11, 3);
    let p = 0.45, red = 0.05;
    if (s.id === OUTSIDE) p = clump > 0.42 ? 0.62 : 0.12;
    else if (s.id === LAKE) p = 0.12;
    else if (reg) {
      const centre = Math.hypot(x - reg.x, z - reg.z); if (centre < 4.6) continue;
      p = reg.terrain === 'forest' ? 1.6 : reg.terrain === 'mountain' ? (clump > 0.45 ? 0.55 : 0.05) : reg.terrain === 'village' ? 0.13 : 0.012;
      if (reg.terrain === 'village') red = 0.7;
      if (reg.terrain !== 'mountain' && s.edge < 1.3) p = Math.max(p * 0.5, clump > 0.5 ? 0.4 : 0.05);
      if (s.edge < 0.35) p = 0;
      if (reg.key === 'red-maple') red = 0.75; else if (reg.key === 'heron-wood') red = 0.4; else if (reg.terrain === 'forest') red = 0.1;
      if (t.field(x, z) > 0.55 && s.edge > 1) p = 0.006;
    }
    if (y > 11) p *= 0.15;
    if (rng() > p) continue; opt.trees?.(x, z, 0.09);
    if (rng() < red) {
      const autumn = reg?.key === 'red-maple' ? 0.95 : 0.55, h = rng();
      const c = rng() < autumn ? new THREE.Color().setHSL(0.015 + h * 0.075, 0.72, 0.27 + h * 0.13) : new THREE.Color().setHSL(0.21 + h * 0.06, 0.48, 0.15 + rng() * 0.05);
      add(broads[rng() * 3 | 0], x, z, 2 + rng() * 1.2, c);
    } else add(firs[rng() * 3 | 0], x, z, 2.1 + rng() * 1.9, new THREE.Color().setHSL(0.16 + rng() * 0.1, 0.3, 0.55 + rng() * 0.35), 0.08, 0.85 + rng() * 0.3);
  }
  for (let i = 0; i < 5200 * density; i++) {
    const x = (rng() - 0.5) * 140, z = (rng() - 0.5) * 104, y = t.height(x, z); if (y < 0.3 || t.field(x, z) > 0.4 || fbm(x * 0.3, z * 0.3 + 60, 2) < 0.5) continue; if (opt.road && opt.road(x, z) < 0.6 || opt.clear?.(x, z)) continue;
    if (rng() < 0.8) add(shrubs, x, z, 0.45 + rng() * 0.55, new THREE.Color().setHSL(0.19 + rng() * 0.09, 0.42, 0.11 + rng() * 0.07), 0.22);
    else if (rng() < 0.45) add(ferns, x, z, 0.16 + rng() * 0.12, new THREE.Color().setHSL(0.22 + rng() * 0.06, 0.2, 0.75 + rng() * 0.25), 0.01);
    else add(rocks, x, z, 0.15 + rng() * rng() * 0.8, new THREE.Color().setScalar(0.75 + rng() * 0.4), 0.05);
  }
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], tint: boolean, shadow = true, tiers?: Tier[]): void => { if (!spots.length) return; const g = new Grove(spots, tint, shadow, tiers && opt.chunk ? tiers : [{ geo: tiers?.[1]?.geo ?? geo, mat, to: 1e9 }]); g.meshes.forEach(m => scene.add(m)); if (opt.chunk) mats.groves.push(g); };
  const tree = (list: Spot[], near: THREE.BufferGeometry, mid: THREE.BufferGeometry, stem: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, w: number, back: number) => { if (!list.length) return; const c = card([[near, mat], [stem, mats.bark]], w, 1.06, back); mats.cards.push(c); mk(near, mat, list, true, true, [{ geo: near, mat, to: 6.5 }, { geo: mid, mat, to: CARDS }, { geo: c.geo, mat: c.mat, to: 1e9, rest: true }]); mk(stem, mats.bark, list, false, true, [{ geo: stem, mat: mats.bark, to: CARDS }, { geo: null, mat: mats.bark, to: 1e9 }]); };
  firs.forEach((f, i) => tree(f, firCrown(makeRng(i + 9), 15 + i), firCrown(makeRng(i + 9), 8 + i, true), limbs(i, true), mats.fir, 0.8, 0x141d0e));
  broads.forEach((f, i) => tree(f, broadCrown(makeRng(i + 30), false, i + 1), broadCrown(makeRng(i + 30), true, i + 1), limbs(i + 1, false), mats.leaf, 1.06, 0x808080));
  const low = (g: THREE.BufferGeometry) => { g.translate(0, -0.42, 0); return g; }, s1 = low(broadCrown(makeRng(60), false, 5, 1)), s2 = low(broadCrown(makeRng(60), true, 5, 1)); mk(s1, mats.shrub, shrubs, true, false, [{ geo: s1, mat: mats.shrub, to: 4 }, { geo: s2, mat: mats.shrub, to: 30 }, { geo: null, mat: mats.shrub, to: 1e9 }]);
  const fe = fern(makeRng(3)); mk(fe, mats.fern, ferns, true, false, [{ geo: fe, mat: mats.fern, to: 11 }, { geo: null, mat: mats.fern, to: 1e9 }]);
  const rock = (detail: number) => { const rk = new THREE.IcosahedronGeometry(1, detail), rp = rk.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 0.65 + fbm(x * 1.6 + 9, z * 1.6 + y * 2, 3) * 0.75; rp.setXYZ(i, x * k, y * k * 0.7, z * k * 0.9); } const g = mergeVertices(rk.deleteAttribute('normal') as THREE.BufferGeometry); g.computeVertexNormals(); return g; }, rk = rock(4);
  const rm = surface('lichen_rock', 1.2, { color: 0xffffff }); mk(rk, rm, rocks, true, true, [{ geo: rk, mat: rm, to: 9 }, { geo: rock(2), mat: rm, to: 34 }, { geo: rock(1), mat: rm, to: 1e9 }]);
  void M; void up;
  return { trees: firs.flat().length + broads.flat().length };
}
