import * as THREE from 'three';
import { HALF_H, HALF_W, LAKE, LAKE_SITE, OUTSIDE, REGIONS, sample } from '../core/map.ts';
import { fbm, noise } from '../core/rng.ts';
import { layers } from './assets.ts';

export const SPAN_X = 250, SPAN_Z = 210, WATER_Y = 0;
const NX = 500, NZ = 420, MX = 960, MZ = 720, MASK_W = 150, MASK_H = 112;
const RIVERS: [number, number][][] = [[[4, 14], [9, 24], [6, 34], [10, 44], [4, 58], [14, 78], [8, 110]], [[3, 0], [7, -10], [5, -19], [9, -28]]];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ridge = (x0: number, z0: number, o = 6) => { const x = x0 + (fbm(x0 * 2.2 + 4, z0 * 2.2, 3) - 0.5) * 0.7, z = z0 + (fbm(x0 * 2.2, z0 * 2.2 + 8, 3) - 0.5) * 0.7; let s = 0, a = 0.5, f = 1, n = 0, prev = 1; for (let i = 0; i < o; i++) { const r = 1 - Math.abs(noise(x * f + i * 11, z * f + i * 7) * 2 - 1); const v = r * r * prev; s += v * a; n += a; prev = r; a *= 0.5; f *= 2.05; } return s / n; };

