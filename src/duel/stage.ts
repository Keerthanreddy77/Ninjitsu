import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { fbm, makeRng } from '../core/rng.ts';
import type { Nature, Sign } from '../core/content.ts';
import { surface, tex } from '../world/assets.ts';
import { crowns, type Leaf } from '../world/flora.ts';
import { assemble, kit, kitMaterials, lantern, torii } from '../world/buildings.ts';
import { puffTexture } from '../world/fx.ts';
import { HandPair, skinMaterial } from './hands.ts';
import { Elements } from './elements.ts';

const folds = (g: THREE.BufferGeometry, amp: number, n: number, seed: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + (Math.sin(a * n + Math.sin(y * 7 + seed) * 1.3) * 0.6 + (fbm(a * 2 + 9 + seed, y * 6 + 5, 3) - 0.5) * 2) * amp; p.setXYZ(i, x * k, y, z * k); } g.computeVertexNormals(); return g; };
export function maskPaint() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d')!, r = makeRng(17); x.fillStyle = '#d9d1c2'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) { const a = r() * 1024, b = r() * 1024, s = 20 + r() * 120, g = x.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, `rgba(90,70,45,${r() * 0.05})`); g.addColorStop(1, 'rgba(90,70,45,0)'); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); }
  x.strokeStyle = 'rgba(60,45,30,.35)'; for (let i = 0; i < 7; i++) { let a = 200 + r() * 620, b = 130 + r() * 200; x.lineWidth = 0.8 + r(); x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 34; b += r() * 20; x.lineTo(a, b); } x.stroke(); }
  for (const s of [-1, 1]) { x.save(); x.translate(512, 0); x.scale(s, 1); const P = (col: string, pts: number[]) => { x.fillStyle = col; x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) x.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); x.fill(); };
    P('#8e1d14', [84, 486, 170, 380, 300, 392, 210, 420, 96, 500]); P('#8e1d14', [150, 590, 270, 560, 372, 610, 270, 590, 150, 604]); P('#8e1d14', [140, 640, 250, 630, 330, 690, 236, 652, 140, 654]); P('#8e1d14', [0, 180, 60, 250, 0, 372, 14, 270, 0, 180]);
    P('#050404', [92, 486, 170, 404, 278, 420, 246, 496, 150, 500, 112, 500, 92, 486]); x.strokeStyle = '#2b1512'; x.lineWidth = 7; x.beginPath(); x.moveTo(92, 488); x.quadraticCurveTo(170, 402, 292, 414); x.stroke(); x.fillStyle = '#c8b9a0'; x.beginPath(); x.arc(196, 452, 5, 0, 7); x.fill();
    x.strokeStyle = '#3a1714'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 716); x.quadraticCurveTo(50, 760, 118, 728); x.stroke(); x.restore(); }
  x.fillStyle = '#1b1210'; x.beginPath(); x.ellipse(512, 644, 30, 19, 0, 0, 7); x.fill(); x.strokeStyle = '#3a1714'; x.lineWidth = 5; x.beginPath(); x.moveTo(512, 662); x.lineTo(512, 718); x.stroke();
  for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '235,228,214' : '70,55,40'},${r() * 0.16})`; x.fillRect(r() * 1024, r() * 1024, 1 + r() * 3, 1 + r() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Hooded, masked opponent. Built around chest height at the origin, facing +z. */
class Foe {
  group = new THREE.Group(); cloak: THREE.MeshStandardMaterial; private head = new THREE.Group(); recoil = 0; private body = new THREE.Group();
  constructor(skin: THREE.Material) {
    this.cloak = surface('denim_fabric', 5, { color: 0x4a3038, side: THREE.DoubleSide }); const dark = surface('denim_fabric', 6, { color: 0x3a3f48, side: THREE.DoubleSide }), metal = new THREE.MeshStandardMaterial({ color: 0xa9b0b5, metalness: 1, roughness: 0.34, normalMap: tex('denim_fabric_n', false, 0.4), normalScale: new THREE.Vector2(0.25, 0.25) });
    const L = (pts: [number, number][], n = 72) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(48), n);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = this.body) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const torso = add(folds(L([[0.3, -1.05], [0.27, -0.7], [0.215, -0.35], [0.2, -0.1], [0.215, 0.05], [0.17, 0.15], [0.075, 0.2]]), 0.045, 9, 1), dark); torso.scale.set(1, 1, 0.66);
    const cape = add(folds(L([[0.42, -1.05], [0.37, -0.6], [0.3, -0.2], [0.265, 0.02], [0.205, 0.145], [0.09, 0.215]]), 0.06, 11, 4), this.cloak); cape.scale.set(1, 1, 0.72);
    const cp = cape.geometry.attributes.position; for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getX(i), cp.getZ(i)); if (Math.abs(a) < 0.62 && cp.getY(i) < 0.12) { const s = Math.sign(a || 1); cp.setX(i, cp.getX(i) + s * (0.62 - Math.abs(a)) * 0.24); cp.setZ(i, cp.getZ(i) - 0.05 - (0.62 - Math.abs(a)) * 0.16); } } cape.geometry.computeVertexNormals();
    const scarf = add(folds(new THREE.TorusGeometry(0.085, 0.045, 20, 60), 0.05, 6, 2), this.cloak); scarf.rotation.x = Math.PI / 2 - 0.12; scarf.position.set(0, 0.205, 0.012); scarf.scale.set(1.08, 1.05, 1.1);
    this.head.position.set(0, 0.325, 0.02); this.body.add(this.head);
    const skull = new THREE.SphereGeometry(0.098, 48, 40), sp = skull.attributes.position; for (let i = 0; i < sp.count; i++) { let x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i); y *= 1.2; if (y < 0) { x *= 1 + y * 2.4; z *= 1 + y * 1.1; } if (z > 0) { z -= 0.011 * Math.exp(-Math.pow((y - 0.012) / 0.02, 2)) * (1 - Math.exp(-Math.pow(x / 0.012, 2))); z += 0.014 * Math.exp(-Math.pow(x / 0.012, 2)) * Math.exp(-Math.pow((y + 0.022) / 0.034, 2)); } sp.setXYZ(i, x * 0.86, y, z); } skull.computeVertexNormals(); add(skull, skin, this.head);
    const face = new THREE.SphereGeometry(0.1, 96, 80), fp = face.attributes.position, fu = face.attributes.uv, fi: number[] = [], fx = face.index!, G = (v: number, c: number, w: number) => Math.exp(-Math.pow((v - c) / w, 2)); const src: number[] = []; for (let i = 0; i < fp.count; i++) src.push(fp.getX(i), fp.getY(i), fp.getZ(i));
    for (let i = 0; i < fx.count; i += 3) { const t = [fx.getX(i), fx.getX(i + 1), fx.getX(i + 2)]; if (t.every(k => src[k * 3 + 2] > 0.03 && Math.abs(src[k * 3]) < 0.088)) fi.push(...t); }
    for (let i = 0; i < fp.count; i++) { let x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; fu.setXY(i, x / 0.2 + 0.5, y / 0.2 + 0.5); const ax = Math.abs(x); y *= 1.22; if (y < 0) x *= 1 + y * 2.6; z += 0.03 * G(x, 0, 0.02) * G(y, -0.03, 0.026) + 0.006 * G(x, 0, 0.012) * G(y, 0.01, 0.03) - 0.013 * G(ax, 0.036, 0.019) * G(y, 0.012, 0.014) + 0.006 * G(ax, 0.04, 0.026) * G(y, 0.037, 0.012) + 0.005 * G(ax, 0.045, 0.02) * G(y, -0.025, 0.016); fp.setXYZ(i, x * 0.93, y, z * 0.92 + 0.008); }
    face.setIndex(fi); face.computeVertexNormals(); const mk = add(face, new THREE.MeshPhysicalMaterial({ map: maskPaint(), roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.22, side: THREE.DoubleSide, envMapIntensity: 0.8 }), this.head); mk.position.z = 0.004;
    void metal; void skin;
    const hood = new THREE.SphereGeometry(0.134, 96, 72), hp = hood.attributes.position, hi: number[] = [], hx = hood.index!; const ox: number[] = []; for (let i = 0; i < hp.count; i++) ox.push(hp.getX(i), hp.getY(i), hp.getZ(i));
    for (let i = 0; i < hx.count; i += 3) { const a = [hx.getX(i), hx.getX(i + 1), hx.getX(i + 2)]; if (a.every(k => { const x = ox[k * 3], y = ox[k * 3 + 1], z = ox[k * 3 + 2]; return !(z > 0.03 && (x * x) / 0.0074 + (y + 0.012) * (y + 0.012) / 0.0122 < 1); })) hi.push(...a); }
    for (let i = 0; i < hp.count; i++) { let x = ox[i * 3], y = ox[i * 3 + 1]; const z = ox[i * 3 + 2], el = (x * x) / 0.0074 + (y + 0.012) * (y + 0.012) / 0.0122; if (z > 0.03 && el < 1 && el > 0) { const u = 1 / Math.sqrt(el); x *= u; y = (y + 0.012) * u - 0.012; } const a = Math.atan2(y, x), f = 1 + (fbm(x * 30 + 9, y * 30 + z * 22 + 9, 3) - 0.5) * 0.1 + Math.sin(a * 6 + z * 40) * 0.012; hp.setXYZ(i, x * f * 0.98, y * f * 1.13 + (y < -0.05 ? -0.03 : 0), z * f + (z < 0 ? -0.02 : 0.012 + Math.max(0, y) * 0.12)); } hood.setIndex(hi); hood.computeVertexNormals(); add(hood, this.cloak, this.head);
    this.group.add(this.body);
  }
  update(dt: number, t: number) { this.recoil = Math.max(0, this.recoil - dt * 2.4); const r = this.recoil * this.recoil; this.body.position.set(Math.sin(t * 0.7) * 0.004, Math.sin(t * 1.5) * 0.004 - r * 0.03, -r * 0.12); this.body.rotation.x = -r * 0.22; this.head.rotation.set(0.05 + Math.sin(t * 0.9) * 0.012 - r * 0.2, Math.sin(t * 0.43) * 0.03, 0); }
}
/** The forest clearing where duels happen. */
export class Stage {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 60); me: HandPair; foe: HandPair; elements: Elements; private body: Foe; private mist: THREE.Sprite[] = []; private leaves: THREE.InstancedMesh; private leafData: { p: THREE.Vector3; s: number }[] = []; shake = 0; steady = false; private glow: [Nature | null, Nature | null] = [null, null]; private clock = 0;
  readonly myHands = new THREE.Vector3(0.0, 1.205, -0.64); readonly foeHands = new THREE.Vector3(0, 1.29, -1.42);
  constructor(l: GLTF, r: GLTF, env: THREE.Texture, leaf: Leaf) {
    const s = this.scene; s.environment = env; s.environmentIntensity = 0.3; s.background = new THREE.Color(0x39444c); s.fog = new THREE.FogExp2(0x39444c, 0.15);
    const key = new THREE.DirectionalLight(0xffbd86, 2.7); key.position.set(-3.2, 4.2, 1.2); key.target.position.set(0, 1, -1.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.004; key.shadow.radius = 3; const rim = new THREE.DirectionalLight(0x8fb8da, 2.6); rim.position.set(3, 3.5, -5); rim.target.position.set(0, 1.2, -1.5); s.add(key, key.target, rim, rim.target);
    const g = new THREE.PlaneGeometry(40, 40, 160, 160); g.rotateX(-Math.PI / 2); const gp = g.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, (fbm(x * 0.7 + 30, z * 0.7 + 30, 4) - 0.5) * 0.35 + Math.max(0, Math.hypot(x, z + 2) - 6) * 0.07); } g.computeVertexNormals(); const gm = new THREE.Mesh(g, surface('forest_ground_04', 14)); gm.receiveShadow = true; s.add(gm);
    const rng = makeRng(21), firG = crowns.fir(makeRng(4), 13), trG = crowns.trunk(0.03, 0.9), brG = crowns.broad(makeRng(8)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), firs: THREE.Matrix4[] = [], broads: THREE.Matrix4[] = [];
    for (let i = 0; i < 150; i++) { const a = -Math.PI / 2 + (rng() - 0.5) * 2.5, d = 6.5 + rng() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d - 1; if (Math.abs(x) < 1.4 && d < 11) continue; const h = 5 + rng() * 5; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 7); M.compose(new THREE.Vector3(x, (d - 5) * 0.06 - 0.15, z), q, new THREE.Vector3(h, h, h)); (rng() < 0.3 ? broads : firs).push(M.clone()); }
    const im = (geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], c?: (i: number) => THREE.Color) => { const o = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => { o.setMatrixAt(i, m); if (c) o.setColorAt(i, c(i)); }); o.receiveShadow = true; s.add(o); return o; };
    im(firG, leaf.fir, firs, () => new THREE.Color().setHSL(0.24, 0.2, 0.6)); im(trG, leaf.bark, [...firs, ...broads]); im(brG, leaf.leaf, broads, i => new THREE.Color().setHSL(0.015 + (i % 7) * 0.012, 0.75, 0.36));
    const mats = kitMaterials(); mats.paper.emissiveIntensity = 0.95; const t = kit(); torii(t, 2.1); const tg = assemble(t, mats); tg.position.set(0.15, -0.05, -6.2); s.add(tg);
    for (const x of [-1.75, 1.75]) { const k = kit(); lantern(k, 1.45); const o = assemble(k, mats); o.position.set(x, -0.05, -3.3); s.add(o); const pl = new THREE.PointLight(0xffa04a, 2, 4.5, 1.8); pl.position.set(x, 0.95, -3.1); s.add(pl); }
    const puff = puffTexture(); for (let i = 0; i < 26; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xaab4b8, transparent: true, depthWrite: false, opacity: 0.3 })); const z = -2.6 - rng() * 10; m.position.set((rng() - 0.5) * 12, 0.2 + rng() * 0.9, z); const k = 2.5 + rng() * 3; m.scale.set(k, k * 0.42, 1); s.add(m); this.mist.push(m); }
    const lg = new THREE.PlaneGeometry(0.035, 0.035); this.leaves = im(lg, leaf.leaf, Array.from({ length: 46 }, () => new THREE.Matrix4()), i => new THREE.Color().setHSL(0.02 + (i % 5) * 0.016, 0.8, 0.4)); this.leaves.frustumCulled = false; for (let i = 0; i < 46; i++) this.leafData.push({ p: new THREE.Vector3((rng() - 0.5) * 5, rng() * 3, -0.9 - rng() * 4.5), s: rng() });
    const weave = tex('denim_fabric_n'), trim = (c: number) => { const m = surface('denim_fabric', 1.5, { color: c }); m.map = null; return m; }, cloth = (c: number) => surface('denim_fabric', 3, { color: c, side: THREE.DoubleSide });
    this.me = new HandPair(l, r, skinMaterial(0xb57a58, 0x2b3038, weave), cloth(0x4f5f78), trim(0x8f8676)); this.me.group.position.copy(this.myHands); this.me.group.scale.setScalar(0.92); this.me.group.rotation.x = -0.2;
    this.foe = new HandPair(l, r, skinMaterial(0xa86f50, 0x33241f, weave), cloth(0x59434a), trim(0x9a8d78), 1.25); this.foe.group.position.copy(this.foeHands); this.foe.group.rotation.y = Math.PI; this.foe.group.scale.setScalar(1.12);
    const face = skinMaterial(0xa86f50, 0x000000, weave); face.onBeforeCompile = () => {}; face.sheen = 0; face.roughness = 0.55; this.body = new Foe(face); this.body.group.position.set(0, 1.3, -1.72); this.elements = new Elements(surface('lichen_rock', 1, { color: 0x8f887c })); s.add(this.me.group, this.foe.group, this.body.group, this.elements.group);
    this.camera.position.set(0, 1.36, 0);
  }
  begin(color: THREE.Color) { this.body.cloak.color.copy(color).lerp(new THREE.Color(0x222222), 0.25).multiplyScalar(1.7); this.elements.clear(); this.me.set('rest', 0.2); this.foe.set('rest', 0.2); this.glow = [null, null]; }
  hands(w: 0 | 1) { return w ? this.foeHands : this.myHands; }
  sign(w: 0 | 1, s: Sign | 'rest', hint: Nature | null) { (w ? this.foe : this.me).set(s, s === 'rest' ? 0.28 : 0.15); this.glow[w] = s === 'rest' ? null : hint; }
  cast(w: 0 | 1, n: Nature, dur: number, power: number, form?: 'dragon') { const f = this.hands(w).clone(), t = this.hands((1 - w) as 0 | 1).clone(); f.y += 0.04; f.z += w ? 0.1 : -0.1; if (form === 'dragon') { f.x += w ? -0.5 : 0.5; f.y -= 0.35; f.z += w ? -0.25 : 0.25; power *= 0.55; } this.elements.cast(n, f, t, dur, power, form); }
  hit(w: 0 | 1, n: Nature, dmg: number) { const p = this.hands(w).clone(); if (!w) p.z -= 0.22; this.elements.impact(n, p, dmg / 25); if (w) this.body.recoil = Math.min(1, 0.45 + dmg / 45); this.shake = Math.max(this.shake, (w ? 0.35 : 0.8) * Math.min(1, dmg / 25)); }
  clash(w: 0 | 1, a: Nature, b: Nature) { const p = this.elements.stop(this.hands(w)) ?? this.myHands.clone().lerp(this.foeHands, 0.5); this.elements.impact(a, p, 0.7); this.elements.impact(b, p, 0.5); this.shake = Math.max(this.shake, 0.3); }
  update(dt: number, time: number, weaving: [boolean, boolean]) {
    this.me.update(dt, time); this.foe.update(dt, time + 3); this.body.update(dt, time); this.elements.update(dt, 1); this.clock += dt;
    if (this.clock > 0.03) { this.clock = 0; ([0, 1] as const).forEach(w => { if (weaving[w]) this.elements.gather(this.glow[w], this.hands(w)); }); }
    ([this.me, this.foe]).forEach((h, w) => { h.glow.intensity += ((weaving[w] ? 0.05 : 0) - h.glow.intensity) * Math.min(1, dt * 8); h.glow.color.set(0xbfd8ff); });
    this.mist.forEach((m, i) => { m.position.x += dt * 0.05 * (1 + i % 3); if (m.position.x > 7) m.position.x = -7; }); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.leafData.forEach((l, i) => { l.p.y -= dt * (0.16 + l.s * 0.14); l.p.x += Math.sin(time * 1.3 + i) * dt * 0.18 + dt * 0.08; if (l.p.y < 0) { l.p.y = 2.8; l.p.x = (l.s - 0.5) * 5; } e.set(time * (1 + l.s) + i, time * 0.7 + i, 0); M.compose(l.p, q.setFromEuler(e), new THREE.Vector3(1, 1, 1)); this.leaves.setMatrixAt(i, M); }); this.leaves.instanceMatrix.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 2.2); const k = this.steady ? 0 : this.shake * this.shake * 0.045; this.camera.position.set(Math.sin(time * 0.31) * 0.012 + (Math.random() - 0.5) * k, 1.36 + Math.sin(time * 0.47) * 0.006 + (Math.random() - 0.5) * k, 0); this.camera.lookAt(0, 1.3, -1.6);
  }
}
