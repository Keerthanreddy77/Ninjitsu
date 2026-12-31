import * as THREE from 'three';
import type { Actor, Field } from './fight.ts';
import type { Land } from './land.ts';
import { sound } from '../audio.ts';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
/** Tuning for ninja movement. Distances are units of 4 metres, times are seconds. */
export const MOVE = { jog: 1.15, sprint: 2.7, ninja: 5, build: 0.75, coyote: 0.13, buffer: 0.14, jump: 2.45, leap: 3.3, double: 2.9, climb: 3.6, reach: [1.6, 6.2], flicker: 2.9, flickerCost: 8, flickerCool: 0.55, swapWindow: 0.24, swapCost: 14 } as const;
interface Leap { a: THREE.Vector3; b: THREE.Vector3; t: number; dur: number; h: number; tree: [number, number, number] }
/** How the hero crosses the valley: a run that builds to full speed, tree to tree leaps, wall runs, body flicker and substitution. */
export class Moves {
  pace = 0; leap: Leap | null = null; cool = 0; climbing = 0; private perch = 0; private lastTree: [number, number, number] | null = null; private air = 0; private want = 0; private jumps = 0; private land: Land; private field: Field; hidden = 0; private flick: { a: THREE.Vector3; b: THREE.Vector3; t: number } | null = null; private log: { m: THREE.Mesh; v: number; t: number }[] = []; private hero!: Actor;
  /** Set by the game: spends chakra if there is enough. */
  pay: (n: number) => boolean = () => true;
  /** Set by the game: spends stamina. False when out of breath. */
  effort: (what: 'flicker' | 'climb' | 'leap', k?: number) => boolean = () => true;
  constructor(land: Land, field: Field) { this.land = land; this.field = field; }
  use(a: Actor) { this.hero = a; this.leap = null; this.flick = null; this.pace = 0; this.perch = 0; this.jumps = 0; this.lastTree = null; }
  get flying() { return !!this.leap || !!this.flick || this.perch > 0; }
  /** Top running speed right now, before the hero's own bonus. */
  speed(sprint: boolean) { return sprint ? MOVE.sprint + (MOVE.ninja - MOVE.sprint) * this.pace : MOVE.jog; }
  press() { this.want = MOVE.buffer; }
  /** The next trunk to spring to, straight ahead and a comfortable leap away. */
  private tree(dir: THREE.Vector3): [number, number, number] | null {
    const p = this.hero.pos; let best: [number, number, number] | null = null, score = -1; for (const t of this.land.treesNear(p.x, p.z, MOVE.reach[1])) { if (t === this.lastTree) continue; const dx = t[0] - p.x, dz = t[1] - p.z, d = Math.hypot(dx, dz); if (d < MOVE.reach[0] || d > MOVE.reach[1]) continue; const k = (dx * dir.x + dz * dir.z) / d; if (k < 0.8) continue; const s = k * 3 - Math.abs(d - 4) * 0.16; if (s > score) { score = s; best = t; } } return best;
  }
  private spring(dir: THREE.Vector3): boolean {
    const t = this.tree(dir), h = this.hero; if (!t) return false; const top = this.land.terrain.height(t[0], t[1]) + 1.15 + Math.random() * 0.5, to = V(t[0], top, t[1]), back = V(h.pos.x - t[0], 0, h.pos.z - t[1]).normalize(); to.addScaledVector(back, t[2] + 0.07); const side = V(-back.z, 0, back.x).multiplyScalar((this.jumps++ % 2 ? 1 : -1) * 0.08); to.add(side); const d = h.pos.distanceTo(to), dur = clamp(d / 7.4, 0.3, 0.75);
    if (this.crosses(h.pos, to)) return false; this.leap = { a: h.pos.clone(), b: to, t: 0, dur, h: 0.32 + d * 0.09, tree: t }; h.fly = true; h.ground = false; h.vy = 0; h.crouch = false; h.act = null; h.body.once('Jump_Start', { speed: 3, until: 0.7, fade: 0.05 }); this.effort('leap'); this.puff(h.pos, 6); sound.leap(); return true;
  }
  private crosses(a: THREE.Vector3, b: THREE.Vector3) { const p = V(); for (let i = 2; i < 14; i++) { p.lerpVectors(a, b, i / 14); p.y += Math.sin(i / 14 * Math.PI) * 0.5; if (this.land.inside(p.x, p.y, p.z) || this.land.terrain.height(p.x, p.z) > p.y + 0.05) return true; } return false; }
  private puff(p: THREE.Vector3, n: number) { const wet = p.y < 0.03; this.field.el.spray(wet ? 'splash' : 'dust', p.clone().setY(p.y + 0.02), n); if (wet) this.land.water.ring(p.x, p.z, 1.3); }
  private jump(sprint: boolean, dir: THREE.Vector3): boolean {
    const h = this.hero; if (h.stun > 0 || h.roll > 0.15 || h.weave) return false; const moving = dir.lengthSq() > 0.1; if (sprint && moving && this.spring(dir)) return true;
    const first = h.ground || (this.air < MOVE.coyote && !this.jumps); if (!first && this.jumps > 1) return false; const wall = !first && this.touching(); h.vy = wall ? MOVE.leap : first ? (sprint && moving ? MOVE.leap : MOVE.jump) : MOVE.double; h.ground = false; h.crouch = false; this.jumps = first ? 1 : wall ? 1 : 2; this.air = 9; if (moving) { const s = Math.max(Math.hypot(h.vel.x, h.vel.z), sprint ? 3 : 1.2); h.vel.x = dir.x * s; h.vel.z = dir.z * s; h.yaw = Math.atan2(dir.x, dir.z); } if (!first && !wall) h.spin = 0.42;
    h.body.once('Jump_Start', { speed: 2.8, until: 0.8 }); this.puff(h.pos, first ? 5 : 4); sound.leap(); return true;
  }
  private touching() { const p = this.hero.pos; return this.land.treesNear(p.x, p.z, 0.45).length > 0 || this.land.inside(p.x + Math.sin(this.hero.yaw) * 0.2, p.y, p.z + Math.cos(this.hero.yaw) * 0.2); }
  /** Body flicker: gone in a swirl of leaves, there before they land. Aimed at a foe, it ends behind them. */
  flicker(dir: THREE.Vector3, foe: Actor | null): boolean {
    const h = this.hero; if (this.cool > 0 || this.flick || h.stun > 0 || h.dead || h.weave) return false; if (!this.effort('flicker')) return false; if (!this.pay(MOVE.flickerCost)) return false; let to: THREE.Vector3; if (foe) { to = V(foe.pos.x - Math.sin(foe.yaw) * 0.42, foe.pos.y, foe.pos.z - Math.cos(foe.yaw) * 0.42); } else to = h.pos.clone().addScaledVector(dir, MOVE.flicker);
    if (!foe) for (let i = 1; i <= 14; i++) { const q = h.pos.clone().addScaledVector(dir, MOVE.flicker * i / 14), y = this.land.support(q.x, q.z, h.pos.y + 0.5); if (this.land.inside(q.x, y + 0.2, q.z) || y - h.pos.y > 1) { to = h.pos.clone().addScaledVector(dir, MOVE.flicker * Math.max(0, i - 1.6) / 14); break; } } to.y = this.land.support(to.x, to.z, Math.max(h.pos.y, to.y) + 0.3); if (!foe && !h.ground) to.y = Math.max(to.y, h.pos.y); this.land.resolve(to, 0.09);
    this.field.el.spray('leaf', h.chest, 16); this.field.el.spray('streak', h.chest, 5); this.flick = { a: h.pos.clone(), b: to, t: 0 }; this.leap = null; h.fly = true; h.act = null; h.roll = 0; h.vy = 0; h.yaw = foe ? Math.atan2(foe.pos.x - to.x, foe.pos.z - to.z) : Math.atan2(dir.x, dir.z); this.cool = MOVE.flickerCool; sound.flicker(); return true;
  }
  /** Substitution: a blow met at the last instant strikes a log, and the hero is already behind. */
  swap(by: Actor): boolean {
    const h = this.hero; if (h.roll < 0.5 - MOVE.swapWindow || h.roll <= 0 || !this.pay(MOVE.swapCost)) return false; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.42, 12), this.land.leaves.bark); m.castShadow = true; m.position.copy(h.chest); m.rotation.set(0.3, Math.random() * 6, 0.5); this.land.scene.add(m); this.log.push({ m, v: 0.7, t: 0 }); this.field.el.spray('poof', h.chest, 16);
    const to = V(by.pos.x - Math.sin(by.yaw) * 0.5, by.pos.y, by.pos.z - Math.cos(by.yaw) * 0.5); if (by.pos.distanceTo(h.pos) > 3) to.copy(h.pos).add(V(Math.sin(h.yaw + 1.6), 0, Math.cos(h.yaw + 1.6))); this.land.resolve(to, 0.09); to.y = this.land.support(to.x, to.z, by.pos.y + 0.3); h.pos.copy(to); h.face(by.pos); h.push.set(0, 0, 0); h.vel.set(0, 0, 0); h.roll = 0; h.body.stop(); if (by.pos.distanceTo(h.pos) < 2) by.stun = Math.max(by.stun, 0.9); by.act = null; this.field.el.spray('poof', h.chest, 9); sound.poof(); return true;
  }
  update(dt: number, dir: THREE.Vector3, sprint: boolean, jumpHeld: boolean) {
    const h = this.hero, L = this.land, moving = dir.lengthSq() > 0.1; this.cool -= dt; this.want -= dt; if (h.ground) { this.air = 0; if (h.vy <= 0) { this.jumps = 0; this.lastTree = null; } } else this.air += dt;
    this.pace = clamp(this.pace + (sprint && moving && !h.act && h.stun <= 0 ? dt / MOVE.build : -dt * 3), 0, 1); if (this.flying) this.pace = Math.max(this.pace, 0.8);
    for (const l of [...this.log]) { l.t += dt; l.v -= 5 * dt; l.m.position.y += l.v * dt; const g = L.support(l.m.position.x, l.m.position.z, l.m.position.y) + 0.06; if (l.m.position.y < g) { l.m.position.y = g; l.v = 0; l.m.rotation.z += (Math.PI / 2 - l.m.rotation.z) * Math.min(1, dt * 14); } else l.m.rotation.z += dt * 4; if (l.t > 2.6) { l.m.removeFromParent(); l.m.geometry.dispose(); this.log.splice(this.log.indexOf(l), 1); } }
    if (this.flick) { const f = this.flick; f.t += dt / 0.1; h.hide = 0.05; h.pos.lerpVectors(f.a, f.b, Math.min(1, f.t)); if (f.t >= 1) { this.flick = null; h.fly = false; h.hide = 0; h.ground = h.pos.y - L.support(h.pos.x, h.pos.z, h.pos.y) < 0.05; h.vel.copy(dir).multiplyScalar(sprint ? 4 : 1); this.field.el.spray('leaf', h.chest, 9); this.puff(h.pos, 5); } return; }
    if (this.leap) { const l = this.leap; l.t += dt / l.dur; const k = Math.min(1, l.t); h.pos.lerpVectors(l.a, l.b, k); h.pos.y += Math.sin(k * Math.PI) * l.h; h.face(l.b, dt * 16); h.vel.set((l.b.x - l.a.x) / l.dur, 0, (l.b.z - l.a.z) / l.dur); h.air = k; if (k >= 1) { this.leap = null; this.lastTree = l.tree; this.perch = 0.11; this.field.el.spray('leaf', h.pos.clone().setY(h.pos.y + 0.3), 5); sound.leap(); } return; }
    if (this.perch > 0) { this.perch -= dt; if (this.perch <= 0) { this.perch = 0; if (jumpHeld && this.spring(moving ? dir : V(Math.sin(h.yaw), 0, Math.cos(h.yaw)))) return; h.fly = false; h.ground = false; const o = moving ? dir : V(Math.sin(h.yaw), 0, Math.cos(h.yaw)), t = this.lastTree!, away = V(h.pos.x - t[0], 0, h.pos.z - t[1]).normalize(), round = V(-away.z, 0, away.x); if (round.dot(o) < 0) round.negate(); h.pos.addScaledVector(round, 0.13); h.vy = jumpHeld ? 2.4 : 1.1; h.vel.copy(o).multiplyScalar(4.4); this.jumps = 1; this.air = 9; } return; }
    if (this.want > 0 && this.jump(sprint, dir)) this.want = 0;
    // Run straight up whatever stands in the way.
    if (sprint && moving && h.blocked > 0.55 && this.pace > 0.25 && !h.act && h.stun <= 0 && this.effort('climb', dt)) this.climbing = 0.16; else this.climbing -= dt; if (this.climbing > 0 && sprint && moving) { h.vy = MOVE.climb; h.ground = false; this.jumps = 1; h.tilt = 1; if (Math.random() < dt * 24) this.puff(h.pos, 2); }
  }
}
