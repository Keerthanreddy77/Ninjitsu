import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { REGIONS, sample } from '../core/map.ts';
import { makeRng } from '../core/rng.ts';
import { surface as scan, tex } from './assets.ts';
import type { Terrain } from './terrain.ts';

type Kit = Record<'tile' | 'thatch' | 'wall' | 'wood' | 'stone' | 'red' | 'cloth' | 'paper', THREE.BufferGeometry[]>;
export const kit = (): Kit => ({ tile: [], thatch: [], wall: [], wood: [], stone: [], red: [], cloth: [], paper: [] });
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, uv = 1) => {
  const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < u.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); if (nx > 0.5) u.setXY(i, p.getZ(i) * uv, p.getY(i) * uv); else if (ny > 0.5) u.setXY(i, p.getX(i) * uv, p.getZ(i) * uv); else u.setXY(i, p.getX(i) * uv, p.getY(i) * uv); }
  g.translate(x, y, z); return g;
};
/** Hip-and-gable roof with upswept eaves. Ridge runs along x. */
function roof(w: number, d: number, h: number, y: number, hip: number, uv = 0.8) {
  const nu = 14, nv = 7, pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const v = j / nv, u = i / nu * 2 - 1, half = THREE.MathUtils.lerp(w / 2 - hip, w / 2, v), curve = Math.pow(v, 0.78);
      const lift = Math.pow(Math.abs(u), 3) * v * v * h * 0.2;
      pos.push(u * half, y + h * (1 - curve) + lift, side * v * d / 2); uvs.push(u * half * uv, v * d * 0.62 * uv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; if (side > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c); }
  }
  if (hip > 0) for (const s of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const v = j / nv, u = i / nu * 2 - 1, k = Math.pow(v, 0.78); pos.push(s * THREE.MathUtils.lerp(w / 2 - hip, w / 2, v), y + h * (1 - k) + Math.pow(Math.abs(u), 3) * v * v * h * 0.2, u * v * d / 2); uvs.push(u * v * d / 2 * uv, v * hip * uv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1; if (s > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function house(k: Kit, w: number, d: number, h: number, thatch: boolean) {
  const f = 0.16; k.stone.push(box(w * 1.04, 0.5, d * 1.04, 0, -0.1, 0)); k.wall.push(box(w, h, d, 0, f + h / 2, 0, 0.8));
  k.wood.push(box(w * 1.12, 0.05, d * 1.2, 0, f + 0.03, 0));
  const nx = Math.round(w / 0.45), nz = Math.round(d / 0.45), t = 0.05;
  for (let i = 0; i <= nx; i++) for (const s of [1, -1]) k.wood.push(box(t, h, t, -w / 2 + w * i / nx, f + h / 2, s * d / 2));
  for (let i = 1; i < nz; i++) for (const s of [1, -1]) k.wood.push(box(t, h, t, s * w / 2, f + h / 2, -d / 2 + d * i / nz));
  for (const y of [0.42, 0.97]) { for (const s of [1, -1]) { k.wood.push(box(w + t, t, t * 1.2, 0, f + h * y, s * d / 2)); k.wood.push(box(t * 1.2, t, d, s * w / 2, f + h * y, 0)); } }
  for (let i = 0; i < nx; i++) if (i % 2 === 0) k.paper.push(box(w / nx * 0.8, h * 0.46, 0.02, -w / 2 + w * (i + 0.5) / nx, f + h * 0.68, d / 2 + 0.012));
  const over = thatch ? 0.5 : 0.42, rh = thatch ? h * 1.25 : h * 0.72;
  (thatch ? k.thatch : k.tile).push(roof(w + over * 2, d + over * 2, rh, f + h * 0.94, thatch ? 0.5 : 0.62));
  k.wood.push(box(w + over * 1.6, 0.05, d + over * 1.5, 0, f + h * 0.96, 0));
  (thatch ? k.wood : k.stone).push(box(w + over * 2 - (thatch ? 1 : 1.2), 0.1, 0.14, 0, f + h * 0.94 + rh + 0.02, 0));
}
export function pagoda(k: Kit, tiers: number) {
  let y = 0; k.stone.push(box(2, 0.7, 2, 0, 0, 0)); y = 0.35;
  for (let i = 0; i < tiers; i++) {
    const w = 1.35 - i * 0.2, h = 0.62; k.wall.push(box(w, h, w, 0, y + h / 2, 0));
    for (const a of [-1, -0.33, 0.33, 1]) for (const s of [1, -1]) { k.red.push(box(0.06, h, 0.06, a * w / 2, y + h / 2, s * w / 2)); k.red.push(box(0.06, h, 0.06, s * w / 2, y + h / 2, a * w / 2)); }
    k.wood.push(box(w + 0.7, 0.05, w + 0.7, 0, y + h, 0)); k.tile.push(roof(w + 1.05, w + 1.05, 0.42, y + h, w / 2 + 0.38)); y += h + 0.3;
  }
  const s = new THREE.CylinderGeometry(0.02, 0.04, 0.9, 6); s.translate(0, y + 0.4, 0); k.wood.push(s);
}
export function torii(k: Kit, s = 1) {
  for (const x of [-0.75, 0.75]) { const c = new THREE.CylinderGeometry(0.075 * s, 0.09 * s, 1.9 * s, 10); c.rotateZ(x > 0 ? 0.04 : -0.04); c.translate(x * s, 0.9 * s, 0); k.red.push(c); }
  k.red.push(box(1.9 * s, 0.1 * s, 0.09 * s, 0, 1.5 * s, 0)); k.red.push(box(2.3 * s, 0.13 * s, 0.17 * s, 0, 1.83 * s, 0)); k.wood.push(box(2.5 * s, 0.07 * s, 0.24 * s, 0, 1.93 * s, 0)); k.red.push(box(0.12 * s, 0.24 * s, 0.07 * s, 0, 1.67 * s, 0));
}
export function lantern(k: Kit, s = 1) {
  const c = (r1: number, r2: number, h: number, y: number, n = 6) => { const g = new THREE.CylinderGeometry(r1 * s, r2 * s, h * s, n); g.translate(0, y * s, 0); return g; };
  k.stone.push(c(0.13, 0.17, 0.08, 0.04), c(0.05, 0.065, 0.42, 0.28, 10), c(0.14, 0.09, 0.07, 0.52), c(0.04, 0.24, 0.13, 0.82), c(0.02, 0.05, 0.08, 0.92)); k.paper.push(c(0.09, 0.09, 0.19, 0.65));
  for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(0.03 * s, 0.2 * s, 0.03 * s); g.translate(Math.cos(i * Math.PI / 3) * 0.095 * s, 0.65 * s, Math.sin(i * Math.PI / 3) * 0.095 * s); k.stone.push(g); }
}
function camp(k: Kit, rng: () => number) {
  for (let i = 0; i < 26; i++) { if (i > 11 && i < 15) continue; const a = i / 26 * Math.PI * 2, c = new THREE.CylinderGeometry(0.045, 0.06, 0.85 + rng() * 0.2, 5); c.rotateZ((rng() - 0.5) * 0.16); c.translate(Math.cos(a) * 2.1, 0.34, Math.sin(a) * 2.1); k.wood.push(c); }
  for (const [x, z, r] of [[-0.8, -0.75, 0.4], [0.9, -0.55, -0.6]]) { const g = new THREE.ConeGeometry(0.72, 0.9, 4, 1); g.rotateY(Math.PI / 4 + r); g.translate(x, 0.4, z); k.cloth.push(g); }
  for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(0.03, 0.04, 0.5, 5); g.rotateZ(1.2); g.rotateY(i); g.translate(Math.cos(i) * 0.1, 0.08, 0.6 + Math.sin(i) * 0.1); k.wood.push(g); }
}
export function kitMaterials(k = 1) {
  const surface = (n: string, r: number, o: THREE.MeshStandardMaterialParameters) => scan(n, r * k, o);
  return {
    tile: surface('grey_roof_tiles', 1.2, { color: 0x9aa0a8, side: THREE.DoubleSide }), thatch: surface('reed_roof_03', 1, { color: 0xb8a58a, side: THREE.DoubleSide }),
    wall: surface('plastered_wall', 0.7, { color: 0xe9dfcb }), wood: surface('dark_wood', 1.5, { color: 0x8a7462 }), stone: surface('lichen_rock', 0.9, { color: 0xe8e4da }),
    red: new THREE.MeshStandardMaterial({ color: 0x8f2a18, roughness: 0.7, normalMap: tex('dark_wood_n', false, 1), roughnessMap: tex('plastered_wall_arm', false, 0.7) }), cloth: surface('denim_fabric', 2, { color: 0xb39c78, side: THREE.DoubleSide }),
    paper: new THREE.MeshStandardMaterial({ color: 0xf6e3b8, emissive: 0xffa646, emissiveIntensity: 0.75, roughness: 0.9 }),
  } as Record<keyof Kit, THREE.MeshStandardMaterial>;
}
export function assemble(k: Kit, mats: Record<keyof Kit, THREE.Material>) {
  const g = new THREE.Group();
  for (const key of Object.keys(k) as (keyof Kit)[]) if (k[key].length) {
    const geo = mergeGeometries(k[key].map(x => { const y = x.index ? x.toNonIndexed() : x; for (const n of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(n)) y.deleteAttribute(n); return y; }))!;
    const m = new THREE.Mesh(mergeVertices(geo), mats[key]); m.castShadow = key !== 'paper'; m.receiveShadow = true; g.add(m);
  }
  return g;
}
const place = (into: Kit, from: Kit, x: number, y: number, z: number, r: number, s: number) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(s, s, s));
  for (const key of Object.keys(from) as (keyof Kit)[]) for (const g of from[key]) into[key].push(g.clone().applyMatrix4(m));
};
export interface Footprint { x: number; z: number; y: number; r: number; w: number; d: number; h: number; roof: number; over: number }
export function build(scene: THREE.Object3D, t: Terrain, open?: { road: (x: number, z: number) => number; feet: Footprint[]; lamps: THREE.Vector3[]; detail: number }) {
  const rng = makeRng(404), all = kit(), camps = new Map<number, THREE.Group>(), mats = kitMaterials(open?.detail ?? 1), smokes: THREE.Vector3[] = [];
  const low = (x: number, z: number) => Math.min(t.height(x - 0.7, z - 0.7), t.height(x + 0.7, z - 0.7), t.height(x - 0.7, z + 0.7), t.height(x + 0.7, z + 0.7));
  for (const r of REGIONS) {
    if (r.terrain === 'village') {
      const used: [number, number][] = []; let n = 0;
      for (let tries = 0; tries < 900 && n < 17; tries++) {
        const a = rng() * 7, q = 4.6 + rng() * 6.5, x = r.x + Math.cos(a) * q, z = r.z + Math.sin(a) * q * 0.8, s = sample(x, z);
        if (s.id !== r.id || s.edge < 1.4 || low(x, z) < 0.7 || used.some(u => Math.hypot(u[0] - x, u[1] - z) < 2.75) || (open && open.road(x, z) < 1.5)) continue;
        used.push([x, z]); const k = kit();
        let w = 1.35, d = 1.35, h = 3.3, th = false; if (n === 0) pagoda(k, 4); else { w = 1.3 + rng() * 0.8; d = 0.95 + rng() * 0.35; h = 0.72 + rng() * 0.12; th = rng() < 0.38; house(k, w, d, h, th); }
        const rot = Math.round(rng() * 4) * Math.PI / 2 + (rng() - 0.5) * 0.35; place(all, k, x, low(x, z) + 0.05, z, rot, 1); if (open) { open.feet.push({ x, z, y: low(x, z) + 0.05, r: rot, w, d, h: n ? 0.16 + h * 0.94 : 9, roof: n ? h * (th ? 1.25 : 0.72) : 0, over: n ? (th ? 0.5 : 0.42) : 0 }); if (n && rng() < 0.6) { const lx = x + Math.sin(rot) * (d / 2 + 0.55) + Math.cos(rot) * w * 0.45, lz = z + Math.cos(rot) * (d / 2 + 0.55) - Math.sin(rot) * w * 0.45, l = kit(); lantern(l, 0.45); place(all, l, lx, t.height(lx, lz) - 0.01, lz, 0, 1); open.lamps.push(new THREE.Vector3(lx, t.height(lx, lz) + 0.3, lz)); } } if (n % 4 === 2) smokes.push(new THREE.Vector3(x, low(x, z) + 1.6, z)); n++;
      }
    } else {
      const spots = r.terrain === 'field' ? 3 : 1;
      for (let i = 0, tries = 0; i < spots && tries < 300; tries++) {
        const a = rng() * 7, q = 4.3 + rng() * 4, x = r.x + Math.cos(a) * q, z = r.z + Math.sin(a) * q, s = sample(x, z); if (s.id !== r.id || s.edge < 1 || low(x, z) < 0.6) continue;
        if (t.height(x + 1, z) - t.height(x - 1, z) > 1.4) continue;
        const k = kit(); const rot = Math.atan2(r.x - x, r.z - z); if (r.terrain === 'field') { house(k, 1.3, 0.95, 0.62, true); open?.feet.push({ x, z, y: low(x, z) + 0.02, r: rot, w: 1.3, d: 0.95, h: 0.16 + 0.62 * 0.94, roof: 0.62 * 1.25, over: 0.5 }); } else if (r.terrain === 'forest') { torii(k, 0.9); for (const lx of [-1.1, 1.1]) { const l = kit(); lantern(l, 0.8); place(k, l, lx, 0, 0.5, 0, 1); } } else torii(k, 0.9);
        place(all, k, x, low(x, z) + 0.02, z, Math.atan2(r.x - x, r.z - z), 1); i++;
      }
    }
    if (r.bandits && !open) { const k = kit(); camp(k, rng); const g = assemble(k, mats); g.position.set(r.x, t.height(r.x, r.z), r.z); g.rotation.y = rng() * 6; scene.add(g); camps.set(r.id, g); }
  }
  scene.add(assemble(all, mats));
  return { camps, smokes };
}
