import * as THREE from 'three';
import { BEATS, SIGNS, type Jutsu, type Nature, type Sign } from '../core/content.ts';
import { DUEL, Duel, DuelMind, matching, type DuelEvent, type DuelSkill } from '../core/duel.ts';
import { makeRng } from '../core/rng.ts';
import { NATURE_LIGHT } from '../duel/elements.ts';
import type { Stage } from '../duel/stage.ts';
import { settings } from '../settings.ts';
import { sound } from '../audio.ts';
import { el, wait } from './dom.ts';

const key = (s: Sign) => settings.keys[SIGNS.findIndex(x => x.id === s)].toUpperCase().replace('<', '&lt;').replace('&', '&amp;');
const css = (n: Nature) => '#' + new THREE.Color(NATURE_LIGHT[n]).getHexString(THREE.SRGBColorSpace);
const glyph = (s: Sign) => SIGNS.find(x => x.id === s)!;
export interface DuelSetup { me: 0 | 1; short: number; foe: string; color: THREE.Color; skill: DuelSkill; foeTempo?: number; practice?: boolean; title?: string; /** What the player brings from the open world. */ mine?: { book: Jutsu[]; bonus: number; edge: Record<string, number> } }
/** Runs one duel on the stage and resolves true when the player wins. */
export class DuelView {
  root = el('div', { class: 'duel' }); active = false; paused = false; private d!: Duel; private mind!: DuelMind; private me: 0 | 1 = 0; private acc = 0; private live = false; private done: (w: boolean) => void = () => {}; private parts: Record<string, HTMLElement> = {}; private books: HTMLElement[] = []; private keyEls: HTMLElement[] = []; private stage: Stage; private flash: (k: number) => void; private queued: { s: Sign; at: number } | null = null; onPause: () => void = () => {};
  constructor(stage: Stage, flash: (k: number) => void) {
    this.stage = stage; this.flash = flash;
    addEventListener('keydown', e => { if (!this.active || e.repeat || this.paused) return; const k = e.key.toLowerCase(), i = settings.keys.indexOf(k); if (i >= 0) this.press(SIGNS[i].id); else if (k === 'f') this.feint(); else if (e.code === 'Space') { e.preventDefault(); this.guard(true); } });
    addEventListener('keyup', e => { if (this.active && e.code === 'Space') { e.preventDefault(); this.guard(false); } });
    const lose = () => { if (this.active && this.live && !this.paused) this.onPause(); }; addEventListener('blur', lose); document.addEventListener('visibilitychange', () => { if (document.hidden) lose(); });
  }
  private foe() { return (1 - this.me) as 0 | 1; }
  private side(w: 0 | 1): 0 | 1 { return w === this.me ? 0 : 1; }
  private press(s: Sign) { if (!this.live || this.paused) return; if (!this.d.sign(this.me, s) && !this.d.f[this.me].guard) this.queued = { s, at: this.d.time }; }
  private feint() { if (this.live && !this.paused) this.d.feint(this.me); }
  private guard(on: boolean) { if (this.live) { this.d.guard(this.me, on); this.parts.guard.classList.toggle('held', on); } }
  async run(o: DuelSetup): Promise<boolean> {
    this.me = o.me; const slow = settings.slow ? 1.5 : 1; this.d = new Duel({ short: o.short, slow, ...o.mine }); this.mind = new DuelMind(this.foe(), { ...o.skill, tempo: o.skill.tempo * (o.foeTempo ?? 1) }, makeRng(Date.now() & 0xffffff)); this.acc = 0; this.queued = null; this.stage.begin(o.color); this.build(o.foe); this.active = true; this.paused = false; this.live = false; this.sync();
    for (const w of [o.title ? o.title : o.practice ? 'Practice duel' : o.me === 0 ? 'Take the region' : 'Hold the region', 'Begin']) { await wait(500); this.call(w); await wait(950); }
    this.live = true; return new Promise(r => { this.done = r; });
  }
  private build(foe: string) {
    const f = (c: string, n: string) => { const hp = el('i'), ck = el('i'), v = el('span'), p = el('div', { class: `panel f ${c}` }, el('div', { class: 'nm' }, n, v), el('small', { class: 'cap' }, 'Health'), el('div', { class: 'm' }, hp), el('small', { class: 'cap' }, 'Chakra'), el('div', { class: 'm c' }, ck)); Object.assign(this.parts, { [c + 'hp']: hp, [c + 'ck']: ck, [c + 'v']: v }); return p; };
    this.keyEls = SIGNS.map((s, i) => el('button', { onpointerdown: (e: Event) => { e.preventDefault(); this.press(s.id); }, 'aria-label': `${s.name}, key ${settings.keys[i]}` }, s.glyph, el('small', {}, `${s.name} · ${settings.keys[i].toUpperCase()}`)));
    this.parts.guard = el('button', { class: 'wide', onpointerdown: () => this.guard(true), onpointerup: () => this.guard(false), onpointerleave: () => this.guard(false) }, 'Guard', el('small', {}, 'hold Space')); this.parts.feint = el('button', { class: 'wide', onpointerdown: () => this.feint() }, 'Feint', el('small', {}, 'F · 10 chakra'));
    this.books = this.d.books[this.me].map(j => el('div', {}, el('span', { class: 'dot', style: `background:${css(j.nature)}` }), el('b', {}, j.name), el('i')));
    this.parts.clock = el('div', { class: 'clock' }); this.parts.foeSeq = el('div', { class: 'seq foe', 'aria-live': 'polite' }); this.parts.meSeq = el('div', { class: 'seq me' });
    this.root.replaceChildren(f('l', 'You'), f('r', foe), this.parts.clock, this.parts.foeSeq, this.parts.meSeq, el('div', { class: 'panel keys' }, ...this.keyEls, this.parts.guard, this.parts.feint), el('div', { class: 'panel book' }, ...this.books, el('small', {}, 'Repeating a jutsu halves its power.')), el('div', { class: 'panel wheel' }, ...(Object.keys(BEATS) as Nature[]).map(n => el('div', {}, el('span', { style: `color:${css(n)}` }, n[0].toUpperCase() + n.slice(1)), ' beats ', el('span', { style: `color:${css(BEATS[n])}` }, BEATS[n])))));
  }
  private call(t: string, small = false, color = '') { const c = el('div', { class: 'call' + (small ? ' small' : ''), style: color ? `color:${color}` : '' }, t); this.root.append(c); setTimeout(() => c.remove(), 1100); }
  private sync() {
    const m = this.d.f[this.me], f = this.d.f[this.foe()], seq = (p: HTMLElement, s: Sign[]) => { if (p.dataset.k === s.join()) return; const old = p.dataset.k ? p.dataset.k.split(',') : []; p.dataset.k = s.join(); if (s.length < old.length || !old.every((x, i) => x === s[i])) p.replaceChildren(); s.slice(p.children.length).forEach(x => p.append(el('div', { class: 'sg' }, glyph(x).glyph, el('small', {}, glyph(x).name)))); };
    this.parts.lhp.style.width = `${m.hp / m.maxHp * 100}%`; this.parts.rhp.style.width = `${f.hp / f.maxHp * 100}%`; this.parts.lck.style.width = `${m.chakra}%`; this.parts.rck.style.width = `${f.chakra}%`; this.parts.lv.textContent = `${Math.ceil(m.hp)}`; this.parts.rv.textContent = `${Math.ceil(f.hp)}`; this.parts.clock.textContent = String(Math.max(0, Math.ceil(DUEL.time - this.d.time)));
    seq(this.parts.meSeq, m.seq); if (settings.icons) seq(this.parts.foeSeq, f.seq); const can = matching(m.seq, this.d.books[this.me]);
    this.d.books[this.me].forEach((j, i) => { const on = can.includes(j), b = this.books[i]; b.className = on && m.chakra >= j.chakra ? '' : 'off'; const k = on ? m.seq.length : 0, h = `<em>${j.signs.slice(0, k).map(key).join(' ')}</em>${k ? ' ' : ''}${j.signs.slice(k).map(key).join(' ')}`; const t = b.lastElementChild!; if (t.innerHTML !== h) t.innerHTML = h; });
    this.keyEls.forEach((e, i) => e.classList.toggle('can', m.seq.length > 0 && can.some(j => j.signs[m.seq.length] === SIGNS[i].id))); (this.parts.feint as HTMLButtonElement).disabled = !this.d.canFeint(this.me);
  }
  private on(e: DuelEvent) {
    const s = this.stage;
    if (e.type === 'sign') { const w = this.side(e.who), m = matching(this.d.f[e.who].seq, this.d.books[e.who]); s.sign(w, e.sign, m.length === 1 ? m[0].nature : null); sound.sign(e.index, w === 1); }
    if (e.type === 'fizzle') { s.sign(this.side(e.who), 'rest', null); sound.fizzle(); if (e.who === this.me) this.call(e.reason === 'chakra' ? 'Not enough chakra' : 'No such jutsu', true); }
    if (e.type === 'feint') { s.sign(this.side(e.who), 'rest', null); this.call(e.who === this.me ? 'Feint' : 'They feinted', true); }
    if (e.type === 'launch') { const w = this.side(e.who); s.cast(w, e.jutsu.nature, DUEL.travel * this.d.slow, e.jutsu.damage / 25 * e.power, e.jutsu.form === 'dragon' ? 'dragon' : undefined); sound.cast(e.jutsu.nature); this.call(e.jutsu.name, true, css(e.jutsu.nature)); setTimeout(() => { if (!this.d.f[e.who].seq.length) s.sign(w, 'rest', null); }, 380); }
    if (e.type === 'clash') { s.clash(this.side(e.winner ?? this.me), e.a.nature, e.b.nature); sound.clash(); if (e.winner !== null) this.call(e.winner === this.me ? 'Countered!' : 'Overpowered', false, e.winner === this.me ? '#ffd98a' : '#ff9a86'); }
    if (e.type === 'hit') { const w = this.side(e.who); s.hit(w, e.jutsu.nature, e.damage); s.sign(w, 'rest', null); sound.hit(e.damage > 20); if (!w) this.flash(settings.steady ? 0.35 : 1); this.call(`${e.guarded ? 'Guarded, ' : ''}${e.damage}`, false, w ? '#ffd98a' : '#ff8a74'); }
    if (e.type === 'end') { this.live = false; const won = e.winner === this.me; setTimeout(() => { this.call(won ? 'Victory' : 'Defeated'); sound.gong(); }, 900); setTimeout(() => { this.active = false; this.done(won); }, 2300); }
  }
  update(dt: number) {
    if (!this.active || this.paused) return; if (this.live) { this.acc += Math.min(dt, 0.1); while (this.acc >= 1 / 120 && !this.d.over) { this.acc -= 1 / 120; this.d.step(1 / 120); this.mind.update(this.d); if (this.queued && this.d.canSign(this.me)) { if (this.d.time - this.queued.at < 0.3) this.d.sign(this.me, this.queued.s); this.queued = null; } } }
    this.d.drain().forEach(e => this.on(e)); this.sync();
  }
  weaving(): [boolean, boolean] { return this.active ? [this.d.f[this.me].seq.length > 0, this.d.f[this.foe()].seq.length > 0] : [false, false]; }
}
