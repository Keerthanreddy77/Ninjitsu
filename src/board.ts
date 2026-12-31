import * as THREE from 'three';
import { World } from './world/world.ts';
import { Post } from './world/post.ts';
import { environment, model } from './world/assets.ts';
import { Stage } from './duel/stage.ts';
import { DuelView, type DuelSetup } from './ui/duelView.ts';
import { GameView, type Host, type Level } from './ui/gameView.ts';
import { Game } from './core/game.ts';
import { SKILLS } from './core/duel.ts';
import { CLASSIC, SIGNS } from './core/content.ts';
import { THEME, CSS_COLORS } from './theme.ts';
import { settings, store } from './settings.ts';
import { sound } from './audio.ts';
import { el, wait, type Child } from './ui/dom.ts';
import { openModal, openOptions, portraits, signChart, type Modal } from './ui/panels.ts';

const app = document.getElementById('app')!, ui = el('div', { id: 'ui' });
const fill = el('i'), note = el('p', {}, 'Raising mountains'), load = el('div', { class: 'load' }, el('h1', {}, THEME.title), el('div', { class: 'b' }, fill), note); ui.append(load);
const fail = (t: string) => { fill.parentElement!.hidden = true; note.textContent = t; };
export async function boot() {
  let r: THREE.WebGLRenderer; try { r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { app.append(ui); fail('This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.'); return; }
  r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18; app.append(r.domElement, ui);
  let last = performance.now(); const prog = (from: number, to: number) => async (t: number) => { fill.style.width = `${(from + (to - from) * t) * 100}%`; if (performance.now() - last > 30) { await new Promise(f => setTimeout(f)); last = performance.now(); } };
  const [day, dusk, L, R] = await Promise.all([environment(r, 'kloofendal_misty_morning'), environment(r, 'misty_pines'), model('hand_left'), model('hand_right')]); await prog(0, 0.2)(1);
  const world = new World(r.domElement, day); await world.load(prog(0.2, 0.85), settings.quality === 'low' ? 0.45 : settings.quality === 'medium' ? 0.75 : 1); note.textContent = 'Lighting the lanterns'; await prog(0.85, 0.92)(1); await wait(20);
  const stage = new Stage(L, R, dusk.env, world.leaves), post = new Post(r, world.scene, world.camera); stage.steady = settings.steady; post.quality(settings.quality); 
  const charts = portraits(r, L, R, dusk.env); post.quality(settings.quality); r.compile(world.scene, world.camera); r.compile(stage.scene, stage.camera); await prog(0.92, 1)(1);

  const shade = el('div', { class: 'fade' }); let view: GameView | null = null, inDuel = false, hurt = 0; const duel = new DuelView(stage, k => { hurt = k; });
  const look = (d: boolean) => { inDuel = d; if (d) { post.use(stage.scene, stage.camera); post.render.radius = 0.09; post.grade.uniforms.uTilt.value = 0; } else { post.use(world.scene, world.camera); post.render.radius = 1.1; post.grade.uniforms.uTilt.value = world.attract ? 1 : 0.3; } };
  const cut = async (f: () => void) => { ui.append(shade); void shade.offsetWidth; shade.style.opacity = '1'; await wait(420); f(); await wait(80); shade.style.opacity = '0'; await wait(380); shade.remove(); };
  const modal: Modal = (...a) => openModal(ui, ...a);
  const choose: Host['choose'] = (t, x, o) => new Promise(ok => { modal(t, [el('p', {}, x)], o.map((b, i) => ({ ...b, run: () => ok(i) }))); });
  const runDuel = async (o: DuelSetup) => { if (!store.get('seen-duel')) { store.set('seen-duel', true); await new Promise<void>(ok => help('duel', ok)); } if (view) view.root.hidden = true; await cut(() => { look(true); world.controls.enabled = false; ui.prepend(duel.root); }); sound.mood = 'duel'; const won = await duel.run(o); sound.mood = 'valley'; await cut(() => { look(false); world.controls.enabled = true; duel.root.remove(); if (view) view.root.hidden = false; }); return won; };
  duel.onPause = () => { if (duel.paused) return; duel.paused = true; modal('Paused', [el('p', {}, 'The duel is waiting for you.')], [{ label: 'Resume', main: true, run: () => { duel.paused = false; } }]); };

  function help(part: 'all' | 'duel', after?: () => void) {
    const war: Child[] = part === 'all' ? [el('p', {}, 'Lead ninja clans through a valley that is too small for everyone. Whoever has the most ryo after the last round wins.'), el('h3', {}, 'Your turn'), el('ul', {}, ...['Choose a clan. Each comes with a chakra style, a number of squads and two powers.', 'Take regions. An empty one costs 2 squads, a mountain 3, plus 1 for each squad defending it.', 'Place your remaining squads to defend, then end your turn. Each region pays 1 ryo.', 'When a clan is stretched thin, let it fade into legend. It keeps paying while you start again with a new clan.'].map(t => el('li', {}, t))), el('h3', {}, 'Short on squads?'), el('p', {}, 'Once per turn you can duel for a region when you are up to 3 squads short.'), el('h3', {}, 'Camera'), el('p', {}, 'Drag to move, scroll to zoom, right-drag to turn. Arrow keys also move the view, and H returns to the whole valley.')] : [];
    modal(part === 'all' ? 'How to play' : 'Hand-sign duels', [...war, part === 'all' ? el('h3', {}, 'Hand-sign duels') : null, el('p', {}, 'Weave signs in the right order to release a jutsu. Watch the enemy’s hands: work out what is coming and answer with the nature that beats it.'), signChart(charts), el('ul', {}, ...CLASSIC.map(j => el('li', {}, el('b', {}, j.name), ` (${j.nature}): ${j.signs.map(s => SIGNS.find(x => x.id === s)!.name).join(', ')}`))), el('p', {}, 'Water beats fire, fire beats wind, wind beats lightning, lightning beats earth, and earth beats water. Hold Space to guard and halve the damage. Press F to feint and drop a sequence.')], [{ label: part === 'all' ? 'Close' : 'I’m ready', main: true, run: after }], true);
  }
  const options = (back: () => void) => openOptions(modal, post, stage, back);
  function menu() {
    const save = store.get<{ game: ReturnType<Game['toJSON']>; level: Level }>('save'), t = el('div', { class: 'title' }, el('h1', {}, THEME.title), el('p', { class: 'tag' }, THEME.tagline), el('nav', {}, save ? el('button', { class: 'main', onclick: () => { let g: Game; try { g = Game.load(save.game, Date.now() & 0xfffffff); if (g.regions.length !== 19) throw 0; } catch { store.set('save', null); t.remove(); menu(); return; } go(() => start(g, save.level, true)); } }, 'Continue') : null, el('button', { class: save ? '' : 'main', onclick: setup }, 'New game'), el('button', { onclick: practice }, 'Practice duel'), el('button', { onclick: () => { location.hash = ''; location.reload(); } }, 'Open world'), el('button', { onclick: () => { sound.start(); help('all'); } }, 'How to play'), el('button', { onclick: () => { sound.start(); options(() => {}); } }, 'Settings')), el('p', { class: 'notice' }, THEME.notice)); const go = (f: () => void) => { sound.start(); sound.click(); t.remove(); f(); };
    function setup() {
      sound.start(); let n = 2, lv: Level = 'fair'; const pick = <T,>(v: [T, string][], cur: () => T, set: (x: T) => void) => { const d = el('div', { class: 'seg' }), draw = () => d.replaceChildren(...v.map(([x, l]) => el('button', { 'aria-pressed': String(x === cur()), onclick: () => { set(x); draw(); } }, l))); draw(); return d; };
      modal('New game', [el('div', { class: 'opts' }, 'Rivals', pick([[2, 'One'], [3, 'Two']], () => n, v => { n = v; }), 'Duel opponents', pick<Level>([['calm', 'Calm'], ['fair', 'Skilled'], ['fierce', 'Fierce']], () => lv, v => { lv = v; })), save ? el('p', {}, 'This replaces your saved game.') : null], [{ label: 'Enter the valley', main: true, run: () => go(() => start(new Game({ players: [{ name: THEME.you, ai: false }, ...THEME.rivals.slice(0, n - 1).map(name => ({ name, ai: true }))], seed: Date.now() & 0xfffffff }), lv, false)) }, { label: 'Back' }]);
    }
    async function practice() { sound.start(); const c = await choose('Practice duel', 'Pick an opponent. Nothing is at stake.', [{ label: 'Calm', main: true }, { label: 'Skilled' }, { label: 'Fierce' }, { label: 'Back' }]); if (c > 2) return; t.remove(); await runDuel({ me: 0, short: 1, foe: ['Academy student', 'Border guard', 'Masked hunter'][c], color: new THREE.Color([0x3f5f4a, 0x6a2a24, 0x2b2b38][c]), skill: SKILLS[(['calm', 'fair', 'fierce'] as const)[c]], practice: true }); menu(); }
    world.attract = true; look(false); ui.append(t);
  }
  function start(g: Game, lv: Level, resume: boolean) {
    world.attract = false; world.camera.position.set(-6, 50, 92); world.controls.target.set(0, 0, 4); world.home(2.2);
    const host: Host = { duel: runDuel, choose, finish: g => { const rank = g.ranking(), won = rank[0] === 0; sound.gong(); modal(won ? 'The valley is yours' : `${g.players[rank[0]].name} rules the valley`, [el('table', { class: 'final' }, ...rank.map((p, i) => el('tr', {}, el('td', { style: `color:${CSS_COLORS[p]}` }, `${i + 1}. ${g.players[p].name}`), el('td', {}, `${g.players[p].ryo} ryo`))))], [{ label: 'Back to title', main: true, run: quit }]); } };
    view = new GameView(g, lv, world, host, r.domElement); view.onMenu = () => { modal('Menu', [el('p', {}, 'Your game is saved at each of your decisions.')], [{ label: 'Resume', main: true }, { label: 'How to play', run: () => help('all') }, { label: 'Settings', run: () => options(() => {}) }, { label: 'Quit to title', run: quit }]); }; ui.prepend(view.root); look(false); view.begin(resume);
    if (!store.get('seen-help')) { store.set('seen-help', true); help('all'); }
  }
  function quit() { view?.dispose(); view = null; ui.querySelectorAll('.modal').forEach(m => m.remove()); menu(); }

  const held = new Set<string>(); addEventListener('keydown', e => { held.add(e.key); if (e.key === 'Escape') { if (inDuel && duel.active) duel.onPause(); } if (e.key.toLowerCase() === 'h' && view && !inDuel) world.home(0.9); }); addEventListener('keyup', e => held.delete(e.key)); addEventListener('blur', () => held.clear());
  addEventListener('resize', () => { for (const c of [world.camera, stage.camera]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } post.resize(innerWidth, innerHeight); });
  r.domElement.addEventListener('contextmenu', e => e.preventDefault());
  r.shadowMap.autoUpdate = false; let tick = 0;
  let time = 0, prev = performance.now(), slowFor = 0; const start0 = performance.now();
  r.setAnimationLoop(now => {
    const raw = Math.max(0, (now - prev) / 1000), dt = Math.min(0.05, raw); prev = now; time += dt;
    if (inDuel) { duel.update(raw); if (!duel.paused) stage.update(dt, time, duel.weaving()); } else { if (view) { const s = dt * 38; world.pan((held.has('ArrowRight') ? s : 0) - (held.has('ArrowLeft') ? s : 0), (held.has('ArrowDown') ? s : 0) - (held.has('ArrowUp') ? s : 0)); } world.update(dt, time); view?.update(); }
    hurt = Math.max(0, hurt - dt * 1.8); post.grade.uniforms.uHurt.value = hurt; post.grade.uniforms.uTime.value = time % 10; r.shadowMap.needsUpdate = inDuel || tick++ % 3 === 0; post.renderFrame();
    if (now - start0 > 6000 && !document.hidden) { slowFor = raw > 1 / 27 && raw < 0.5 ? slowFor + raw : Math.max(0, slowFor - raw * 0.5); if (slowFor > 4 && settings.quality !== 'low') { settings.quality = settings.quality === 'high' ? 'medium' : 'low'; post.quality(settings.quality); slowFor = 0; } }
  });
  menu(); load.style.opacity = '0'; setTimeout(() => load.remove(), 800); if (import.meta.env.DEV) Object.assign(window, { T: { world, stage, duel, post, r, get view() { return view; } }, ready: true });
}
export const failed = (e: unknown) => { console.error(e); if (!ui.isConnected) app.append(ui); fail('Something failed to load. Check your connection and reload.'); };
