import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { REGIONS } from '../core/map.ts';
import type { Terrain } from './terrain.ts';

const paint = (g: THREE.BufferGeometry, hex: number, tint = 0) => {
  const y = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = y.attributes.position.count, a = new Float32Array(n * 3), t = new Float32Array(n).fill(tint);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); y.setAttribute('color', new THREE.BufferAttribute(a, 3)); y.setAttribute('aTint', new THREE.BufferAttribute(t, 1)); y.deleteAttribute('uv'); return y;
};
const lathe = (pts: [number, number][], n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
/** A cloaked ninja, about 1.2 units tall, facing +z. */
export function figure() {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => { g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const cloak = lathe([[0.26, 0.2], [0.235, 0.36], [0.2, 0.55], [0.185, 0.74], [0.15, 0.86], [0.07, 0.93]], 18), p = cloak.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + Math.sin(a * 7) * 0.07 * Math.max(0, 0.85 - y); p.setXYZ(i, p.getX(i) * k, y + (y < 0.25 ? Math.sin(a * 5 + 1) * 0.03 : 0), p.getZ(i) * k * 0.85 - Math.max(0, 0.6 - y) * 0.12); }
  cloak.computeVertexNormals();
  const parts = [
    paint(at(new THREE.CapsuleGeometry(0.06, 0.26, 3, 8), -0.09, 0.2, 0.03, -0.15), 0x1d2026), paint(at(new THREE.CapsuleGeometry(0.06, 0.26, 3, 8), 0.09, 0.2, 0, 0.18), 0x1d2026),
    paint(at(new THREE.BoxGeometry(0.1, 0.06, 0.18), -0.09, 0.03, 0.07), 0x15161a), paint(at(new THREE.BoxGeometry(0.1, 0.06, 0.18), 0.09, 0.03, -0.01), 0x15161a),
    paint(cloak, 0xffffff, 1),
    paint(at(new THREE.SphereGeometry(0.115, 14, 10), 0, 1.03, 0.01), 0x23262d), paint(at(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI, 1.1, 0.75), 0, 1.03, 0.026), 0xc79a78),
    paint(at(new THREE.TorusGeometry(0.112, 0.02, 6, 18), 0, 1.075, 0.01, Math.PI / 2 - 0.1), 0xffffff, 1), paint(at(new THREE.BoxGeometry(0.1, 0.042, 0.02), 0, 1.08, 0.13), 0x9aa3ab),
    paint(at(new THREE.TorusGeometry(0.1, 0.045, 7, 16), 0, 0.92, 0, Math.PI / 2), 0xffffff, 1), paint(at(new THREE.PlaneGeometry(0.07, 0.34, 1, 3), 0.05, 0.85, -0.2, 0.5), 0xffffff, 1),
    paint(at(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), 0.03, 0.78, -0.21, 0, 0.75), 0x17130f), paint(at(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), -0.25, 1.04, -0.21, 0, 0.75), 0x7d2c22),
  ];
  return mergeGeometries(parts)!;
}
export function tintable(params: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint;').replace('#include <color_vertex>', `vColor = vec4(color.rgb, 1.);
      #ifdef USE_INSTANCING_COLOR
      vColor.rgb *= mix(vec3(1.), instanceColor.rgb, aTint);
      #endif`);
  };
  return m;
}
const MAX = 260, SHOW = 7;
const SLOTS: [number, number][] = [[0, 0.7], [-0.85, 0.15], [0.85, 0.15], [-0.45, 1.35], [0.45, 1.35], [-1.3, 1], [1.3, 1]];
interface Actor { x: number; y: number; z: number; tx: number; tz: number; fx: number; fz: number; t: number; dur: number; face: number; color: THREE.Color; region: number; gone: boolean; fadeOut: boolean }
export interface UnitInfo { count: number; color: THREE.Color; faded: boolean; crest: string; bandits: boolean; key: string }
export class Units {
  group = new THREE.Group(); private mesh: THREE.InstancedMesh; private actors: Actor[] = []; private banners = new Map<number, { mesh: THREE.Group; key: string; born: number }>();
  private poleMat = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.8 }); private time = { value: 0 };
  private terrain: Terrain; onLand: (p: THREE.Vector3, big: boolean) => void = () => {};
  constructor(terrain: Terrain) {
    this.terrain = terrain; this.mesh = new THREE.InstancedMesh(figure(), tintable({ roughness: 0.82, side: THREE.DoubleSide }), MAX);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.group.add(this.mesh);
  }
  private slot(region: number, i: number) { const r = REGIONS[region], s = SLOTS[i % SHOW]; return { x: r.x + s[0], z: r.z + s[1] }; }
  /** Matches the figures on the ground to the rules state, leaping newcomers in from `from`. */
  sync(infos: (UnitInfo | null)[], from: Record<number, number | 'rim'> = {}) {
    infos.forEach((info, id) => {
      const mine = this.actors.filter(a => a.region === id && !a.gone), want = info ? Math.min(SHOW, info.count) : 0;
      const same = info && mine[0] && mine[0].color.equals(info.color);
      if (!same) mine.forEach(a => { a.gone = true; a.t = 0; a.dur = 0.5; a.fadeOut = true; });
      const have = same ? mine : [];
      for (let i = have.length; i > want; i--) { const a = have[i - 1]; a.gone = a.fadeOut = true; a.t = 0; a.dur = 0.35; }
      for (let i = have.length; i < want; i++) {
        const s = this.slot(id, i), src = from[id]; let fx = s.x, fz = s.z, dur = 0.45;
        if (src === 'rim') { const k = 1 + 16 / Math.max(20, Math.hypot(s.x, s.z)); fx = s.x * k; fz = s.z * k; dur = 0.85 + i * 0.09; }
        else if (src !== undefined) { const o = this.slot(src, i); fx = o.x; fz = o.z; dur = 0.85 + i * 0.09; }
        this.actors.push({ x: fx, y: 0, z: fz, fx, fz, tx: s.x, tz: s.z, t: 0, dur, face: (i * 1.7) % 1 - 0.5, color: info!.color.clone(), region: id, gone: false, fadeOut: false });
      }
      this.banner(id, info);
    });
  }
  private banner(id: number, info: UnitInfo | null) {
    const cur = this.banners.get(id), key = info && !info.bandits ? info.key : '';
    if (cur?.key === key || (!cur && !key)) return;
    if (cur) { this.group.remove(cur.mesh); this.banners.delete(id); }
    if (!key || !info) return;
    const c = document.createElement('canvas'); c.width = 128; c.height = 320; const x = c.getContext('2d')!;
    x.fillStyle = '#' + info.color.getHexString(THREE.SRGBColorSpace); x.fillRect(0, 0, 128, 320); x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, 0, 128, 16); x.fillRect(0, 296, 128, 24);
    x.fillStyle = info.faded ? '#d8d4c8' : '#f7efdc'; x.beginPath(); x.arc(64, 92, 46, 0, 7); x.fill(); x.fillStyle = '#1a1512'; x.font = '700 62px "Hiragino Mincho ProN","Yu Mincho",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(info.crest[0], 64, 95);
    x.fillStyle = '#f7efdc'; x.font = '700 72px "Hiragino Mincho ProN","Yu Mincho",serif'; x.fillText(info.crest[1], 64, 216);
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`; x.fillRect(Math.random() * 128, Math.random() * 320, 1, 12); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 });
    mat.onBeforeCompile = sh => { sh.uniforms.uTime = this.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float k = position.x; transformed.z += sin(uTime * 3.2 + k * 5. + position.y * 1.7 + ${id}.) * .09 * k;`); };
    const cloth = new THREE.PlaneGeometry(0.85, 2.1, 10, 8); cloth.translate(0.445, 2.15, 0);
    const g = new THREE.Group(), flag = new THREE.Mesh(cloth, mat), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.5, 8), this.poleMat), bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), this.poleMat);
    pole.position.y = 1.6; bar.rotation.z = Math.PI / 2; bar.position.set(0.44, 3.22, 0); [flag, pole, bar].forEach(m => { m.castShadow = true; g.add(m); });
    const r = REGIONS[id]; g.position.set(r.x - 0.3, this.terrain.height(r.x - 0.3, r.z - 0.5), r.z - 0.5); g.scale.setScalar(0.01); this.group.add(g); this.banners.set(id, { mesh: g, key, born: this.time.value });
  }
  update(dt: number, time: number) {
    this.time.value = time; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    this.banners.forEach(b => { const t = Math.min(1, (time - b.born) * 1.6), k = 1 - Math.pow(1 - t, 3); b.mesh.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(t * Math.PI) * 0.12))); });
    let n = 0;
    this.actors = this.actors.filter(a => !(a.gone && a.t >= a.dur));
    for (const a of this.actors) {
      const was = a.t < a.dur; a.t = Math.min(a.dur, a.t + dt); const k = a.dur ? a.t / a.dur : 1; let scale = 1, lean = 0, hop = 0;
      if (a.fadeOut) { scale = 1 - k; hop = k * 0.6; } else {
        const dist = Math.hypot(a.tx - a.fx, a.tz - a.fz), u = k * k * (3 - 2 * k); a.x = a.fx + (a.tx - a.fx) * u; a.z = a.fz + (a.tz - a.fz) * u;
        const leaps = Math.max(1, Math.round(dist / 9)); hop = dist > 1 ? Math.abs(Math.sin(u * Math.PI * leaps)) * (1.6 + dist * 0.06) * (k < 1 ? 1 : 0) : 0; if (dist <= 1) scale = Math.min(1, k * 1.2); if (k < 1 && dist > 1) { lean = 0.5; a.face = Math.atan2(a.tx - a.fx, a.tz - a.fz); }
        if (was && k >= 1) this.onLand(v.set(a.x, this.terrain.height(a.x, a.z), a.z).clone(), dist > 1);
      }
      const y = Math.max(this.terrain.height(a.x, a.z), 0) + hop + (k >= 1 ? Math.sin(time * 1.6 + a.x * 3) * 0.008 : 0);
      e.set(lean, a.face, 0, 'YXZ'); q.setFromEuler(e); m.compose(v.set(a.x, y, a.z), q, s.setScalar(scale * 1.15));
      if (n < MAX) { this.mesh.setMatrixAt(n, m); this.mesh.setColorAt(n, a.color); n++; }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
