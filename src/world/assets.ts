import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export const manager = new THREE.LoadingManager();
const tl = new THREE.TextureLoader(manager), il = new THREE.ImageLoader(manager), gl = new GLTFLoader(manager);
const base = import.meta.env.BASE_URL;
export function tex(name: string, srgb = false, repeat = 1): THREE.Texture {
  const t = tl.load(`${base}tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(repeat); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Scanned surface: colour, normal and packed occlusion/roughness. */
export function surface(name: string, repeat = 1, opts: THREE.MeshStandardMaterialParameters = {}) {
  const arm = tex(name + '_arm', false, repeat);
  return new THREE.MeshStandardMaterial({ map: tex(name + '_d', true, repeat), normalMap: tex(name + '_n', false, repeat), roughnessMap: arm, roughness: 1, metalness: 0, ...opts });
}
const image = (url: string) => new Promise<HTMLImageElement>((ok, no) => il.load(url, i => ok(i as HTMLImageElement), undefined, no));
/** Packs several scans into two texture arrays: colour+roughness and normal+occlusion. */
export async function layers(names: string[], size = 1024) {
  const albedo = new Uint8Array(size * size * 4 * names.length), normal = new Uint8Array(size * size * 4 * names.length);
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  const read = (img: HTMLImageElement) => { cx.drawImage(img, 0, 0, size, size); return cx.getImageData(0, 0, size, size).data; };
  await Promise.all(names.map(async (n, k) => {
    const [d, no, arm] = await Promise.all(['d', 'n', 'arm'].map(s => image(`${base}tex/${n}_${s}.jpg`)));
    const o = k * size * size * 4, D = read(d), N = read(no), A = read(arm);
    for (let i = 0; i < size * size * 4; i += 4) {
      albedo[o + i] = D[i]; albedo[o + i + 1] = D[i + 1]; albedo[o + i + 2] = D[i + 2]; albedo[o + i + 3] = A[i + 1];
      normal[o + i] = N[i]; normal[o + i + 1] = N[i + 1]; normal[o + i + 2] = A[i]; normal[o + i + 3] = 255;
    }
  }));
  const make = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, names.length);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { albedo: make(albedo, true), normal: make(normal, false) };
}
export function environment(renderer: THREE.WebGLRenderer, name: string): Promise<{ env: THREE.Texture; sky: THREE.Texture }> {
  return new Promise((ok, no) => new HDRLoader(manager).load(`${base}hdr/${name}.hdr`, t => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    const g = new THREE.PMREMGenerator(renderer), env = g.fromEquirectangular(t).texture; g.dispose(); ok({ env, sky: t });
  }, undefined, no));
}
export const model = (name: string): Promise<GLTF> => gl.loadAsync(`${base}models/${name}.glb`);
