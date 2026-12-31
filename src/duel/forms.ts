import * as THREE from 'three';
/** Solid bodies for the larger jutsu: a ball of fire, a spinning sphere, a dragon of water, and changed ground. */
const NOISE = `float h3(vec3 p){ return fract(sin(dot(p, vec3(17.1, 113.5, 71.7))) * 43758.5); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb3(vec3 p){ return n3(p) * .52 + n3(p * 2.07 + 4.) * .28 + n3(p * 4.2 + 9.) * .14 + n3(p * 8.6) * .06; }`;
const ball = new THREE.SphereGeometry(1, 40, 28), smooth = new THREE.SphereGeometry(1, 32, 20);
export class Fireball {
  mesh: THREE.Mesh; private u = { uT: { value: Math.random() * 40 }, uA: { value: 0 } };
  constructor() {
    this.mesh = new THREE.Mesh(ball, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `${NOISE} uniform float uT; varying vec3 vP, vN, vV; void main(){ vP = position; vec3 q = position * 1.6 + vec3(0., 0., uT * 1.6); float d = fb3(q) - .45; vec3 p = position * (1. + d * .55); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(p, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${NOISE} uniform float uT, uA; varying vec3 vP, vN, vV; void main(){ float f = fb3(vP * 2.3 + vec3(uT * .5, -uT * .9, uT * 2.)), g = fb3(vP * 5.2 + vec3(0., uT * 1.4, uT * 3.)), face = max(0., dot(vN, vV)), heat = clamp(f * .85 + g * .5 + face * .5 - .52, 0., 1.); vec3 c = mix(vec3(.16, .02, .004), vec3(.95, .2, .02), smoothstep(.05, .38, heat)); c = mix(c, vec3(1.9, .85, .2), smoothstep(.34, .68, heat)); c = mix(c, vec3(2.7, 2.2, 1.35), smoothstep(.66, .98, heat)); float a = smoothstep(.02, .5, face + (g - .5) * .55); gl_FragColor = vec4(c, a * uA); }` })); this.mesh.renderOrder = 5;
  }
  set(at: THREE.Vector3, r: number, dt: number, a = 1) { this.u.uT.value += dt * 1.7; this.u.uA.value = a; this.mesh.position.copy(at); this.mesh.scale.setScalar(r); this.mesh.rotation.x += dt * 2; }
  dispose() { this.mesh.removeFromParent(); (this.mesh.material as THREE.Material).dispose(); }
}
export class Orb {
  group = new THREE.Group(); private u = { uT: { value: 0 } }; private core: THREE.Mesh; private shell: THREE.Mesh;
  constructor() {
    this.shell = new THREE.Mesh(smooth, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `varying vec3 vP, vN, vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${NOISE} uniform float uT; varying vec3 vP, vN, vV; float band(vec3 p, float s){ float a = atan(p.z, p.x) + uT * s + p.y * 3.4, w = n3(vec3(cos(a) * 2.2, p.y * 4., sin(a) * 2.2)); return pow(1. - abs(w * 2. - 1.), 7.); } void main(){ float face = max(0., dot(vN, vV)), rim = pow(1. - face, 2.2), s = band(vP, 14.) + band(vP.yzx, -17.) * .8 + band(vP.zxy, 20.) * .7; vec3 c = vec3(.16, .42, .95) * (.35 + rim * 1.5) + vec3(.75, .95, 1.35) * s * .85; gl_FragColor = vec4(c, clamp(.3 + rim * .6 + s * .5, 0., .96)); }` })); this.shell.renderOrder = 6;
    this.core = new THREE.Mesh(smooth, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 2.1, 2.7), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); this.core.scale.setScalar(0.42); this.core.renderOrder = 7; this.group.add(this.shell, this.core);
  }
  set(at: THREE.Vector3, r: number, dt: number) { this.u.uT.value += dt; this.group.position.copy(at); this.group.scale.setScalar(r * (1 + Math.sin(this.u.uT.value * 40) * 0.02)); this.shell.rotation.y += dt * 9; }
  dispose() { this.group.removeFromParent(); (this.shell.material as THREE.Material).dispose(); (this.core.material as THREE.Material).dispose(); }
}
const N = 72, M = 14;
let water: THREE.MeshStandardMaterial | null = null, eye: THREE.Material, parts: { skull: THREE.BufferGeometry; jaw: THREE.BufferGeometry; horn: THREE.BufferGeometry; whisker: THREE.BufferGeometry; brow: THREE.BufferGeometry; tooth: THREE.BufferGeometry; bead: THREE.BufferGeometry };
function carve() {
  water = new THREE.MeshStandardMaterial({ color: 0x3d7f96, roughness: 0.07, metalness: 0.12, transparent: true, opacity: 0.86, envMapIntensity: 1.7, emissive: 0x0b2f3f, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  // Broken water: the surface glints and foams instead of looking like glass.
  water.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${NOISE}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 q = vWp * 16.; float e = .5, f = fb3(q); normal = normalize(normal + 1.5 * vec3(fb3(q + vec3(e,0.,0.)) - f, fb3(q + vec3(0.,e,0.)) - f, 0.)); }`).replace('#include <color_fragment>', `#include <color_fragment>\n{ float f = fb3(vWp * 11.); diffuseColor.rgb = mix(diffuseColor.rgb * (.7 + f * .6), vec3(.86, .94, .96), smoothstep(.62, .78, f)); }`); };
  eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 0.9) });
  const shape = (g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  const skull = shape(new THREE.SphereGeometry(1, 28, 20), v => { const k = (v.z + 1) / 2; v.x *= 1.05 - k * 0.5 + Math.exp(-Math.pow((v.z - 0.85) / 0.16, 2)) * 0.18; v.y *= v.y > 0 ? 0.85 - k * 0.42 + Math.exp(-Math.pow((v.z - 0.1) / 0.25, 2)) * 0.25 : 0.34; v.z = v.z * 1.55 + 0.5; });
  const jaw = shape(new THREE.SphereGeometry(1, 24, 14), v => { const k = (v.z + 1) / 2; v.x *= 0.85 - k * 0.4; v.y *= 0.22; v.z = v.z * 1.2 + 0.75; });
  const curve = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p as [number, number, number]))), taper = (c: THREE.CatmullRomCurve3, r: number) => { const g = new THREE.TubeGeometry(c, 22, r, 7), p = g.attributes.position, o = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i <= 22; i++) { c.getPointAt(i / 22, o); for (let j = 0; j <= 7; j++) { const q = i * 8 + j; v.fromBufferAttribute(p, q).sub(o).multiplyScalar(1 - i / 22 * 0.94).add(o); p.setXYZ(q, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; };
  parts = { skull, jaw, horn: taper(curve([[0.38, 0.62, 0], [0.55, 1.1, -0.6], [0.7, 1.35, -1.5], [0.62, 1.75, -2.4]]), 0.19), whisker: taper(curve([[0.35, 0, 1.75], [1.1, 0.15, 1.6], [1.6, -0.15, 0.4], [1.9, 0.25, -1.2], [1.7, 0, -2.6]]), 0.075), brow: taper(curve([[0.28, 0.42, 1.0], [0.62, 0.78, 0.55], [1.05, 0.95, -0.35]]), 0.16), tooth: new THREE.ConeGeometry(0.07, 0.34, 6), bead: new THREE.SphereGeometry(0.11, 10, 8) };
}
export class Dragon {
  group = new THREE.Group(); private body: THREE.Mesh; private head = new THREE.Group(); private jaw: THREE.Mesh; private way: THREE.Vector3[] = []; private t = Math.random() * 9;
  constructor() {
    if (!water) carve(); const g = new THREE.BufferGeometry(), ix: number[] = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3)); for (let i = 1; i < N; i++) for (let j = 0; j < M; j++) { const a = (i - 1) * M + j, b = (i - 1) * M + (j + 1) % M, c = i * M + j, d = i * M + (j + 1) % M; ix.push(a, c, b, b, c, d); } g.setIndex(ix);
    this.body = new THREE.Mesh(g, water!); this.body.frustumCulled = false; this.body.castShadow = true; const P = parts, add = (q: THREE.BufferGeometry, m: THREE.Material = water!) => { const x = new THREE.Mesh(q, m); this.head.add(x); return x; }; add(P.skull).castShadow = true; this.jaw = add(P.jaw);
    for (const s of [1, -1]) { for (const q of [P.horn, P.whisker, P.brow]) add(q).scale.x = s; add(P.bead, eye).position.set(0.5 * s, 0.42, 0.92); for (let i = 0; i < 4; i++) { const t = add(P.tooth); t.position.set((0.42 - i * 0.05) * s, -0.36, 1.15 + i * 0.24); t.rotation.x = Math.PI; } } this.group.add(this.body, this.head);
  }
  /** Starts the body below the ground it climbs out of. */
  root(at: THREE.Vector3) { this.way = [at.clone(), at.clone().setY(at.y - 0.6)]; }
  /** Moves the head on; the body follows the way it came. `r` is the thickness of the neck. */
  set(at: THREE.Vector3, dir: THREE.Vector3, r: number, dt: number) {
    this.t += dt; const step = r * 0.68, side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), coil = new THREE.Vector3().addScaledVector(side, Math.sin(this.t * 8) * r * 2.1).setY(Math.cos(this.t * 6.3) * r * 1.1), p = at.clone().add(coil); if (!this.way.length) this.way.push(at.clone()); while (this.way[0].distanceTo(p) > step) this.way.unshift(this.way[0].clone().add(p.clone().sub(this.way[0]).setLength(step))); this.way.length = Math.min(this.way.length, N);
    const A = this.body.geometry.attributes.position as THREE.BufferAttribute, tan = new THREE.Vector3(), u = side.clone(), w = new THREE.Vector3(), last = this.way.length - 1; for (let i = 0; i < N; i++) { const c = this.way[Math.min(i, last)], b = this.way[Math.min(i + 1, last)], f = this.way[Math.max(0, Math.min(i, last) - 1)]; tan.subVectors(f, b); if (tan.lengthSq() < 1e-8) tan.copy(dir); tan.normalize(); u.addScaledVector(tan, -u.dot(tan)); if (u.lengthSq() < 1e-6) u.copy(side); u.normalize(); w.crossVectors(tan, u); const k = i / (N - 1), R = i > last ? 0 : r * (0.82 + 0.35 * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2)) * Math.pow(1 - k, 0.65) * (1 + 0.07 * Math.sin(i * 1.9 - this.t * 16)); for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, crest = Math.pow(Math.max(0, Math.sin(a)), 14) * (i % 3 === 1 ? 1.15 : 0.45); const x = Math.cos(a) * R, y = Math.sin(a) * R * (1 + crest); A.setXYZ(i * M + j, c.x + u.x * x + w.x * y, c.y + u.y * x + w.y * y, c.z + u.z * x + w.z * y); } }
    A.needsUpdate = true; this.body.geometry.computeVertexNormals(); this.head.position.copy(this.way[0]); const q = this.way[Math.min(3, last)]; tan.subVectors(this.way[0], q); if (tan.lengthSq() < 1e-6) tan.copy(dir); tan.normalize().lerp(dir.clone().normalize(), 0.45); this.head.lookAt(this.head.position.clone().add(tan)); this.head.scale.setScalar(r * 1.5); this.jaw.position.y = -0.38; this.jaw.rotation.x = 0.34 + Math.sin(this.t * 11) * 0.12;
  }
  /** Somewhere along the body, for drops and spray. */
  some() { return this.way[Math.floor(Math.random() * this.way.length)]; }
  dispose() { this.group.removeFromParent(); this.body.geometry.dispose(); }
}
/** A patch of ground that has burned or turned to mud, laid over the slope it is on. */
export class Patch {
  mesh: THREE.Mesh; private u = { uT: { value: 0 }, uA: { value: 0 }, uK: { value: 0 }, uL: { value: 1 } };
  constructor(kind: 'burn' | 'mud', at: THREE.Vector3, r: number, ground: (x: number, z: number) => number) {
    const g = new THREE.PlaneGeometry(r * 2.3, r * 2.3, 28, 28).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(at.x + p.getX(i), at.z + p.getZ(i)) - at.y + 0.022); g.computeVertexNormals(); this.u.uK.value = kind === 'mud' ? 1 : 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: `varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv = uv * 2. - 1.; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${NOISE} uniform float uT, uA, uK, uL; varying vec2 vUv; varying vec3 vW, vN; void main(){ float r = length(vUv), e = fb3(vec3(vW.xz * 2.6, 1.)), edge = smoothstep(1., .72, r + (e - .5) * .55); if (uK < .5) { float c = fb3(vec3(vW.xz * 9., 3.)), v = pow(1. - abs(fb3(vec3(vW.xz * 7., uT * .15)) * 2. - 1.), 9.), glow = v * (.6 + .4 * sin(uT * 5. + c * 20.)); gl_FragColor = vec4(vec3(.03, .022, .018) * uL + vec3(1.9, .5, .08) * glow * uA, edge * min(1., uA + .25) * (.72 + c * .25)); return; }
        float a = atan(vUv.y, vUv.x) + (1. - r) * 3.2 + uT * .5; vec2 q = vec2(cos(a), sin(a)) * r * 3.; float f = fb3(vec3(q * 2.2, uT * .22)), fx = fb3(vec3(q * 2.2 + vec2(.12, 0.), uT * .22)) - f, fy = fb3(vec3(q * 2.2 + vec2(0., .12), uT * .22)) - f; vec3 n = normalize(vN + vec3(fx, 0., fy) * 3.2), V = normalize(cameraPosition - vW), H = normalize(V + normalize(vec3(.4, .7, .3))); float sp = pow(max(0., dot(n, H)), 46.), fr = pow(1. - max(0., dot(n, V)), 3.); vec3 c = mix(vec3(.05, .032, .02), vec3(.15, .1, .062), f) + vec3(.5, .52, .5) * (sp * .8 + fr * .25); gl_FragColor = vec4(c * uL, edge * uA * .97); }` })); this.mesh.position.copy(at); this.mesh.renderOrder = 1;
  }
  set(dt: number, a: number, light: number) { this.u.uT.value += dt; this.u.uA.value = a; this.u.uL.value = light; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
