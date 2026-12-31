import { ADJ, REGIONS } from './map.ts';
import { CLASSIC, JUTSU, type Jutsu, type Nature } from './content.ts';
import type { Rng } from './rng.ts';
import { QUESTS } from '../story/index.ts';
import { holds } from '../story/engine.ts';
import type { Effect, Flag, Quest, Step } from '../story/types.ts';
/** Rules for the open-world game: growth, trade, territory and the clan war. No graphics. */
export type Faction = 'you' | 'ember' | 'dune' | 'rogue';
export type Stat = 'body' | 'spirit' | 'blade' | 'speed' | 'endurance';
export interface Raid { region: number; by: 'ember' | 'dune'; left: number }
export interface QuestState { step: number; count: number; left?: number }
export interface Hero {
  v: 1; nature: Nature; level: number; xp: number; points: number; stats: Record<Stat, number>; /** Stamina spent since endurance last grew. */ toil: number; hp: number; chakra: number; ryo: number; pills: number; kunai: number; sword: number; armour: number;
  jutsu: string[]; /** Jutsu on keys 1 to 6. */ slots: string[]; practice: Record<string, number>; skills: string[]; skillPoints: number; secrets: Record<string, SecretState | 'done'>; scraps: string[]; regions: { owner: Faction; guards: number }[]; heat: Record<'ember' | 'dune', number>; quests: Record<string, QuestState | 'done'>; contract: Contract | null; contracts: number; track: string; clock: number; pay: number; war: number; raid: Raid | null; pos: [number, number]; kills: number; won: boolean; flags: Record<string, Flag>; trust: Record<string, number>; log: string[];
}
/** A secret mission: only heard about, or under way at a step. */
export interface SecretState { step: number; count: number; found: boolean; pinned?: boolean }
export type RpgEvent = { type: 'endured'; n: number } | { type: 'rank'; id: string; rank: number } | { type: 'level'; level: number } | { type: 'pay'; ryo: number } | { type: 'raid'; raid: Raid } | { type: 'held'; region: number } | { type: 'lost'; region: number; by: Faction } | { type: 'took'; region: number; by: Faction; from: Faction };
const OWN: Record<string, Faction> = { 'salt-road': 'you', 'heron-wood': 'ember', 'frost-gate': 'ember', 'long-terraces': 'ember', ironback: 'ember', 'red-maple': 'ember', lakeside: 'ember', 'crow-peak': 'dune', 'sparrow-fields': 'dune', reedmill: 'dune', 'hollow-wood': 'dune', 'lantern-wood': 'dune' };
export const byKey = (k: string) => REGIONS.findIndex(r => r.key === k);
export const HOME = byKey('salt-road');
/** How dangerous a region is, 1 to 6, growing with distance from home. */
export const threat = (id: number) => { const r = REGIONS[id], h = REGIONS[HOME]; return Math.max(1, Math.min(6, Math.round(Math.hypot(r.x - h.x, r.z - h.z) / 17))); };
export const PATHS: Record<Nature, { jutsu: string; perk: string; stat: Stat }> = {
  fire: { jutsu: 'ember', stat: 'spirit', perk: 'Starts with Ember Burst and more chakra' }, water: { jutsu: 'waterwall', stat: 'body', perk: 'Starts with Water Wall and more health' }, wind: { jutsu: 'gale', stat: 'speed', perk: 'Starts with Gale Cutter and runs faster' },
  lightning: { jutsu: 'lance', stat: 'blade', perk: 'Starts with Lightning Lance and a stronger blade' }, earth: { jutsu: 'earthwall', stat: 'body', perk: 'Starts with Earth Wall and more health' },
};
export const SWORDS = [{ name: 'Worn blade', cost: 0 }, { name: 'Forged katana', cost: 120 }, { name: 'River steel', cost: 320 }, { name: 'Moonlit edge', cost: 700 }];
export const ARMOUR = [{ name: 'Cloth coat', cost: 0 }, { name: 'Plated vest', cost: 140 }, { name: 'Lacquered mail', cost: 360 }];
/** How each jutsu behaves in open combat. Distances are world units of 4 metres. */
export const FIELD: Record<string, { radius: number; range: number; stun: number; push: number; speed: number; cool: number }> = {
  ember: { radius: 0.55, range: 6, stun: 0.3, push: 0.3, speed: 9, cool: 1.6 }, fireball: { radius: 1.35, range: 9, stun: 0.8, push: 1, speed: 7, cool: 7 }, waterwall: { radius: 0.9, range: 4.5, stun: 0.5, push: 1.6, speed: 8, cool: 3 },
  earthwall: { radius: 1, range: 4, stun: 1.6, push: 0.2, speed: 6, cool: 4 }, gale: { radius: 0.75, range: 7.5, stun: 0.4, push: 1.3, speed: 13, cool: 3 }, lance: { radius: 0.6, range: 10, stun: 1.1, push: 0.3, speed: 24, cool: 4 },
  dragon: { radius: 1.1, range: 10, stun: 0.9, push: 1.6, speed: 5, cool: 9 }, phoenix: { radius: 0.4, range: 8, stun: 0.25, push: 0.2, speed: 7, cool: 6 }, clones: { radius: 0, range: 4, stun: 0, push: 0, speed: 20, cool: 18 }, spiral: { radius: 0.8, range: 6, stun: 1.2, push: 2.4, speed: 9, cool: 8 },
  clap: { radius: 1.5, range: 2, stun: 1.3, push: 0.6, speed: 20, cool: 8 }, mist: { radius: 2.4, range: 2, stun: 0, push: 0, speed: 20, cool: 16 }, mud: { radius: 1.3, range: 6, stun: 0.2, push: 0, speed: 20, cool: 9 }, mend: { radius: 1, range: 2, stun: 0, push: 0, speed: 20, cool: 14 },
};
/** Practice needed to reach each rank of a jutsu. Using one gives practice, and landing it gives more. */
export const RANKS = [0, 15, 45, 100, 190], RANK_NAME = ['Learned', 'Steady', 'Strong', 'Expert', 'Mastered'];
/** What practice adds. Every rank makes a jutsu bigger and stronger; ranks 3 and 5 also change what it does. */
export interface Trait { split?: number; burn?: number; again?: boolean; pierce?: boolean; chain?: number; slow?: number; wide?: boolean; blast?: boolean; spell?: boolean; follow?: boolean; pull?: boolean; share?: boolean; last?: number }
export const GROWTH: Record<string, { three: string; five: string; a: Trait; b: Trait }> = {
  ember: { three: 'Three bursts at once', five: 'Sets the ground alight', a: { split: 3 }, b: { burn: 3 } }, fireball: { three: 'Leaves the ground burning', five: 'Explodes a second time', a: { burn: 5 }, b: { again: true } },
  waterwall: { three: 'Rolls on through everyone in its way', five: 'Three waves at once', a: { pierce: true }, b: { split: 3 } }, earthwall: { three: 'Slows whoever it hits', five: 'The ground shakes twice', a: { slow: 4 }, b: { again: true } },
  gale: { three: 'Cuts through everyone in its way', five: 'Three blades at once', a: { pierce: true }, b: { split: 3 } }, lance: { three: 'Jumps to two more people', five: 'Jumps to five more people', a: { chain: 2 }, b: { chain: 5 } },
  dragon: { three: 'Swims on through everyone in its way', five: 'Two dragons', a: { pierce: true }, b: { split: 2 } }, phoenix: { three: 'Burns where each flame lands', five: 'Twice as many flames', a: { burn: 2 }, b: { split: 2 } },
  clones: { three: 'Clones burst when they fall', five: 'Clones use your first jutsu', a: { blast: true }, b: { spell: true } }, spiral: { three: 'The blast throws back everyone near', five: 'Bursts a second time', a: { wide: true }, b: { again: true } },
  clap: { three: 'Slows whoever it hits', five: 'Strikes twice', a: { slow: 3 }, b: { again: true } }, mist: { three: 'Chakra returns three times faster inside', five: 'The mist follows you', a: { share: true }, b: { follow: true } },
  mud: { three: 'Pulls people to the middle', five: 'Lasts twice as long', a: { pull: true }, b: { last: 2 } }, mend: { three: 'Heals everyone beside you', five: 'Goes on healing for ten seconds', a: { share: true }, b: { last: 10 } },
};
export const rank = (h: Hero, id: string) => { const p = h.practice[id] ?? 0; let r = 1; while (r < 5 && p >= RANKS[r]) r++; return r; };
export const traits = (id: string, r: number): Trait => ({ ...(r >= 3 ? GROWTH[id].a : {}), ...(r >= 5 ? GROWTH[id].b : {}) });
/** How large a jutsu is at a rank: a mastered fireball is more than twice as wide as a new one. */
export const growth = (r: number) => 1 + (r - 1) * 0.3;
export const jutsuSize = (h: Hero, id: string) => growth(rank(h, id)) * (h.skills.includes('wide') ? 1.15 : 1);
export function practise(h: Hero, id: string, n: number): RpgEvent[] { if (!h.jutsu.includes(id)) return []; const was = rank(h, id); h.practice[id] = Math.min(RANKS[4], (h.practice[id] ?? 0) + n * (h.skills.includes('study') ? 1.5 : 1)); const now = rank(h, id); return now > was ? [{ type: 'rank', id, rank: now }] : []; }
/** Spends a training point on a jutsu. */
export const DRILL = 15;
export function drill(h: Hero, id: string): RpgEvent[] | null { if (h.points < 1 || !h.jutsu.includes(id) || rank(h, id) === 5) return null; h.points--; return practise(h, id, DRILL); }
export function learn(h: Hero, id: string) { if (h.jutsu.includes(id) || !JUTSU.some(j => j.id === id)) return false; h.jutsu.push(id); if (h.slots.length < 6) h.slots.push(id); return true; }
/** Puts a known jutsu on a key, swapping with whatever holds that key. */
export function assign(h: Hero, id: string, slot: number) { if (!h.jutsu.includes(id) || slot < 0 || slot > 5) return; const at = h.slots.indexOf(id), old = h.slots[slot]; if (slot >= h.slots.length) { if (at < 0) h.slots.push(id); return; } h.slots[slot] = id; if (at >= 0) h.slots[at] = old; }
export type Path = 'ninjutsu' | 'sword' | 'stealth';
/** Three ways to grow. Each skill needs the one before it in its path. */
export const PATH_NAME: Record<Path, string> = { ninjutsu: 'Way of Ninjutsu', sword: 'Way of the Sword', stealth: 'Way of Shadow' };
export const SKILL: { id: string; path: Path; name: string; cost: number; text: string }[] = [
  { id: 'flow', path: 'ninjutsu', name: 'Even breath', cost: 1, text: 'Jutsu cost 15% less chakra' }, { id: 'study', path: 'ninjutsu', name: 'Repetition', cost: 1, text: 'Practice counts for half as much again' }, { id: 'fast', path: 'ninjutsu', name: 'Quick hands', cost: 2, text: 'Jutsu are ready again 25% sooner' }, { id: 'wide', path: 'ninjutsu', name: 'Deep well', cost: 2, text: 'Every jutsu is 15% larger' }, { id: 'echo', path: 'ninjutsu', name: 'Echo', cost: 3, text: 'A woven jutsu is released twice, the second at half power' },
  { id: 'edge', path: 'sword', name: 'Keen edge', cost: 1, text: 'Sword does 12% more damage' }, { id: 'reach', path: 'sword', name: 'Long step', cost: 1, text: 'Sword reaches a third further' }, { id: 'drink', path: 'sword', name: 'Borrowed breath', cost: 2, text: 'Each sword hit returns 3 chakra' }, { id: 'heavy', path: 'sword', name: 'Falling tree', cost: 2, text: 'The third blow does 50% more' }, { id: 'riposte', path: 'sword', name: 'Riposte', cost: 3, text: 'A blocked sword hurts whoever swung it' },
  { id: 'soft', path: 'stealth', name: 'Soft feet', cost: 1, text: 'Seen from 30% less far away' }, { id: 'fan', path: 'stealth', name: 'Three knives', cost: 1, text: 'One throw sends three kunai' }, { id: 'light', path: 'stealth', name: 'Light body', cost: 2, text: 'Body flicker and substitution cost half' }, { id: 'ambush', path: 'stealth', name: 'From nowhere', cost: 2, text: 'Ambushes do 40% more' }, { id: 'quiet', path: 'stealth', name: 'No sound', cost: 3, text: 'An ambush alerts nobody else' },
];
export const has = (h: Hero, id: string) => h.skills.includes(id);
export const canSkill = (h: Hero, id: string) => { const s = SKILL.find(q => q.id === id)!, line = SKILL.filter(q => q.path === s.path), i = line.indexOf(s); return !has(h, id) && h.skillPoints >= s.cost && (i === 0 || has(h, line[i - 1].id)); };
export function takeSkill(h: Hero, id: string) { if (!canSkill(h, id)) return false; h.skillPoints -= SKILL.find(q => q.id === id)!.cost; h.skills.push(id); return true; }
/** What a hero brings to a hand-sign duel. Small on purpose: signs decide it. */
export const duelist = (h: Hero): { book: Jutsu[]; bonus: number; edge: Record<string, number> } => ({ book: [...CLASSIC, ...JUTSU.filter(j => (j.form === 'dragon' || j.form === 'flock') && h.jutsu.includes(j.id)).map(j => j.id === 'phoenix' ? { ...j, damage: 20 } : j)], bonus: Math.min(20, h.level), edge: Object.fromEntries(h.jutsu.map(id => [id, 1 + (rank(h, id) - 1) * 0.05])) });
export interface Contract { kind: 'hunt' | 'steal' | 'courier' | 'captain'; region: number; n: number; reward: number; xp: number; step: number; count: number; left?: number; title: string }
export { QUESTS };
export type { Quest, Step };
export const quest = (id: string) => QUESTS.find(q => q.id === id)!;
export function newHero(nature: Nature): Hero {
  const p = PATHS[nature], stats: Record<Stat, number> = { body: 1, spirit: 1, blade: 1, speed: 1, endurance: 1 }; stats[p.stat] += 2;
  const h: Hero = { v: 1, nature, level: 1, xp: 0, points: 0, stats, toil: 0, hp: 0, chakra: 0, ryo: 40, pills: 3, kunai: 12, sword: 0, armour: 0, jutsu: [p.jutsu], slots: [p.jutsu], practice: {}, skills: [], skillPoints: 0, secrets: {}, scraps: [], regions: REGIONS.map((r, i) => { const owner = OWN[r.key] ?? 'rogue'; return { owner, guards: owner === 'you' ? 2 : 1 + Math.ceil(threat(i) / 2) }; }), heat: { ember: 0, dune: 0 }, quests: {}, contract: null, contracts: 0, track: 'road', clock: 9.5, pay: 0, war: 0, raid: null, pos: [REGIONS[HOME].x + 0.2, REGIONS[HOME].z + 2.7], kills: 0, won: false, flags: {}, trust: {}, log: [] };
  h.hp = maxHp(h); h.chakra = maxChakra(h); return h;
}
const held = (h: Hero, t: string) => h.regions.filter((r, i) => r.owner === 'you' && REGIONS[i].terrain === t).length;
export const owned = (h: Hero, f: Faction = 'you') => h.regions.flatMap((r, i) => r.owner === f ? [i] : []);
export const maxHp = (h: Hero) => 80 + h.level * 12 + h.stats.body * 14;
export const maxChakra = (h: Hero) => 60 + h.level * 5 + h.stats.spirit * 12 + held(h, 'forest') * 5;
/** Stamina pays for physical effort, as chakra pays for jutsu. */
export const maxStamina = (h: Hero) => 92 + h.level * 2 + h.stats.endurance * 10;
export const EFFORT = { dodge: 17, flicker: 9, blow: 6, heavy: 11, block: 13, guard: 5, climb: 13, leap: 3, run: 4, /** Refill each second. */ rest: 26, /** Seconds before it starts to refill. */ pause: 0.7, /** Share needed to get your breath back. */ breath: 0.35 } as const;
export const toilNeed = (h: Hero) => 500 + h.stats.endurance * 260;
/** Hard work makes a body that lasts longer. */
export function exert(h: Hero, spent: number): RpgEvent[] { h.toil += spent; if (h.toil < toilNeed(h)) return []; h.toil -= toilNeed(h); h.stats.endurance++; return [{ type: 'endured', n: h.stats.endurance }]; }
export const bladeDamage = (h: Hero) => Math.round((9 + h.level * 1.6 + h.stats.blade * 2.6 + h.sword * 6) * (1 + held(h, 'mountain') * 0.05) * (h.skills.includes('edge') ? 1.12 : 1));
export const jutsuPower = (h: Hero, id: string) => { const j = JUTSU.find(q => q.id === id)!; return Math.round((j.damage + 6) * (1 + h.level * 0.07 + h.stats.spirit * 0.08) * (j.nature === h.nature && !j.plain ? 1.2 : 1) * (1 + (rank(h, id) - 1) * 0.18)); };
export const jutsuCost = (h: Hero, id: string, woven: boolean) => { const c = Math.round(JUTSU.find(q => q.id === id)!.chakra * (h.skills.includes('flow') ? 0.85 : 1)); return woven ? Math.round(c * 0.5) : c; };
export const runSpeed = (h: Hero) => 1 + h.stats.speed * 0.045;
export const taken = (h: Hero, dmg: number) => Math.max(1, Math.round(dmg * (1 - h.armour * 0.16)));
export const xpNeed = (level: number) => Math.round(60 + 45 * Math.pow(level, 1.45));
export const income = (h: Hero) => owned(h).reduce((s, i) => s + ({ village: 14, field: 10, forest: 6, mountain: 5 })[REGIONS[i].terrain], 0) + (h.flags.tomo === 'home' ? 8 : 0);
export function gainXp(h: Hero, n: number): RpgEvent[] { const e: RpgEvent[] = []; h.xp += n; while (h.xp >= xpNeed(h.level)) { h.xp -= xpNeed(h.level); h.level++; h.points += 2; h.skillPoints++; h.hp = maxHp(h); h.chakra = maxChakra(h); e.push({ type: 'level', level: h.level }); } return e; }
export function train(h: Hero, s: Stat) { if (h.points < 1) return false; h.points--; h.stats[s]++; if (s === 'body') h.hp += 14; if (s === 'spirit') h.chakra += 12; return true; }
export function buy(h: Hero, what: 'pill' | 'kunai' | 'sword' | 'armour') {
  const cost = price(h, what); if (cost === null || h.ryo < cost) return false; h.ryo -= cost; if (what === 'pill') h.pills++; if (what === 'kunai') h.kunai += 6; if (what === 'sword') h.sword++; if (what === 'armour') h.armour++; return true;
}
export const price = (h: Hero, w: 'pill' | 'kunai' | 'sword' | 'armour') => w === 'pill' ? 15 : w === 'kunai' ? 12 : w === 'sword' ? SWORDS[h.sword + 1]?.cost ?? null : ARMOUR[h.armour + 1]?.cost ?? null;
export const guardCost = (h: Hero, id: number) => 20 + h.regions[id].guards * 10;
export function hireGuard(h: Hero, id: number) { const r = h.regions[id]; if (r.owner !== 'you' || r.guards >= 6 || h.ryo < guardCost(h, id)) return false; h.ryo -= guardCost(h, id); r.guards++; return true; }
export function capture(h: Hero, id: number) { h.regions[id] = { owner: 'you', guards: 2 }; if (h.raid?.region === id) h.raid = null; }
export const foeStats = (level: number, kind: 'guard' | 'caster' | 'captain') => ({ hp: Math.round((26 + level * 13) * (kind === 'captain' ? 3.4 : kind === 'caster' ? 0.8 : 1)), dmg: Math.round((5 + level * 2.4) * (kind === 'captain' ? 1.45 : 1)), xp: Math.round((9 + level * 5) * (kind === 'captain' ? 4 : 1)), ryo: Math.round((3 + level * 2) * (kind === 'captain' ? 5 : 1)) });
const PAY = 90, WAR = 75, RAID = 110;
/** Advances income and the war. `here` is the region the player stands in; a raid there is fought for real. */
export function tick(h: Hero, dt: number, rng: Rng, here: number): RpgEvent[] {
  const e: RpgEvent[] = []; h.clock = (h.clock + dt / 40) % 24; h.pay += dt; if (h.pay >= PAY) { h.pay -= PAY; const ryo = income(h); h.ryo += ryo; if (ryo) e.push({ type: 'pay', ryo }); }
  if (h.raid) { if (h.raid.region !== here) h.raid.left -= dt; if (h.raid.left <= 0) { const r = h.raid, g = h.regions[r.region]; h.raid = null; if (rng() < 0.12 + g.guards * 0.14) { g.guards = Math.max(1, g.guards - 1); e.push({ type: 'held', region: r.region }); } else { h.regions[r.region] = { owner: r.by, guards: 2 }; e.push({ type: 'lost', region: r.region, by: r.by }); } } return e; }
  h.war += dt; if (h.war < WAR) return e; h.war = 0; const by = rng() < (h.flags.dune === 'broken' ? 0.3 : 0.5) ? 'ember' : 'dune', mine = owned(h, by); if (!mine.length || h.won) return e;
  const edge = mine.flatMap(i => ADJ[i]).filter(i => h.regions[i].owner !== by && i !== HOME); if (!edge.length) return e; const id = edge[Math.floor(rng() * edge.length)], r = h.regions[id];
  if (r.owner === 'you') { if (by === 'dune' && h.flags.dune === 'pact') return e; if (h.level < 3 && owned(h).length < 3) return e; h.raid = { region: id, by, left: RAID + (h.flags.tomo === 'runner' ? 45 : 0) }; e.push({ type: 'raid', raid: h.raid }); return e; }
  if (rng() < 0.42 - r.guards * 0.05) { const from = r.owner; h.regions[id] = { owner: by, guards: 2 }; e.push({ type: 'took', region: id, by, from }); } else r.guards = Math.min(6, r.guards + 1); return e;
}
export const nextQuest = (h: Hero, giver?: string) => { const i = QUESTS.findIndex(q => h.quests[q.id] !== 'done' && holds(q.when, h)); const q = QUESTS[i]; return q && (!giver || q.giver === giver) ? q : null; };
export const step = (h: Hero, q: Quest): Step | null => { const s = h.quests[q.id]; return !s || s === 'done' ? null : q.steps[s.step] ?? null; };
/** Moves the current quest on when something it wants has happened. Returns true when a step completes. */
export function advance(h: Hero, q: Quest, what: { t: Step['t']; region?: number; npc?: string }): boolean {
  const s = h.quests[q.id], st = step(h, q); if (!s || s === 'done' || !st || st.t !== what.t) return false;
  if ('region' in st && what.region !== byKey(st.region)) return false; if (st.t === 'talk' && what.npc !== st.npc) return false; if (st.t === 'hold' && owned(h).length < st.n) return false;
  if (st.t === 'kill' || st.t === 'get') { s.count++; if (s.count < st.n) return false; } s.step++; s.count = 0; delete s.left; const n = step(h, q); if (n?.t === 'go' && n.time) s.left = n.time; return true;
}
export function accept(h: Hero, q: Quest) { h.quests[q.id] = { step: 0, count: 0 }; const f = q.steps[0]; if (f.t === 'go' && f.time) (h.quests[q.id] as QuestState).left = f.time; h.track = q.id; }
export function finish(h: Hero, q: Quest): RpgEvent[] { h.quests[q.id] = 'done'; h.ryo += q.ryo; if (q.learn) learn(h, q.learn); if (q.ending) h.won = true; h.track = ''; return gainXp(h, q.xp); }
export function offerContract(h: Hero, rng: Rng, names: (id: number) => string): Contract {
  const pool = REGIONS.map(r => r.id).filter(i => h.regions[i].owner !== 'you' && threat(i) <= Math.max(2, Math.ceil(h.level / 2) + 1)), region = pool[Math.floor(rng() * pool.length)] ?? byKey('old-wall'), t = threat(region), kind = (['hunt', 'steal', 'courier', 'captain'] as const)[Math.floor(rng() * 4)], n = kind === 'hunt' ? 3 + Math.floor(rng() * 3) : kind === 'steal' ? 3 : 1, r = REGIONS[region], o = REGIONS[HOME], far = Math.hypot(r.x - o.x, r.z - o.z);
  const title = { hunt: `Defeat ${n} ninja at ${names(region)}`, steal: `Recover ${n} supply crates at ${names(region)}`, courier: `Run a message to ${names(region)}`, captain: `Defeat the captain at ${names(region)}` }[kind];
  return { kind, region, n, title, step: 0, count: 0, reward: 30 + t * 18 + (kind === 'captain' ? 40 : 0), xp: 35 + t * 22, left: kind === 'courier' ? Math.round(14 + far * 0.5) : undefined };
}
/** Applies what a story choice does to the hero and the clan. */
export function apply(h: Hero, e: Effect | undefined): RpgEvent[] { if (!e) return []; Object.assign(h.flags, e.set); for (const [k, v] of Object.entries(e.trust ?? {})) h.trust[k] = (h.trust[k] ?? 0) + v; if (e.ryo) h.ryo = Math.max(0, h.ryo + e.ryo); if (e.guards) for (const i of owned(h)) h.regions[i].guards = Math.max(1, Math.min(6, h.regions[i].guards + e.guards)); return e.xp ? gainXp(h, e.xp) : []; }
/** Reads a save. Games from before the story had memory pick up as if the kinder choices were made. */
export const load = (d: unknown): Hero | null => { const h = d as Hero; if (!h || h.v !== 1 || !Array.isArray(h.regions) || h.regions.length !== REGIONS.length || !Array.isArray(h.jutsu)) return null; if (!h.flags) { h.flags = {}; h.trust = {}; h.log = []; h.quests.bridge = 'done'; const past: [string, Record<string, Flag>][] = [['bridge', { looked: true, promise: true }], ['banner', { tomo: 'runner' }], ['scrolls', { slip: 'hidden' }], ['mask', { truth: 'told' }], ['dune', { dune: 'pact' }], ['ember', { akane: 'pact' }]]; for (const [q, f] of past) if (h.quests[q] === 'done') Object.assign(h.flags, f); } if (!h.slots) { h.slots = h.jutsu.slice(0, 6); h.practice = {}; h.skills = []; h.skillPoints = h.level - 1; h.secrets = {}; h.scraps = []; } h.stats.endurance ??= 1; h.toil ??= 0; return h; };
