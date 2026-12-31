import * as THREE from 'three';
import { SPAN_X, SPAN_Z, WATER_Y, type Terrain } from './terrain.ts';
const RINGS = 14;
/** Lake and river for the open world: planar reflection, Gerstner waves, refraction, depth-tinted water, foam (shoreline noise + ring trails + wind accumulation), caustics, rain rings and wakes. */
export class Water {
  mesh: THREE.Mesh; on = true; private rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); private rtRefract = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); private eye = new THREE.PerspectiveCamera(); private spots: THREE.Vector3[] = []; private next = 0; private fr = new THREE.Frustum(); private m4 = new THREE.Matrix4(); private rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0));
  u;
  constructor(t: Terrain, normals: THREE.Texture, fog: THREE.Fog) {
    this.u = { uTime: { value: 0 }, tHeight: { value: t.heightTex }, tWave: { value: normals }, tMirror: { value: this.rt.texture }, tRefract: { value: this.rtRefract.texture }, uMat: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: { value: fog.color }, uFogR: { value: new THREE.Vector2(fog.near, fog.far) }, uRain: { value: 0 }, uRings: { value: this.rings }, uHas: { value: 1 }, uWind: { value: new THREE.Vector2(0.3, 0.1) } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: 'varying vec3 vW; varying vec4 vM; varying vec4 vC; uniform mat4 uMat; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vM = uMat * w; vC = projectionMatrix * viewMatrix * w; gl_Position = vC; }',
      fragmentShader: `varying vec3 vW; varying vec4 vM; varying vec4 vC; uniform float uTime, uRain, uHas; uniform sampler2D tHeight, tWave, tMirror, tRefract; uniform vec3 uSun, uSunC, uAmb, uFog; uniform vec2 uFogR, uWind; uniform vec4 uRings[${RINGS}];
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
      vec2 gerstnerSlope(vec2 p, float t){ vec2 s=vec2(0.); for(int i=0;i<10;i++){ float fi=float(i); float a=h(vec2(fi*7.3+.5,fi*2.7+.5))*6.2832; vec2 d=vec2(cos(a),sin(a)); float f=.12+h(vec2(fi*11.5+.5,fi*3.1+.5))*4.88; float q=(.12+h(vec2(fi*5.7+.5,fi*13.9+.5))*.35)/(1.+fi*.18); float p2=h(vec2(fi*19.3+.5,fi*23.7+.5))*6.2832; s+=d*q*f*cos(f*dot(d,p)+t*p2); } return s; }
      void main(){
        float dep = -texture2D(tHeight, vW.xz / vec2(${SPAN_X}., ${SPAN_Z}.) + .5).r; if (dep < -.03) discard;
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float near = smoothstep(45., 2., dist), calm = smoothstep(.0, .5, dep);
        vec2 p = vW.xz, g = gerstnerSlope(p, uTime); g *= .085 * (.35 + .65 * calm) * mix(.38, 1., near) * (1. + uRain * .7);
        float crest = 0.; for (int i = 0; i < ${RINGS}; i++) { vec4 r = uRings[i]; float a = uTime - r.z; if (a < 0. || a > 1.9) continue; vec2 d = p - r.xy; float l = length(d) + 1e-4, k = l - a * .62; float e = exp(-k * k * 260.) * (1. - a / 1.9) * r.w; g += d / l * sin(k * 46.) * e * .55; crest += e * .5; }
        if (uRain > .02 && near > .1) for (int i = 0; i < 2; i++) { float s = i == 0 ? 5.5 : 8.; vec2 c = p * s + float(i) * 7.3, id = floor(c), f = fract(c) - .5; float o = h(id + float(i) * 3.), a = fract(uTime * 1.3 + o); vec2 q = f - (vec2(h(id + 5.), h(id + 9.)) - .5) * .4; float l = length(q) + 1e-4, k = l - a * .42; g += q / l * sin(k * 60.) * exp(-k * k * 500.) * (1. - a) * .32 * uRain * near * step(o, uRain * .8 + .1); }
        vec3 N = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(N, V), .015), F = .02 + .98 * pow(1. - nv, 5.); F *= mix(1., .82, smoothstep(6., 40., dist));
        vec2 uv = vM.xy / vM.w + g * vec2(.55, .8) * (.35 + .65 * smoothstep(.4, 5., dist)) * vec2(1., 1.); vec3 mir = texture2D(tMirror, clamp(uv, .002, .998)).rgb; mir = mix(uFog, mir, uHas);
        vec2 ruv = vC.xy / vC.w * .5 + .5 + g * .1 * calm; vec3 refr = texture2D(tRefract, clamp(ruv, .002, .998)).rgb;
        vec2 c1=gerstnerSlope(p*.4+uTime*.01,uTime*.5), c2=gerstnerSlope(p*.7+uTime*.007+30.,uTime*.4); float caust=clamp(1.+(c1.x+c1.y)*.5+(c2.x+c2.y)*.3,0.,2.5); caust=caust*caust*.25*smoothstep(.05,1.5,dep); vec3 ccol=uSunC*caust*.2*max(uSun.y,0.);
        float len = max(dep, 0.) * (1. + .75 / max(V.y, .22)); vec3 T = exp(-len * vec3(1.7, .8, 1.)); vec3 light = uAmb + uSunC * max(uSun.y, 0.) * .32; vec3 deep = vec3(.009, .031, .029) * light * 2.2;
        float back = pow(max(dot(-V, uSun), 0.), 3.) * max(g.x + g.y, 0.) * 5.; deep += vec3(.03, .12, .09) * uSunC * back * .25;
        vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), sharp = mix(900., 160., smoothstep(2., 40., dist)); float glint = pow(nh, sharp) * sharp * .0038 * smoothstep(0., .05, uSun.y);
        float edge = dep + (texture2D(tWave, p * .33 + uTime * .02).x - .5) * .16; float lace = texture2D(tWave, p * 1.4 + uTime * .03).y;
        float sN=vnoise(p*1.5+uTime*.04); float shoreFoam=smoothstep(.07,.005,dep)*smoothstep(.35,.7,sN)*.18;
        float wN=vnoise(p*.6+uWind*uTime*.04+uTime*.015); float windFoam=smoothstep(.03,.18,dep)*wN*smoothstep(.15,.8,length(uWind))*.12;
        float tFoam=0.; for(int i=0;i<${RINGS};i++){ vec4 r=uRings[i]; float a=uTime-r.z; if(a<0.||a>2.4)continue; vec2 d=p-r.xy; float l=length(d)+1e-4; float tf=exp(-l*l*5.)*smoothstep(2.4,.3,a)*r.w*.3; tf*=1.+.5*max(0.,dot(d/l,uWind)); tFoam=max(tFoam,tf); }
        float foam = smoothstep(.09, .0, edge) * smoothstep(.4, .75, lace) * .34 + smoothstep(.016, .0, abs(edge - .07 - .03 * sin(uTime * .8 + p.x))) * .1 + crest * smoothstep(.35, .9, lace) * .3 + shoreFoam + windFoam + tFoam; foam = clamp(foam, 0., .75);
        float tr = dot(T, vec3(.3, .45, .25)); vec3 col = refr * tr * (1. - F) + mir * F + deep * (1. - T) * (1. - F) + ccol * (1. - T); col += uSunC * glint * (.05 + F);
        col = mix(col, vec3(.8, .86, .86) * light, foam); float a = 1. - (1. - F) * tr; a = mix(a, 1., foam); float shore = smoothstep(-.02, .035, dep); col *= shore; a *= shore;
        float fg = smoothstep(uFogR.x, uFogR.y, dist); col = mix(col, uFog * a, fg); gl_FragColor = vec4(min(col, vec3(30.)), a); }` });
    const geo = new THREE.PlaneGeometry(SPAN_X, SPAN_Z); geo.rotateX(-Math.PI / 2); this.mesh = new THREE.Mesh(geo, mat); this.mesh.position.y = WATER_Y; this.mesh.renderOrder = 1;
    for (let x = -110; x <= 110; x += 2.5) for (let z = -95; z <= 95; z += 2.5) if (t.height(x, z) < 0.02) this.spots.push(new THREE.Vector3(x, 0, z));
  }
  size(w: number, h: number) { this.fresh = false; this.rt.setSize(Math.max(4, Math.round(w)), Math.max(4, Math.round(h))); this.rtRefract.setSize(Math.max(4, Math.round(w * .5)), Math.max(4, Math.round(h * .5))); }
  /** What ripples pick up when they reach past the waterline: a dark bank. */ bank = new THREE.Color(0.02, 0.025, 0.018); /** 1 while the mirror is being drawn. */ mirroring = { value: 0 }; private tick = 0; private fresh = false; private last = new THREE.Vector3();
  private far: THREE.InstancedMesh[] | null = null; /** Plants further off than this are left out of the mirror. */ reach = 52;
  /** Starts a spreading ring where something touched the surface. */
  ring(x: number, z: number, k = 1) { this.rings[this.next].set(x, z, this.u.uTime.value, k); this.next = (this.next + 1) % RINGS; }
  /** Draws the valley from below the surface. Skipped when no water is in view. */
  reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    cam.updateMatrixWorld(); this.fr.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const c = cam.position; let close = 8100; for (const s of this.spots) { const dx = s.x - c.x, dz = s.z - c.z, d = dx * dx + dz * dz; if (d < close && (d < 9 || this.fr.containsPoint(s))) close = d; } const seen = close < 8100;
    this.mesh.visible = seen; if (!seen || !this.on || c.y < 0.01) { this.u.uHas.value = this.on ? 1 : 0; return; } this.u.uHas.value = 1;
    // The surface remembers the view it was mirrored from, so an image a frame old still lines up. Shadows are drawn on the other frames.
    const jump = this.last.distanceToSquared(c) > 4; if (!jump && this.fresh && this.tick++ % (close > 500 ? 4 : 2) !== 1) return; this.last.copy(c); this.fresh = true;
    const e = this.eye, d = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); e.position.set(c.x, -c.y, c.z); e.up.set(up.x, -up.y, up.z); e.lookAt(c.x + d.x, -c.y - d.y, c.z + d.z); e.near = cam.near; e.far = cam.far; e.updateMatrixWorld(); e.projectionMatrix.copy(cam.projectionMatrix);
    this.u.uMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    // Oblique near plane: nothing below the surface may appear in the mirror.
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.01).applyMatrix4(e.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = e.projectionMatrix, q = new THREE.Vector4((Math.sign(cp.x) + P.elements[8]) / P.elements[0], (Math.sign(cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]); cp.multiplyScalar(2 / cp.dot(q)); P.elements[2] = cp.x; P.elements[6] = cp.y; P.elements[10] = cp.z + 1; P.elements[14] = cp.w; e.projectionMatrixInverse.copy(P).invert();
    this.far ??= scene.children.filter((o): o is THREE.InstancedMesh => !!o.userData.plants); const gone = this.far.filter(o => o.visible && o.boundingSphere!.center.distanceTo(c) - o.boundingSphere!.radius > this.reach); gone.forEach(o => { o.visible = false; }); const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); this.mesh.visible = false; const old = r.getRenderTarget(); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    // Refraction: render scene from camera POV (no water) at half resolution
    r.setClearColor(this.bank, 1); r.setRenderTarget(this.rtRefract); r.clear(); r.render(scene, cam);
    // Reflection: render scene from reflected POV (no water)
    r.setClearColor(this.bank, 1); r.setRenderTarget(this.rt); r.clear(); r.setClearColor(cc, ca); this.mirroring.value = 1; r.render(scene, e); this.mirroring.value = 0; r.setRenderTarget(old); this.mesh.visible = true; gone.forEach(o => { o.visible = true; }); hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
/** Falling rain that follows the eye. */
export class Rain {
  mesh: THREE.LineSegments; u = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmt: { value: 0 }, uCol: { value: new THREE.Color() } };
  constructor(n = 3600) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random() * 9, y = Math.random() * 6, z = Math.random() * 9; a.set([x, y, z, x, y, z], i * 6); e[i * 2] = i / n; e[i * 2 + 1] = i / n + 1; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute float aEnd; uniform vec3 uEye; uniform float uTime, uAmt; varying float vA; void main(){ float id = fract(aEnd), end = floor(aEnd); vec3 v = vec3(.9, -5.6 - id * 1.2, .5), p = position + v * uTime; vec3 b = vec3(9., 6., 9.); p = uEye + mod(p - uEye, b) - b * .5; p += v * end * .026; vA = step(id, uAmt) * (end > .5 ? .34 : .02) * smoothstep(.15, .8, distance(p, uEye)) * step(0., p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: 'varying float vA; uniform vec3 uCol; void main(){ if (vA < .004) discard; gl_FragColor = vec4(uCol, vA); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
}
