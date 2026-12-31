import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ADJ, HALF_H, HALF_W, REGIONS, sample } from '../core/map.ts';
import { fbm, makeRng } from '../core/rng.ts';
import { SPAN_X, SPAN_Z, buildTerrain, riverDistance, type Terrain } from '../world/terrain.ts';
import { Rain, Water } from '../world/water.ts';
import { LIT, leafMaterials, sortGroves, plant, wind, type Leaf } from '../world/flora.ts';
import { assemble, build, house, kit, kitMaterials, type Footprint } from '../world/buildings.ts';
import { Smoke, birds, waveNormals } from '../world/fx.ts';
import { surface, tex } from '../world/assets.ts';
import type { Quality } from '../world/post.ts';
import type { Faction } from '../core/rpg.ts';

const RW = 140, RH = 100, RS = 7, GX = RW * RS, GZ = RH * RS;
/** Trails linking every region, kept as a distance grid. */
function trails() {
  const grid = new Float32Array(GX * GZ).fill(9), paths: THREE.Vector2[][] = [], join = REGIONS.map(r => r.id), root = (i: number): number => join[i] === i ? i : (join[i] = root(join[i]));
  const edges = REGIONS.flatMap(a => ADJ[a.id].filter(b => b > a.id).map(b => { const q = REGIONS[b], m = [a, q].filter(r => r.terrain === 'mountain').length; let wet = 0; for (let t = 0.1; t < 1; t += 0.1) if (sample(a.x + (q.x - a.x) * t, a.z + (q.z - a.z) * t).id === -2) wet += 20; return { a: a.id, b, w: Math.hypot(a.x - q.x, a.z - q.z) + m * 6 + wet }; })).sort((p, q) => p.w - q.w);
  for (const e of edges) { const linked = root(e.a) === root(e.b); if (linked && (e.w > 25 || (e.a + e.b) % 3)) continue; join[root(e.a)] = root(e.b); const A = REGIONS[e.a], B = REGIONS[e.b], L = Math.hypot(A.x - B.x, A.z - B.z), nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L, pts: THREE.Vector2[] = [];
    for (let i = 0; i <= L * 5; i++) { const t = i / (L * 5), k = Math.sin(t * Math.PI), o = ((fbm(t * L * 0.13 + e.a * 9, e.b * 7, 3) - 0.5) * 9) * k; pts.push(new THREE.Vector2(A.x + (B.x - A.x) * t + nx * o, A.z + (B.z - A.z) * t + nz * o)); }
    paths.push(pts); }
  for (const p of paths) for (const q of p) { const ci = (q.x / RW + 0.5) * GX, cj = (q.y / RH + 0.5) * GZ, R = 12; for (let j = Math.max(0, Math.floor(cj - R)); j < Math.min(GZ, cj + R); j++) for (let i = Math.max(0, Math.floor(ci - R)); i < Math.min(GX, ci + R); i++) { const d = Math.hypot(i - ci, j - cj) / RS, k = j * GX + i; if (d < grid[k]) grid[k] = d; } }
  return { paths, distance: (x: number, z: number) => { const i = Math.round((x / RW + 0.5) * GX), j = Math.round((z / RH + 0.5) * GZ); return i < 0 || j < 0 || i >= GX || j >= GZ ? 9 : grid[j * GX + i]; } };
}
const skyShader = {
  uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uDusk: { value: 0 }, uTime: { value: 0 }, uHor: { value: new THREE.Color() }, uRain: { value: 0 }, uProbe: { value: 0 }, uMirror: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 vD; uniform vec3 uSun, uHor; uniform float uDay, uDusk, uTime, uRain, uProbe, uMirror;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += n(p) * a; p = p * 2.07 + 3.1; a *= .5; } return s; }
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
      vec3 zen = mix(vec3(.018, .034, .075), vec3(.09, .2, .44), uDay), col = mix(uHor, zen, 1. - exp(-y * 3.6));
      col = mix(col, vec3(1.2, .42, .13), uDusk * pow(s, 3.) * exp(-y * 4.) * .85); col += vec3(1., .82, .6) * (pow(s, 1400.) * 14. * (1. - uProbe) + pow(s, 24.) * .16) * (1. - uRain * .94) * smoothstep(-.06, .03, uSun.y) * max(uDay, .25);
      vec3 md = normalize(vec3(-uSun.x, abs(uSun.y) + .3, -uSun.z)); float mo = dot(d, md); col += vec3(.8, .88, 1.) * smoothstep(.99955, .9997, mo) * 1.4 * (1. - uDay); vec2 st = d.xz / (d.y + .4) * 130.; float sr = h(floor(st)); col += vec3(.8, .9, 1.) * step(.9965, sr) * smoothstep(.45, .1, length(fract(st) - .5)) * (1. - uDay) * smoothstep(.05, .3, d.y) * .8;
      if (d.y > .015) { vec2 p = d.xz / (d.y + .12) * .85 + uTime * .0035; float f = fb(p * 1.6), c = smoothstep(.5 - uRain * .42, .78 - uRain * .3, f + n(p * .5) * .12), l = fb(p * 1.6 + uSun.xz * .16); vec3 lit = mix(vec3(.055, .075, .115), mix(vec3(.95, .96, 1.), vec3(1.25, .6, .32), uDusk), uDay) * (1.05 - .6 * smoothstep(.45, .85, l)); lit += vec3(1., .7, .4) * pow(s, 8.) * .5 * uDay * (1. - uRain * .9); lit = mix(lit, vec3(dot(lit, vec3(.33))) * vec3(.42, .45, .5), uRain); col = mix(col, lit, c * smoothstep(.015, .22, d.y) * mix(.85, .97, uRain)); }
      if (uMirror > .5) col = mix(vec3(.05, .06, .035) * (.05 + uDay * .9) + uHor * .12, col, smoothstep(.05, .075, d.y));
      if (uProbe > .5 && d.y < 0.) col = mix(uHor, vec3(.055, .06, .03) * (.12 + uDay * 1.1) * (1. - uRain * .4), smoothstep(0., -.12, d.y));
      gl_FragColor = vec4(col, 1.); }`,
};
const GRASS_L = 16;
function grass(t: Terrain, map: THREE.DataTexture, count: number) {
  const blade: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], rng = makeRng(12);
  for (let b = 0; b < 9; b++) { const a = rng() * 6.283, r = rng() * 0.085, x = Math.cos(a) * r, z = Math.sin(a) * r, dir = rng() * 6.283, lean = 0.02 + rng() * 0.05, h = 0.6 + rng() * 0.6, w = 0.0032, k = blade.length / 3, dx = Math.cos(dir), dz = Math.sin(dir); for (let j = 0; j < 3; j++) { const f = j / 2, q = w * (1 - f * f), o = lean * f * f; for (const s of [-1, 1]) { blade.push(x + dx * o - dz * q * s, f * h, z + dz * o + dx * q * s); uv.push(b / 9, f); nor.push(dx * 0.4, 1, dz * 0.4); } if (j) { const m = k + j * 2; idx.push(m - 2, m - 1, m, m - 1, m + 1, m); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) off.set([rng() * GRASS_L, rng() * GRASS_L, rng(), rng() * 6.283], i * 4); g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const u = { uEye: { value: new THREE.Vector3() }, uTime: wind, tH: { value: t.heightTex }, tG: { value: map }, uFoot: { value: new THREE.Vector3() }, /** Burned or muddy ground: centre, radius, strength. */ uScar: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } }, m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.7 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOff; uniform vec3 uEye, uFoot; uniform vec4 uScar[6]; uniform float uTime; uniform sampler2D tH, tG; varying vec3 vGr;').replace('#include <begin_vertex>', `
      vec2 b = uEye.xz + mod(aOff.xy - uEye.xz, ${GRASS_L}.) - ${GRASS_L / 2}.; vec4 gm = texture2D(tG, b / vec2(${RW}., ${RH}.) + .5); float far = distance(b, uEye.xz), keep = step(aOff.z, gm.r) * smoothstep(${GRASS_L / 2}., ${GRASS_L / 2 - 4}., far);
      float hh = mix(.035, .1, gm.g) * (.7 + aOff.z * .6) * keep; for (int i = 0; i < 6; i++) hh *= 1. - uScar[i].w * .9 * smoothstep(1., .62, distance(b, uScar[i].xy) / max(.01, uScar[i].z) + aOff.z * .2); float cs = cos(aOff.w), sn = sin(aOff.w); vec3 q = position; q.xz = mat2(cs, sn, -sn, cs) * q.xz * (1. + far * .11);
      float wv = sin(uTime * 1.7 + b.x * .9 + b.y * .6) * .5 + sin(uTime * 3.9 + b.x * 2.3) * .2; vec2 away = b - uFoot.xz; float press = smoothstep(.16, .02, length(away)); float bend = q.y * q.y * hh;
      vec3 transformed = vec3(b.x + q.x * step(.001, hh) + (wv * .32 + .1) * bend + normalize(away + .0001).x * press * q.y * .1, texture2D(tH, (b / vec2(${SPAN_X}., ${SPAN_Z}.) + .5)).r + q.y * hh * (1. - press * .6) - .004, b.y + q.z * step(.001, hh) + wv * .2 * bend + normalize(away + .0001).y * press * q.y * .1);
      vGr = vec3(uv.y, gm.b, fract(aOff.z * 7.3 + uv.x));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGr;').replace('#include <map_fragment>', 'vec3 gc = mix(vec3(.09, .125, .035), vec3(.21, .22, .08), vGr.z * .8), rp = mix(vec3(.12, .15, .03), vec3(.4, .3, .1), vGr.x); diffuseColor.rgb = mix(gc, rp, vGr.y) * mix(.6, 1.35, vGr.x);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_fragment_end>', LIT); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; return { mesh, u };
}
export interface Post { id: number; x: number; z: number; y: number; flag: THREE.MeshStandardMaterial; fire: THREE.Vector3 }
export const FLAG: Record<Faction, number> = { you: 0x2a5fa8, ember: 0xa8301f, dune: 0xc08a28, rogue: 0x3a3632 };
const crests = new Map<Faction, THREE.CanvasTexture>();
/** Dyed cloth with the clan's mark, worn at the hem. */
function crest(f: Faction) {
  let t = crests.get(f); if (t) return t; const c = document.createElement('canvas'); c.width = 256; c.height = 744; const x = c.getContext('2d')!, r = makeRng(7), base = '#' + new THREE.Color(FLAG[f]).getHexString(); x.fillStyle = base; x.fillRect(0, 0, 256, 744);
  for (let i = 0; i < 260; i++) { const a = r() * 256, b = r() * 744, s = 14 + r() * 60, g = x.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, r() < 0.55 ? 'rgba(0,0,0,.07)' : 'rgba(255,240,210,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); }
  x.fillStyle = 'rgba(236,226,204,.9)'; x.fillRect(0, 0, 256, 46); x.beginPath(); x.arc(128, 250, 88, 0, 7); x.fill(); x.fillStyle = base; x.font = '700 122px "Hiragino Mincho ProN","Yu Mincho",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText({ you: '葦', ember: '炎', dune: '砂', rogue: '影' }[f], 128, 256); x.fillStyle = 'rgba(236,226,204,.75)'; x.fillRect(0, 420, 256, 10); x.fillRect(0, 440, 256, 4);
  const g = x.createLinearGradient(0, 560, 0, 744); g.addColorStop(0, 'rgba(40,30,20,0)'); g.addColorStop(1, 'rgba(40,30,20,.5)'); x.fillStyle = g; x.fillRect(0, 560, 256, 184); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; crests.set(f, t); return t;
}
interface Bridge { a: THREE.Vector2; b: THREE.Vector2; ya: number; yb: number; w: number }
/** The valley at walking scale: one unit is four metres. */
export class Land {
  scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; terrain!: Terrain; smoke!: Smoke; leaves!: Leaf; feet: Footprint[] = []; lamps: THREE.Vector3[] = []; posts: Post[] = []; roads = trails(); sun = new THREE.DirectionalLight(0xffe0b8, 5); clock = 9.5; night = 0;
  private hemi = new THREE.HemisphereLight(0x9fb8d8, 0x4a4030, 0.35); water!: Water; rain = 0; sky2 = { next: 0, want: 0, hold: 0, forced: -1 }; private drops = new Rain(); private probe: { g: THREE.PMREMGenerator; s: THREE.Scene; rt: THREE.WebGLRenderTarget | null; clock: number; rain: number } | null = null; private hidden: THREE.Object3D[] = []; private grass!: ReturnType<typeof grass>; private sky: THREE.Mesh; private flock = birds(); private trees = new Map<string, [number, number, number][]>(); private bridges: Bridge[] = []; private lights: THREE.PointLight[] = []; private mats!: Record<string, THREE.MeshStandardMaterial>; private fires: THREE.Vector3[] = []; private ember = 0;
  constructor() {
    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.04, 420); this.scene.fog = new THREE.Fog(0xb8c4cc, 26, 165);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 40, 24), new THREE.ShaderMaterial({ ...skyShader, side: THREE.BackSide, depthWrite: false, fog: false })); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    const s = this.sun, c = s.shadow.camera; s.castShadow = true; c.left = c.bottom = -17; c.right = c.top = 17; c.near = 1; c.far = 130; s.shadow.mapSize.set(3072, 3072); s.shadow.bias = -0.00012; s.shadow.normalBias = 0.012; s.shadow.radius = 1.6; this.scene.add(this.sky, s, s.target, this.hemi, this.flock.group);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xff9a45, 0, 5, 1.7); this.lights.push(l); this.scene.add(l); }
  }
  async load(progress: (t: number) => Promise<void>, q: Quality) {
    const road = this.roads.distance, density = q === 'low' ? 0.55 : q === 'medium' ? 0.8 : 1; this.terrain = await buildTerrain(t => progress(t * 0.62), road); const T = this.terrain; this.water = new Water(T, waveNormals(), this.scene.fog as THREE.Fog); (this.sky.material as THREE.ShaderMaterial).uniforms.uMirror = this.water.mirroring; this.hidden = [this.drops.mesh, this.flock.group]; this.scene.add(this.drops.mesh); this.scene.add(T.mesh, this.water.mesh); T.mesh.castShadow = false;
    const b = build(this.scene, T, { road, feet: this.feet, lamps: this.lamps, detail: 2.4 }); this.mats = kitMaterials(2.4); this.outposts(b.smokes); this.bridge(); await progress(0.68);
    this.leaves = await leafMaterials(); const clear = (x: number, z: number) => this.feet.some(f => Math.hypot(f.x - x, f.z - z) < 1.5) || this.posts.some(p => Math.hypot(p.x - x, p.z - z) < 4.2);
    plant(this.scene, T, density, this.leaves, { chunk: 10, road, clear, many: 1.35, trees: (x, z, r) => { const k = Math.floor(x) + ':' + Math.floor(z); if (!this.trees.has(k)) this.trees.set(k, []); this.trees.get(k)!.push([x, z, r]); } }); await progress(0.86);
    const D = new Uint8Array(GX * GZ * 4); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) { const x = ((i + 0.5) / GX - 0.5) * RW, z = ((j + 0.5) / GZ - 0.5) * RH, y = T.height(x, z), k = (j * GX + i) * 4; if (y < 0.12 || y > 11) continue; const sl = Math.max(Math.abs(T.height(x + 0.5, z) - y), Math.abs(T.height(x, z + 0.5) - y)) * 2; if (sl > 0.85) continue; const s = sample(x, z), reg = s.id >= 0 ? REGIONS[s.id] : null, f = T.field(x, z), rd = road(x, z), cl = fbm(x * 0.6, z * 0.6, 3); let d = reg?.terrain === 'village' ? 0.62 : reg?.terrain === 'forest' ? 0.6 : 0.85; d *= THREE.MathUtils.smoothstep(cl, 0.3, 0.55) * THREE.MathUtils.smoothstep(rd, 0.25, 0.8) * (1 - THREE.MathUtils.smoothstep(sl, 0.55, 0.85)); if (this.posts.some(p => Math.hypot(p.x - x, p.z - z) < 2)) d *= 0.12; D[k] = Math.min(255, Math.max(d, f > 0.6 && rd > 0.6 ? 0.85 : 0) * 255); D[k + 1] = f > 0.6 ? 220 : cl * 200; D[k + 2] = f > 0.6 ? (cl > 0.5 ? 235 : 90) : 0; D[k + 3] = 255; }
    const gm = new THREE.DataTexture(D, GX, GZ); gm.magFilter = gm.minFilter = THREE.LinearFilter; gm.needsUpdate = true; this.grass = grass(T, gm, q === 'low' ? 11000 : q === 'medium' ? 26000 : 52000); this.scene.add(this.grass.mesh); this.hidden.push(this.grass.mesh); this.smoke = new Smoke(b.smokes); this.scene.add(this.smoke.group); await progress(1);
  }
  private outposts(smokes: THREE.Vector3[]) {
    const T = this.terrain, rng = makeRng(91), all = kit(), crates: THREE.BufferGeometry[] = [], wave = { value: 0 }; this.wave = wave;
    for (const r of REGIONS) {
      const h = (x: number, z: number) => T.height(x, z), y = h(r.x, r.z), village = r.terrain === 'village', put = (g: THREE.BufferGeometry, k: keyof typeof all, x: number, z: number, dy = 0, ry = 0) => { g.rotateY(ry); g.translate(r.x + x, h(r.x + x, r.z + z) + dy, r.z + z); all[k].push(g); };
      put(new THREE.CylinderGeometry(0.018, 0.028, 1.75, 8), 'wood', 0, 0, 0.85); const base = new THREE.CylinderGeometry(0.2, 0.24, 0.14, 8); put(base, 'stone', 0, 0, 0.04); put(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6).rotateZ(Math.PI / 2).translate(0.19, 0, 0), 'wood', 0, 0, 1.66);
      const flag = new THREE.MeshStandardMaterial({ map: crest('rogue'), normalMap: tex('denim_fabric_n', false, 3), side: THREE.DoubleSide, roughness: 0.9 }), g = new THREE.PlaneGeometry(0.36, 1.05, 6, 20); g.translate(0.2, -0.53, 0); flag.onBeforeCompile = s => { s.uniforms.uT = wave; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fk = -position.y; transformed.z += sin(uT * 3.2 + position.y * 5. + position.x * 4.) * .07 * fk; transformed.x += sin(uT * 2.1 + position.y * 3.) * .03 * fk;'); };
      const fm = new THREE.Mesh(g, flag); fm.position.set(r.x, y + 1.63, r.z); fm.castShadow = true; this.scene.add(fm); const fire = new THREE.Vector3(r.x + 1.15, h(r.x + 1.15, r.z + 0.9), r.z + 0.9); this.posts.push({ id: r.id, x: r.x, z: r.z, y, flag, fire }); this.fires.push(fire);
      for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 6).rotateZ(1.15).translate(0.05, 0, 0), 'wood', 1.15, 0.9, 0.05, i * 1.05); for (let i = 0; i < 9; i++) put(new THREE.IcosahedronGeometry(0.045, 0), 'stone', 1.15 + Math.cos(i * 0.698) * 0.2, 0.9 + Math.sin(i * 0.698) * 0.2, 0.01, i);
      const crate = (x: number, z: number, s: number) => { const a = rng() * 6; const g = new THREE.BoxGeometry(s * 0.96, s * 0.96, s * 0.96); g.rotateY(a); g.translate(r.x + x, h(r.x + x, r.z + z) + s / 2, r.z + z); crates.push(g); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const e = s * 0.47, t = s * 0.09; put(new THREE.BoxGeometry(t, s, t).translate(u * e, 0, v * e), 'wood', x, z, s / 2, a); put(new THREE.BoxGeometry(s, t, t).translate(0, u * e, v * e), 'wood', x, z, s / 2, a); put(new THREE.BoxGeometry(t, t, s).translate(u * e, v * e, 0), 'wood', x, z, s / 2, a); } this.feet.push({ x: r.x + x, z: r.z + z, y: h(r.x + x, r.z + z), r: a, w: s, d: s, h: s, roof: 0.001, over: 0 }); }; crate(-0.7, 0.5, 0.2); crate(-0.95, 0.62, 0.16); if (!village) {
        for (const [x, z, a] of [[-1.9, -1.2, 0.6], [1.6, -1.7, -0.5]] as const) { const t = new THREE.ConeGeometry(0.72, 0.78, 4, 6); t.rotateY(Math.PI / 4); const p = t.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.5 - p.getY(i) / 0.78; p.setX(i, p.getX(i) * (1 - Math.sin(f * Math.PI) * 0.12)); p.setZ(i, p.getZ(i) * (1 - Math.sin(f * Math.PI) * 0.12)); } t.computeVertexNormals(); put(t, 'cloth', x, z, 0.36, a); this.feet.push({ x: r.x + x, z: r.z + z, y: h(r.x + x, r.z + z), r: a, w: 0.8, d: 0.8, h: 0.6, roof: 0, over: 0 }); }
      } else for (const [x, z, a] of [[-2.6, 1.2, 1.5], [2.7, -1.2, -1.6], [0.4, -2.8, 0.1]] as const) { for (const [px, pz] of [[-0.38, -0.2], [0.38, -0.2], [-0.38, 0.2], [0.38, 0.2]]) put(new THREE.BoxGeometry(0.03, 0.56, 0.03).translate(px, 0, pz), 'wood', x, z, 0.28, a); put(new THREE.BoxGeometry(0.76, 0.03, 0.24).translate(0, 0, 0.12), 'wood', x, z, 0.22, a); const c = new THREE.PlaneGeometry(0.95, 0.72, 8, 4); c.rotateX(-Math.PI / 2); const p = c.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin((p.getX(i) / 0.95 + 0.5) * Math.PI * 4) * 0.012 - p.getZ(i) * 0.25); c.computeVertexNormals(); put(c, 'cloth', x, z, 0.58, a); for (let i = 0; i < 7; i++) put(new THREE.SphereGeometry(0.028 + rng() * 0.02, 8, 6).translate(-0.3 + i * 0.1, 0, 0.12), i % 2 ? 'red' : 'stone', x, z, 0.26, a); this.feet.push({ x: r.x + x, z: r.z + z, y: h(r.x + x, r.z + z), r: a, w: 0.8, d: 0.45, h: 0.56, roof: 0, over: 0 }); }
      if (!village) smokes.push(fire.clone().setY(fire.y + 0.2));
    }
    void house; const cm = new THREE.Mesh(mergeGeometries(crates), surface('dark_wood', 1, { color: 0xa8c0a0 })); cm.castShadow = cm.receiveShadow = true; this.scene.add(cm, assemble(all, this.mats as never));
  }
  private wave = { value: 0 };
  private bridge() {
    const k = kit(), T = this.terrain; for (const p of this.roads.paths) { let i = 0; while (i < p.length) { if (T.height(p[i].x, p[i].y) > 0.18) { i++; continue; } let j = i; while (j < p.length && T.height(p[j].x, p[j].y) <= 0.18) j++; const a = p[Math.max(0, i - 3)], b = p[Math.min(p.length - 1, j + 2)], L = a.distanceTo(b); i = j + 1; if (L < 0.8 || L > 14) continue;
      const br: Bridge = { a, b, ya: T.height(a.x, a.y) + 0.03, yb: T.height(b.x, b.y) + 0.03, w: 0.42 }; this.bridges.push(br); const n = Math.round(L / 0.09), ry = Math.atan2(b.x - a.x, b.y - a.y); for (let q = 0; q <= n; q++) { const t = q / n, y = this.deck(br, t), x = a.x + (b.x - a.x) * t, z = a.y + (b.y - a.y) * t, g = new THREE.BoxGeometry(0.8, 0.025, 0.078); g.rotateY(ry); g.translate(x, y - 0.012, z); k.wood.push(g); if (q % 9 === 0) for (const s of [-1, 1]) { const c = new THREE.CylinderGeometry(0.02, 0.022, 0.34, 6); c.translate(s * 0.38, 0.12, 0); c.rotateY(ry); c.translate(x, y, z); k.red.push(c); if (q % 18 === 0) { const l = new THREE.CylinderGeometry(0.03, 0.035, 1.6, 6); l.translate(s * 0.3, -0.8, 0); l.rotateY(ry); l.translate(x, y, z); k.wood.push(l); } } if (q < n) for (const s of [-1, 1]) { const g2 = new THREE.BoxGeometry(0.025, 0.025, L / n * 1.15); g2.translate(s * 0.38, 0.27, 0); g2.rotateY(ry); g2.translate(x + (b.x - a.x) / n / 2, (y + this.deck(br, (q + 1) / n)) / 2, z + (b.y - a.y) / n / 2); k.red.push(g2); } } } }
    if (this.bridges.length) this.scene.add(assemble(k, this.mats as never));
  }
  private deck(b: Bridge, t: number) { return b.ya + (b.yb - b.ya) * t + Math.sin(t * Math.PI) * Math.min(0.5, b.a.distanceTo(b.b) * 0.07 + 0.1); }
  /** Highest walkable surface at or below a height: ground, water, bridge or roof. */
  support(x: number, z: number, y: number): number {
    let g = Math.max(this.terrain.height(x, z), 0); for (const b of this.bridges) { const dx = b.b.x - b.a.x, dz = b.b.y - b.a.y, L2 = dx * dx + dz * dz, t = ((x - b.a.x) * dx + (z - b.a.y) * dz) / L2; if (t < 0 || t > 1) continue; if (Math.abs((x - b.a.x) * dz - (z - b.a.y) * dx) / Math.sqrt(L2) > b.w) continue; const d = this.deck(b, t); if (d <= y + 0.16 && d > g) g = d; }
    for (const f of this.feet) { if (!f.roof || Math.abs(x - f.x) > 2 || Math.abs(z - f.z) > 2) continue; const [u, v] = local(f, x, z), hw = f.w / 2 + f.over, hd = f.d / 2 + f.over; if (Math.abs(u) > hw || Math.abs(v) > hd) continue; const top = f.y + f.h + f.roof * (1 - Math.pow(Math.max(Math.abs(v) / hd, (Math.abs(u) - f.w / 2 + 0.2) / (f.over + 0.2), 0), 0.78)); if (top <= y + 0.16 && top > g) g = top; }
    return g;
  }
  /** Pushes a circle out of walls and trunks and keeps it in the valley. */
  resolve(p: THREE.Vector3, r: number) {
    for (const f of this.feet) { const dx = p.x - f.x, dz = p.z - f.z; if (dx * dx + dz * dz > 3.2 || p.y > f.y + f.h - 0.08) continue; const [u, v] = local(f, p.x, p.z), hw = f.w / 2 + r, hd = f.d / 2 + r; if (Math.abs(u) >= hw || Math.abs(v) >= hd) continue; const pu = hw - Math.abs(u), pv = hd - Math.abs(v), nu = pu < pv ? Math.sign(u || 1) * hw : u, nv = pu < pv ? v : Math.sign(v || 1) * hd, c = Math.cos(f.r), s = Math.sin(f.r); p.x = f.x + nu * c + nv * s; p.z = f.z - nu * s + nv * c; }
    const cx = Math.floor(p.x), cz = Math.floor(p.z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.trees.get(cx + i + ':' + (cz + j)) ?? []) { const dx = p.x - t[0], dz = p.z - t[1], d = Math.hypot(dx, dz), m = t[2] + r; if (d < m && d > 1e-4 && p.y < this.terrain.height(t[0], t[1]) + 1.6) { p.x = t[0] + dx / d * m; p.z = t[1] + dz / d * m; } }
    p.x = THREE.MathUtils.clamp(p.x, -HALF_W - 1, HALF_W + 1); p.z = THREE.MathUtils.clamp(p.z, -HALF_H - 1, HALF_H + 1);
  }
  /** Trunks within a radius, for leaping between and kicking off. */
  treesNear(x: number, z: number, r: number) { const out: [number, number, number][] = [], c = Math.ceil(r), i0 = Math.floor(x), j0 = Math.floor(z); for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) for (const t of this.trees.get(i0 + i + ':' + (j0 + j)) ?? []) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < r * r) out.push(t); return out; }
  floor(x: number, z: number) { return this.support(x, z, Math.max(this.terrain.height(x, z), 0)); }
  blocked(x: number, y: number, z: number) { return y < this.terrain.height(x, z) + 0.05 || y < 0.04 || this.inside(x, y, z); }
  inside(x: number, y: number, z: number) { for (const f of this.feet) { if (Math.abs(x - f.x) > 2 || Math.abs(z - f.z) > 2) continue; const [u, v] = local(f, x, z); if (y < f.y + f.h && Math.abs(u) < f.w / 2 + 0.05 && Math.abs(v) < f.d / 2 + 0.05) return true; if (f.roof && y > f.y + f.h - 0.1 && Math.abs(u) < f.w / 2 + f.over && Math.abs(v) < f.d / 2 + f.over && y < f.y + f.h + f.roof * (1 - Math.pow(Math.abs(v) / (f.d / 2 + f.over), 0.78)) + 0.05) return true; } return false; }
  flags(owner: (id: number) => Faction) { for (const p of this.posts) p.flag.map = crest(owner(p.id)); }
  private lodAt = 0;
  /** Plants get simpler with distance: leaf by leaf, then coarse, then a picture, then nothing. */
