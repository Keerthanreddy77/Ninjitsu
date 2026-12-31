import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Halton sequence value for a given 1-based index and base.
 * Returns a value in [0, 1).
 */
function halton(idx: number, base: number): number {
  let r = 0, f = 1 / base;
  while (idx > 0) { r += f * (idx % base); idx = Math.floor(idx / base); f /= base; }
  return r;
}

const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/**
 * Temporal Anti-Aliasing pass.
 *
 * Blends the current jittered frame with an accumulated history buffer
 * using exponential moving average and neighbourhood clamping to suppress
 * ghosting.  A camera cut or scene change resets the history so no smear
 * carries across.
 *
 * The projection matrix of the active camera MUST be jittered BEFORE the
 * scene is rendered (see Post.render in post.ts).  This pass only does the
 * blend and history update.
 */
export class TemporalAAPass extends Pass {
  enabled = true;

  /** How much history to retain; 0.92 gives a good balance. */
  feedback = 0.92;

  /** Jitter offset (in NDC) applied to the camera this frame. */
  jitter = new THREE.Vector2();

  private history: THREE.WebGLRenderTarget;
  private blendMat: THREE.ShaderMaterial;
  private copyMat: THREE.ShaderMaterial;
  private qBlend: FullScreenQuad;
  private qCopy: FullScreenQuad;
  private _resetNext = true;

  constructor(width: number, height: number) {
    super();
    this.needsSwap = true;

    this.history = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });

    // Blend the current jittered frame with the accumulated history.
    // When uReset is 1 the history is ignored and the current frame passes
    // through, seeding the history buffer with clean data.
    this.blendMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tHistory: { value: this.history.texture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uFeedback: { value: this.feedback },
        uReset: { value: 0 },
      },
      vertexShader: vs,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse,tHistory;uniform vec2 uResolution;uniform float uFeedback,uReset;

        /* Clamp the history colour to the 3x3 neighbourhood of the current
           frame so that ghosted trails are suppressed. */
        vec3 nclamp(vec2 uv,vec3 h){vec2 px=1./uResolution;vec3 c[9];
          for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c[(y+1)*3+(x+1)]=texture2D(tDiffuse,uv+vec2(x,y)*px).rgb;
          vec3 mn=min(min(min(min(c[0],c[1]),min(c[2],c[3])),min(c[4],c[5])),min(c[6],c[7]));
          vec3 mx=max(max(max(max(c[0],c[1]),max(c[2],c[3])),max(c[4],c[5])),max(c[6],c[7]));
          return clamp(h,mn-(mx-mn)*.25,mx+(mx-mn)*.25);}

        void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec3 h=texture2D(tHistory,vUv).rgb;
          float fb=mix(uFeedback,0.,uReset);
          /* When resetting, output the current frame directly (fb=0)
             so the history buffer is seeded with clean data. */
          gl_FragColor=vec4(mix(nclamp(vUv,h),c,1.-fb),1.);}`,
    });

    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: vs,
      fragmentShader: 'varying vec2 vUv;uniform sampler2D tDiffuse;void main(){gl_FragColor=texture2D(tDiffuse,vUv);}',
    });

    this.qBlend = new FullScreenQuad(this.blendMat);
    this.qCopy = new FullScreenQuad(this.copyMat);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.blendMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.blendMat.uniforms.tHistory.value = this.history.texture;
    this.blendMat.uniforms.uFeedback.value = this.feedback;
    this.blendMat.uniforms.uReset.value = this._resetNext ? 1 : 0;
    this._resetNext = false;

    // Blend current frame with history -> writeBuffer (next pass reads this)
    renderer.setRenderTarget(writeBuffer);
    this.qBlend.render(renderer);

    // Persist the blend result as the new history
    this.copyMat.uniforms.tDiffuse.value = writeBuffer.texture;
    renderer.setRenderTarget(this.history);
    this.qCopy.render(renderer);
  }

  setSize(width: number, height: number) {
    this.history.setSize(width, height);
    this.blendMat.uniforms.uResolution.value.set(width, height);
    // After resize the history buffer content is undefined; reset to avoid blending with garbage.
    this._resetNext = true;
  }

  dispose() {
    this.history.dispose();
    this.qBlend.dispose();
    this.qCopy.dispose();
    this.blendMat.dispose();
    this.copyMat.dispose();
  }

  // ---------- helpers ----------

  /** Flag the next frame as a reset (discard history, use current frame). */
  reset() { this._resetNext = true; }

  /**
   * Compute the sub-pixel jitter offset in NDC for the given frame index
   * and render-target dimensions.  Uses a Halton(2,3) sequence so every
   * new frame samples a different sub-pixel position.
   *
   * The caller must apply the jitter to the camera's projection matrix
   * BEFORE the scene is rendered and remove it after the composer finishes:
   *
   *   const j = TemporalAAPass.jitterForFrame(frame, w, h);
   *   const saved = cam.projectionMatrix.clone();
   *   cam.projectionMatrix.premultiply(new THREE.Matrix4().makeTranslation(j.x, j.y, 0));
   *   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
   *   composer.render();
   *   cam.projectionMatrix.copy(saved);
   *   cam.projectionMatrixInverse.copy(saved).invert();
   */
  static jitterForFrame(frame: number, w: number, h: number): THREE.Vector2 {
    return new THREE.Vector2(
      (halton(frame + 1, 2) - 0.5) * 2 / w,
      (halton(frame + 1, 3) - 0.5) * 2 / h,
    );
  }
}
