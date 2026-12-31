import type { Terrain } from './map.ts';
export type ClanId = 'kurogane' | 'hayate' | 'mizuno' | 'moriya' | 'kugutsu' | 'inukai' | 'kasumi' | 'shirai';
export type StyleId = 'fire' | 'water' | 'earth' | 'wind' | 'lightning' | 'trader' | 'summoning' | 'genjutsu';
export interface Clan { id: ClanId; squads: number; name: string; crest: string; text: string }
export interface Style { id: StyleId; squads: number; name: string; crest: string; text: string }
export const CLANS: Clan[] = [
  { id: 'kurogane', squads: 5, name: 'Kurogane', crest: '鉄', text: 'Every region you hold costs 1 more squad to take.' },
  { id: 'hayate', squads: 6, name: 'Hayate', crest: '疾', text: 'Mountains cost you 2 fewer squads.' },
  { id: 'mizuno', squads: 6, name: 'Mizuno', crest: '稲', text: '+1 ryo each turn for every rice field.' },
  { id: 'moriya', squads: 6, name: 'Moriya', crest: '森', text: '+1 ryo each turn for every forest.' },
  { id: 'kugutsu', squads: 5, name: 'Kugutsu', crest: '傀', text: 'May fade into legend at the end of a turn, after attacking.' },
  { id: 'inukai', squads: 6, name: 'Inukai', crest: '犬', text: 'Defended regions cost you 1 fewer squad.' },
  { id: 'kasumi', squads: 6, name: 'Kasumi', crest: '霞', text: '+1 ryo for every defended region you take this turn.' },
  { id: 'shirai', squads: 5, name: 'Shirai', crest: '癒', text: 'Medics: no squad is lost when a region is taken from you.' },
];
export const STYLES: Style[] = [
  { id: 'fire', squads: 4, name: 'Fire', crest: '火', text: 'Every attack costs 1 fewer squad.' },
  { id: 'water', squads: 4, name: 'Water', crest: '水', text: 'Cross the lake freely, and +1 ryo for every lakeside region.' },
  { id: 'earth', squads: 3, name: 'Earth', crest: '土', text: 'Every region you hold costs 1 more squad to take.' },
  { id: 'wind', squads: 5, name: 'Wind', crest: '風', text: 'Attack any region on the map, adjacent or not.' },
  { id: 'lightning', squads: 5, name: 'Lightning', crest: '雷', text: 'Your first attack each turn costs 2 fewer squads.' },
  { id: 'trader', squads: 4, name: 'Trade', crest: '商', text: 'Collect 7 extra ryo at the end of your first turn.' },
  { id: 'summoning', squads: 6, name: 'Summoning', crest: '召', text: 'Brings the most squads of any style.' },
  { id: 'genjutsu', squads: 5, name: 'Genjutsu', crest: '幻', text: 'Duel when up to 5 squads short, and enemies weave signs slower.' },
];
export const clan = (id: ClanId) => CLANS.find(c => c.id === id)!;
export const style = (id: StyleId) => STYLES.find(s => s.id === id)!;
export const TERRAIN_NAME: Record<Terrain, string> = { forest: 'Forest', mountain: 'Mountain', field: 'Rice fields', village: 'Village' };