private detail(time: number, eye: THREE.Vector3) { if (time < this.lodAt && this.lodEye.distanceToSquared(eye) < 9) return; this.lodAt = time + 0.25; this.lodEye.copy(eye); sortGroves(this.leaves.groves, eye, this.rich); }
  private lodEye = new THREE.Vector3(1e6, 0, 0);
  /** How far fine detail reaches: 1 is full. */
  rich = 1;
  update(dt: number, time: number, eye: THREE.Vector3, foot: THREE.Vector3) {
    this.detail(time, eye);
    wind.value = time; this.wave.value = time; this.weather(dt, time, eye); this.terrain.uniforms.uTime.value = time; this.smoke.update(dt); this.flock.update(time); this.grass.u.uEye.value.copy(foot); this.grass.u.uFoot.value.copy(foot);
    const a = (this.clock - 6) / 12 * Math.PI, el = Math.sin(a), day = THREE.MathUtils.smoothstep(el, -0.12, 0.28), dusk = Math.exp(-Math.pow((el - 0.08) / 0.2, 2)), S = (this.sky.material as THREE.ShaderMaterial).uniforms, dir = new THREE.Vector3(-Math.cos(a), el * 0.92, 0.5).normalize(); this.night = 1 - day;
    const hor = new THREE.Color(0.04, 0.062, 0.105).lerp(new THREE.Color(0.5, 0.6, 0.69), day).lerp(new THREE.Color(0.78, 0.46, 0.28), dusk * 0.55 * Math.max(day, 0.25)); S.uSun.value.copy(dir); S.uDay.value = day; S.uDusk.value = dusk; S.uTime.value = time; S.uRain.value = this.rain; hor.lerp(new THREE.Color(0.3, 0.33, 0.36).multiplyScalar(0.2 + day * 0.8), this.rain * 0.8); S.uHor.value.copy(hor); (this.scene.fog as THREE.Fog).color.copy(hor); this.sky.position.copy(eye);
    const moon = el < -0.02, L = moon ? new THREE.Vector3(-dir.x, Math.abs(dir.y) + 0.35, -dir.z).normalize() : dir.clone().setY(Math.max(dir.y, 0.09)).normalize(); this.sun.color.set(moon ? 0x8fb0e8 : 0xfff0dc).lerp(new THREE.Color(0xff8a42), moon ? 0 : dusk * 0.75); this.sun.intensity = moon ? 1.9 * THREE.MathUtils.smoothstep(-el, 0.02, 0.2) : 4.6 * THREE.MathUtils.smoothstep(el, -0.02, 0.22); this.sun.intensity *= 1 - this.rain * (moon ? 0.45 : 0.86); this.scene.environmentIntensity = 0.95 + this.night * 0.9; this.hemi.intensity = 0.1 + day * 0.18 + this.night * 0.42; this.smoke.lum = 0.16 + day * 0.84;
    const fog = this.scene.fog as THREE.Fog; fog.near = 26 - this.rain * 16; fog.far = 165 - this.rain * 85; const W = this.water.u; W.uSun.value.copy(L); W.uSunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity); W.uAmb.value.copy(hor).multiplyScalar(0.9).addScalar(0.01); W.uFogR.value.set(fog.near, fog.far); W.uRain.value = this.rain; this.terrain.uniforms.uSunK.value = Math.min(1, this.sun.intensity / 3); this.sunDir.copy(L); this.dusk = dusk; this.mistC.copy(hor);
    const tx = 34 / 3072 * 4, cx = Math.round(foot.x / tx) * tx, cz = Math.round(foot.z / tx) * tx; this.sun.target.position.set(cx, foot.y, cz); this.sun.position.copy(this.sun.target.position).addScaledVector(L, 60);
    const near = [...this.fires.map(p => ({ p, f: 1 })), ...(this.night > 0.3 ? this.lamps.map(p => ({ p, f: 0 })) : [])].map(q => ({ ...q, d: q.p.distanceToSquared(foot) })).sort((p, q) => p.d - q.d); this.lights.forEach((l, i) => { const q = near[i]; l.position.copy(q.p).y += q.f ? 0.22 : 0; l.intensity = q.d > 220 ? 0 : (q.f ? 0.8 + this.night * 1.1 : 0.9 * this.night) * (0.85 + Math.sin(time * 11 + i * 3) * 0.08 + Math.sin(time * 23 + i) * 0.07); }); if (this.night > 0.35 && near[2].d > 6) { const l = this.lights[2]; l.color.set(0x9db8ee); l.position.set(foot.x + (eye.x - foot.x) * 0.7, foot.y + 0.95, foot.z + (eye.z - foot.z) * 0.7); l.intensity = 0.55 * this.night; } else this.lights[2].color.set(0xff9a45); this.mats.paper.emissiveIntensity = 0.3 + this.night * 1.6;
    this.ember += dt; if (this.ember > 0.09) { this.ember = 0; for (const q of near.filter(q => q.f).slice(0, 2)) if (q.d < 300) this.onFire(q.p); }
  }
  sunDir = new THREE.Vector3(0, 1, 0); dusk = 0; mistC = new THREE.Color(); private wetness = 0;
  /** Weather drifts by itself unless the story holds it. Ground dries slowly after rain. */
  private weather(dt: number, time: number, eye: THREE.Vector3) {
    const s = this.sky2; s.hold -= dt; if (s.hold < 0) { s.want = Math.random() < 0.26 ? 0.45 + Math.random() * 0.55 : 0; s.hold = s.want ? 70 + Math.random() * 70 : 170 + Math.random() * 200; } const want = s.forced >= 0 ? s.forced : s.want; this.rain += (want - this.rain) * Math.min(1, dt * 0.16); if (this.rain < 0.004) this.rain = 0;
    this.wetness += ((this.rain > 0.12 ? 1 : 0) - this.wetness) * Math.min(1, dt * (this.rain > 0.12 ? 0.12 : 0.022)); this.terrain.uniforms.uWet.value = this.wetness; const d = this.drops.u; d.uEye.value.copy(eye); d.uTime.value = time; d.uAmt.value = Math.max(0, this.rain - 0.15) / 0.85; d.uCol.value.copy(this.mistC).multiplyScalar(1.5).addScalar(0.05); this.drops.mesh.visible = this.rain > 0.16; this.water.u.uTime.value = time;
  }
  /** Sets the sky at once, for story scenes and the title. A negative value lets the weather run free. */
  setRain(k: number, now = false) { this.sky2.forced = k; if (now) { this.rain = Math.max(0, k); this.wetness = k > 0.12 ? 1 : 0; } }
  /** Work done just before the picture is drawn: reflections, and light gathered from the sky as it is now. */
  prepare(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    if (!this.probe) { const s = new THREE.Scene(), m = (this.sky.material as THREE.ShaderMaterial).clone(); m.uniforms.uProbe.value = 1; s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), m)); this.probe = { g: new THREE.PMREMGenerator(r), s, rt: null, clock: -9, rain: 0 }; }
    const p = this.probe; if (Math.abs(p.clock - this.clock) > 0.3 || Math.abs(p.rain - this.rain) > 0.14) { p.clock = this.clock; p.rain = this.rain; const a = (this.sky.material as THREE.ShaderMaterial).uniforms, b = ((p.s.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; for (const k of ['uSun', 'uHor']) b[k].value.copy(a[k].value); for (const k of ['uDay', 'uDusk', 'uTime', 'uRain']) b[k].value = a[k].value; const old = p.rt; p.rt = p.g.fromScene(p.s, 0, 0.1, 100); this.scene.environment = p.rt.texture; old?.dispose(); }
    this.water.reflect(r, this.scene, cam, this.hidden);
  }
  onFire: (p: THREE.Vector3) => void = () => {};
  /** Flattens grass where a jutsu has changed the ground. */
  scar(i: number, x: number, z: number, r: number, k: number) { this.grass.u.uScar.value[i].set(x, z, r, k); }
  region(x: number, z: number) { return sample(x, z).id; }
  wet(x: number, z: number) { return this.terrain.height(x, z) < -0.02 && riverDistance(x, z) < 99; }
}
const local = (f: Footprint, x: number, z: number) => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.r), s = Math.sin(f.r); return [dx * c - dz * s, dx * s + dz * c] as const; };
void surface;
