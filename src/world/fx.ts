import * as THREE from 'three';
import { makeRng } from '../core/rng.ts';
import type { Terrain } from './terrain.ts';
export function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!, r = makeRng(3);
  for (let i = 0; i < 90; i++) { const a = r() * 7, d = Math.sqrt(r()) * 62, s = 22 + r() * 44, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, 'rgba(255,255,255,.085)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  return new THREE.CanvasTexture(c);
}
/** Tileable ripple normals from summed waves. */
export function waveNormals() {
  const n = 256, r = makeRng(8), d = new Uint8Array(n * n * 4), W = Array.from({ length: 34 }, () => { const m = 2 + r() * 14, a = r() * 7; return [Math.round(Math.cos(a) * m), Math.round(Math.sin(a) * m), r() * 7, 1 / (1 + m * 0.35)]; });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let gx = 0, gy = 0; for (const [a, b, p, s] of W) { const c = Math.cos((a * i + b * j) / n * Math.PI * 2 + p) * s; gx += c * a; gy += c * b; } const k = (j * n + i) * 4; d[k] = 128 + Math.max(-127, Math.min(127, gx * 9)); d[k + 1] = 128 + Math.max(-127, Math.min(127, gy * 9)); d[k + 2] = 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
interface Puff { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; size: number; grow: number; alpha: number }
export class Smoke {
  group = new THREE.Group(); private live: Puff[] = []; private pool: THREE.Sprite[] = []; private map = puffTexture(); private clock = 0; /** Daylight on the smoke, 0 to 1. */ lum = 1; private hearths: THREE.Vector3[];
  constructor(hearths: THREE.Vector3[]) { this.hearths = hearths; }
  puff(p: THREE.Vector3, o: { n?: number; size?: number; color?: number; life?: number; up?: number; spread?: number; alpha?: number } = {}) {
    const { n = 5, size = 0.8, color = 0xe8e0d2, life = 0.9, up = 0.7, spread = 1.1, alpha = 0.55 } = o;
    for (let i = 0; i < n; i++) {
      if (this.live.length > 240) return;
      const s = this.pool.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthWrite: false })); s.material.color.set(color).multiplyScalar(this.lum); s.material.rotation = Math.random() * 6; s.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * spread * 0.5, Math.random() * 0.3, (Math.random() - 0.5) * spread * 0.5)); this.group.add(s);
      this.live.push({ s, v: new THREE.Vector3((Math.random() - 0.5) * spread, up * (0.5 + Math.random()), (Math.random() - 0.5) * spread), life: 0, max: life * (0.7 + Math.random() * 0.6), size, grow: size * 1.6, alpha });
    }
  }
  update(dt: number) {
    this.clock += dt; if (this.clock > 0.55) { this.clock = 0; for (const h of this.hearths) this.puff(h, { n: 1, size: 0.35, color: 0xcfd2d4, life: 5, up: 0.45, spread: 0.18, alpha: 0.16 }); }
    this.live = this.live.filter(p => { p.life += dt; const k = p.life / p.max; if (k >= 1) { this.group.remove(p.s); this.pool.push(p.s); return false; } p.s.position.addScaledVector(p.v, dt); p.v.x += dt * 0.06; p.s.scale.setScalar(p.size + p.grow * k); p.s.material.opacity = p.alpha * Math.min(1, k * 6) * (1 - k); return true; });
  }
}
export function mist(t: Terrain) {
  const g = new THREE.Group(), map = puffTexture(), r = makeRng(12), sprites: { s: THREE.Sprite; x: number; sp: number; a: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const far = i > 22, a = r() * 7, x = far ? Math.cos(a) * (76 + r() * 26) : (r() - 0.5) * 120, z = far ? Math.sin(a) * (56 + r() * 26) : (r() - 0.5) * 84, y = Math.max(0.5, t.height(x, z));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, color: 0xe9dfd2, rotation: r() * 6 })), k = far ? 38 + r() * 26 : 13 + r() * 12;
    s.position.set(x, y + (far ? 5 : 1.5), z); s.scale.set(k, k * 0.45, 1); g.add(s); sprites.push({ s, x, sp: 0.02 + r() * 0.03, a: far ? 0.5 : 0.13 + r() * 0.1 });
    s.material.rotation = (r() - 0.5) * 0.4;
  }
  return { group: g, update: (time: number) => sprites.forEach((m, i) => { m.s.position.x = m.x + Math.sin(time * m.sp + i) * 7; m.s.material.opacity = m.a * (0.75 + 0.25 * Math.sin(time * 0.11 + i * 2)); }) };
}
export function birds() {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x1b1d20, side: THREE.DoubleSide }), list: { b: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; o: number }[] = [];
  const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.09, 0, 0, -0.09, 0.42, 0, -0.03], 3));
  for (let i = 0; i < 11; i++) { const b = new THREE.Group(), l = new THREE.Mesh(w, mat), r = new THREE.Mesh(w, mat); r.scale.x = -1; b.add(l, r); g.add(b); list.push({ b, l, r, o: i }); }
  return { group: g, update: (t: number) => list.forEach(({ b, l, r, o }) => { const a = t * 0.07 - (o % 6) * 0.035, R = 34 + (o > 5 ? 3 : 0) + (o % 3); b.position.set(Math.cos(a) * R, 17 + Math.sin(t * 0.3 + o) * 0.6, Math.sin(a) * R * 0.7); b.rotation.y = -a; const f = Math.sin(t * 7 + o * 1.3) * 0.6 * (Math.sin(t * 0.5 + o) > -0.2 ? 1 : 0.15); l.rotation.z = f; r.rotation.z = -f; }) };
}