export type Sign = 'snake' | 'ram' | 'monkey' | 'boar' | 'horse' | 'tiger';
export const SIGNS: { id: Sign; name: string; glyph: string; key: string }[] = [
  { id: 'snake', name: 'Snake', glyph: '巳', key: 'q' }, { id: 'ram', name: 'Ram', glyph: '未', key: 'w' }, { id: 'monkey', name: 'Monkey', glyph: '申', key: 'e' },
  { id: 'boar', name: 'Boar', glyph: '亥', key: 'a' }, { id: 'horse', name: 'Horse', glyph: '午', key: 's' }, { id: 'tiger', name: 'Tiger', glyph: '寅', key: 'd' },
];
export type Nature = 'fire' | 'wind' | 'lightning' | 'earth' | 'water';
export const BEATS: Record<Nature, Nature> = { fire: 'wind', wind: 'lightning', lightning: 'earth', earth: 'water', water: 'fire' };
/** `form` is how it behaves in the open world. Those without one fly at a target. `plain` jutsu have no nature of their own. */
export interface Jutsu { id: string; name: string; nature: Nature; signs: Sign[]; chakra: number; damage: number; glyph: string; about: string; form?: 'dragon' | 'flock' | 'clones' | 'strike' | 'ring' | 'mist' | 'mud' | 'mend'; plain?: boolean }
export const JUTSU: Jutsu[] = [
  { id: 'ember', name: 'Ember Burst', nature: 'fire', signs: ['snake', 'ram', 'tiger'], chakra: 15, damage: 15, glyph: '火', about: 'A quick burst of flame' },
  { id: 'fireball', name: 'Great Fireball', nature: 'fire', signs: ['snake', 'ram', 'monkey', 'boar', 'horse', 'tiger'], chakra: 40, damage: 45, glyph: '炎', about: 'A rolling ball of fire' },
  { id: 'waterwall', name: 'Water Wall', nature: 'water', signs: ['tiger', 'monkey', 'ram'], chakra: 20, damage: 12, glyph: '水', about: 'A wave that throws people back' },
  { id: 'earthwall', name: 'Earth Wall', nature: 'earth', signs: ['boar', 'ram', 'snake'], chakra: 20, damage: 12, glyph: '土', about: 'Stone that holds people where they stand' },
  { id: 'gale', name: 'Gale Cutter', nature: 'wind', signs: ['boar', 'ram', 'horse', 'monkey'], chakra: 25, damage: 25, glyph: '風', about: 'A cutting wind' },
  { id: 'lance', name: 'Lightning Lance', nature: 'lightning', signs: ['snake', 'boar', 'horse', 'ram'], chakra: 25, damage: 25, glyph: '雷', about: 'A bolt too fast to dodge' },
  { id: 'dragon', name: 'Water Dragon', nature: 'water', signs: ['tiger', 'monkey', 'boar', 'horse', 'snake'], chakra: 42, damage: 46, form: 'dragon', glyph: '龍', about: 'A dragon made of river' },
  { id: 'phoenix', name: 'Phoenix Flowers', nature: 'fire', signs: ['snake', 'tiger', 'ram'], chakra: 26, damage: 10, form: 'flock', glyph: '鳳', about: 'Small flames that each find a target' },
  { id: 'clones', name: 'Shadow Clones', nature: 'wind', signs: ['ram', 'snake', 'tiger'], chakra: 34, damage: 9, form: 'clones', plain: true, glyph: '影', about: 'Solid copies of you that fight' },
  { id: 'spiral', name: 'Spiral Sphere', nature: 'wind', signs: ['horse', 'ram', 'monkey'], chakra: 36, damage: 52, form: 'strike', glyph: '螺', about: 'Spinning chakra, pressed into someone by hand' },
  { id: 'clap', name: 'Thunderclap', nature: 'lightning', signs: ['horse', 'boar', 'tiger'], chakra: 32, damage: 24, form: 'ring', glyph: '轟', about: 'Lightning in a ring around you' },
  { id: 'mist', name: 'Hidden Mist', nature: 'water', signs: ['monkey', 'snake', 'ram'], chakra: 28, damage: 0, form: 'mist', glyph: '霧', about: 'Fog that nobody can see you in' },
  { id: 'mud', name: 'Sinking Field', nature: 'earth', signs: ['boar', 'snake', 'horse', 'ram'], chakra: 26, damage: 8, form: 'mud', glyph: '沼', about: 'Turns the ground to deep mud' },
  { id: 'mend', name: 'Mending Palm', nature: 'water', signs: ['monkey', 'horse', 'ram'], chakra: 34, damage: 0, form: 'mend', plain: true, glyph: '癒', about: 'Closes wounds' },
];
/** The six every ninja knows how to read. Board mode and opponents in duels use these. */
export const CLASSIC = JUTSU.slice(0, 6);
export const RULES = { startRyo: 5, baseCost: 2, duelReach: 3, rounds: { 2: 9, 3: 8 } as Record<number, number>, autoDuel: [0, 0.55, 0.42, 0.3, 0.2, 0.12] };
