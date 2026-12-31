import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ScenePass } from './scenePass.ts';
import { TemporalAAPass } from './taa.ts';
export type Quality = 'low' | 'medium' | 'high';
const Grade = {
  uniforms: { tDiffuse: { value: null }, uTilt: { value: 0 }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uHurt: { value: 0 }, uSat: { value: 1.08 }, uRush: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTilt, uTime, uHurt, uSat, uRush; uniform vec2 uRes;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = max(0., abs(vUv.y - .47) - .24) * uTilt;
      if (d > .001) { vec3 s = c.rgb; float n = 1.; for (int i = 0; i < 14; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) / 3.8; s += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a) ) * r * d * .032 * vec2(uRes.y / uRes.x, 1.)).rgb; n++; } c.rgb = s / n; }
      if (uRush > .01) { vec2 o = vUv - vec2(.5, .47); float e = smoothstep(.12, .75, length(o * vec2(1.25, 1.))) * uRush; if (e > .004) { vec3 s = c.rgb; float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); for (int i = 0; i < 9; i++) s += texture2D(tDiffuse, vUv - o * e * .13 * (float(i) + j) / 9.).rgb; c.rgb = s / 10.; } }
      float l = dot(c.rgb, vec3(.2126, .7152, .0722)); c.rgb = mix(vec3(l), c.rgb, uSat); c.rgb *= mix(vec3(.92, .98, 1.08), vec3(1.05, 1., .93), smoothstep(.02, .6, l));
      vec2 q = vUv - .5; float v = dot(q, q); c.rgb *= 1. - v * .62; c.rgb = mix(c.rgb, vec3(.5, .02, .01) * (l + .1), uHurt * smoothstep(.08, .5, v));
      c.rgb += (fract(sin(dot(vUv * uRes + uTime, vec2(12.9, 78.2))) * 43758.5) - .5) * .012 * (l + .1); gl_FragColor = c; }`,
};
export class Post {
  composer: EffectComposer; render: ScenePass; bloom: UnrealBloomPass; grade: ShaderPass;
  taa: TemporalAAPass; private renderer: THREE.WebGLRenderer;
  private frameIndex = 0; private _savedProj = new THREE.Matrix4(); private _savedInv = new THREE.Matrix4();
  private _lastCamPos = new THREE.Vector3(); private _camPosSet = false;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer; const s = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.render = new ScenePass(scene, camera);
    this.bloom = new UnrealBloomPass(s, 0.22, 0.6, 0.9); this.grade = new ShaderPass(Grade);
    this.taa = new TemporalAAPass(4, 4);
    [this.render, this.bloom, this.grade, new OutputPass()].forEach(p => this.composer.addPass(p));
    // Insert TAA after ScenePass (index 0), before Bloom.
    this.composer.insertPass(this.taa, 1); this.resize(s.x, s.y);
  }
  use(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const camChanged = this.render.camera !== camera;
    this.render.scene = scene; this.render.camera = camera;
    if (camChanged) { this.taa.reset(); this._camPosSet = false; }
  }
  /** Keeps the game at 60 frames a second by easing sharpness down when a scene is busy, and back up when there is room. */
  pace(raw: number) {
    if (raw > 0.1 || document.hidden) { this.sum = this.n = 0; return; } this.sum += raw; this.rest += raw; if (++this.n < 40) return; const ms = this.sum / this.n * 1000; this.sum = this.n = 0;
    if (ms > 17.6 && this.sharp > 0.62) { if (this.rest < 4) this.wait = Math.min(150, this.wait * 2); this.set(this.sharp - (ms > 21 ? 0.16 : 0.08)); } else if (this.sharp < 1 && (ms < 13 && this.rest > 1.5 || this.rest > this.wait)) this.set(this.sharp + 0.08);
  }
  sharp = 1; private sum = 0; private n = 0; private rest = 0; private wait = 10; private top = 1;
  private set(k: number) { this.sharp = Math.min(1, Math.max(0.62, k)); this.rest = 0; const r = Math.max(Math.min(1, this.top), this.top * this.sharp); this.renderer.setPixelRatio(r); this.composer.setPixelRatio(r); this.resize(innerWidth, innerHeight); }
  quality(q: Quality) { this.sharp = 1; this.render.ao = q !== 'low'; this.renderer.setPixelRatio(q === 'low' ? Math.min(1, devicePixelRatio) : Math.min(q === 'high' ? 1.5 : 1.15, devicePixelRatio)); this.top = this.renderer.getPixelRatio(); this.composer.setPixelRatio(this.top); this.resize(innerWidth, innerHeight); if (this.taa) { this.taa.enabled = q === 'high'; if (this.taa.enabled) this.taa.reset(); } }
  resize(w: number, h: number) { this.renderer.setSize(w, h); this.composer.setSize(w, h); this.grade.uniforms.uRes.value.set(w, h); }
  /** Apply sub-pixel jitter, render the frame, then restore the projection matrix. */
  renderFrame() {
    const cam = this.render.camera;
    if (this.taa.enabled && cam) {
      const j = TemporalAAPass.jitterForFrame(
        this.frameIndex, this.composer.renderTarget1.width, this.composer.renderTarget1.height,
      );
      this.taa.jitter.copy(j);
      // Jitter the projection matrix so the scene is sampled at a different
      // sub-pixel position each frame.  The TAA pass then averages them.
      const m = new THREE.Matrix4().makeTranslation(j.x, j.y, 0);
      this._savedProj.copy(cam.projectionMatrix);
      this._savedInv.copy(cam.projectionMatrixInverse);
      cam.projectionMatrix.premultiply(m);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      // Detect large camera jumps and reset TAA history.
      if (this._camPosSet) {
        if (cam.position.distanceTo(this._lastCamPos) > 5) this.taa.reset();
      }
      this._lastCamPos.copy(cam.position);
      this._camPosSet = true;
      this.composer.render();
      this.frameIndex++;
      cam.projectionMatrix.copy(this._savedProj);
      cam.projectionMatrixInverse.copy(this._savedInv);
    } else {
      this.composer.render();
    }
  }
}
