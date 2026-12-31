import type { Quality } from './world/post.ts';
export interface Settings { quality: Quality; music: number; sound: number; slow: boolean; icons: boolean; steady: boolean; keys: string[]; fight: 'calm' | 'fair' | 'fierce'; look: number; flip: boolean }
const base: Settings = { quality: 'high', music: 0.6, sound: 0.8, slow: false, icons: true, steady: matchMedia('(prefers-reduced-motion: reduce)').matches, keys: ['q', 'w', 'e', 'a', 's', 'd'], fight: 'fair', look: 1, flip: false };
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
export const settings: Settings = { ...base, ...read<Settings>('ts-settings') };
export const saveSettings = () => { try { localStorage.setItem('ts-settings', JSON.stringify(settings)); } catch { /* private window */ } };
export const store = { get: <T,>(k: string) => read<T>('ts-' + k), set: (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem('ts-' + k); else localStorage.setItem('ts-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
