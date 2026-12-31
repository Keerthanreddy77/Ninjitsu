import type { Choice, Line, Memory, Scene, When } from './types.ts';
export const holds = (w: When | undefined, m: Memory): boolean => !w || (Object.entries(w.flag ?? {}).every(([k, v]) => m.flags[k] === v) && Object.entries(w.not ?? {}).every(([k, v]) => m.flags[k] !== v) && Object.entries(w.trust ?? {}).every(([k, v]) => (m.trust[k] ?? 0) >= v) && (!w.done || m.quests[w.done] === 'done'));
export interface Said { who: string; say: string; view?: Exclude<Line, string>['view']; cue?: Exclude<Line, string>['cue'] }
/** The lines that apply right now, each with its speaker filled in. */
export const spoken = (lines: Line[] | undefined, m: Memory, by = ''): Said[] => (lines ?? []).flatMap(l => typeof l === 'string' ? [{ who: by, say: l }] : holds(l.when, m) ? [{ who: l.who ?? by, say: l.say, view: l.view, cue: l.cue }] : []);
export const offered = (s: Scene, m: Memory): Choice[] => (s.choices ?? []).filter(c => holds(c.when, m));
/** How someone feels about the hero, in words. */
export const regard = (n: number) => n >= 4 ? 'Would follow you anywhere' : n >= 2 ? 'Trusts you' : n >= 1 ? 'Warming to you' : n <= -2 ? 'Has stopped expecting much' : n <= -1 ? 'Wary of you' : 'Has not decided about you';
