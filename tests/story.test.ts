import { describe, expect, it } from 'vitest';
import * as R from '../src/core/rpg.ts';
import { REGIONS } from '../src/core/map.ts';
import { JUTSU } from '../src/core/content.ts';
import { CAST, CHAPTERS, ENDING, QUESTS, VILLAGERS, offered, regard, spoken, type Choice, type Flag, type Line, type Scene, type When } from '../src/story/index.ts';
const scenes = (): [string, Scene][] => QUESTS.flatMap(q => [[q.id, q.intro] as [string, Scene], ...q.steps.flatMap((s, i) => s.done ? [[`${q.id}:${i}`, s.done] as [string, Scene]] : [])]);
const linesOf = (s: Scene): Line[] => [...s.lines, ...(s.then ?? []), ...(s.choices ?? []).flatMap(c => c.say ?? [])];
const everyLine = () => [...scenes().flatMap(([, s]) => linesOf(s)), ...QUESTS.flatMap(q => q.note), ...ENDING, ...VILLAGERS, ...Object.values(CAST).flatMap(p => [...(p.about ?? []), ...(p.idle ?? [])])];
/** Plays the whole story, letting `pick` answer every choice. */
export function playthrough(pick: (id: string, c: Choice[]) => number) {
  const h = R.newHero('fire'), seen: string[] = [], act = (id: string, s: Scene | undefined, by = '') => { if (!s) return; seen.push(...spoken(s.lines, h, by).map(l => l.say)); const c = offered(s, h); if (c.length) { const o = c[pick(id, c) % c.length]; R.apply(h, o.do); seen.push(...spoken(o.say, h, by).map(l => l.say)); } seen.push(...spoken(s.then, h, by).map(l => l.say)); };
  for (let guard = 0; guard < 60; guard++) { const q = R.nextQuest(h); if (!q) break; act(q.id, q.intro, q.giver); R.accept(h, q); for (let g = 0; g < 60 && R.step(h, q); g++) { const s = R.step(h, q)!, i = q.steps.indexOf(s), region = 'region' in s ? R.byKey(s.region) : undefined; if (s.t === 'take') R.capture(h, region!); if (s.t === 'hold') for (let k = 0; R.owned(h).length < s.n; k++) R.capture(h, k); if (R.advance(h, q, { t: s.t, region, npc: s.t === 'talk' ? s.npc : undefined })) act(`${q.id}:${i}`, s.done, s.t === 'talk' ? s.npc : ''); } R.finish(h, q); h.log.push(...spoken(q.note, h).map(l => l.say)); }
  return { h, seen, end: spoken(ENDING, h).map(l => l.say) };
}
describe('story', () => {
  it('has chapters in order with unique mission names', () => { expect(CHAPTERS.map(c => c.order)).toEqual(CHAPTERS.map((_, i) => i)); expect(new Set(QUESTS.map(q => q.id)).size).toBe(QUESTS.length); expect(QUESTS.filter(q => q.ending).length).toBe(1); });
  it('only names people, places and jutsu that exist', () => {
    const places = REGIONS.map(r => r.key); for (const q of QUESTS) { expect(q.auto || (q.giver && CAST[q.giver]?.home), q.id).toBeTruthy(); if (q.learn) expect(JUTSU.some(j => j.id === q.learn)).toBe(true); for (const s of q.steps) { if ('region' in s) expect(places).toContain(s.region); if (s.t === 'talk') expect(CAST[s.npc]?.home).toBeDefined(); if (s.t === 'duel') { expect(CAST[s.cast]).toBeDefined(); if (s.reveal) expect(CAST[s.reveal]).toBeDefined(); } for (const k of s.with ?? []) expect(CAST[k]).toBeDefined(); if (s.meet) expect(CAST[s.meet.cast]).toBeDefined(); } }
    for (const l of everyLine()) if (typeof l !== 'string' && l.who) expect(CAST[l.who], l.say).toBeDefined();
  });
  it('only asks about things a choice can set', () => {
    const can = new Map<string, Set<Flag>>(); for (const [, s] of scenes()) for (const c of s.choices ?? []) for (const [k, v] of Object.entries(c.do?.set ?? {})) can.set(k, (can.get(k) ?? new Set()).add(v));
    const check = (w?: When) => { for (const [k, v] of Object.entries(w?.flag ?? {})) expect(can.get(k)?.has(v), `${k}=${v}`).toBe(true); if (w?.done) expect(QUESTS.some(q => q.id === w.done), w.done).toBe(true); };
    everyLine().forEach(l => typeof l === 'string' || check(l.when)); scenes().forEach(([, s]) => s.choices?.forEach(c => check(c.when))); QUESTS.forEach(q => check(q.when)); Object.values(CAST).forEach(p => check(p.when));
  });
  it('keeps every line short enough to read in one breath', () => { for (const l of everyLine()) expect((typeof l === 'string' ? l : l.say).length).toBeLessThan(260); });
  it('reaches the ending whatever is chosen, and remembers it', () => {
    const ends = new Set<string>(); for (let n = 0; n < 3; n++) { const p = playthrough(() => n); expect(p.h.won).toBe(true); expect(R.nextQuest(p.h)).toBeNull(); expect(p.h.log.length).toBeGreaterThan(9); expect(p.end.length).toBeGreaterThan(3); ends.add(p.end.join()); } expect(ends.size).toBeGreaterThan(1);
  });
  it('pays off the choices made on the first night', () => { const a = playthrough(() => 0), b = playthrough(() => 1); expect(a.seen.some(t => t.includes('You turned round'))).toBe(true); expect(b.seen.some(t => t.includes('You did not turn round'))).toBe(true); expect(b.seen.some(t => t.includes('You are late'))).toBe(true); expect(a.seen.some(t => t.includes('You are late'))).toBe(false); });
  it('lets choices change the war', () => {
    const h = R.newHero('fire'); h.level = 5; for (const k of ['ferry-fields', 'whisper-pines', 'moonshade', 'old-wall', 'reedmill']) R.capture(h, R.byKey(k)); h.flags.dune = 'pact'; let dune = 0; for (let i = 0; i < 4000; i++) for (const e of R.tick(h, 1, Math.random, R.HOME)) if (e.type === 'raid' && e.raid.by === 'dune') dune++; expect(dune).toBe(0);
    const g = R.newHero('fire'), pay = R.income(g); R.apply(g, { set: { tomo: 'home' } }); expect(R.income(g)).toBe(pay + 8); R.apply(g, { guards: 1, ryo: -9999, trust: { suzu: 2 } }); expect(g.regions[R.HOME].guards).toBe(3); expect(g.ryo).toBe(0); expect(regard(g.trust.suzu)).toBe('Trusts you');
  });
  it('opens saves made before the story had memory', () => { const h = JSON.parse(JSON.stringify(R.newHero('fire'))); delete h.flags; delete h.trust; delete h.log; h.quests = { road: 'done', banner: 'done' }; const l = R.load(h)!; expect(l.flags.tomo).toBe('runner'); expect(R.nextQuest(l)!.id).toBe('letter'); });
});
