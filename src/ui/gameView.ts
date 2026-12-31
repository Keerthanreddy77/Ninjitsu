import * as THREE from 'three';
import { Game, type GameEvent } from '../core/game.ts';
import { ADJ, REGIONS, isLakeside } from '../core/map.ts';
import { TERRAIN_NAME, clan, style, type ClanId, type StyleId } from '../core/content.ts';
import { chooseAttack, chooseDraft, kugutsuLateFade, shouldFade } from '../core/ai.ts';
import { SKILLS } from '../core/duel.ts';
import type { World } from '../world/world.ts';
import type { UnitInfo } from '../world/units.ts';
import { COLORS, CSS_COLORS, THEME } from '../theme.ts';
import { sound } from '../audio.ts';
import { store } from '../settings.ts';
import type { DuelSetup } from './duelView.ts';
import { el, wait } from './dom.ts';

export type Level = keyof typeof SKILLS;
export interface Host { duel(o: DuelSetup): Promise<boolean>; choose(title: string, text: string, options: { label: string; main?: boolean }[]): Promise<number>; finish(g: Game): void }
const crest = (c: ClanId, s: StyleId, col?: string) => el('div', { class: 'crest', style: col ? `--c:${col}` : undefined }, el('span', {}, clan(c).crest), el('span', {}, style(s).crest));
const name = (id: number) => THEME.regions[REGIONS[id].key];

