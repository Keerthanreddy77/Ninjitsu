import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { POSES, type HandPose, type Pose } from './poses.ts';
import type { Sign } from '../core/content.ts';

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const, D = Math.PI / 180;
const SEG = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
const CENTRE = new THREE.Vector3(0.033, 0, 0.012);
const V = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

/** Adds nail, crease and glove coordinates measured from the finger bones, so the shader can draw them sharply. */
function decorate(mesh: THREE.SkinnedMesh, bones: Map<string, THREE.Vector3>, side: number) {
  const g = mesh.geometry, p = g.attributes.position, tip = new Float32Array(p.count * 3), info = new Float32Array(p.count * 3), v = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3();
  const skinned = new THREE.Vector3(); mesh.updateMatrixWorld(true);
  const chains = [...FINGERS.map(f => SEG.map(s => bones.get(`${f}-finger-${s}`)!)), ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'].map(s => bones.get(`thumb-${s}`)!)];
  for (let i = 0; i < p.count; i++) {
    skinned.fromBufferAttribute(p, i); mesh.applyBoneTransform(i, skinned); v.copy(skinned).applyMatrix4(mesh.matrixWorld);
    let best = 1e9, c = chains[0], thumb = false;
    chains.forEach((ch, k) => { for (let j = k === 4 ? 0 : 1; j < ch.length - 1; j++) { const l = new THREE.Line3(ch[j], ch[j + 1]).closestPointToPoint(v, true, w).distanceTo(v); if (l < best) { best = l; c = ch; thumb = k === 4; } } });
    const n = c.length, a = c[n - 2], b = c[n - 1]; d.copy(b).sub(a).normalize();
    const back = thumb ? new THREE.Vector3(side * 0.35, 0.45, -0.75) : new THREE.Vector3(side, 0, 0); back.addScaledVector(d, -back.dot(d)).normalize(); const lat = new THREE.Vector3().crossVectors(d, back); w.copy(v).sub(b);
    tip.set([w.dot(d), w.dot(lat), w.dot(back)], i * 3);
    const knuckle = c[thumb ? 1 : 1], along = v.clone().sub(knuckle).dot(c[2].clone().sub(knuckle).normalize());
    let crease = 1; for (let j = thumb ? 1 : 2; j < n - 1; j++) { const e = v.clone().sub(c[j]).dot(d); if (Math.abs(e) < Math.abs(crease)) crease = e; }
    info.set([along, crease, thumb ? 1 : 0], i * 3);
  }
  g.setAttribute('aTip', new THREE.BufferAttribute(tip, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
}
export function skinMaterial(tone: number, glove: number, weaveN: THREE.Texture) {
  const m = new THREE.MeshPhysicalMaterial({ color: tone, roughness: 0.5, sheen: 0.25, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xc8705a), envMapIntensity: 0.85 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uGlove = { value: new THREE.Color(glove) }; sh.uniforms.tWeave = { value: weaveN };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTip, aInfo; varying vec3 vTip, vInfo, vB, vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTip = aTip * 1000.; vInfo = vec3(aInfo.xy * 1000., aInfo.z); vB = position; vBN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTip, vInfo, vB, vBN; uniform vec3 uGlove; uniform sampler2D tWeave; float gGl, gNail, gH;
      float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `
      vec3 q = vB / max(max(abs(vB.x), abs(vB.y)), .0001); float sc = length(vB) > 2. ? 10. : 1000.; vec3 mm = vB * sc;
      float mott = n3(mm * .22) * .6 + n3(mm * .7) * .4; gGl = smoothstep(9.4, 8.6, vInfo.x + n3(mm * .5) * .5) ;
      vec2 nl = vec2((vTip.x + 4.2) / 6.2, vTip.y / 4.1); float nd = pow(abs(nl.x), 2.6) + pow(abs(nl.y), 2.4); gNail = smoothstep(1., .9, nd) * step(1.4, vTip.z);
      float rim = smoothstep(1.55, 1., nd) * (1. - gNail) * step(1., vTip.z), red = smoothstep(-26., 2., vTip.x) * .55;
      float cr = exp(-pow(vInfo.y / 1.1, 2.)) + .6 * exp(-pow((vInfo.y - 2.4) / .8, 2.)) + .6 * exp(-pow((vInfo.y + 2.4) / .8, 2.)); cr *= smoothstep(.2, .7, n3(vec3(mm.x * .5, mm.y * .5, mm.z * 1.4)) + .35);
      vec3 sk = diffuseColor.rgb; sk *= mix(.86, 1.1, mott); sk = mix(sk, sk * vec3(1.16, .72, .64), red + smoothstep(9., 0., abs(vInfo.y)) * .3); sk *= 1. - cr * .2 - rim * .35; sk = mix(sk, sk * vec3(.82, .86, .9), smoothstep(.55, .8, n3(mm * .09)) * .35);
      sk = mix(sk, mix(sk * vec3(1.12, .92, .86), vec3(.82, .7, .6), smoothstep(.6, .95, nl.x)) * 1.25, gNail);
      vec2 gu = abs(vBN.x) > .6 ? mm.zy : mm.xy; vec3 wv = texture2D(tWeave, gu * .02).xyz; float hem = smoothstep(7.4, 7.8, vInfo.x) * gGl;
      vec3 gl = uGlove * (.7 + .5 * n3(mm * .12)) * (.55 + .9 * wv.x) * mix(1., .55, hem); diffuseColor.rgb = mix(sk, gl, gGl); gH = n3(mm * 2.6) * .5 + n3(mm * 5.) * .35 - cr * 1.6;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness + (n3(mm * 1.6) - .5) * .16, .2, gNail), .92, gGl);')
      .replace('#include <normal_fragment_maps>', `{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float k = mix(.00016, 0., max(gNail, gGl)); float hx = dFdx(gH) * k, hy = dFdy(gH) * k; vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); normal = normalize(normal + (wv - .5) * vec3(1.6, 1.6, 0.) * gGl); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= 1. - gGl; material.specularColor *= mix(1., .35, gGl);');
  };
  return m;
}
interface State { pos: THREE.Vector3; q: THREE.Quaternion; f: number[]; thumb: number[]; arm: THREE.Vector3 }
const toState = (h: HandPose, side: number): State => ({ pos: V(h.pos), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rot[0] * D, h.rot[1] * D * side, h.rot[2] * D * side, 'ZYX')), f: h.f.flat(), thumb: [...h.thumb], arm: V(h.arm).normalize() });
function states(p: Pose): [State, State] {
  const r = p.right, l: HandPose = { ...r, pos: [-r.pos[0], r.pos[1], r.pos[2]], arm: [-r.arm[0], r.arm[1], r.arm[2]], ...p.left };
  return [toState(r, 1), toState(l, -1)];
}
class Hand {
  root = new THREE.Group(); private bones = new Map<string, THREE.Bone>(); private bindP = new Map<string, THREE.Vector3>(); private bindQ = new Map<string, THREE.Quaternion>(); private side: number; cur: State; private from: State; private to: State; wrist = new THREE.Vector3();
  constructor(gltf: GLTF, side: number, mat: THREE.Material) {
    this.side = side; const o = clone(gltf.scene); o.updateMatrixWorld(true); let mesh!: THREE.SkinnedMesh;
    o.traverse(b => { if ((b as THREE.SkinnedMesh).isSkinnedMesh) mesh = b as THREE.SkinnedMesh; if ((b as THREE.Bone).isBone) { this.bones.set(b.name, b as THREE.Bone); this.bindP.set(b.name, new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)); this.bindQ.set(b.name, b.getWorldQuaternion(new THREE.Quaternion())); } });
    mesh.geometry = mesh.geometry.clone(); decorate(mesh, this.bindP, side); mesh.material = mat; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(o);
    this.cur = states(POSES.rest)[side > 0 ? 0 : 1]; this.from = this.cur; this.to = this.cur;
  }
  aim(s: State) { this.from = { pos: this.cur.pos.clone(), q: this.cur.q.clone(), f: [...this.cur.f], thumb: [...this.cur.thumb], arm: this.cur.arm.clone() }; this.to = s; }
  blend(k: number, part: number) {
    const e = k * k * (3 - 2 * k), l = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] - x) * e);
    const open = Math.sin(Math.PI * Math.min(1, k)) * part, moved = this.from.pos.distanceTo(this.to.pos) + this.from.q.angleTo(this.to.q) * 0.05;
    const pos = this.from.pos.clone().lerp(this.to.pos, e); pos.x += this.side * open * (0.018 + Math.min(0.03, moved * 0.4));
    this.cur = { pos, q: this.from.q.clone().slerp(this.to.q, e), f: l(this.from.f, this.to.f).map((x, i) => i % 4 < 2 ? x * (1 - open * 0.45) : x), thumb: l(this.from.thumb, this.to.thumb), arm: this.from.arm.clone().lerp(this.to.arm, e).normalize() }; this.solve();
  }
  private solve() {
    const { cur: c, side } = this, flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), Q = c.q.clone().multiply(flip), centre = CENTRE.clone(); centre.x *= side;
    const out = (n: string, p: THREE.Vector3, r: THREE.Quaternion) => { const b = this.bones.get(n); if (!b) return; b.position.copy(p).sub(centre).applyQuaternion(Q).add(c.pos); b.quaternion.copy(Q).multiply(r).multiply(this.bindQ.get(n)!); b.parent!.updateWorldMatrix(true, false); const inv = this.parentInv ??= b.parent!.matrix.clone().invert(); const m = new THREE.Matrix4().compose(b.position, b.quaternion, new THREE.Vector3(1, 1, 1)).premultiply(inv); const s = new THREE.Vector3(); m.decompose(b.position, b.quaternion, s); };
    out('wrist', this.bindP.get('wrist')!, new THREE.Quaternion());
    const curl = new THREE.Vector3(0, 0, -side), spread = new THREE.Vector3(1, 0, 0);
    FINGERS.forEach((f, i) => {
      const a = c.f.slice(i * 4, i * 4 + 4), r = new THREE.Quaternion(), names = SEG.map(s => `${f}-finger-${s}`); let p = this.bindP.get(names[0])!.clone(); out(names[0], p, r);
      for (let j = 1; j < 5; j++) {
        p = p.clone().add(this.bindP.get(names[j])!.clone().sub(this.bindP.get(names[j - 1])!).applyQuaternion(r));
        if (j === 1) r.multiply(new THREE.Quaternion().setFromAxisAngle(spread, a[3] * D)); if (j < 4) r.multiply(new THREE.Quaternion().setFromAxisAngle(curl, a[j - 1] * D)); out(names[j], p, r);
      }
    });
    const [ad, op, fl] = c.thumb, r = new THREE.Quaternion().setFromAxisAngle(spread, -ad * D).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), op * D * side)), names = ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'].map(s => `thumb-${s}`), bend = new THREE.Vector3(-0.65, 0.25 * 0, -0.35 * side).normalize();
    let p = this.bindP.get(names[0])!.clone(); out(names[0], p, r);
    for (let j = 1; j < 4; j++) { p = p.clone().add(this.bindP.get(names[j])!.clone().sub(this.bindP.get(names[j - 1])!).applyQuaternion(r)); if (j < 3) r.multiply(new THREE.Quaternion().setFromAxisAngle(bend, fl * D)); out(names[j], p, r); }
    this.wrist.copy(this.bindP.get('wrist')!).sub(centre).applyQuaternion(Q).add(c.pos);
  }
  private parentInv: THREE.Matrix4 | null = null;
}
function sleeve(mat: THREE.Material, trim: THREE.Material) {
  const g = new THREE.CylinderGeometry(0.031, 0.075, 0.42, 48, 30, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.42 + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + (Math.sin(y * 34 + Math.sin(a * 2) * 1.6) * 0.045 + Math.sin(a * 5 + y * 9) * 0.05 + Math.sin(a * 3 - y * 14) * 0.04) * (1 - y * 0.55); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
  g.translate(0, -0.2, 0); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); const wg = new THREE.CylinderGeometry(0.031, 0.0425, 0.05, 32, 14, true), wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) { const y = wp.getY(i), a = Math.atan2(wp.getZ(i), wp.getX(i)), k = 1 + Math.abs(Math.sin((y + a * 0.0016) * 420)) * 0.05 * Math.max(0, 1 - Math.pow(Math.abs(y) / 0.024, 6)); wp.setX(i, wp.getX(i) * k); wp.setZ(i, wp.getZ(i) * k * 0.9); } wg.computeVertexNormals();
  const c = new THREE.Mesh(wg, trim); c.position.y = 0.014; const grp = new THREE.Group(); grp.add(m, c); [m, c].forEach(x => { x.castShadow = x.receiveShadow = true; }); return grp;
}
/** Two hands and sleeves that weave from sign to sign. */
export class HandPair {
  group = new THREE.Group(); private inner = new THREE.Group(); private hands: [Hand, Hand]; private sleeves: THREE.Group[]; private k = 1; private dur = 0.17; private t0 = new THREE.Quaternion(); private t1 = new THREE.Quaternion(); sign: Sign | 'rest' = 'rest'; glow = new THREE.PointLight(0xffaa55, 0, 1.2, 2);
  constructor(l: GLTF, r: GLTF, skin: THREE.Material, cloth: THREE.Material, trim: THREE.Material, private back = 0) {
    this.hands = [new Hand(r, 1, skin), new Hand(l, -1, skin)]; this.sleeves = [sleeve(cloth, trim), sleeve(cloth, trim)]; const cuff = new THREE.SphereGeometry(1, 20, 14); this.sleeves.forEach(sl => { const b = new THREE.Mesh(cuff, trim); b.scale.set(0.0275, 0.03, 0.0245); b.position.y = 0.03; b.castShadow = true; sl.add(b); }); this.group.add(this.inner, this.glow); this.hands.forEach(h => this.inner.add(h.root)); this.sleeves.forEach(s => this.inner.add(s)); this.glow.position.set(0, 0.03, -0.12); this.set('rest', 0.01); this.update(1, 0);
  }
  set(s: Sign | 'rest', dur = 0.17) { const st = states(POSES[s]), t = POSES[s].turn; this.hands.forEach((h, i) => h.aim(st[i])); this.t0.copy(this.inner.quaternion); this.t1.setFromEuler(new THREE.Euler(t[0] * D, t[1] * D, t[2] * D, 'YXZ')); this.k = 0; this.dur = dur; this.sign = s; }
  update(dt: number, time: number) {
    if (this.k < 1) this.k = Math.min(1, this.k + dt / this.dur); this.hands.forEach(h => h.blend(this.k, this.sign === 'rest' ? 0.2 : 1)); this.inner.quaternion.copy(this.t0).slerp(this.t1, this.k); this.inner.position.set(Math.sin(time * 1.1) * 0.0015, Math.sin(time * 1.7) * 0.0025, 0);
    const y = new THREE.Vector3(0, 1, 0), inv = this.inner.quaternion.clone().invert(); this.hands.forEach((h, i) => { const s = this.sleeves[i], d = h.cur.arm.clone(); if (this.back) { d.z = Math.max(d.z, 0) + this.back; d.x *= 0.7; d.normalize(); } d.applyQuaternion(inv); s.position.copy(h.wrist).addScaledVector(d, 0.03); s.quaternion.setFromUnitVectors(y, d.clone().negate()); });
  }
}
