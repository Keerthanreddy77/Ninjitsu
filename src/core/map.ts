import { fbm } from './rng.ts';
export type Terrain = 'forest' | 'mountain' | 'field' | 'village';
export interface RegionDef { id: number; key: string; terrain: Terrain; x: number; z: number; bandits: number }
export const HALF_W = 62, HALF_H = 42;
export const LAKE = -2, OUTSIDE = -1;
const R = (key: string, terrain: Terrain, x: number, z: number, bandits = 0) => ({ key, terrain, x, z, bandits });
export const REGIONS: RegionDef[] = [
  R('crow-peak', 'mountain', -49, -30), R('lantern-wood', 'forest', -25, -31, 1), R('broken-tooth', 'mountain', 0, -30),
  R('heron-wood', 'forest', 25, -31), R('frost-gate', 'mountain', 50, -29, 1),
  R('sparrow-fields', 'field', -52, -8), R('reedmill', 'village', -30, -10, 1), R('whisper-pines', 'forest', -8, -10),
  R('long-terraces', 'field', 24, -10), R('ironback', 'mountain', 49, -7),
  R('hollow-wood', 'forest', -45, 12, 1), R('ferry-fields', 'field', -21, 10), R('lakeside', 'village', 30, 10, 1), R('red-maple', 'forest', 52, 14),
  R('old-wall', 'mountain', -50, 32), R('salt-road', 'village', -27, 31), R('drum-fields', 'field', -4, 31, 1),
  R('moonshade', 'forest', 21, 31), R('south-paddies', 'field', 46, 33),
].map((r, id) => ({ ...r, id }));
export const LAKE_SITE = { x: 4, z: 9 };

/** Nearest region with organic, noise-bent borders. `edge` is the distance to the closest border. */
export function sample(x: number, z: number): { id: number; edge: number; second: number } {
  const wx = x + (fbm(x * 0.06 + 40, z * 0.06, 3) - 0.5) * 15 + (fbm(x * 0.25, z * 0.25 + 90, 2) - 0.5) * 2.4;
  const wz = z + (fbm(x * 0.06, z * 0.06 + 71, 3) - 0.5) * 15 + (fbm(x * 0.25 + 33, z * 0.25, 2) - 0.5) * 2.4;
  let d1 = 1e9, d2 = 1e9, id = OUTSIDE, second = OUTSIDE;
  const put = (d: number, i: number) => {
    if (d < d1) { d2 = d1; second = id; d1 = d; id = i; } else if (d < d2) { d2 = d; second = i; }
  };
  for (const r of REGIONS) put(Math.hypot(wx - r.x, wz - r.z), r.id);
  put(Math.hypot((wx - LAKE_SITE.x) * 0.92, wz - LAKE_SITE.z) + 0.5, LAKE);
  let edge = (d2 - d1) / 2;
  const out = Math.min(HALF_W - Math.abs(wx * 0.985), HALF_H - Math.abs(wz * 0.985));
  if (out < 0) return { id: OUTSIDE, edge: -out, second: id };
  if (out < edge) { edge = out; second = OUTSIDE; }
  return { id, edge, second };
}

function buildAdjacency() {
  const n = REGIONS.length;
  const touch = new Map<string, number>();
  const lake = new Set<number>(), rim = new Set<number>();
  const step = 0.8;
  for (let x = -HALF_W - 6; x <= HALF_W + 6; x += step) for (let z = -HALF_H - 6; z <= HALF_H + 6; z += step) {
    const a = sample(x, z).id;
    for (const b of [sample(x + step, z).id, sample(x, z + step).id]) {
      if (a === b) continue;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (hi < 0) continue;
      if (lo === LAKE) lake.add(hi); else if (lo === OUTSIDE) rim.add(hi);
      else { const k = lo + ':' + hi; touch.set(k, (touch.get(k) ?? 0) + 1); }
    }
  }
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [k, c] of touch) if (c >= 4) { const [a, b] = k.split(':').map(Number); adj[a].push(b); adj[b].push(a); }
  adj.forEach(a => a.sort((p, q) => p - q));
  return { adj, lake, rim };
}
const built = buildAdjacency();
export const ADJ = built.adj;
export const isLakeside = (id: number) => built.lake.has(id);
export const isRim = (id: number) => built.rim.has(id);
