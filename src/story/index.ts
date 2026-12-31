import type { Chapter, Quest } from './types.ts';
/** Every file in ./chapters is picked up by itself and played in `order`. */
export const CHAPTERS: Chapter[] = Object.values(import.meta.glob<{ default: Chapter }>('./chapters/*.ts', { eager: true })).map(m => m.default).sort((a, b) => a.order - b.order);
export const QUESTS: Quest[] = CHAPTERS.flatMap(c => c.quests.map(q => ({ ...q, chapter: c.title })));
export * from './types.ts';
export * from './engine.ts';
export { CAST, ENDING, VILLAGERS } from './cast.ts';
import type { Secret } from './types.ts';
/** Every file in ./secrets is picked up by itself. Order does not matter. */
export const SECRETS: Secret[] = Object.values(import.meta.glob<{ default: Secret[] }>('./secrets/*.ts', { eager: true })).flatMap(m => m.default);
export { SCROLLS } from './scrolls.ts';
