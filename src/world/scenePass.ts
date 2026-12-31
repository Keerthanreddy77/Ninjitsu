import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const depthFn = 'uniform sampler2D tDepth; uniform mat4 uInvP; uniform vec2 uFull; vec3 vp(vec2 u){ u = (floor(u * uFull) + .5) / uFull; vec4 p = uInvP * vec4(vec3(u, texture2D(tDepth, u).r) * 2. - 1., 1.); return p.xyz / p.w; }';
/** Draws the scene, then darkens creases and contact points using the depth buffer. */
export class ScenePass extends Pass {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; ao = true; radius = 1.1; before: ((r: THREE.WebGLRenderer) => void) | null = null; air = { uGod: { value: 0 }, uSunUv: { value: new THREE.Vector2() }, uSunC: { value: new THREE.Color() }, uMist: { value: 0 }, uMistC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Matrix4() }, uDof: { value: 0 }, uFocus: { value: 1 } };
  private rt: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private q1: FullScreenQuad; private q2: FullScreenQuad; private m1: THREE.ShaderMaterial; private m2: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = true;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.m1 = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { tDepth: { value: this.rt.depthTexture }, uInvP: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uR: { value: 1 }, uRes: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2(1, 1) } }, fragmentShader: `varying vec2 vUv; ${depthFn} uniform mat4 uP; uniform float uR; uniform vec2 uRes;
      void main(){ if (texture2D(tDepth, vUv).r >= .99999) { gl_FragColor = vec4(1.); return; } vec3 p = vp(vUv); vec2 e = 2. / uFull;
        vec3 r = vp(vUv + vec2(e.x,0.)) - p, l = p - vp(vUv - vec2(e.x,0.)), u = vp(vUv + vec2(0.,e.y)) - p, d = p - vp(vUv - vec2(0.,e.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float j = fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00583)))) * 6.283, o = 0., scr = uR * uP[1][1] / -p.z * .5; vec2 asp = vec2(uRes.y / uRes.x, 1.);
        for (int i = 0; i < 14; i++) { float t = (float(i) + .5) / 14., a = float(i) * 2.399 + j; vec3 v = vp(vUv + vec2(cos(a), sin(a)) * asp * scr * t) - p; float d2 = dot(v, v); o += max(0., dot(v, n) - .02 * -p.z * .02) / (d2 + .02) * smoothstep(uR * uR * 2.2, 0., d2) * uR; }
        gl_FragColor = vec4(clamp(1. - o * .15, 0., 1.)); }` });
    this.m2 = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { tColor: { value: this.rt.texture }, tAO: { value: this.half.texture }, tDepth: { value: this.rt.depthTexture }, uInvP: { value: new THREE.Matrix4() }, uOn: { value: 1 }, ...this.air, uRes: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2(1, 1) } }, fragmentShader: `varying vec2 vUv; ${depthFn} uniform sampler2D tColor, tAO; uniform float uOn, uGod, uMist, uDof, uFocus; uniform vec2 uRes, uSunUv; uniform vec3 uSunC, uMistC, uSunD; uniform mat4 uCam;
      void main(){ vec4 c = texture2D(tColor, vUv); float dz = texture2D(tDepth, vUv).r;
        if (uDof > .01) { float z0 = -vp(vUv).z, coc = clamp(abs(z0 - uFocus) / max(z0, .05) - .08, 0., 1.) * uDof * .011; if (coc > .0004) { vec3 s = c.rgb; float n = 1.; for (int i = 0; i < 26; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 26.); vec2 u = vUv + vec2(cos(a), sin(a)) * r * coc * vec2(uFull.y / uFull.x, 1.); float zz = -vp(u).z, k = zz > uFocus - .12 && z0 > uFocus && zz < uFocus + .1 ? .05 : 1.; s += min(texture2D(tColor, u).rgb, vec3(6.)) * k; n += k; } c.rgb = s / n; } }
        if (uOn > .5) { float z = vp(vUv).z, s = 0., w = 0.; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 u = vUv + (vec2(x, y) + .5) / uRes; float k = 1. / (.02 + abs(vp(u).z - z)); s += texture2D(tAO, u).r * k; w += k; } float a = mix(s / w, 1., smoothstep(70., 200., -z)); c.rgb *= mix(vec3(a), vec3(1.), .12); }
        if (uMist > .001) { vec3 v = vp(vUv); float d = length(v); vec3 rd = mat3(uCam) * (v / d); bool sky = dz >= .99999; if (sky) d = 60.; d = min(d, 90.); if (rd.y < 0.) d = min(d, max(uCam[3].y, 0.) / -rd.y); float f = .85, ry = abs(rd.y) < .002 ? .002 : rd.y, den = uMist * exp(-max(uCam[3].y, 0.) * f) * (1. - exp(-clamp(d * ry * f, -9., 40.))) / (ry * f); float m = (1. - exp(-max(den, 0.) * .05)) * (sky ? .75 : 1.); c.rgb = mix(c.rgb, uMistC + uSunC * pow(max(dot(rd, uSunD), 0.), 7.) * .55, m); }
        if (uGod > .003) { vec2 st = (uSunUv - vUv) / 30.; float j = fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00583)))), s = 0., w = 1.; for (int i = 0; i < 30; i++) { vec2 u = vUv + st * (float(i) + j); if (u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1.) s += step(.99999, texture2D(tDepth, u).r) * w; w *= .955; } vec2 q = (vUv - uSunUv) * vec2(uFull.x / uFull.y, 1.); c.rgb += uSunC * s / 16. * uGod * exp(-dot(q, q) * 1.6) * .2; }
        gl_FragColor = c; }` });
    this.q1 = new FullScreenQuad(this.m1); this.q2 = new FullScreenQuad(this.m2);
  }
  setSize(w: number, h: number) { this.rt.setSize(w, h); const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.half.setSize(a, b); this.m1.uniforms.uRes.value.set(a, b); this.m2.uniforms.uRes.value.set(a, b); for (const m of [this.m1, this.m2]) m.uniforms.uFull.value.set(w, h); }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    const old = r.autoClear; r.autoClear = true; this.before?.(r); this.air.uCam.value.copy(this.camera.matrixWorld); r.setRenderTarget(this.rt); r.render(this.scene, this.camera);
    for (const m of [this.m1, this.m2]) m.uniforms.uInvP.value.copy(this.camera.projectionMatrixInverse); this.m1.uniforms.uP.value.copy(this.camera.projectionMatrix); this.m1.uniforms.uR.value = this.radius; this.m2.uniforms.uOn.value = this.ao ? 1 : 0;
    if (this.ao) { r.setRenderTarget(this.half); this.q1.render(r); }
    r.setRenderTarget(this.renderToScreen ? null : write); this.q2.render(r); r.autoClear = old;
  }
}
