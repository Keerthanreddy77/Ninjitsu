import { describe, expect, it } from 'vitest';
import * as R from '../src/core/rpg.ts';
import { CLASSIC, JUTSU } from '../src/core/content.ts';
import { DUEL, Duel, matching } from '../src/core/duel.ts';
import { CAST, QUESTS, SCROLLS, SECRETS, type Scene } from '../src/story/index.ts';
import { sample } from '../src/core/map.ts';

const hero = () => R.newHero('fire');
describe('jutsu ranks', () => {
  it('has one jutsu for every run of signs, and none hides another', () => { for (const a of JUTSU) { expect(matching(a.signs).map(j => j.id)).toEqual([a.id]); for (const b of JUTSU) if (a !== b) expect(b.signs.slice(0, a.signs.length).join()).not.toBe(a.signs.join()); } });
  it('makes a practised fireball much bigger and stronger', () => {
    const h = hero(); R.learn(h, 'fireball'); const size = R.jutsuSize(h, 'fireball'), power = R.jutsuPower(h, 'fireball'); let ups = 0, last = size; for (let i = 0; i < 400; i++) for (const e of R.practise(h, 'fireball', 1)) { ups++; expect(e.type).toBe('rank'); expect(R.jutsuSize(h, 'fireball')).toBeGreaterThan(last); last = R.jutsuSize(h, 'fireball'); }
    expect(ups).toBe(4); expect(R.rank(h, 'fireball')).toBe(5); expect(R.jutsuSize(h, 'fireball') / size).toBeCloseTo(2.2); expect(R.jutsuPower(h, 'fireball') / power).toBeGreaterThan(1.6);
  });
  it('adds an effect at ranks three and five', () => { expect(R.traits('fireball', 2)).toEqual({}); expect(R.traits('fireball', 3).burn).toBeGreaterThan(0); expect(R.traits('fireball', 5)).toMatchObject({ again: true, burn: 5 }); });
  it('does not practise what is not known, and spends points only when it helps', () => { const h = hero(); expect(R.practise(h, 'dragon', 99)).toEqual([]); expect(h.practice.dragon).toBeUndefined(); expect(R.drill(h, 'ember')).toBeNull(); h.points = 1; expect(R.drill(h, 'ember')).toHaveLength(1); expect(h.points).toBe(0); expect(R.rank(h, 'ember')).toBe(2); });
  it('needs no level to learn anything', () => { const h = hero(); for (const j of JUTSU) R.learn(h, j.id); expect(h.level).toBe(1); expect(h.jutsu).toHaveLength(JUTSU.length); expect(h.slots).toHaveLength(6); });
  it('swaps keys without losing or doubling a jutsu', () => { const h = hero(); for (const j of JUTSU) R.learn(h, j.id); const a = h.slots[0], b = h.slots[3]; R.assign(h, a, 3); expect(h.slots[3]).toBe(a); expect(h.slots[0]).toBe(b); const spare = h.jutsu.find(j => !h.slots.includes(j))!; R.assign(h, spare, 1); expect(h.slots[1]).toBe(spare); expect(new Set(h.slots).size).toBe(6); });
});
describe('skills', () => {
  it('opens each path in order and charges for it', () => { const h = hero(); h.skillPoints = 2; expect(R.takeSkill(h, 'study')).toBe(false); expect(R.takeSkill(h, 'flow')).toBe(true); expect(R.jutsuCost(h, 'fireball', false)).toBe(34); expect(R.takeSkill(h, 'study')).toBe(true); expect(h.skillPoints).toBe(0); expect(R.takeSkill(h, 'edge')).toBe(false); });
  it('gives one point a level, so nobody can have everything soon', () => { const h = hero(); R.gainXp(h, 4000); expect(h.skillPoints).toBe(h.level - 1); expect(R.SKILL.reduce((s, k) => s + k.cost, 0)).toBeGreaterThan(20); });
});
describe('duels', () => {
  it('gives a small edge for level and practice', () => { const h = hero(); h.level = 40; h.practice.ember = 999; const d = R.duelist(h); expect(d.bonus).toBe(20); expect(d.edge.ember).toBeCloseTo(1.2); const g = new Duel({ short: 1, ...d }); expect(g.f[0].hp).toBe(DUEL.hp + 20); expect(g.f[1].hp).toBe(DUEL.hp); });
  it('lets a known dragon into a duel, but not into the opponent’s hands', () => { const h = hero(); expect(R.duelist(h).book).toEqual(CLASSIC); R.learn(h, 'dragon'); const g = new Duel({ short: 1, ...R.duelist(h) }); const cast = (who: 0 | 1) => { for (const s of JUTSU.find(j => j.id === 'dragon')!.signs) { for (let i = 0; i < 60; i++) g.step(1 / 100); g.sign(who, s); } return g.drain().some(e => e.type === 'launch' && e.jutsu.id === 'dragon'); }; expect(cast(0)).toBe(true); expect(cast(1)).toBe(false); });
});
describe('secrets', () => {
  const says = (s?: Scene) => s ? [...s.lines, ...(s.choices ?? []).flatMap(c => [c.text, ...(c.say ?? [])]), ...(s.then ?? [])] : [];
  it('gives every jutsu somebody or something to learn it from', () => { const from = new Set([...SECRETS.map(s => s.learn), ...QUESTS.map(q => q.learn)]); for (const j of JUTSU) expect(from.has(j.id), j.id).toBe(true); });
  it('has many kinds, each with its own name', () => { const hidden = SECRETS.filter(s => !s.lesson); expect(new Set(hidden.map(s => s.kind)).size).toBeGreaterThanOrEqual(9); expect(new Set(SECRETS.map(s => s.id)).size).toBe(SECRETS.length); expect(new Set(SECRETS.flatMap(s => s.steps.map(t => t.t))).size).toBeGreaterThanOrEqual(12); });
  for (const s of SECRETS) it(`is sound: ${s.id}`, () => {
    if (s.who) expect(CAST[s.who], s.who).toBeDefined(); if (s.learn) expect(JUTSU.some(j => j.id === s.learn)).toBe(true); expect(s.note.length).toBeGreaterThan(0); expect(s.rumour.length).toBeGreaterThan(10); if (!s.lesson && s.learn) expect(s.steps.some(t => t.t === 'cast' && t.id === s.learn), 'practises what it teaches').toBe(true);
    for (const l of [s.intro, ...s.steps.map(t => t.done)].flatMap(says)) { const say = typeof l === 'string' ? l : l.say, who = typeof l === 'string' ? '' : l.who; expect(say.length, say).toBeLessThan(260); if (who) expect(CAST[who], who).toBeDefined(); }
    for (const t of s.steps) { if (t.t === 'signs') expect(matching(t.signs)[0].id).toBe(s.learn); if (t.t === 'race') { let d = 0; for (let i = 1; i < t.path.length; i++) d += Math.hypot(t.path[i][0] - t.path[i - 1][0], t.path[i][1] - t.path[i - 1][1]); expect(d / t.secs, 'can be run at a good pace').toBeLessThan(3.4); } if (t.t === 'chase') expect(CAST[t.cast]).toBeDefined(); }
  });
  it('sets every flag it reads', () => { const all = JSON.stringify(SECRETS); for (const [, k] of all.matchAll(/"when":\{"flag":\{"(\w+)"/g)) expect(all).toContain(`"set":{"${k}"`); });
  it('hides scrolls on the map', () => { for (const s of SCROLLS) expect(Math.abs(s.at[0]) < 66 && Math.abs(s.at[1]) < 46, s.id).toBe(true); expect(SCROLLS.filter(s => sample(...s.at).id >= 0).length).toBeGreaterThan(6); });
});
describe('older saves', () => { it('keep their jutsu and gain what is new', () => { const h = hero() as unknown as Record<string, unknown>; h.level = 7; h.jutsu = ['ember', 'gale']; for (const k of ['slots', 'practice', 'skills', 'skillPoints', 'secrets', 'scraps']) delete h[k]; const n = R.load(JSON.parse(JSON.stringify(h)))!; expect(n.slots).toEqual(['ember', 'gale']); expect(n.skillPoints).toBe(6); expect(R.rank(n, 'gale')).toBe(1); }); });
describe('stamina', () => {
  it('grows by hard work as well as by points', () => { const h = hero(), a = R.maxStamina(h); expect(R.exert(h, R.toilNeed(h) - 1)).toEqual([]); expect(R.exert(h, 2)).toEqual([{ type: 'endured', n: 2 }]); expect(R.maxStamina(h)).toBeGreaterThan(a); h.points = 1; expect(R.train(h, 'endurance')).toBe(true); expect(h.stats.endurance).toBe(3); });
  it('gives an old save its endurance', () => { const h = hero() as unknown as { stats: Record<string, number>; toil?: number }; delete h.stats.endurance; delete h.toil; const g = R.load(JSON.parse(JSON.stringify(h)))!; expect(g.stats.endurance).toBe(1); expect(g.toil).toBe(0); });
});
