import * as THREE from 'three';
import { SIGNS } from '../core/content.ts';
import { HandPair, skinMaterial } from '../duel/hands.ts';
import type { Stage } from '../duel/stage.ts';
import { tex, type model } from '../world/assets.ts';
import type { Post, Quality } from '../world/post.ts';
import { sound } from '../audio.ts';
import { saveSettings, settings } from '../settings.ts';
import { el, type Child } from './dom.ts';
export interface Choice { label: string; main?: boolean; run?: () => void; keep?: boolean }
export type Modal = (title: string, body: Child[], buttons: Choice[], wide?: boolean) => HTMLElement;
export function openModal(ui: HTMLElement, title: string, body: Child[], buttons: Choice[], wide = false) {
  const m = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('div', { class: 'panel', style: wide ? '' : 'max-width:560px' }, el('h2', {}, title), ...body, el('div', { class: 'row' }, ...buttons.map(b => el('button', { class: b.main ? 'main' : '', onclick: () => { sound.click(); if (!b.keep) m.remove(); b.run?.(); } }, b.label))))); ui.append(m); (m.querySelector('button.main') as HTMLElement | null)?.focus({ preventScroll: true }); return m;
}
export const signChart = (charts: string[]) => el('div', { class: 'chart' }, ...SIGNS.map((s, i) => el('figure', {}, el('img', { src: charts[i], alt: `Hands forming the ${s.name} sign` }), `${s.glyph} ${s.name}`, el('kbd', {}, settings.keys[i]))));
export function segment<T>(vals: [T, string][], cur: () => T, set: (v: T) => void) { const d = el('div', { class: 'seg' }), draw = () => d.replaceChildren(...vals.map(([v, l]) => el('button', { 'aria-pressed': String(v === cur()), onclick: () => { set(v); saveSettings(); draw(); } }, l))); draw(); return d; }
export function openOptions(modal: Modal, post: Post, stage: Stage, back: () => void, open = false) {
  const yn: [boolean, string][] = [[false, 'Off'], [true, 'On']], range = (k: 'music' | 'sound' | 'look', label: string, min = 0, max = 1) => el('input', { type: 'range', min, max, step: 0.05, value: settings[k], 'aria-label': label, oninput: (e: Event) => { settings[k] = Number((e.target as HTMLInputElement).value); sound.volumes(); saveSettings(); } });
  const keys = el('div', { class: 'seg' }), draw = () => keys.replaceChildren(...SIGNS.map((s, i) => el('button', { onclick: (e: Event) => { const b = e.currentTarget as HTMLElement; b.textContent = 'Press a key'; const h = (k: KeyboardEvent) => { k.preventDefault(); k.stopImmediatePropagation(); removeEventListener('keydown', h, true); const c = k.key.toLowerCase(); if (c.length === 1 && c !== ' ' && c !== 'f' && c !== 'r') { const j = settings.keys.indexOf(c); if (j >= 0) settings.keys[j] = settings.keys[i]; settings.keys[i] = c; saveSettings(); } draw(); }; addEventListener('keydown', h, true); } }, `${s.name}: ${settings.keys[i].toUpperCase()}`))); draw();
  modal('Settings', [el('div', { class: 'opts' }, 'Graphics', segment<Quality>([['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => settings.quality, v => { settings.quality = v; post.quality(v); }), ...(open ? ['Difficulty', segment<typeof settings.fight>([['calm', 'Calm'], ['fair', 'Skilled'], ['fierce', 'Fierce']], () => settings.fight, v => { settings.fight = v; }), 'Camera speed', range('look', 'Camera speed', 0.2, 2.5), 'Invert camera up and down', segment(yn, () => settings.flip, v => { settings.flip = v; })] : []), 'Music', range('music', 'Music volume'), 'Sound', range('sound', 'Sound volume'), 'Slower duels', segment(yn, () => settings.slow, v => { settings.slow = v; }), 'Show enemy signs as icons', segment(yn, () => settings.icons, v => { settings.icons = v; }), 'Reduce shake and flashes', segment(yn, () => settings.steady, v => { settings.steady = v; stage.steady = v; }), 'Sign keys', keys)], [{ label: 'Done', main: true, run: back }], true);
}
/** Photographs each sign once so the help screen shows the real poses. */
export function portraits(r: THREE.WebGLRenderer, L: Awaited<ReturnType<typeof model>>, R: Awaited<ReturnType<typeof model>>, env: THREE.Texture) {
  const s = new THREE.Scene(); s.environment = env; s.background = new THREE.Color(0x2b3032); const d = new THREE.DirectionalLight(0xffe2c8, 2); s.environmentIntensity = 0.45; d.position.set(1, 1.6, 1.4); s.add(d);
  const h = new HandPair(L, R, skinMaterial(0xb57a58, 0x5b6672, tex('denim_fabric_n')), new THREE.MeshStandardMaterial({ color: 0x44526a, roughness: 0.95, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0x8f8676, roughness: 0.9 })); s.add(h.group); h.group.rotation.y = Math.PI;
  const c = new THREE.PerspectiveCamera(22, 1, 0.01, 5); c.position.set(0, 0.02, 0.72); c.lookAt(0, 0.005, 0); r.setPixelRatio(1); r.setSize(260, 260, false);
  const out = SIGNS.map(g => { h.set(g.id, 0.01); h.update(1, 0); r.setRenderTarget(null); r.render(s, c); return r.domElement.toDataURL('image/jpeg', 0.86); }); return out;
}
