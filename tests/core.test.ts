import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game.ts';
import { ADJ, REGIONS, isRim, isLakeside } from '../src/core/map.ts';
import { chooseAttack, chooseDraft, kugutsuLateFade, shouldFade } from '../src/core/ai.ts';
import { makeRng } from '../src/core/rng.ts';
import { Duel, DuelMind, SKILLS, DUEL, matching } from '../src/core/duel.ts';
import { BEATS, JUTSU, CLANS, STYLES, type Sign } from '../src/core/content.ts';

const mk = (n = 2, seed = 1) => { const g = new Game({ players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true })), seed }); g.start(); return g; };
const force = (g: Game, clan: any, style: any, hand = 10) => { g.me.active = { clan, style, hand, turns: 1 }; g.phase = 'attack'; };
function check(g: Game) {
  g.regions.forEach(r => { expect(r.squads).toBeGreaterThanOrEqual(0); expect(r.holder === null).toBe(r.squads === 0); });
  g.players.forEach(p => { expect(p.ryo).toBeGreaterThanOrEqual(0); if (p.active) expect(p.active.hand).toBeGreaterThanOrEqual(0); });
}
export function play(g: Game) {
  let guard = 0; const fades = g.players.map(() => 0);
  while (g.phase !== 'over') {
    if (guard++ > 3000) throw new Error('stuck');
    if (g.phase === 'draft') g.draft(chooseDraft(g));
    else if (g.phase === 'attack') {
      if (shouldFade(g)) { fades[g.current]++; g.fade(); check(g); continue; }
      const a = chooseAttack(g);
      if (a === null) g.endAttacks();
      else if (g.attack(a) === 'duel') g.resolveDuel(g.rng() < g.autoDuelChance(1));
    } else if (kugutsuLateFade(g)) { fades[g.current]++; g.fade(); } else g.endTurn();
    check(g);
  }
  return fades;
}
describe('map', () => {
  it('is connected, symmetric, with a rim and a lake shore', () => {
    ADJ.forEach((a, i) => { expect(a.length).toBeGreaterThanOrEqual(2); a.forEach(b => expect(ADJ[b]).toContain(i)); });
    const seen = new Set([0]), q = [0]; while (q.length) for (const n of ADJ[q.pop()!]) if (!seen.has(n)) { seen.add(n); q.push(n); }
    expect(seen.size).toBe(REGIONS.length);
    expect(REGIONS.filter(r => isRim(r.id)).length).toBeGreaterThan(8);
    expect(REGIONS.filter(r => isLakeside(r.id)).length).toBeGreaterThanOrEqual(4);
  });
});
describe('conquest', () => {
  it('charges terrain, defenders and clan modifiers', () => {
    const g = mk(); force(g, 'shirai', 'summoning');
    expect(g.cost(5)).toBe(2); expect(g.cost(0)).toBe(3); expect(g.cost(1)).toBe(3);
    force(g, 'hayate', 'summoning'); expect(g.cost(0)).toBe(1);
    force(g, 'inukai', 'fire'); expect(g.cost(1)).toBe(1); expect(g.cost(5)).toBe(1);
    force(g, 'shirai', 'lightning'); expect(g.cost(0)).toBe(1); g.attack(0); expect(g.cost(5)).toBe(2);
  });
  it('enters from the rim, then only next door unless wind or water', () => {
    const g = mk(); force(g, 'shirai', 'summoning');
    expect(g.reachable(7)).toBe(false); g.attack(0);
    REGIONS.forEach(r => expect(g.reachable(r.id)).toBe(ADJ[0].includes(r.id)));
    force(g, 'shirai', 'wind'); expect(g.reachable(18)).toBe(true);
  });
  it('sends survivors home and loses one squad, except for medics', () => {
    for (const [c, back] of [['kurogane', 2], ['shirai', 3]] as const) {
      const g = mk(); g.players[1].active = { clan: c, style: 'summoning', hand: 0, turns: 1 };
      g.regions[5] = { holder: { player: 1, faded: false }, squads: 3 };
      force(g, 'moriya', 'summoning', 12); g.attack(5);
      expect(g.players[1].active!.hand).toBe(back);
    }
  });
  it('allows one duel, then ends the attack', () => {
    const g = mk(); force(g, 'shirai', 'summoning', 1);
    expect(g.attackOption(0)).toMatchObject({ kind: 'duel', short: 2 });
    expect(g.attack(0)).toBe('duel'); expect(() => g.endAttacks()).toThrow(); g.resolveDuel(true);
    expect(g.regions[0].squads).toBe(1); expect(g.phase).toBe('redeploy');
  });
  it('fades: keeps one squad per region, scores, and drops the older legend', () => {
    const g = mk(); force(g, 'shirai', 'summoning'); g.regions[3] = { holder: { player: 0, faded: true }, squads: 1 };
    g.regions[5] = { holder: { player: 0, faded: false }, squads: 3 }; const ryo = g.players[0].ryo; g.fade();
    expect(g.regions[3].holder).toBeNull(); expect(g.regions[5]).toEqual({ holder: { player: 0, faded: true }, squads: 1 }); expect(g.players[0].ryo).toBe(ryo + 1);
  });
  it('charges and collects ryo in the draft', () => {
    const g = mk(); g.draft(2); expect(g.players[0].ryo).toBe(3); expect(g.offers.slice(0, 2).map(o => o.ryo)).toEqual([1, 1]); expect(g.offers.length).toBe(5);
    expect(new Set(g.offers.map(o => o.clan)).size).toBe(5);
  });
});
describe('full games', () => {
  it('300 computer games finish legally and stay balanced', () => {
    const first = [0, 0, 0, 0, 0], ryo: number[] = []; let fades = 0, margin = 0;
    const won: Record<string, number[]> = {};
    for (let s = 0; s < 300; s++) {
      const n = s % 2 ? 3 : 2, g = mk(n, s + 7);
      const used: [number, string][] = []; g.listener = e => { if (e.type === 'draft') used.push([e.player, e.clan], [e.player, e.style]); };
      fades += play(g).reduce((a, b) => a + b, 0) / n; const r = g.ranking();
      first[n === 2 ? r[0] : 2 + r[0]]++; ryo.push(g.players[r[0]].ryo); margin += g.players[r[0]].ryo - g.players[r[1]].ryo;
      used.forEach(([p, k]) => (won[k] ??= []).push(p === r[0] ? n / 2 : 0));
    }
    const rate = Object.fromEntries(Object.entries(won).map(([k, v]) => [k, (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) + ' n' + v.length]));
    console.log({ first, fades: fades / 300, avg: ryo.reduce((a, b) => a + b) / 300, margin: margin / 300, rate });
    expect(first[0] / 150).toBeGreaterThan(0.33); expect(first[0] / 150).toBeLessThan(0.67);
  }, 60000);
});
describe('duel', () => {
  const type = (d: Duel, who: 0 | 1, signs: Sign[]) => { for (const s of signs) { while (!d.canSign(who)) d.step(0.01); d.sign(who, s); } };
  const J = (id: string) => JUTSU.find(j => j.id === id)!;
  it('has a full nature cycle and no sequence hiding inside another', () => {
    let n = 'fire' as keyof typeof BEATS; const s = new Set(); for (let i = 0; i < 5; i++) { s.add(n); n = BEATS[n]; } expect(s.size).toBe(5);
    JUTSU.forEach(j => expect(matching(j.signs)).toEqual([j]));
  });
  it('lands a jutsu after its travel time, halved by guard', () => {
    const d = new Duel({ short: 1 }); type(d, 0, J('ember').signs); d.step(DUEL.travel + 0.01); expect(d.f[1].hp).toBe(45);
    const e = new Duel({ short: 1 }); type(e, 0, J('ember').signs); e.guard(1, true); e.step(DUEL.travel + 0.01); expect(e.f[1].hp).toBe(52);
  });
  it('lets the stronger nature cancel and hit back', () => {
    const d = new Duel({ short: 1 }); type(d, 1, ['tiger', 'monkey']); type(d, 0, J('ember').signs); type(d, 1, ['ram']);
    expect(d.f[1].incoming).toBeNull(); d.step(DUEL.travel + 0.01); expect(d.f[1].hp).toBe(60); expect(d.f[0].hp).toBe(48);
  });
  it('fizzles unknown signs, limits speed, weakens repeats', () => {
    const d = new Duel({ short: 1 }); expect(d.sign(0, 'ram')).toBe(true); expect(d.f[0].seq).toEqual([]); expect(d.sign(0, 'snake')).toBe(false);
    const e = new Duel({ short: 1 }); type(e, 0, J('ember').signs); e.step(1); type(e, 0, J('ember').signs); e.step(1); expect(e.f[1].hp).toBe(37);
  });
  it('gives time to answer a Great Fireball once it is recognisable', () => {
    const left = 3 * SKILLS.fair.tempo + DUEL.travel - 2 * DUEL.minInterval; expect(left).toBeGreaterThan(1.5);
  });
  it('computer duels always end and skill matters', () => {
    const run = (a: any, b: any) => { let w = 0; for (let s = 0; s < 300; s++) { const r = makeRng(s), d = new Duel({ short: 1 }), m = [new DuelMind(0, a, r), new DuelMind(1, b, r)]; while (!d.over) { d.step(1 / 60); m[0].update(d); m[1].update(d); d.drain(); } if (d.winner === 0) w++; } return w / 300; };
    const even = run(SKILLS.fair, SKILLS.fair), up = run(SKILLS.fierce, SKILLS.calm); console.log({ even, up });
    expect(even).toBeGreaterThan(0.35); expect(even).toBeLessThan(0.65); expect(up).toBeGreaterThan(0.75);
  });
});

describe('saving', () => {
  it('continues a saved game exactly where it stopped', () => {
    const g = new Game({ players: [{ name: 'a', ai: true }, { name: 'b', ai: true }], seed: 5 }); g.start();
    const play = (x: Game, turns: number) => { let n = 0; while (x.phase !== 'over' && n < turns) { if (x.phase === 'draft') x.draft(chooseDraft(x)); else if (x.phase === 'attack') { const a = shouldFade(x) ? null : chooseAttack(x); if (shouldFade(x)) { x.fade(); n++; } else if (a === null) x.endAttacks(); else if (x.attack(a) === 'duel') x.resolveDuel(true); } else { x.endTurn(); n++; } } };
    play(g, 5); const text = JSON.stringify(g.toJSON()), h = Game.load(JSON.parse(text), 9); expect(JSON.stringify(h.toJSON())).toBe(text);
    play(h, 100); expect(h.phase).toBe('over'); expect(JSON.stringify(g.toJSON())).toBe(text);
  });
});