export function riverDistance(x: number, z: number): number {
  const wx = x + (fbm(x * 0.09, z * 0.09 + 5, 2) - 0.5) * 7;
  let best = 1e9;
  RIVERS.forEach((pts, k) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
      const t = Math.min(1, Math.max(0, ((wx - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(wx - ax - dx * t, z - az - dz * t) + (k ? 0.8 : 0));
    }
  });
  return best;
}
export const STEP = 0.5;
function heightRaw(x: number, z: number) {
  const s = sample(x, z), wx = x + (fbm(x * 0.05, z * 0.05 + 9, 2) - 0.5) * 6, wz = z + (fbm(x * 0.05 + 50, z * 0.05, 2) - 0.5) * 6;
  let sum = 0, h = 0, field = 0, terrace = 0;
  const near = REGIONS.map(r => Math.hypot(wx - r.x, wz - r.z)), dl = Math.hypot((wx - LAKE_SITE.x) * 0.92, wz - LAKE_SITE.z) + 0.5, lo = Math.min(dl, ...near);
  const roll = fbm(x * 0.09, z * 0.09, 4);
  const wet = smooth(6.5, 3, dl - lo);
  REGIONS.forEach((r, i) => {
    const d = near[i]; if (d - lo > 14) return;
    const w = Math.exp(-(d - lo) / 2.4); sum += w;
    let v = 1.6 + roll * 2.4;
    if (r.terrain === 'mountain') { const f = Math.max(0, 1 - d / 17), ring = smooth(2.4, 6.5, Math.hypot(x - r.x, z - r.z)); v = 2 + f * f * 3 + ridge(x * 0.095, z * 0.095) * 15 * smooth(0, 0.5, f) * mix(0.32, 1, ring) + (fbm(x * 0.55, z * 0.55, 3) - 0.5) * 1.5 * ring; }
    if (r.terrain === 'field') { const b = 1.1 + (fbm(x * 0.05 + 7, z * 0.05 + 3, 2) - 0.25) * 5; terrace = Math.max(terrace, 0); const q = b / STEP, fl = Math.floor(q); v = mix((fl + smooth(0.78, 1, q - fl)) * STEP, b * 0.8, Math.max(wet, smooth(0.8, 3, d - lo))); field += w * (1 - wet); terrace = q; }
    if (r.terrain === 'village') v = 1.5 + roll * 0.7;
    h += w * v;
  });
  const wl = Math.exp(-(dl - lo) / 3.1); sum += wl; h += wl * (-3.6 - roll);
  h /= sum; field /= sum;
  const out = s.id === OUTSIDE ? s.edge : 0;
  if (out > 0) { const k = smooth(0, 34, out); h = mix(h, 3 + Math.pow(fbm(x * 0.021 + 7, z * 0.021 + 2, 4), 1.7) * 62 * smooth(4, 40, out) + ridge(x * 0.024 + 3, z * 0.024, 4) * 17 + (fbm(x * 0.16, z * 0.16, 4) - 0.5) * 5 + out * 0.08, k) + smooth(0, 10, out) * roll * 2; field *= 1 - smooth(0, 4, out); }
  const rd = riverDistance(x, z), valley = smooth(16, 2, rd) * smooth(30, 48, z);
  h = mix(h, Math.min(h, 1.2 + roll), valley);
  const bed = smooth(3.3, 1.1, rd); h = mix(h, Math.min(h, -1.1), bed); field *= 1 - smooth(4, 2.5, rd);
  return { h, s, field, terrace, rd };
}

export interface Terrain { mesh: THREE.Object3D; height: (x: number, z: number) => number; uniforms: TerrainUniforms; heightTex: THREE.DataTexture; field: (x: number, z: number) => number }
export interface TerrainUniforms { uOwner: { value: THREE.Vector4[] }; uHover: { value: number }; uTime: { value: number }; uReach: { value: number[] }; uWet: { value: number }; uSunK: { value: number }; uNear: { value: number } }

export async function buildTerrain(progress: (t: number) => Promise<void>, road?: (x: number, z: number) => number): Promise<Terrain> {
  const H = new Float32Array((NX + 1) * (NZ + 1)), F = new Float32Array(H.length), T = new Float32Array(H.length);
  for (let j = 0; j <= NZ; j++) {
    for (let i = 0; i <= NX; i++) { const r = heightRaw((i / NX - 0.5) * SPAN_X, (j / NZ - 0.5) * SPAN_Z), k = j * (NX + 1) + i; H[k] = r.h; F[k] = r.field; T[k] = r.terrace; }
    if (j % 40 === 0) await progress(j / NZ * 0.5);
  }
  const bil = (A: Float32Array) => (x: number, z: number) => {
    const u = Math.min(NX - 1e-3, Math.max(0, (x / SPAN_X + 0.5) * NX)), v = Math.min(NZ - 1e-3, Math.max(0, (z / SPAN_Z + 0.5) * NZ)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (NX + 1) + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + NX + 1] * (1 - a) + A[k + NX + 2] * a) * b;
  };
  const height = bil(H), field = bil(F);
  const geo = new THREE.PlaneGeometry(SPAN_X, SPAN_Z, NX, NZ); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position; for (let k = 0; k < pos.count; k++) pos.setY(k, H[k]);
  geo.setAttribute('aField', new THREE.BufferAttribute(F, 1)); geo.setAttribute('aTerrace', new THREE.BufferAttribute(T, 1));
  geo.computeVertexNormals();

  const idData = new Uint8Array(MX * MZ), edgeData = new Uint8Array(MX * MZ * 4);
  for (let j = 0; j < MZ; j++) {
    for (let i = 0; i < MX; i++) {
      const x = ((i + 0.5) / MX - 0.5) * MASK_W, z = ((j + 0.5) / MZ - 0.5) * MASK_H, s = sample(x, z), k = j * MX + i, t = s.id >= 0 ? REGIONS[s.id].terrain : '';
      idData[k] = s.id === LAKE ? 254 : s.id === OUTSIDE ? 255 : s.id;
      const e = smooth(0, 2.5, s.edge) * 255;
      edgeData[k * 4] = Math.min(255, s.edge * 32);
      edgeData[k * 4 + 1] = t === 'village' ? e : 0; edgeData[k * 4 + 2] = t === 'forest' ? e : 0; edgeData[k * 4 + 3] = road ? smooth(0.62, 0.2, road(x, z)) * 255 : 0;
    }
    if (j % 60 === 0) await progress(0.5 + j / MZ * 0.5);
  }
  const idTex = new THREE.DataTexture(idData, MX, MZ, THREE.RedFormat); idTex.needsUpdate = true;
  const edgeTex = new THREE.DataTexture(edgeData, MX, MZ, THREE.RGBAFormat); edgeTex.magFilter = edgeTex.minFilter = THREE.LinearFilter; edgeTex.needsUpdate = true;
  const heightTex = new THREE.DataTexture(H, NX + 1, NZ + 1, THREE.RedFormat, THREE.HalfFloatType);
  const half = new Uint16Array(H.length); for (let i = 0; i < H.length; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
  heightTex.image.data = half as never; heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.needsUpdate = true;

  const L = await layers(['leafy_grass', 'forest_ground_04', 'aerial_rocks_02', 'brown_mud_03', 'gravel_ground_01']);
  const uniforms: TerrainUniforms = { uOwner: { value: REGIONS.map(() => new THREE.Vector4()) }, uHover: { value: -1 }, uTime: { value: 0 }, uReach: { value: REGIONS.map(() => 0) }, uNear: { value: road ? 1 : 0 }, uWet: { value: 0 }, uSunK: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms, { tAlb: { value: L.albedo }, tNor: { value: L.normal }, tId: { value: idTex }, tEdge: { value: edgeTex } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aField; attribute float aTerrace; varying vec3 vW; varying vec3 vWN; varying float vField; varying float vTerrace;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vW = position; vWN = normal; vField = aField; vTerrace = aTerrace;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray tAlb, tNor; uniform sampler2D tId, tEdge; uniform vec4 uOwner[${REGIONS.length}]; uniform float uReach[${REGIONS.length}]; uniform float uHover, uTime, uNear, uWet, uSunK; float gNear, gNear2;
      varying vec3 vW; varying vec3 vWN; varying float vField; varying float vTerrace;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x), f.y); }
      vec4 gRough; vec3 gN; float gOwn;
      void lay(float l, vec2 uv, float w, inout vec4 a, inout vec3 n){ if (w < .02) return;
        vec4 c = mix(texture(tAlb, vec3(uv, l)), texture(tAlb, vec3(uv.yx * .37 + .31, l)), .45); vec3 m = texture(tNor, vec3(uv, l)).xyz; if (gNear > 0.) { vec4 q = texture(tAlb, vec3(uv * 4.3, l)); float lum = dot(c.rgb, vec3(.33)), ql = dot(q.rgb, vec3(.33)); c = mix(c, vec4(mix(q.rgb, q.rgb * lum / max(ql, .02), .35), q.a), gNear * .85); m = mix(m, texture(tNor, vec3(uv * 4.3, l)).xyz, gNear); } a += c * w; n += vec3(m.xy * 2. - 1., m.z) * w; }`)
      .replace('#include <map_fragment>', `
      vec3 wn = normalize(vWN); vec2 p = vW.xz; float sub = uNear * smoothstep(.0, -.12, vW.y); p += sub * .035 * vec2(sin(p.y * 7. + uTime * 1.7), cos(p.x * 6. + uTime * 1.4)); gNear = uNear * smoothstep(15., 3., distance(vW, cameraPosition)); float big = ns(p * .11) * .6 + ns(p * .43) * .4, fine = ns(p * 1.7);
      vec2 mu = p / vec2(${MASK_W}., ${MASK_H}.) + .5; bool inside = all(greaterThan(mu, vec2(0.))) && all(lessThan(mu, vec2(1.)));
      vec4 em = inside ? texture2D(tEdge, mu) : vec4(0.);
      float slope = 1. - wn.y;
      float rock = smoothstep(.2, .36, slope + (big - .5) * .14 + smoothstep(7., 15., vW.y) * .13) * (1. - vField);
      float shore = smoothstep(.75, .1, vW.y + (fine - .5) * .4);
      float dirt = clamp(em.g * smoothstep(.35, .75, big * .7 + fine * .4) + smoothstep(.62, .8, big) * .35, 0., 1.); float trail = em.a * smoothstep(.25, .55, em.a * .8 + fine * .35); dirt = max(dirt, trail);
      float wood = clamp(em.b * .95 + smoothstep(5., 9., vW.y) * .5, 0., 1.);
      vec4 w1 = vec4(0.); vec3 w2 = vec3(0.);
      float g = (1. - rock) * (1. - shore), gr = g * (1. - dirt);
      lay(0., p * .19, gr * (1. - wood), w1, w2); lay(1., p * .21, gr * wood, w1, w2); lay(4., p * .27, g * dirt, w1, w2);
      vec3 bw = pow(abs(wn), vec3(5.)); bw /= bw.x + bw.y + bw.z; float rk = rock * (1. - shore);
      lay(2., vW.zy * .11, rk * bw.x, w1, w2); lay(2., vW.xy * .11, rk * bw.z, w1, w2); lay(2., p * .11, rk * bw.y, w1, w2);
      lay(3., p * .23, shore, w1, w2);
      vec3 col = w1.rgb; float ro = w1.a;
      col = mix(col, mix(vec3(dot(col, vec3(.33))), col, .8) * vec3(.62, .82, .50), gr * (1. - wood)); col = mix(col, mix(vec3(dot(col, vec3(.33))), col, .6) * 1.15, rk); col *= mix(.78, 1.16, big);
      float sn = smoothstep(13., 19., vW.y + big * 5. + fine * 2.) * smoothstep(.42, .2, slope + (fine - .5) * .22); col = mix(col, vec3(.66, .69, .74), sn * .9); ro = mix(ro, .75, sn);
      float fr = fract(vTerrace), lev = floor(vTerrace), bund = max(smoothstep(.72, .8, fr), smoothstep(.09, .03, fr));
      vec2 cell = p * mat2(.86, .5, -.5, .86) / vec2(5.2, 7.4) + lev * .37 + vec2(ns(p*.2), ns(p*.2+7.)) * .5; vec2 cf = abs(fract(cell) - .5);
      bund = max(bund, smoothstep(.455, .475, max(cf.x, cf.y))); float kind = hs(floor(cell) + lev * 3.1), fld = smoothstep(.45, .7, vField) * (1. - trail);
      float rq = dot(p, vec2(.86, .5)) * 5.2 + fine * .25, aa = fwidth(rq); float rows = mix(smoothstep(.2, .7, sin(rq * 6.283) * .5 + .5), .55, smoothstep(.25, .7, aa)) * (.55 + .6 * ns(p * 6.));
      vec3 young = mix(vec3(.045, .055, .035), vec3(.10, .17, .035), rows), ripe = mix(vec3(.13, .11, .045), vec3(.33, .25, .085), rows), wet = vec3(.05, .055, .05);
      vec3 crop = kind < .38 ? young : kind < .74 ? ripe : wet; float cro = kind < .38 ? mix(.12, .8, rows) : kind < .74 ? .85 : .07;
      col = mix(col, mix(crop, col * .8, bund), fld); ro = mix(ro, mix(cro, .95, bund), fld); w2 = mix(w2, w2 * bund, fld * step(.74, kind));
      col = mix(col, col * vec3(.55, .5, .46), smoothstep(.5, .05, vW.y)); ro = mix(ro, .32, smoothstep(.35, .05, vW.y));
      if (sub > 0.) { vec2 q = p * 2.6; float ca = 0.; for (int i = 0; i < 3; i++) { float t = uTime * .55 + float(i) * 1.7; q += vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x)) * .55; ca += 1. / (.35 + 6. * abs(sin(q.x + t) * cos(q.y - t) + .12)); } col *= 1. + sub * uSunK * (ca * .55 - .7) * smoothstep(-2.4, -.15, vW.y) * smoothstep(24., 4., distance(vW, cameraPosition)); }
      if (uWet > .01) { float flat1 = smoothstep(.16, .03, slope) * (1. - fld), pud = smoothstep(.56, .66, ns(p * .75) * .65 + ns(p * 2.3) * .35 + dirt * .06) * flat1 * smoothstep(.25, .8, uWet) * step(.0, vW.y); col *= mix(1., mix(.62, .34, pud), uWet); ro = mix(ro, mix(clamp(ro * .55, .28, .6), .03, pud), uWet); w2 *= 1. - pud * .97 * uWet; }
      gOwn = 0.; vec3 ownCol = vec3(0.);
      if (inside) { float idv = floor(texture2D(tId, mu).r * 255. + .5); float e = em.r * 7.97;
        if (idv < ${REGIONS.length}.) { int ii = int(idv); vec4 o = uOwner[ii]; float line = smoothstep(.13, .05, abs(e - .16)), glow = exp(-e * 1.15);
          col = mix(col, vec3(.86, .82, .7), line * .28 * (1. - o.a) * (1. - uNear));
          if (o.a > 0.) { col = mix(col, o.rgb * (.35 + .65 * dot(col, vec3(1.6))), clamp(glow * .75 + .1, 0., .8) * o.a); gOwn = line * o.a; ownCol = o.rgb; }
          float rc = uReach[ii]; if (rc > 0.) { ownCol += vec3(1., .78, .4) * rc * exp(-e * 1.5) * (.22 + .1 * sin(uTime * 3.)); gOwn = max(gOwn, .6); }
          if (abs(uHover - idv) < .5) { col *= 1.22; ownCol += vec3(1., .88, .66) * (smoothstep(.4, .1, e) * .8 + .025); gOwn = max(gOwn, .75); } } }
      diffuseColor.rgb = col; gRough = vec4(clamp(ro, .04, 1.)); gN = w2; vec3 gEm = ownCol * gOwn * .55;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough.x;')
      .replace('#include <normal_fragment_maps>', `
      { vec3 up = normalize((viewMatrix * vec4(1.,0.,0.,0.)).xyz), vp = normalize((viewMatrix * vec4(0.,0.,-1.,0.)).xyz); normal = normalize(normal + (up * gN.x + vp * gN.y) * .75); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.62, 1., clamp(gN.z, 0., 1.));');
  };
  // Tiles share one set of vertices, so whatever is out of view costs nothing.
  const mesh = new THREE.Group(), TX = 8, TZ = 6; for (let b = 0; b < TZ; b++) for (let a = 0; a < TX; a++) {
    const i0 = Math.floor(a * NX / TX), i1 = Math.floor((a + 1) * NX / TX), j0 = Math.floor(b * NZ / TZ), j1 = Math.floor((b + 1) * NZ / TZ), ix = new Uint32Array((i1 - i0) * (j1 - j0) * 6), box = new THREE.Box3(), v = new THREE.Vector3(); let n = 0;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * (NX + 1) + i, d = k + NX + 1; ix.set([k, d, k + 1, d, d + 1, k + 1], n); n += 6; }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) box.expandByPoint(v.fromBufferAttribute(pos, j * (NX + 1) + i));
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; m.renderOrder = 1; mesh.add(m);
  }
  return { mesh, height, uniforms, heightTex, field };
}

export function buildWater(t: Terrain, normals: THREE.Texture) {
  const uniforms = { uTime: { value: 0 }, tHeight: { value: t.heightTex }, tWave: { value: normals } };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x0a1f22, roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.1 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uTime; uniform sampler2D tHeight, tWave; float dep; vec2 wv;`)
      .replace('#include <map_fragment>', `
      dep = -texture2D(tHeight, vW.xz / vec2(${SPAN_X}., ${SPAN_Z}.) + .5).r;
      vec2 a = texture2D(tWave, vW.xz * .16 + vec2(uTime * .012, uTime * .018)).xy + texture2D(tWave, vW.zx * .071 - vec2(uTime * .014, uTime * .006)).xy; wv = (a - 1.) * .38;
      float foam = smoothstep(.1, .01, dep + wv.x * .35) * .22;
      diffuseColor.rgb = mix(mix(vec3(.07, .10, .07), vec3(.008, .025, .028), smoothstep(.1, 1.8, dep)), vec3(.75, .8, .78), foam);
      diffuseColor.a = mix(smoothstep(-.02, .35, dep) * .55 + smoothstep(.2, 2., dep) * .42, .8, foam) * smoothstep(-.04, .03, dep);`)
      .replace('#include <normal_fragment_maps>', `{ vec3 vx = (viewMatrix * vec4(1.,0.,0.,0.)).xyz, vz = (viewMatrix * vec4(0.,0.,1.,0.)).xyz; normal = normalize(normal + vx * wv.x * .5 + vz * wv.y * .5); }`);
  };
  const geo = new THREE.PlaneGeometry(SPAN_X, SPAN_Z); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.y = WATER_Y; m.receiveShadow = true; m.renderOrder = 1;
  return { mesh: m, uniforms };
}
export const inBounds = (x: number, z: number) => Math.abs(x) < HALF_W && Math.abs(z) < HALF_H;
