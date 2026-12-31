import type { Look } from '../open/outfit.ts';
import type { Sign } from '../core/content.ts';
/** The vocabulary chapters are written in. Chapters are data: they never touch graphics or game code. */
export type Flag = string | number | boolean;
/** A condition. Every part given must hold. */
export interface When { flag?: Record<string, Flag>; not?: Record<string, Flag>; trust?: Record<string, number>; done?: string }
/** A camera placement in map units (4 metres each); heights are above the ground. */
export interface View { eye: [number, number, number]; to: [number, number, number] }
/** One line of dialogue. Plain text is spoken by whoever the scene belongs to; `who: ''` is narration. */
export type Line = string | { who?: string; say: string; when?: When; view?: View; cue?: 'bell' | 'blaze' | 'drum' };
export interface Effect { set?: Record<string, Flag>; trust?: Record<string, number>; ryo?: number; xp?: number; guards?: number }
export interface Choice { text: string; when?: When; say?: Line[]; do?: Effect }
export interface Scene { lines: Line[]; choices?: Choice[]; then?: Line[] }
/** Changes to the world as a mission or step begins. */
export interface Stage { card?: [string, string]; at?: [number, number]; toward?: [number, number]; clock?: number; rain?: number; chase?: { by: 'ember' | 'dune'; n: number } }
type Base = { text: string; done?: Scene; stage?: Stage; with?: string[]; /** Someone waiting at a place during this step. */ meet?: { cast: string; at: [number, number]; pose?: string } };
export type Step = Base & ({ t: 'talk'; npc: string } | { t: 'go'; region: string; at?: [number, number]; time?: number } | { t: 'kill'; region: string; n: number } | { t: 'get'; region: string; n: number } | { t: 'take'; region: string } | { t: 'duel'; region: string; foe: string; cast: string; reveal?: string; challenge: string } | { t: 'hold'; n: number } | { t: 'level'; n: number });
export interface Quest { id: string; title: string; /** Who offers it. Leave out with `auto` to start by itself. */ giver?: string; auto?: boolean; when?: When; stage?: Stage; intro: Scene; accept?: string; steps: Step[]; ryo: number; xp: number; learn?: string; /** What the journal remembers. */ note: Line[]; chapter?: string; /** Finishing this mission wins the war. */ ending?: boolean }
export interface Chapter { order: number; title: string; quests: Quest[] }
export interface Person { name: string; look: Look; size?: number; /** Offset from the centre of Salt Road. */ home?: [number, number]; when?: When; job?: 'shop' | 'contracts' | 'teacher'; /** Shown in the People list. */ about?: Line[]; idle?: Line[]; skill?: 'calm' | 'fair' | 'fierce'; color?: number }
/** The part of a save game the story reads and writes. */
export interface Memory { flags: Record<string, Flag>; trust: Record<string, number>; quests: Record<string, unknown> }
/** A point on the map. */
export type Place = [number, number];
/** Somewhere to be, and how. `hours` may run past midnight: [20, 4]. */
export interface Spot { at: Place; r?: number; hours?: [number, number]; sneak?: boolean }
/** One stage of a secret. `at` is where it happens; without it, where the secret was found. */
export type Trial = { text: string; done?: Scene; at?: Place; /** The teacher is somewhere else during this stage. */ alone?: boolean; rain?: number } & (
  | { t: 'reach'; r?: number; hours?: [number, number] } | { t: 'still'; secs: number; hours?: [number, number] } | { t: 'race'; path: Place[]; secs: number } | { t: 'chase'; cast: string; path: Place[] } | { t: 'stalk'; path: Place[]; heard: string[] }
  | { t: 'search'; n: number; r: number; what: string } | { t: 'steal'; by: 'ember' | 'dune' | 'rogue'; guards: number; what: string } | { t: 'beat'; by: 'ember' | 'dune' | 'rogue'; n: number; captain?: string } | { t: 'signs'; signs: Sign[] } | { t: 'focus'; n: number; secs: number }
  | { t: 'cast'; id: string; n: number; secs?: number; size?: number; water?: boolean } | { t: 'duel'; challenge: string; skill?: 'calm' | 'fair' | 'fierce' } | { t: 'give'; what: 'pills' | 'ryo' | 'kunai'; n: number });
/** A mission nobody gives you. It is overheard, stumbled on, or worked out. Secrets run beside the main story. */
export interface Secret { id: string; /** What sort of thing it is, for the journal. */ kind: string; title: string; /** What people say about it before you find it. */ rumour: string; /** Who is there. */ who?: string; find: Spot; when?: When; /** Jutsu the hero must already know, by number. */ knows?: number; /** Offered openly by this person instead of being hidden. */ lesson?: string; intro: Scene; steps: Trial[]; learn?: string; xp: number; ryo?: number; /** Skill points. */ skill?: number; /** Practice added to every jutsu on the keys. */ practice?: number; note: Line[] }
