import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { REGIONS, sample } from '../core/map.ts';
import { buildTerrain, buildWater, type Terrain } from './terrain.ts';
import { leafMaterials, plant, wind, type Leaf } from './flora.ts';
import { build } from './buildings.ts';
import { Units } from './units.ts';
import { Smoke, birds, mist, waveNormals } from './fx.ts';

/** The valley the clans fight over: terrain, weather, squads and camera. */
export class World {
  scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; controls: MapControls; terrain!: Terrain; units!: Units; smoke!: Smoke; camps = new Map<number, THREE.Group>(); leaves!: Leaf;
  sun = new THREE.DirectionalLight(0xffcf96, 5.6); private water!: ReturnType<typeof buildWater>; private fog!: ReturnType<typeof mist>; private flock = birds(); private fly: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; t: number; d: number } | null = null; private ray = new THREE.Raycaster();
  attract = true;
  constructor(dom: HTMLElement, env: { env: THREE.Texture; sky: THREE.Texture }) {
    this.camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 1, 420); this.camera.position.set(-20, 40, 96);
    this.scene.environment = env.env; this.scene.environmentIntensity = 0.5; this.scene.background = new THREE.Color(0xc9c2ba); this.scene.fog = new THREE.Fog(0xc9c2ba, 85, 245);
    this.sun.position.set(-78, 46, 30); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = -82; c.right = 82; c.top = 62; c.bottom = -62; c.near = 1; c.far = 230; this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2.2;
    this.scene.add(this.sun, this.sun.target);
    const k = this.controls = new MapControls(this.camera, dom); k.enableDamping = true; k.dampingFactor = 0.08; k.minDistance = 24; k.maxDistance = 175; k.minPolarAngle = 0.35; k.maxPolarAngle = 1.12; k.zoomToCursor = true; k.target.set(0, 0, 6); k.addEventListener('start', () => { this.fly = null; }); dom.addEventListener('wheel', () => { this.fly = null; }, { passive: true });
  }
  async load(progress: (t: number) => Promise<void>, density: number) {
    this.terrain = await buildTerrain(t => progress(t * 0.8)); this.water = buildWater(this.terrain, waveNormals()); this.scene.add(this.terrain.mesh, this.water.mesh);
    this.leaves = await leafMaterials(); const n = plant(this.scene, this.terrain, density, this.leaves); await progress(0.93);
    const b = build(this.scene, this.terrain); this.camps = b.camps; this.smoke = new Smoke(b.smokes); this.units = new Units(this.terrain); this.fog = mist(this.terrain);
    this.units.onLand = (p, big) => this.smoke.puff(p, { n: big ? 4 : 2, size: 0.5 }); this.scene.add(this.units.group, this.smoke.group, this.fog.group, this.flock.group); await progress(1); return n;
  }
  pick(x: number, y: number): number {
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction; let t = 5;
    for (let i = 0; i < 260; i++) { const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t, h = Math.max(0, this.terrain.height(px, pz)); if (py <= h + 0.02) return sample(px, pz).id; t += Math.max(0.12, (py - h) * 0.45); if (t > 300) break; }
    return -1;
  }
  project(id: number, lift = 4.1) { const r = REGIONS[id], v = new THREE.Vector3(r.x, this.terrain.height(r.x, r.z) + lift, r.z).project(this.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, on: v.z < 1 }; }
  home(d = 1.8) { const f = Math.max(1, 1.6 / this.camera.aspect); this.goto(new THREE.Vector3(0, 0, 3), new THREE.Vector3(0, 108 * f, 3 + 84 * f), d); }
  focus(id: number, d = 0.8) { const r = REGIONS[id], t = new THREE.Vector3(r.x * 0.75, 0, r.z * 0.75 + 2); this.goto(t, t.clone().add(new THREE.Vector3(0, 50, 45)), d); }
  goto(t: THREE.Vector3, p: THREE.Vector3, d: number) { this.fly = { p0: this.camera.position.clone(), p1: p, t0: this.controls.target.clone(), t1: t, t: 0, d }; }
  pan(dx: number, dz: number) { if (!dx && !dz) return; this.fly = null; const f = new THREE.Vector3(); this.camera.getWorldDirection(f); f.y = 0; f.normalize(); const r = new THREE.Vector3(-f.z, 0, f.x), m = f.multiplyScalar(-dz).add(r.multiplyScalar(dx)); this.camera.position.add(m); this.controls.target.add(m); }
  update(dt: number, time: number) {
    const fog = this.scene.fog as THREE.Fog; fog.near = this.attract ? 85 : 135; fog.far = this.attract ? 245 : 330;
    wind.value = time; this.water.uniforms.uTime.value = time; this.terrain.uniforms.uTime.value = time; this.units.update(dt, time); this.smoke.update(dt); this.fog.update(time); this.flock.update(time);
    if (this.attract) { const a = Math.sin(time * 0.03) * 0.5 + 0.15; this.camera.position.set(Math.sin(a) * 74, 23, Math.cos(a) * 66 + 8); this.controls.target.set(0, 3, -4); this.camera.lookAt(this.controls.target); return; }
    if (this.fly) { const f = this.fly; f.t = Math.min(1, f.t + dt / f.d); const k = f.t * f.t * (3 - 2 * f.t); this.camera.position.lerpVectors(f.p0, f.p1, k); this.controls.target.lerpVectors(f.t0, f.t1, k); if (f.t >= 1) this.fly = null; }
    const g = this.controls.target, x = THREE.MathUtils.clamp(g.x, -52, 52), z = THREE.MathUtils.clamp(g.z, -36, 38); this.camera.position.x += x - g.x; this.camera.position.z += z - g.z; g.set(x, 0, z); this.controls.update();
  }
}
