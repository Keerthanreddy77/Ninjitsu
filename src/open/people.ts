import * as THREE from 'three';
import { manager } from '../world/assets.ts';
import type { Look } from './outfit.ts';
// Realistic heads. `tools/people.py` bakes them; every head shares one layout, so expressions are shared too.
type Ref = [number, number];
interface Person { pos: Ref; nor: Ref; skin: string; sheet: string; eye: number; hpos: Ref; hnor: Ref; hairV: number; hairN: number; hmove: Ref[]; wpos: Ref; wnor: Ref; widx: Ref; box: number[]; tone: number }
interface Meta { people: Record<string, Person>; geo: Record<string, { uv: Ref; idx: Ref }>; uv: Ref; idx: Ref; move: Ref[] }
export const FACE = { blink: 0, talk: 1, smile: 2, frown: 3 } as const;
/** Where the eyes sit on the shared skeleton. */
export const EYE = new THREE.Vector3(0, 1.668, 0.008);
let meta: Meta, bin: ArrayBuffer; const texs = new Map<string, THREE.Texture>(), mats = new Map<string, THREE.Material>();
export async function loadPeople() { const b = import.meta.env.BASE_URL; [meta, bin] = await Promise.all([fetch(`${b}models/people.json`).then(r => r.json()), fetch(`${b}models/people.bin`).then(r => r.arrayBuffer())]); for (const p of Object.values(meta.people)) { pic(p.skin); pic(p.sheet); } }
const pic = (n: string) => { let t = texs.get(n); if (!t) { t = new THREE.TextureLoader(manager).load(`${import.meta.env.BASE_URL}tex/people/${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; texs.set(n, t); } return t; };
const i16 = (r: Ref, s: number) => Float32Array.from(new Int16Array(bin, r[0], r[1]), v => v / s), i8 = (r: Ref) => Float32Array.from(new Int8Array(bin, r[0], r[1]), v => v / 127), u16 = (r: Ref) => new Uint16Array(bin, r[0], r[1]);
const place = (a: Float32Array) => { for (let i = 0; i < a.length; i += 3) { a[i] += EYE.x; a[i + 1] += EYE.y; a[i + 2] += EYE.z; } return a; };
/** Nobody named: a face that stays the same for the same outfit. */
export const personFor = (l: Look) => l.person && meta.people[l.person] ? l.person : ['man1', 'woman1', 'man2', 'woman2'][((l.hairShape ?? 0) + (l.cloth % 7)) % 4];
/** What the clothes need to know: how broad, and the colour of the hands. */
export const body = (l: Look) => { const n = personFor(l); return { slim: /suzu|akane|rin|sayo|woman/.test(n) ? 0.86 : n === 'tomo' ? 0.85 : 0.95, tone: meta.people[n].tone }; };
/** Skin that lets a little light through, with pores, and wet eyes. */
function skinMat(p: Person, tint: number) {
  const k = p.skin + tint, hit = mats.get(k); if (hit) return hit; const map = pic(p.skin), m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.4, color: tint, roughness: 0.56, envMapIntensity: 0.85 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEye; varying float vEye; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = aEye; vRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEye; varying vec3 vRest; float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vEye > .5) diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.8)) * 1.35;')
      .replace('#include <roughnessmap_fragment>', `float grain = h31(floor(vRest * 1500.)); float oil = smoothstep(.055, .0, abs(vRest.x)) * smoothstep(-.06, .07, vRest.y - 1.66); float roughnessFactor = vEye > .5 ? .07 : roughness - oil * .1 + (grain - .5) * .16;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if (vEye < .5) { float nl = dot(normal, directionalLights[0].direction); float w = smoothstep(-.45, .5, nl) - clamp(nl, 0., 1.); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * max(w, 0.) * vec3(.05, .016, .008); }
        #endif`);
  };
  mats.set(k, m); return m;
}
function hairMat(p: Person, hair: number) {
  const k = p.sheet + hair, hit = mats.get(k); if (hit) return hit; const c = new THREE.Color(hair).multiplyScalar(5); c.multiplyScalar(Math.min(1, 0.62 / Math.max(c.r, c.g, c.b))); const m = new THREE.MeshStandardMaterial({ map: pic(p.sheet), bumpMap: pic(p.sheet), bumpScale: 3.5, color: c, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.32, alphaToCoverage: true, envMapIntensity: 0.7 }); mats.set(k, m); return m;
}
export interface Head { skin: THREE.BufferGeometry; hair: THREE.BufferGeometry; mats: [THREE.Material, THREE.Material]; wrap: THREE.BufferGeometry; band: { y: number; z: number; a: number; b: number } }
/** Builds one head for an outfit. `weigh` ties each point to the skeleton. */
export function head(l: Look, weigh: (x: number, y: number, z: number) => { i: number[]; w: number[] }): Head {
  const p = meta.people[personFor(l)], g = new THREE.BufferGeometry(), pos = place(i16(p.pos, 40000)), n = pos.length / 3, f = (a: Float32Array, k: number) => new THREE.BufferAttribute(a, k), uv = Float32Array.from(u16(meta.uv), v => v / 65535);
  const bind = (geo: THREE.BufferGeometry, a: Float32Array, fixed: (i: number) => boolean) => { const c = a.length / 3, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4); for (let i = 0; i < c; i++) { const q = weigh(a[i * 3], fixed(i) ? 9 : a[i * 3 + 1], a[i * 3 + 2]); si.set(q.i, i * 4); sw.set(q.w, i * 4); } geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', f(sw, 4)); };
  g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(i8(p.nor), 3)); g.setAttribute('uv', f(uv, 2)); { const all = u16(meta.idx), keep: number[] = []; for (let i = 0; i < all.length; i += 3) { let under = 0; for (let k = 0; k < 3; k++) { const v = all[i + k] * 3, dy = pos[v + 1] - EYE.y; if (dy < -0.185 || (dy < -0.135 && Math.abs(pos[v]) > 0.066)) under++; } if (under < 3) keep.push(all[i], all[i + 1], all[i + 2]); } g.setIndex(keep); } g.setAttribute('aEye', f(Float32Array.from({ length: n }, (_, i) => i >= p.eye ? 1 : 0), 1)); bind(g, pos, i => i >= p.eye); g.morphTargetsRelative = true; g.morphAttributes.position = meta.move.map(r => f(i16(r, 400000), 3));
  // Room for a headband: the skull's own shape at the brow.
  const by = EYE.y + 0.05; let a = 0, lo = 9, hi = -9; for (let i = 0; i < p.eye; i++) if (Math.abs(pos[i * 3 + 1] - by) < 0.012) { a = Math.max(a, Math.abs(pos[i * 3])); lo = Math.min(lo, pos[i * 3 + 2]); hi = Math.max(hi, pos[i * 3 + 2]); } const band = { y: by, z: (lo + hi) / 2, a: a + 0.006, b: (hi - lo) / 2 + 0.006 };
  const sheet = meta.geo[p.sheet], hp = place(i16(p.hpos, 40000)), hn = i8(p.hnor), all = u16(sheet.idx), H = new THREE.BufferGeometry(), keep: number[] = [];
  if (l.head === 'band') for (let i = 0; i < p.hairV; i++) { const d = Math.abs(hp[i * 3 + 1] - by); if (d > 0.034) continue; const x = hp[i * 3] / band.a, z = (hp[i * 3 + 2] - band.z) / band.b, r = Math.hypot(x, z), to = 0.985, k = d < 0.018 ? 1 : 1 - (d - 0.018) / 0.016; if (r > to) { const s = 1 + (to / r - 1) * k; hp[i * 3] *= s; hp[i * 3 + 2] = band.z + (hp[i * 3 + 2] - band.z) * s; } }
  for (let i = 0; i < all.length; i += 3) { const t = [all[i], all[i + 1], all[i + 2]]; if (i < p.hairN) { if (l.head === 'hood') continue; if (l.head === 'hat' && t.some(k => hp[k * 3 + 1] > EYE.y + 0.078)) continue; } keep.push(...t); }
  H.setAttribute('position', f(hp, 3)); H.setAttribute('normal', f(hn, 3)); H.setAttribute('uv', f(Float32Array.from(u16(sheet.uv), v => v / 65535), 2)); H.setIndex(keep); bind(H, hp, i => i >= p.hairV); H.morphTargetsRelative = true; H.morphAttributes.position = p.hmove.map(r => { const o = new Float32Array(hp.length); o.set(i16(r, 400000), p.hairV * 3); return f(o, 3); });
  const wrap = new THREE.BufferGeometry(), wp = place(i16(p.wpos, 40000)); wrap.setAttribute('position', f(wp, 3)); wrap.setAttribute('normal', f(i8(p.wnor), 3)); wrap.setAttribute('uv', f(Float32Array.from({ length: wp.length / 3 * 2 }, (_, i) => wp[Math.floor(i / 2) * 3 + (i % 2)] * 9), 2)); wrap.setIndex(new THREE.BufferAttribute(u16(p.widx), 1));
  return { skin: g, hair: H, mats: [skinMat(p, l.tint ?? 0xffffff), hairMat(p, l.hair)], wrap, band };
}