export class GameView {
  root = el('div'); g: Game; level: Level; private w: World; private host: Host; private chips: HTMLElement[]; private tip = el('div', { class: 'panel tip', hidden: true }); private from: Record<number, number | 'rim'> = {}; private hover = -1; private busy = false; private dead = false; private hud = el('div'); private chipBox = el('div'); private fast = false; private down: [number, number] | null = null; private off: (() => void)[] = [];
  constructor(g: Game, level: Level, w: World, host: Host, dom: HTMLElement) {
    this.g = g; this.level = level; this.w = w; this.host = host; this.chips = REGIONS.map(() => el('div', { class: 'chip' })); this.chipBox.append(...this.chips); this.root.append(this.chipBox, this.hud, this.tip); g.listener = e => this.on(e);
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void) => { dom.addEventListener(t, f); this.off.push(() => dom.removeEventListener(t, f)); };
    on('pointermove', e => { this.hover = this.w.pick(e.clientX, e.clientY); this.showTip(e.clientX, e.clientY); }); on('pointerleave', () => { this.hover = -1; this.showTip(0, 0); }); on('pointerdown', e => { this.down = [e.clientX, e.clientY]; });
    on('pointerup', e => { if (e.button === 0 && this.down && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) < 6) void this.click(this.w.pick(e.clientX, e.clientY)); this.down = null; });
  }
  dispose() { this.dead = true; this.off.forEach(f => f()); this.w.units.sync(REGIONS.map(() => null)); this.w.terrain.uniforms.uOwner.value.forEach(v => v.set(0, 0, 0, 0)); this.w.terrain.uniforms.uReach.value.fill(0); this.w.terrain.uniforms.uHover.value = -1; this.w.camps.forEach(c => { c.visible = true; }); this.root.remove(); }
  begin(resume = false) { if (resume) { this.refresh(); void this.next(); } else this.g.start(); if (!resume) { this.refresh(); void this.next(); } }
  private get human() { return !this.g.me.ai; }
  private on(e: GameEvent) {
    if (e.type === 'conquer') {
      this.from[e.region] = e.from ?? 'rim'; const r = REGIONS[e.region], p = new THREE.Vector3(r.x, this.w.terrain.height(r.x, r.z) + 0.6, r.z); if (e.prevSquads) this.w.smoke.puff(p, { n: 12, size: 1.1, spread: 2.4, color: 0xd8cbb8, life: 1.3 }); sound.conquer();
    }
    if (e.type === 'turn') this.toast(this.g.players[e.player].ai ? `${this.g.players[e.player].name} is moving` : 'Your turn', `Round ${e.round} of ${this.g.rounds}`, 1300);
    if (e.type === 'draft' && this.g.players[e.player].ai) this.toast(`${clan(e.clan).name} of ${style(e.style).name}`, `${this.g.players[e.player].name} calls a new clan to the valley`, 1700);
    if (e.type === 'fade') { this.toast('A clan fades into legend', 'Its regions still pay until another clan of yours fades.', 1800); sound.gong(); }
    if (e.type === 'score' && !this.g.players[e.player].ai) { sound.coin(); this.toast(`+${e.total} ryo`, e.lines.map(l => `${l.label} ${l.ryo}`).join('  ·  '), 2600); }
    if (e.type === 'repelled') this.toast('Attack repelled', `${name(e.region)} holds`, 1500);
  }
  private toast(h: string, p: string, ms: number) { this.root.querySelectorAll('.toast').forEach(t => t.remove()); const t = el('div', { class: 'panel toast', role: 'status' }, el('h2', {}, h), el('p', {}, p)); this.root.append(t); setTimeout(() => t.remove(), this.fast ? ms * 0.4 : ms); }
  private async pause(ms: number) { await wait(this.fast ? ms * 0.2 : ms); }
  /** Moves play forward until the human has something to decide. */
  private async next() {
    if (this.dead) return; const g = this.g;
    if (g.phase === 'over') { store.set('save', null); this.refresh(); await wait(900); if (!this.dead) this.host.finish(g); return; }
    if (this.human) { this.busy = false; store.set('save', { game: g.toJSON(), level: this.level }); this.refresh(); return; }
    this.busy = true; this.refresh(); await this.pause(900);
    while (!this.dead && g.me.ai) {
      const turn = g.current, round = g.round;
      if (g.phase === 'draft') { g.draft(chooseDraft(g)); this.refresh(); await this.pause(1300); }
      else if (g.phase === 'attack') {
        if (shouldFade(g)) { g.fade(); this.refresh(); await this.pause(1200); }
        else { const a = chooseAttack(g); if (a === null) g.endAttacks(); else { const short = g.attackOption(a).short; if (g.attack(a) === 'duel') await this.aiDuel(a, short); this.refresh(); await this.pause(950); } }
      } else { if (kugutsuLateFade(g)) g.fade(); else g.endTurn(); this.refresh(); await this.pause(800); }
      if ((g.phase as string) === 'over') break; if ((g.current !== turn || g.round !== round) && !g.me.ai) break;
    }
    await this.next();
  }
  private async aiDuel(id: number, short: number) {
    const h = this.g.regions[id].holder, mine = h && h !== 'bandits' && !this.g.players[h.player].ai && !h.faded; let won: boolean;
    if (mine) {
      const p = this.g.players[this.g.current], c = await this.host.choose(`${p.name} attacks ${name(id)}`, `They are ${short} ${short === 1 ? 'squad' : 'squads'} short, so they challenge you to a duel for the region.`, [{ label: 'Defend it myself', main: true }, { label: `Trust the defenders (${Math.round((1 - this.g.autoDuelChance(short)) * 100)}% hold)` }]);
      won = c === 0 ? !(await this.host.duel({ me: 1, short, foe: `${p.name}, ${clan(p.active!.clan).name}`, color: new THREE.Color(COLORS[p.id]), skill: SKILLS[this.level] })) : this.g.rng() < this.g.autoDuelChance(short);
    } else won = this.g.rng() < this.g.autoDuelChance(short);
    if (this.dead) return; this.g.resolveDuel(won);
  }
  private async click(id: number) {
    const g = this.g; if (this.busy || !this.human || id < 0) return; const o = g.attackOption(id);
    if (g.phase === 'attack' && o.kind === 'attack') { g.attack(id); this.refresh(); this.save(); return; }
    if (g.phase === 'attack' && o.kind === 'duel') {
      this.busy = true; const c = await this.host.choose(`Duel for ${name(id)}`, `You are ${o.short} ${o.short === 1 ? 'squad' : 'squads'} short. Win a hand-sign duel to take it anyway. Win or lose, your attacks end for this turn.`, [{ label: 'Fight the duel', main: true }, { label: `Leave it to fate (${Math.round(g.autoDuelChance(o.short) * 100)}% win)` }, { label: 'Cancel' }]);
      if (c === 2 || this.dead) { this.busy = false; return; } const h = g.regions[id].holder, foe = h && h !== 'bandits' ? g.players[h.player].name : h === 'bandits' ? THEME.bandits : 'Valley guardian'; g.attack(id); const gen = g.me.active!.style === 'genjutsu';
      const won = c === 0 ? await this.host.duel({ me: 0, short: o.short, foe, color: new THREE.Color(h && h !== 'bandits' ? COLORS[h.player] : 0x5a4636), skill: SKILLS[this.level], foeTempo: gen ? 1.3 : 1 }) : g.rng() < g.autoDuelChance(o.short);
      if (this.dead) return; g.resolveDuel(won); this.busy = false; this.refresh(); this.save(); return;
    }
    if (g.phase === 'attack' && o.kind === 'none' && !g.owned(g.current).includes(id)) this.toast(g.reachable(id) ? `${name(id)} needs ${o.cost} squads` : `${name(id)} is out of reach`, g.reachable(id) ? (g.duelUsed ? 'You have already duelled this turn.' : `You have ${g.me.active!.hand}. You can duel when up to ${g.duelReach} short, with at least 1 squad left.`) : g.owned(g.current).length ? 'Attack a region next to one you hold.' : 'A new clan enters from the edge of the valley.', 2300);
    if (g.phase === 'redeploy' && g.shift(id, 1)) { sound.click(); this.refresh(); }
  }
  private save() { store.set('save', { game: this.g.toJSON(), level: this.level }); }
  private act(f: () => void) { if (this.busy || !this.human) return; sound.click(); f(); this.refresh(); if (!this.human || this.g.phase === 'over' || this.g.phase === 'draft') { this.busy = true; void this.next(); } else this.save(); }
  refresh() {
    if (this.dead) return; const g = this.g, U = this.w.terrain.uniforms, mine = this.human && !this.busy;
    const infos: (UnitInfo | null)[] = g.regions.map(r => { if (!r.holder) return null; if (r.holder === 'bandits') return { count: r.squads, color: new THREE.Color(0x5a4636), faded: false, crest: '賊', bandits: true, key: 'b' }; const p = g.players[r.holder.player], b = r.holder.faded ? p.faded! : p.active!, color = new THREE.Color(COLORS[p.id]); if (r.holder.faded) color.lerp(new THREE.Color(0x77736c), 0.68); return { count: r.squads, color, faded: r.holder.faded, crest: clan(b.clan).crest + style(b.style).crest, bandits: false, key: `${p.id}${b.clan}${b.style}${r.holder.faded}` }; });
    this.w.units.sync(infos, this.from); this.from = {};
    g.regions.forEach((r, i) => {
      const inf = infos[i], v = U.uOwner.value[i]; if (inf && !inf.bandits) v.set(inf.color.r, inf.color.g, inf.color.b, inf.faded ? 0.6 : 1); else v.set(0, 0, 0, 0); const camp = this.w.camps.get(i); if (camp) camp.visible = r.holder === 'bandits';
      const o = mine ? g.attackOption(i) : null; U.uReach.value[i] = o && o.kind !== 'none' ? (o.kind === 'duel' ? 0.6 : 1) : 0; const c = this.chips[i]; c.className = 'chip' + (inf?.faded ? ' faded' : ''); c.style.setProperty('--c', r.holder && r.holder !== 'bandits' ? '#' + new THREE.Color(COLORS[r.holder.player]).getHexString(THREE.SRGBColorSpace) : '#4a4036'); c.replaceChildren();
      if (r.squads) c.append(el('span', { class: 'n' }, String(r.squads))); if (o?.kind === 'attack') c.append(el('button', { class: 'need', onclick: () => void this.click(i) }, `Send ${o.cost}`)); if (o?.kind === 'duel') c.append(el('button', { class: 'need short', onclick: () => void this.click(i) }, `Duel, ${o.short} short`));
      if (mine && g.phase === 'redeploy' && g.owned(g.current).includes(i)) { const b = g.me.active!; c.prepend(el('button', { 'aria-label': `Remove a squad from ${name(i)}`, onclick: () => { g.shift(i, -1); sound.click(); this.refresh(); }, disabled: r.squads < 2 }, '−')); c.append(el('button', { 'aria-label': `Add a squad to ${name(i)}`, onclick: () => { g.shift(i, 1); sound.click(); this.refresh(); }, disabled: b.hand < 1 }, '+')); }
      if (mine && g.canAbandon(i)) c.append(el('button', { title: 'Abandon this region', 'aria-label': `Abandon ${name(i)}`, onclick: () => { g.abandon(i); sound.click(); this.refresh(); } }, '×'));
    });
    const top = el('div', { class: 'top' }, el('div', { class: 'panel round' }, g.phase === 'over' ? 'Final count' : `Round ${g.round} of ${g.rounds}`), ...g.players.map(p => el('div', { class: 'panel pl' + (p.id === g.current && g.phase !== 'over' ? ' on' : ''), style: `--c:${CSS_COLORS[p.id]}` }, el('div', {}, el('b', {}, p.name), el('small', {}, p.active ? `${clan(p.active.clan).name} of ${style(p.active.style).name}` : 'Choosing a clan')), el('div', { class: 'ryo' }, String(p.ryo), el('i', {}, 'ryo')))), el('div', { class: 'gap' }), this.human ? null : el('button', { class: 'panel', onclick: () => { this.fast = !this.fast; this.refresh(); } }, this.fast ? 'Normal speed' : 'Speed up'), el('button', { class: 'panel', onclick: () => this.onMenu() }, 'Menu'));
    const parts: (HTMLElement | null)[] = [top], b = g.me.active;
    if (mine && g.phase === 'draft') parts.push(el('div', { class: 'panel draft' }, el('h2', {}, 'Choose a clan'), el('p', { class: 's' }, 'The first is free. Going further down costs 1 ryo for each clan you pass, left on those clans for whoever takes them.'), ...g.offers.map((o, i) => el('button', { class: 'offer', disabled: !g.canDraft(i), onclick: () => this.act2(() => g.draft(i)) }, crest(o.clan, o.style, CSS_COLORS[g.current]), el('div', {}, el('b', {}, `${clan(o.clan).name} of ${style(o.style).name}`), el('small', {}, clan(o.clan).text), el('small', {}, style(o.style).text)), el('div', { class: 'cost' }, el('b', {}, String(clan(o.clan).squads + style(o.style).squads)), 'squads', el('br'), i ? `Pay ${i}` : 'Free', o.ryo ? el('em', {}, ` +${o.ryo}`) : null)))));
    if (mine && b && g.phase !== 'over') {
      const acts: HTMLElement[] = []; if (g.canFade()) acts.push(el('button', { onclick: async () => { this.busy = true; const c = await this.host.choose('Let this clan fade?', 'It keeps one squad in each region and keeps earning 1 ryo per region, but it can no longer attack. Any older legend disappears. You choose a new clan next turn.', [{ label: 'Fade into legend', main: true }, { label: 'Cancel' }]); this.busy = false; if (!c) this.act(() => g.fade()); } }, 'Fade'));
      if (g.phase === 'attack') acts.push(el('button', { class: 'main', onclick: () => this.act(() => g.endAttacks()) }, 'Finish attacks')); else acts.push(el('button', { onclick: () => { g.autoPlace(g.current); sound.click(); this.refresh(); }, disabled: !b.hand || !g.owned(g.current).length }, 'Place for me'), el('button', { class: 'main', onclick: () => this.act(() => g.endTurn()) }, 'End turn'));
      { const hint = el('div', { class: 'hint' }, g.phase === 'attack' ? (g.owned(g.current).length ? 'Select a glowing region to take it' : 'Enter the valley: select a glowing region') : b.hand ? 'Place your remaining squads to defend your regions' : 'Move squads with − and +, then end your turn'); parts.push(el('div', { class: 'panel bar' }, hint, crest(b.clan, b.style, CSS_COLORS[g.current]), el('div', { class: 'info' }, el('b', {}, `${clan(b.clan).name} of ${style(b.style).name}`), el('small', {}, clan(b.clan).text), el('small', {}, style(b.style).text)), el('div', { class: 'res' }, el('b', {}, String(b.hand)), el('small', {}, 'in reserve')), el('div', { class: 'res', style: 'border-left:0;padding-left:0' }, el('b', {}, String(g.scoreLines(g.current).reduce((s, l) => s + l.ryo, 0))), el('small', {}, 'ryo this turn')), el('div', { class: 'acts' }, ...acts))); }
    }
    this.hud.replaceChildren(...parts.filter((x): x is HTMLElement => !!x));
  }
  private act2(f: () => void) { if (this.busy) return; sound.click(); f(); this.refresh(); this.save(); }
  onMenu: () => void = () => {};
  private showTip(x: number, y: number) {
    const id = this.hover, t = this.tip, g = this.g; this.w.terrain.uniforms.uHover.value = id >= 0 ? id : -1; if (id < 0) { t.hidden = true; return; } t.hidden = false; const r = REGIONS[id], s = g.regions[id], h = s.holder, b = g.me.active, rows: [string, string][] = [];
    if (this.human && g.phase === 'attack' && b && !(h && h !== 'bandits' && h.player === g.current && !h.faded)) { const base = 2 + (r.terrain === 'mountain' ? 1 : 0), d = g.defence(id), c = g.cost(id); rows.push([r.terrain === 'mountain' ? 'Mountain region' : 'Open region', String(base)]); if (d) rows.push(['Defence', `+${d}`]); if (c !== base + d) rows.push(['Clan and style', String(c - base - d)]); rows.push(['Squads needed', String(c)]); }
    const who = !h ? 'Unclaimed' : h === 'bandits' ? THEME.bandits : `${g.players[h.player].name}${h.faded ? ', legend' : ''}`;
    t.replaceChildren(el('h3', {}, name(id)), el('small', {}, `${TERRAIN_NAME[r.terrain]}${isLakeside(id) ? ', lakeside' : ''} · ${who}${s.squads ? ` · ${s.squads} ${s.squads === 1 ? 'squad' : 'squads'}` : ''}`), rows.length ? el('table', {}, ...rows.map((q, i) => el('tr', { class: i === rows.length - 1 ? 'sum' : '' }, el('td', {}, q[0]), el('td', {}, q[1])))) : null as never);
    t.style.transform = `translate(${Math.min(innerWidth - 290, x + 20)}px,${Math.min(innerHeight - t.offsetHeight - 12, y + 18)}px)`; void ADJ;
  }
  update() { this.chips.forEach((c, i) => { if (!c.childElementCount) { c.style.visibility = 'hidden'; return; } const p = this.w.project(i); c.style.visibility = p.on ? 'visible' : 'hidden'; c.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; }); }
}
