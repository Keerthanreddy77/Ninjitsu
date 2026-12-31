import { describe, expect, it } from 'vitest';
import * as R from '../src/core/rpg.ts';
import { makeRng } from '../src/core/rng.ts';
import { JUTSU } from '../src/core/content.ts';
import { REGIONS } from '../src/core/map.ts';
describe('open world rules', () => {
  it('starts at home with one region and both rivals alive', () => { const h = R.newHero('fire'); expect(R.owned(h)).toEqual([R.HOME]); expect(R.owned(h, 'ember').length).toBeGreaterThan(3); expect(h.hp).toBe(R.maxHp(h)); expect(h.jutsu).toEqual(['ember']); });
  it('levels up, carries spare experience and grants points', () => { const h = R.newHero('water'), e = R.gainXp(h, R.xpNeed(1) + R.xpNeed(2) + 5); expect(e.length).toBe(2); expect(h.level).toBe(3); expect(h.xp).toBe(5); expect(h.points).toBe(4); const m = R.maxHp(h); R.train(h, 'body'); expect(R.maxHp(h)).toBe(m + 14); });
  it('charges for goods and refuses what you cannot afford', () => { const h = R.newHero('wind'); expect(R.buy(h, 'sword')).toBe(false); h.ryo = 2000; for (let i = 0; i < 3; i++) expect(R.buy(h, 'sword')).toBe(true); expect(R.buy(h, 'sword')).toBe(false); expect(R.learn(h, 'fireball')).toBe(true); expect(R.learn(h, 'fireball')).toBe(false); });
  it('pays income and rewards terrain', () => { const h = R.newHero('earth'), before = h.ryo; const e = R.tick(h, 91, () => 0.99, R.HOME); expect(e[0]).toEqual({ type: 'pay', ryo: 14 }); expect(h.ryo).toBe(before + 14); const c = R.maxChakra(h); R.capture(h, R.byKey('whisper-pines')); expect(R.maxChakra(h)).toBe(c + 5); });
  it('raids can be lost or held, and never take the home village', () => {
    let raids = 0, lost = 0, kept = 0; for (let s = 0; s < 20; s++) { const h = R.newHero('fire'), r = makeRng(s); h.level = 5; for (const k of ['ferry-fields', 'whisper-pines', 'moonshade', 'old-wall', 'drum-fields']) R.capture(h, R.byKey(k)); for (let i = 0; i < 1500; i++) for (const e of R.tick(h, 1, r, R.HOME)) { if (e.type === 'raid') raids++; if (e.type === 'lost') lost++; if (e.type === 'held') kept++; } expect(h.regions[R.HOME].owner).toBe('you'); h.regions.forEach(g => expect(g.guards).toBeGreaterThan(0)); }
    expect(raids).toBeGreaterThan(20); expect(lost).toBeGreaterThan(5); expect(kept).toBeGreaterThan(5);
  });
  it('a raid waits while you defend it in person', () => { const h = R.newHero('fire'); R.capture(h, 11); h.raid = { region: 11, by: 'dune', left: 5 }; R.tick(h, 60, () => 0.9, 11); expect(h.raid).not.toBeNull(); });
  it('every quest can be finished in order', () => {
    const h = R.newHero('lightning');
    for (const q of R.QUESTS) { expect(R.nextQuest(h)!.id).toBe(q.id); R.accept(h, q); for (let g = 0; g < 40 && R.step(h, q); g++) { const s = R.step(h, q)!; const region = 'region' in s ? R.byKey(s.region) : undefined; if (region !== undefined) expect(region).toBeGreaterThanOrEqual(0); if (s.t === 'take') R.capture(h, region!); if (s.t === 'hold') for (let i = 0; R.owned(h).length < s.n; i++) R.capture(h, i); R.advance(h, q, { t: s.t, region, npc: s.t === 'talk' ? s.npc : undefined }); } expect(R.step(h, q)).toBeNull(); R.finish(h, q); }
    expect(h.won).toBe(true); expect(R.nextQuest(h)).toBeNull(); expect(h.jutsu).toContain('lance');
  });
  it('offers contracts within reach and survives saving', () => { const h = R.newHero('fire'), r = makeRng(3); for (let i = 0; i < 60; i++) { const c = R.offerContract(h, r, id => REGIONS[id].key); expect(R.threat(c.region)).toBeLessThanOrEqual(2); expect(c.title).toContain(REGIONS[c.region].key); } expect(R.load(JSON.parse(JSON.stringify(h)))).toEqual(h); expect(R.load({})).toBeNull(); });
  it('knows field behaviour and growth for every jutsu', () => JUTSU.forEach(j => { expect(R.FIELD[j.id]).toBeDefined(); expect(R.GROWTH[j.id]).toBeDefined(); }));
});
