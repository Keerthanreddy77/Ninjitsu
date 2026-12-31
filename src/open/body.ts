import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { surface } from '../world/assets.ts';
import { dress, readRig, type Look, type Rig } from './outfit.ts';
export const SCALE = 0.25;
let rig: Rig, src: GLTF; const clips = new Map<string, THREE.AnimationClip>();
export function useRig(g: GLTF) { src = g; rig = readRig(g); for (const c of g.animations) { clips.set(c.name, c); const up = c.clone(); up.tracks = up.tracks.filter(t => /spine00[23]|neck|head|shoulder|arm|hand|f_|thumb/.test(t.name)); clips.set(c.name + ':up', up); } }
let steel: THREE.Material, grip: THREE.Material, blade: THREE.BufferGeometry, scabbard: THREE.BufferGeometry, tsuba: THREE.BufferGeometry, handle: THREE.BufferGeometry;
/** A slightly curved katana, handle at the origin, edge along +y. */
/** Each sword is drawn in one or two pieces. */
let whole: THREE.BufferGeometry | null = null, edge: THREE.BufferGeometry | null = null;
export function katana(sheath = false) {
  steel ??= new THREE.MeshStandardMaterial({ color: 0xc8d0d8, metalness: 1, roughness: 0.22 }); grip ??= surface('denim_fabric', 6, { color: 0x2a2020 });
  if (!blade) { blade = new THREE.BoxGeometry(0.008, 0.76, 0.03, 1, 24, 1); const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const f = p.getY(i) / 0.76 + 0.5; if (p.getZ(i) > 0) p.setX(i, p.getX(i) * 0.12); p.setZ(i, (p.getZ(i) * (f > 0.95 ? 0.25 : 1)) - f * f * 0.06); p.setY(i, p.getY(i) + 0.51); } blade.computeVertexNormals(); scabbard = blade.clone(); scabbard.translate(0, -0.51, 0); scabbard.scale(3.4, 1.03, 1.25); scabbard.translate(0, 0.51, 0); tsuba = new THREE.CylinderGeometry(0.036, 0.036, 0.008, 18).translate(0, 0.128, 0); handle = new THREE.CylinderGeometry(0.0155, 0.017, 0.25, 10); }
  const g = new THREE.Group(), add = (q: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(q, m); o.castShadow = true; g.add(o); }; if (sheath) add(whole ??= mergeGeometries([scabbard!, tsuba!, handle!])!, grip); else { add(edge ??= mergeGeometries([blade, tsuba!])!, steel); add(handle!, grip); } return g;
}
interface Play { fade?: number; speed?: number; upper?: boolean; hold?: boolean; from?: number; until?: number }
/** One animated person. */
export class Body {
  group = new THREE.Group(); mixer: THREE.AnimationMixer; bones: Record<string, THREE.Bone> = {}; private base: THREE.AnimationAction | null = null; private baseName = ''; private shot: { a: THREE.AnimationAction; t: number; end: number; hold: boolean; fade: number } | null = null; sword: THREE.Group; sheath: THREE.Group; signing = 0; /** 0 to 1: arms swept back for the ninja run. */ dash = 0; private sign = 0; private faces: THREE.SkinnedMesh[] = []; private blinkT = Math.random() * 4; private mouth = 0; /** 0 to 1. */ talking = 0; frown = 0; smile = 0; asleep = false; private brow = 0; private grin = 0; private meshes: THREE.SkinnedMesh[] = []; look: Look;
  constructor(look: Look, size = 1) {
    this.look = look; const root = clone(src.scene); let base: THREE.SkinnedMesh | null = null; const drop: THREE.Object3D[] = []; root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { base = o as THREE.SkinnedMesh; drop.push(o); } if ((o as THREE.Bone).isBone) this.bones[o.name.replace('DEF-', '')] = o as THREE.Bone; }); const b = base!, f = dress(rig, look), sk = (b as THREE.SkinnedMesh).skeleton, parent = (b as THREE.SkinnedMesh).parent!;
    f.forEach(q => { const m = new THREE.SkinnedMesh(q.geo, q.mat); if (q.face) this.faces.push(m); m.userData.lod = [q.geo, q.far ?? q.geo, q.speck ?? q.far ?? q.geo]; m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); parent.add(m); m.bind(sk, (b as THREE.SkinnedMesh).bindMatrix); this.meshes.push(m); }); drop.forEach(d => d.removeFromParent()); this.group.add(root); this.group.scale.setScalar(SCALE * size); this.mixer = new THREE.AnimationMixer(root);
    this.sword = katana(); this.sword.visible = false; this.bones.handR.add(this.sword); this.sword.position.set(0, 0.085, 0.02); this.sword.rotation.set(Math.PI / 2, 0, 0); this.sheath = katana(true); this.sheath.position.set(0.17, 0.2, -0.16); this.sheath.rotation.set(0, Math.PI / 2, Math.PI - 0.65); this.sheath.rotation.order = 'ZYX'; this.bones.spine003.add(this.sheath); this.sheath.visible = look.style === 'ninja'; this.play('Idle_Loop', { fade: 0 }); this.mixer.update(Math.random() * 2);
  }
  play(name: string, o: Play = {}) {
    if (this.baseName === name) { this.base!.timeScale = o.speed ?? 1; return; } const a = this.mixer.clipAction(clips.get(name)!); a.reset(); a.timeScale = o.speed ?? 1; a.enabled = true; a.setEffectiveWeight(1); a.play(); if (this.base) { if (o.fade === 0) this.base.stop(); else a.crossFadeFrom(this.base, o.fade ?? 0.18, false); } this.base = a; this.baseName = name;
  }
  /** Plays a clip once over whatever the legs are doing. */
  once(name: string, o: Play = {}) {
    const c = clips.get(o.upper ? name + ':up' : name)!, a = this.mixer.clipAction(c); if (this.shot && this.shot.a !== a) this.shot.a.fadeOut(0.08); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = o.speed ?? 1; a.time = o.from ?? 0; a.setEffectiveWeight(12); a.enabled = true; a.fadeIn(o.fade ?? 0.07); a.play(); this.shot = { a, t: 0, end: ((o.until ?? c.duration) - (o.from ?? 0)) / (o.speed ?? 1), hold: !!o.hold, fade: 0.16 };
  }
  get acting() { return !!this.shot && !this.shot.hold; }
  stop() { if (this.shot) { this.shot.a.fadeOut(0.15); this.shot = null; } }
  arm(on: boolean) { this.sword.visible = on; }
  weave(i: number) { this.signing = 0.7; this.sign = i; }
  flash(on: boolean) { void on; }
  update(dt: number) {
    if (this.faces.length && !this.isFar) { this.blinkT -= dt; if (this.blinkT < -0.16) this.blinkT = 1.6 + Math.random() * 4; const lid = this.asleep ? 1 : this.blinkT < 0 ? Math.sin(Math.min(1, -this.blinkT / 0.16) * Math.PI) : 0, t = performance.now() / 1000, open = this.talking * Math.max(0, 0.2 + 0.24 * Math.sin(t * 13.1) + 0.16 * Math.sin(t * 21.7 + 1)); this.mouth += (open - this.mouth) * Math.min(1, dt * 18); this.brow += (this.frown - this.brow) * Math.min(1, dt * 6); this.grin += (this.smile - this.grin) * Math.min(1, dt * 4); for (const m of this.faces) { const f = m.morphTargetInfluences!; f[0] = lid; f[1] = this.mouth * 0.55; f[2] = this.grin * 0.5; f[3] = this.brow * 0.75; } }
    if (this.shot) { this.shot.t += dt; if (!this.shot.hold && this.shot.t > this.shot.end - this.shot.fade) { this.shot.a.fadeOut(this.shot.fade); this.shot = null; } } this.mixer.update(dt);
    if (this.dash > 0.02 && !this.shot) this.sweep(this.dash); else if (!this.shot && this.signing <= 0 && /^(Idle|Walk)/.test(this.baseName)) this.ease();
    if (this.signing > 0) { this.signing -= dt; const k = Math.min(1, this.signing * 6), i = this.sign; this.group.updateMatrixWorld(true); const q = this.bones.spine003, up = [0.02, 0.05, 0, -0.03, 0.04, 0.07][i % 6]; for (const s of [1, -1]) { const t = q.localToWorld(new THREE.Vector3(s * 0.018, 0.05 + up, 0.27)); this.reach(s > 0 ? 'L' : 'R', t, k, s); } }
  }
  /** Simpler shapes and no moving faces for people further away than a few steps. */
  range(d: number) { const k = d > (this.level > 1 ? 8 : 9) ? 2 : d > (this.level > 0 ? 3.4 : 4) ? 1 : 0; if (k === this.level) return; this.level = k; const far = this.isFar = k > 0; for (const m of this.meshes) { m.geometry = m.userData.lod[k]; if (this.faces.includes(m)) m.castShadow = !far; } }
  private isFar = false; private level = 0;
  /** Lets the arms hang closer to the body, as people do when nothing is happening. */
  private ease() { this.group.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), w = new THREE.Quaternion(); for (const n of ['L', 'R']) for (const [u, v, k] of [['upper_arm', 'forearm', this.look.style === 'robe' ? 0.12 : 0.42], ['forearm', 'hand', this.look.style === 'robe' ? 0.1 : 0.4]] as const) { const U = this.bones[u + n], V = this.bones[v + n]; a.setFromMatrixPosition(V.matrixWorld).sub(b.setFromMatrixPosition(U.matrixWorld)).normalize(); b.set(0, -1, 0).lerp(a, 1 - k).normalize(); q.setFromUnitVectors(a, b).multiply(U.getWorldQuaternion(w)).premultiply(U.parent!.getWorldQuaternion(w).invert()); U.quaternion.copy(q); U.updateMatrixWorld(true); } }
  /** Arms trail straight behind and the head stays up, as in the ninja run. */
  private sweep(k: number) {
    this.group.updateMatrixWorld(true); const g = this.group.matrixWorld, dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).transformDirection(g), point = (b: THREE.Bone, c: THREE.Bone, to: THREE.Vector3) => { const from = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), q = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(b.getWorldQuaternion(new THREE.Quaternion())).premultiply(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()); b.quaternion.slerp(q, k); b.updateMatrixWorld(true); }, B = this.bones;
    for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R'; point(B['upper_arm' + n], B['forearm' + n], dir(s * 0.2, -0.1, -1)); point(B['forearm' + n], B['hand' + n], dir(s * 0.06, 0.08, -1)); } point(B.neck, B.head, dir(0, 1, 0.02).lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize());
  }
  /** Two-bone reach used to bring the hands together for signs. */
  private reach(s: 'L' | 'R', target: THREE.Vector3, k: number, side: number) {
    const U = this.bones['upper_arm' + s], F = this.bones['forearm' + s], H = this.bones['hand' + s], w = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()), aim = (b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, kk: number) => { const d = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()), wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(d), pq = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(); b.quaternion.slerp(pq.multiply(wq), kk); b.updateMatrixWorld(true); };
    const a = w(U), l1 = a.distanceTo(w(F)), l2 = w(F).distanceTo(w(H)), d = target.clone().sub(a), D = Math.min(d.length(), (l1 + l2) * 0.98), c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), dir = d.normalize(), right = new THREE.Vector3(side, -0.9, -0.2).applyQuaternion(this.group.quaternion); right.addScaledVector(dir, -right.dot(dir)).normalize(); const elbow = a.clone().addScaledVector(dir, l1 * c).addScaledVector(right, l1 * Math.sqrt(Math.max(0, 1 - c * c)));
    aim(U, w(F).sub(a), elbow.clone().sub(a), k); aim(F, w(H).sub(w(F)), target.clone().sub(w(F)), k);
  }
  dispose() { this.group.removeFromParent(); this.meshes[0].skeleton.dispose(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.mixer.getRoot()); }
}
/** Cloth ribbon that trails behind a moving body. */
export class Ribbon {
  mesh: THREE.Mesh; private p: THREE.Vector3[]; private o: THREE.Vector3[]; private n = 11; private len: number; private w: number; private anchor: () => THREE.Vector3;
  constructor(color: number, anchor: () => THREE.Vector3, len = 0.3, w = 0.022) { this.anchor = anchor; this.len = len / 10; this.w = w; const a = anchor(); this.p = Array.from({ length: this.n }, (_, i) => a.clone().add(new THREE.Vector3(0, -i * this.len, 0))); this.o = this.p.map(q => q.clone()); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3)); const ix: number[] = [], uv: number[] = []; for (let i = 0; i < this.n; i++) { uv.push(0, i / 3, 0.3, i / 3); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); this.mesh = new THREE.Mesh(g, surface('denim_fabric', 2, { color, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; }
  update(dt: number, time: number, back: THREE.Vector3) {
    const a = this.anchor(); if (a.distanceTo(this.p[0]) > 2) this.p.forEach((q, i) => { q.copy(a); q.y -= i * this.len; this.o[i].copy(q); }); const s = Math.min(dt, 0.033); for (let i = 1; i < this.n; i++) { const q = this.p[i], v = q.clone().sub(this.o[i]).multiplyScalar(0.94); this.o[i].copy(q); q.add(v); q.y -= 1.9 * s * s * 4; q.x += Math.sin(time * 5 + i * 0.8 + this.w * 99) * 0.00035 * i * 0.3 + back.x * 0.0004; q.z += Math.cos(time * 4.1 + i) * 0.0003 * i * 0.3 + back.z * 0.0004; }
    this.p[0].copy(a); for (let r = 0; r < 5; r++) for (let i = 1; i < this.n; i++) { const d = this.p[i].clone().sub(this.p[i - 1]), l = d.length() || 1e-5; d.multiplyScalar((l - this.len) / l); if (i === 1) this.p[1].sub(d); else { this.p[i].addScaledVector(d, -0.5); this.p[i - 1].addScaledVector(d, 0.5); } } this.p[0].copy(a);
    const P = this.mesh.geometry.attributes.position as THREE.BufferAttribute, side = new THREE.Vector3(-back.z, 0.25, back.x).normalize(); this.p.forEach((q, i) => { const f = i / (this.n - 1), w = this.w * (0.75 + f * 0.35) * (f > 0.9 ? 0.6 : 1), wave = Math.min(1, back.length() * 0.22) * f, up = Math.sin(time * 17 - i * 1.15 + this.w * 40) * 0.034 * wave, out = Math.sin(time * 11.3 - i * 0.8 + this.w * 70) * 0.026 * wave, roll = Math.sin(time * 9 - i * 0.55) * 0.9 * wave, sx = side.x * Math.cos(roll), sy = side.y + Math.sin(roll), sz = side.z * Math.cos(roll), x = q.x + side.x * out, y = q.y + up, z = q.z + side.z * out; P.setXYZ(i * 2, x - sx * w, y - sy * w, z - sz * w); P.setXYZ(i * 2 + 1, x + sx * w, y + sy * w, z + sz * w); }); P.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}
