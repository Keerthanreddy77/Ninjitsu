import * as THREE from 'three';
import type { Nature } from '../core/content.ts';
import { Dragon, Fireball, Orb } from './forms.ts';
const MAX = 900;
/** Camera-facing particles; each kind has its own procedural look in the shader. */
class Cloud {
  mesh: THREE.Mesh; private a = { aPos: new Float32Array(MAX * 3), aData: new Float32Array(MAX * 4), aColor: new Float32Array(MAX * 3), aKind: new Float32Array(MAX) };
  private p: { x: THREE.Vector3; v: THREE.Vector3; g: number; drag: number; life: number; max: number; s0: number; s1: number; rot: number; spin: number; c: THREE.Color; kind: number; alpha: number }[] = []; private geo = new THREE.InstancedBufferGeometry();
  lum = { value: 1 };
  constructor(additive: boolean) {
    const q = new THREE.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('uv', q.attributes.uv);
    for (const [k, v] of Object.entries(this.a)) { const at = new THREE.InstancedBufferAttribute(v, v.length / MAX); at.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, at); }
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uLum: this.lum }, vertexShader: `attribute vec3 aPos, aColor; attribute vec4 aData; attribute float aKind; varying vec2 vUv; varying vec3 vC; varying vec4 vD; varying float vK;
      void main(){ vUv = uv * 2. - 1.; vC = aColor; vD = aData; vK = aKind; vec4 mv = modelViewMatrix * vec4(aPos, 1.); float c = cos(aData.y), s = sin(aData.y); mv.xy += mat2(c, s, -s, c) * position.xy * aData.x; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying vec4 vD; varying float vK; uniform float uLum;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return n(p) * .5 + n(p * 2.1 + 3.) * .27 + n(p * 4.3 + 9.) * .15 + n(p * 8.7) * .08; }
      void main(){ float r = length(vUv), seed = vD.y * 13.7, a; vec3 c = vC;
        if (vK < .5) { float f = fb(vUv * 2.1 + seed + vec2(0., vD.z * -2.)); a = smoothstep(1., .15, r + (f - .5) * 1.25); float heat = a * (1.25 - vD.z); c *= mix(vec3(.6, .27, .12), vec3(1.7, 1.3, .8), smoothstep(.35, 1.05, heat)); a *= 1. - vD.z * vD.z * .85; }
        else if (vK < 1.5) { float f = fb(vUv * 1.7 + seed); a = smoothstep(1., .1, r + (f - .5) * 1.1) * .8; c *= .65 + f * .7; }
        else if (vK < 2.5) { float w = vK > 2.1 ? abs(vUv.y + (vUv.x * vUv.x - .4) * .16) * 34. : abs(vUv.y) * (4.5 + vUv.x * 2.); a = smoothstep(1., .2, w) * smoothstep(1., .55, abs(vUv.x)); c *= .7 + .8 * smoothstep(.5, 0., w); a *= .85; }
        else if (vK > 3.5) { vec2 q = vUv * 1.5 + seed; float e = .05, f = fb(q + vec2(0., vD.z)), fx = fb(q + vec2(e, vD.z)) - f, fy = fb(q + vec2(0., vD.z + e)) - f; vec3 no = normalize(vec3(-fx * 9. + vUv.x * .5, -fy * 9. + vUv.y * .5, .7)); float sp = pow(max(0., dot(no, normalize(vec3(-.55, .6, .55)))), 38.); a = smoothstep(.95, .55, r + (f - .5) * 1.5); float rim = smoothstep(1., .5, a) * step(.02, a); c = c * (.35 + .75 * max(0., no.y)) + vec3(.55, .66, .7) * rim * .45 + vec3(.95, .93, .86) * sp * .9; a *= .8; }
        else { a = smoothstep(1., 0., r); a *= a; }
        gl_FragColor = vec4(c * uLum, a * vD.w); }` });
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  add(x: THREE.Vector3, v: THREE.Vector3, o: { g?: number; drag?: number; life: number; s0: number; s1: number; c: number; kind: number; alpha?: number }) { if (this.p.length >= MAX) return; this.p.push({ x: x.clone(), v, g: o.g ?? 0, drag: o.drag ?? 0, life: 0, max: o.life * (0.7 + Math.random() * 0.6), s0: o.s0, s1: o.s1, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 2, c: new THREE.Color(o.c), kind: o.kind, alpha: o.alpha ?? 1 }); }
  update(dt: number) {
    this.p = this.p.filter(p => (p.life += dt) < p.max); const { aPos, aData, aColor, aKind } = this.a;
    this.p.forEach((p, i) => { p.v.y -= p.g * dt; p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt)); p.x.addScaledVector(p.v, dt); p.rot = p.kind >= 2 && p.kind < 2.5 ? Math.atan2(p.v.y - p.v.z * 0.15, p.v.x) : p.rot + p.spin * dt; const k = p.life / p.max; p.x.toArray(aPos, i * 3); aData.set([p.s0 + (p.s1 - p.s0) * Math.sqrt(k), p.rot, k, p.alpha * Math.min(1, k * 10) * (1 - k * k)], i * 4); p.c.toArray(aColor, i * 3); aKind[i] = p.kind; });
    this.geo.instanceCount = this.p.length; for (const k of Object.keys(this.a)) this.geo.attributes[k].needsUpdate = true;
  }
  clear() { this.p = []; }
}
const rnd = (s: number) => (Math.random() - 0.5) * 2 * s, vec = (s: number) => new THREE.Vector3(rnd(s), rnd(s), rnd(s));
export const NATURE_LIGHT: Record<Nature, number> = { fire: 0xff7a28, water: 0x5fb4ff, wind: 0xbff5dc, lightning: 0x9fb8ff, earth: 0xd9a566 };
interface Shot { nature: Nature; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; power: number; emit: number; dead: boolean; form: 'ball' | 'dragon' | 'spark' | ''; body?: Fireball | Dragon; last: THREE.Vector3 }
/** Fire, water, wind, lightning and earth in flight between two ninja. */
export class Elements {
  group = new THREE.Group(); private glow = new Cloud(true); private matter = new Cloud(false); shots: Shot[] = []; light = new THREE.PointLight(0xffffff, 0, 6, 1.6); private bolts: THREE.Mesh[] = []; private boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.1, 4.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); private rocks: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = []; private rockGeo: THREE.BufferGeometry; private rockMat: THREE.Material; private boltClock = 0; private flash = 0;
  constructor(rockMat: THREE.Material) {
    this.rockMat = rockMat; const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.4 * Math.abs(Math.sin(x * 5 + y * 3.1) * Math.cos(z * 4.3 + y)); p.setXYZ(i, x * k, y * k, z * k * 0.8); } g.computeVertexNormals(); this.rockGeo = g;
    this.group.add(this.matter.mesh, this.glow.mesh, this.light);
  }
  private rock(x: THREE.Vector3, v: THREE.Vector3, s: number, life = 1.1) { if (this.rocks.length > 90) return; const m = new THREE.Mesh(this.rockGeo, this.rockMat); m.position.copy(x); m.scale.setScalar(s); m.rotation.set(rnd(3), rnd(3), 0); m.castShadow = true; this.group.add(m); this.rocks.push({ m, v, life }); }
  /** Daylight falling on smoke, dust and water. Fire and lightning light themselves. */
  daylight(k: number) { this.matter.lum.value = k; }
  gather(n: Nature | null, at: THREE.Vector3) { const c = n ? NATURE_LIGHT[n] : 0xcfe4ff, o = vec(0.11); this.glow.add(at.clone().add(o), o.clone().multiplyScalar(-2.2), { life: 0.35, s0: 0.012, s1: 0.003, c, kind: 3, alpha: 0.8 }); }
  /** How strong a `power` makes a shot look `k` times the size it has at `base`. */
  /** Where a shot is after part `k` of its flight. A dragon climbs out of the ground, arches over and dives. */
  static along(a: THREE.Vector3, b: THREE.Vector3, k: number, n: Nature, form: Shot['form']) { const at = a.clone().lerp(b, form === 'dragon' ? k ** 1.7 : n === 'earth' ? k : k * k * 0.6 + k * 0.4); if (form === 'dragon') at.y += Math.sin(Math.min(1, k * 1.04) ** 0.75 * Math.PI) * Math.min(1.25, 0.5 + a.distanceTo(b) * 0.1); return at; }
  static scale(base: number, k: number) { return ((0.6 + base * 0.6) * k - 0.6) / 0.6; }
  cast(nature: Nature, from: THREE.Vector3, to: THREE.Vector3, dur: number, power: number, form: Shot['form'] = nature === 'fire' ? 'ball' : '') { const body = form === 'ball' ? new Fireball() : form === 'dragon' ? new Dragon() : undefined; if (body instanceof Dragon) body.root(from.clone().setY(from.y - 0.15)); if (body) this.group.add('mesh' in body ? body.mesh : body.group); this.shots.push({ nature, from: from.clone(), to: to.clone(), t: 0, dur, power, emit: 0, dead: false, form, body, last: from.clone() }); this.flash = 1; this.light.color.set(NATURE_LIGHT[nature]); }
  private bolt(a: THREE.Vector3, b: THREE.Vector3, w: number) {
    const n = 34, pts: THREE.Vector3[] = [], o = new THREE.Vector3(); for (let i = 0; i <= n; i++) { const t = i / n; if (i % 5 === 0) o.add(vec(0.035)); o.multiplyScalar(0.93); pts.push(a.clone().lerp(b, t).add(o.clone().multiplyScalar(Math.sin(t * Math.PI) + 0.15)).add(vec(0.006))); }
    const pos: number[] = [], idx: number[] = []; pts.forEach((p, i) => { const s = w * (0.5 + Math.random()); pos.push(p.x - s, p.y - s * 0.6, p.z, p.x + s, p.y + s * 0.6, p.z); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, this.boltMat); m.renderOrder = 7; m.frustumCulled = false; this.group.add(m); this.bolts.push(m);
  }
  impact(nature: Nature, at: THREE.Vector3, power = 1) {
    const N = Math.round(40 * (0.5 + Math.min(2.2, power))), big = Math.max(1, power / 1.3); this.flash = 1.4; this.light.color.set(NATURE_LIGHT[nature]); this.light.position.copy(at);
    for (let i = 0; i < N; i++) {
      const v = vec(1.5);
      if (nature === 'fire') { this.glow.add(at, v.multiplyScalar(0.8 * big), { life: 0.5 * big ** 0.4, s0: 0.1 * big, s1: 0.36 * big, c: 0xe0762a, kind: 0, drag: 3, g: -1, alpha: 0.34 / big ** 0.45 }); if (i % 3 === 0) this.matter.add(at, vec(0.6 * big), { life: 1.3, s0: 0.15 * big, s1: 0.6 * big, c: 0x2a2523, kind: 1, drag: 2, g: -0.4, alpha: 0.4 }); if (i % 2) this.glow.add(at, vec(2.4), { life: 0.8, s0: 0.014, s1: 0.004, c: 0xffa040, kind: 3, g: 2 }); }
      if (nature === 'water') { this.matter.add(at, v.multiplyScalar(big).add(new THREE.Vector3(0, 0.8 * big, 0)), { life: 0.8, s0: 0.02 * big + Math.random() * 0.06, s1: 0.014, c: 0xb4cdd6, kind: 2, g: 4.5 }); if (i % 3 === 0) this.matter.add(at, vec(0.7), { life: 0.9, s0: 0.12 * big, s1: 0.5 * big, c: 0x9fb2ba, kind: 1, drag: 2, alpha: 0.28 }); }
      if (nature === 'earth') { if (i % 2) this.rock(at.clone().add(vec(0.1)), v.add(new THREE.Vector3(0, 1, 0)), 0.012 + Math.random() * 0.035); this.matter.add(at, vec(0.8 * big), { life: 1.2, s0: 0.12 * big, s1: 0.5 * big, c: 0x7d6a52, kind: 1, drag: 2.5, alpha: 0.5 }); }
      if (nature === 'wind') this.matter.add(at, vec(1.4 * big), { life: 0.5, s0: 0.1 * big, s1: 0.3 * big, c: 0xd5e6e0, kind: i % 4 ? 2.2 : 1, drag: 2, alpha: i % 4 ? 0.45 : 0.12 });
      if (nature === 'lightning') this.glow.add(at, vec(2.6), { life: 0.45, s0: 0.022, s1: 0.004, c: 0xa8c0ff, kind: 3, drag: 1 });
    }
    if (nature === 'lightning') for (let i = 0; i < 5; i++) this.bolt(at, at.clone().add(vec(0.45)), 0.0018);
  }
  private orbs = new Map<object, Orb>();
  /** Keeps a spinning sphere in somebody's hand; radius 0 puts it out. */
  orb(who: object, at: THREE.Vector3, r: number, dt: number) { let o = this.orbs.get(who); if (r <= 0) { if (o) { o.dispose(); this.orbs.delete(who); } return; } if (!o) { o = new Orb(); this.orbs.set(who, o); this.group.add(o.group); } o.set(at, r, dt); this.flash = Math.max(this.flash, 0.5); this.light.color.set(0x7fb4ff); this.light.position.copy(at); for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, d = vec(1).normalize(), x = at.clone().addScaledVector(d, r * (1.1 + Math.random() * 0.9)); this.matter.add(x, new THREE.Vector3(-d.z, Math.sin(a) * 0.3, d.x).multiplyScalar(2.2 + r * 5).addScaledVector(d, -1.4), { life: 0.18, s0: 0.05 + r * 0.5, s1: 0.03, c: 0xcfe2f4, kind: 2.2, alpha: 0.42 }); } }
  private storms: { at: THREE.Vector3; r: number; t: number; max: number; to?: THREE.Vector3; w: number }[] = [];
  /** Soft green light rising round somebody who is being healed. */
  glowRing(at: THREE.Vector3, r: number) { this.flash = 1.5; this.light.color.set(0x7fe8a0); this.light.position.copy(at); for (let i = 0; i < 90; i++) { const a = i / 90 * 12.57, d = r * (0.5 + Math.random() * 0.5); this.glow.add(new THREE.Vector3(at.x + Math.cos(a) * d, at.y - 0.28 + i / 90 * 0.1, at.z + Math.sin(a) * d), new THREE.Vector3(-Math.sin(a) * 0.7, 0.3 + Math.random() * 0.5, Math.cos(a) * 0.7), { life: 1.3, s0: i % 3 ? 0.03 : 0.12, s1: 0.006, c: 0x7fe8a0, kind: 3, drag: 0.8, alpha: i % 3 ? 1 : 0.35 }); } }
  /** A ring of force running outward. */
  wave(nature: Nature, at: THREE.Vector3, r: number) { if (nature === 'lightning') { this.storms.push({ at: at.clone(), r, t: 0.42, max: 0.42, w: 0.0035 + r * 0.0011 }); this.glow.add(at, vec(0.01), { life: 0.3, s0: r * 1.1, s1: r * 1.7, c: 0x5f7cf0, kind: 3, alpha: 0.35 }); } const n = Math.round(30 + r * 34); this.flash = 1.4; this.light.color.set(NATURE_LIGHT[nature]); this.light.position.copy(at); for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), v = d.clone().multiplyScalar(r * (3 + Math.random())); if (nature === 'lightning') { this.glow.add(at.clone().addScaledVector(d, 0.1), v, { life: 0.4, s0: 0.05, s1: 0.01, c: 0xa8c0ff, kind: 3, drag: 3 }); } else this.matter.add(at.clone().addScaledVector(d, 0.1), v, { life: 0.55, s0: 0.12, s1: 0.45, c: nature === 'wind' ? 0xd5e6e0 : 0xb4cdd6, kind: i % 3 ? 2.2 : 1, drag: 3, alpha: i % 3 ? 0.5 : 0.2 }); } }
  /** Lightning from one place to another. */
  arc(a: THREE.Vector3, b: THREE.Vector3, w = 0.0032) { this.storms.push({ at: a.clone(), to: b.clone(), r: 0, t: 0.26, max: 0.26, w }); this.flash = Math.max(this.flash, 1.2); this.light.color.set(NATURE_LIGHT.lightning); this.light.position.copy(b); for (let i = 0; i < 10; i++) this.glow.add(b, vec(1.8), { life: 0.35, s0: 0.024, s1: 0.004, c: 0xa8c0ff, kind: 3 }); }
  /** Slow banks of fog. */
  fog(at: THREE.Vector3, r: number) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; this.matter.add(at.clone().add(new THREE.Vector3(Math.cos(a) * d, 0.08 + Math.random() * 0.4, Math.sin(a) * d)), new THREE.Vector3(-Math.sin(a) * 0.12, 0.015, Math.cos(a) * 0.12), { life: 2.6, s0: 0.7, s1: 1.3, c: 0xc3ccd0, kind: 1, alpha: 0.42 }); }
  /** Small open-world effects: campfire, steel sparks, footsteps, smoke bombs. */
  spray(kind: 'flame' | 'spark' | 'dust' | 'splash' | 'poof' | 'heal' | 'blood' | 'leaf' | 'streak' | 'inferno' | 'blaze', at: THREE.Vector3, n = 6) {
    for (let i = 0; i < n; i++) {
      if (kind === 'flame') this.glow.add(at.clone().add(new THREE.Vector3(rnd(0.04), 0.05, rnd(0.04))), new THREE.Vector3(rnd(0.05), 0.3 + Math.random() * 0.2, rnd(0.05)), { life: 0.55, s0: 0.11, s1: 0.03, c: 0xd8601c, kind: 0, alpha: 0.5 });
      if (kind === 'blaze') this.glow.add(at.clone().add(new THREE.Vector3(rnd(0.06), 0.1, rnd(0.06))), new THREE.Vector3(rnd(0.08), 0.45 + Math.random() * 0.35, rnd(0.08)), { life: 0.7, s0: 0.26, s1: 0.07, c: 0xd8601c, kind: 0, alpha: 0.55 });
      if (kind === 'spark') this.glow.add(at, vec(1.4), { life: 0.28, s0: 0.012, s1: 0.002, c: 0xffd9a0, kind: 3, g: 3 });
      if (kind === 'dust') this.matter.add(at, vec(0.12).setY(0.08), { life: 0.55, s0: 0.03, s1: 0.13, c: 0x9a8a70, kind: 1, drag: 2, alpha: 0.28 });
      if (kind === 'splash') this.matter.add(at, vec(0.4).setY(0.35 + Math.random() * 0.4), { life: 0.4, s0: 0.014, s1: 0.03, c: 0xc4d8de, kind: 2, g: 3, alpha: 0.7 });
      if (kind === 'poof') this.matter.add(at.clone().add(vec(0.1)), vec(0.55), { life: 0.9, s0: 0.12, s1: 0.42, c: 0xd9d6cf, kind: 1, drag: 3, g: -0.15, alpha: 0.75 });
      if (kind === 'heal') this.glow.add(at.clone().add(vec(0.12)), new THREE.Vector3(0, 0.35, 0), { life: 0.8, s0: 0.02, s1: 0.004, c: 0x8fe0a0, kind: 3 });
      if (kind === 'leaf') { const a = Math.random() * 6.28, r = 0.05 + Math.random() * 0.16; this.matter.add(at.clone().add(new THREE.Vector3(Math.cos(a) * r, rnd(0.2), Math.sin(a) * r)), new THREE.Vector3(-Math.sin(a) * 0.9 + rnd(0.2), 0.15 + Math.random() * 0.35, Math.cos(a) * 0.9 + rnd(0.2)), { life: 0.9, s0: 0.03, s1: 0.022, c: i % 4 ? (i % 2 ? 0x4f6b2a : 0x6d7d34) : 0xa0522a, kind: 2, drag: 2.2, g: 0.55 }); }
      if (kind === 'inferno') { this.glow.add(at.clone().add(vec(0.12)), new THREE.Vector3(rnd(0.25) + 0.15, 0.7 + Math.random() * 0.8, rnd(0.25)), { life: 0.75, s0: 0.42, s1: 0.16, c: 0xe06a1e, kind: 0, alpha: 0.5 }); if (Math.random() < 0.35) this.glow.add(at.clone().add(vec(0.2)), new THREE.Vector3(rnd(0.5) + 0.3, 1.2 + Math.random(), rnd(0.5)), { life: 1.5, s0: 0.018, s1: 0.006, c: 0xffa040, kind: 3, g: -0.2 }); if (Math.random() < 0.2) this.matter.add(at.clone().setY(at.y + 0.5), new THREE.Vector3(0.3, 0.9, 0.1), { life: 2.4, s0: 0.35, s1: 1.4, c: 0x2a2320, kind: 1, alpha: 0.35 }); }
      if (kind === 'streak') this.matter.add(at.clone().add(vec(0.09)), vec(0.5), { life: 0.22, s0: 0.12, s1: 0.4, c: 0xdfe8ea, kind: 2.2, drag: 3, alpha: 0.4 });
      if (kind === 'blood') this.matter.add(at, vec(0.8), { life: 0.35, s0: 0.016, s1: 0.03, c: 0x5a1410, kind: 2, g: 3, alpha: 0.6 });
    }
  }
  /** Stops a shot mid-air where the counter met it. */
  stop(toward: THREE.Vector3): THREE.Vector3 | null { let hit: THREE.Vector3 | null = null; for (const s of this.shots) if (!s.dead && s.to.distanceTo(toward) < 0.2) { s.dead = true; hit = s.from.clone().lerp(s.to, Math.min(1, s.t / s.dur)); } return hit; }
  clear() { this.storms = []; this.shots.forEach(s => s.body?.dispose()); this.orbs.forEach(o => o.dispose()); this.orbs.clear(); this.shots = []; this.glow.clear(); this.matter.clear(); this.rocks.forEach(r => this.group.remove(r.m)); this.rocks = []; }
  update(dt: number, slow: number) {
    this.boltClock += dt; if (this.boltClock > 0.045) { this.boltClock = 0; this.bolts.forEach(b => { b.geometry.dispose(); this.group.remove(b); }); this.bolts = []; for (const q of this.storms) { const k = 1 - q.t / q.max; if (q.to) { for (let i = 0; i < 3; i++) this.bolt(q.at, q.to, i ? q.w * 0.4 : q.w); continue; } const n = 7 + Math.round(q.r * 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, out = q.r * (0.45 + k * 0.6), d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); this.bolt(q.at.clone().addScaledVector(d, q.r * 0.08), q.at.clone().addScaledVector(d, out).setY(q.at.y - 0.28 + Math.random() * 0.55), q.w * (0.4 + Math.random() * 0.6)); if (i % 2) this.glow.add(q.at.clone().addScaledVector(d, out).setY(q.at.y - 0.26), vec(0.9), { life: 0.4, s0: 0.05, s1: 0.006, c: 0xa8c0ff, kind: 3 }); } } }
    this.storms = this.storms.filter(q => (q.t -= dt) > 0);
    for (const s of this.shots) {
      s.t += dt; if (s.t >= s.dur) s.dead = true; const k = Math.min(1, s.t / s.dur), at = Elements.along(s.from, s.to, k, s.nature, s.form), dir = s.to.clone().sub(s.from), p = 0.6 + s.power * 0.6; if (s.form !== 'dragon') at.y += Math.sin(k * Math.PI) * 0.04; const go = at.clone().sub(s.last); s.last.copy(at); if (s.body instanceof Fireball) s.body.set(at, 0.105 * p * p ** 0.25 * Math.min(1, 0.35 + s.t * 5), dt); if (s.body instanceof Dragon) { if (go.lengthSq() < 1e-8) go.copy(dir); s.body.set(at, go, 0.064 * p ** 0.85, dt); } this.light.position.copy(at); this.flash = Math.max(this.flash, 0.8);
      s.emit += dt * (s.form === 'spark' ? 60 : 130); while (s.emit > 1) {
        s.emit--; const v = dir.clone().multiplyScalar(0.35).add(vec(0.25));
        if (s.form === 'dragon') { const q = (s.body as Dragon).some(); this.matter.add(q.clone().add(vec(0.1 * p)), vec(0.35), { life: 0.55, s0: 0.02 + Math.random() * 0.05, s1: 0.012, c: 0xc4dbe2, kind: 2, g: 3 }); if (Math.random() < 0.2) this.matter.add(q, vec(0.2), { life: 0.6, s0: 0.12 * p, s1: 0.4 * p, c: 0xa9bfc6, kind: 1, alpha: 0.18 }); continue; }
        if (s.nature === 'fire') { this.glow.add(at.clone().add(vec(0.05 * p)), v, { life: 0.34, s0: 0.11 * p, s1: 0.25 * p, c: 0xd8601c, kind: 0, g: -0.8, alpha: 0.3 }); if (Math.random() < 0.2) this.glow.add(at, vec(0.7), { life: 0.7, s0: 0.012, s1: 0.003, c: 0xffa040, kind: 3, g: 0.8 }); if (Math.random() < 0.1) this.matter.add(at, vec(0.2), { life: 1, s0: 0.1, s1: 0.35, c: 0x2c2624, kind: 1, g: -0.4, alpha: 0.3 }); }
        if (s.nature === 'water') { const a = Math.random() * 6.28, r = 0.1 * p; this.matter.add(at.clone().add(new THREE.Vector3(Math.cos(a + s.t * 14) * r, Math.sin(a + s.t * 14) * r, rnd(0.06))), v, { life: 0.34, s0: 0.09 * p, s1: 0.2 * p, c: 0x3f7486, kind: 4, g: 1.2, alpha: 0.75 }); for (let q = 0; q < 2; q++) this.matter.add(at.clone().add(vec(0.13 * p)), v.clone().add(vec(0.4)), { life: 0.4, s0: 0.015 + Math.random() * 0.045, s1: 0.012, c: 0xb4cdd6, kind: 2, g: 2.5 }); if (Math.random() < 0.18) this.matter.add(at, v, { life: 0.5, s0: 0.1, s1: 0.3, c: 0x9fb2ba, kind: 1, alpha: 0.2 }); }
        if (s.nature === 'earth') { if (Math.random() < 0.3) this.rock(at.clone().add(vec(0.09 * p)).add(new THREE.Vector3(0, -0.1, 0)), dir.clone().multiplyScalar(0.9).add(new THREE.Vector3(rnd(0.3), 0.7 + Math.random() * 0.5, rnd(0.2))), 0.015 + Math.random() * 0.045 * p, 0.8); this.matter.add(at.clone().add(new THREE.Vector3(rnd(0.12), -0.12, 0)), vec(0.25), { life: 0.8, s0: 0.1, s1: 0.32, c: 0x83705a, kind: 1, alpha: 0.4 }); }
        if (s.nature === 'wind') { const a = s.t * 22 + Math.random() * 3, r = (0.06 + Math.random() * 0.13) * p; this.matter.add(at.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.8, rnd(0.05))), new THREE.Vector3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(1.2).add(v), { life: 0.28, s0: 0.12 * p, s1: (0.16 + Math.random() * 0.2) * p, c: 0xdcebe6, kind: 2.2, alpha: 0.2 + Math.random() * 0.4 }); if (Math.random() < 0.12) this.matter.add(at, v, { life: 0.35, s0: 0.12, s1: 0.4, c: 0xb9c9c4, kind: 1, alpha: 0.13 }); }
        if (s.nature === 'lightning' && Math.random() < 0.5) this.glow.add(at.clone().add(vec(0.05)), vec(0.9), { life: 0.25, s0: 0.025, s1: 0.004, c: 0xa8c0ff, kind: 3 });
      }
      if (s.nature === 'lightning' && this.boltClock === 0) { for (let i = 0; i < 3; i++) this.bolt(s.from, at, (i ? 0.0009 : 0.0022) * p); for (let i = 0; i < 4; i++) { const q = s.from.clone().lerp(at, Math.random()); this.bolt(q, q.clone().add(vec(0.22)), 0.0007); } this.glow.add(at, vec(0.01), { life: 0.08, s0: 0.26 * p, s1: 0.2, c: 0x5f7cf0, kind: 3, alpha: 0.22 }); }
    }
    this.shots = this.shots.filter(s => { if (s.dead) s.body?.dispose(); return !s.dead; });
    this.rocks = this.rocks.filter(r => { r.life -= dt; r.v.y -= 4.5 * dt; r.m.position.addScaledVector(r.v, dt); r.m.rotation.x += dt * 5; r.m.rotation.z += dt * 3; if (r.life < 0.2) r.m.scale.multiplyScalar(0.85); if (r.life <= 0) { this.group.remove(r.m); return false; } return true; });
    this.flash = Math.max(0, this.flash - dt * 2.6); this.light.intensity = this.flash * (this.shots.some(s => s.nature === 'lightning') ? 0.7 : 1.3) * (0.8 + Math.random() * 0.4); void slow; this.glow.update(dt); this.matter.update(dt);
  }
}
