import { ADJ, REGIONS, isLakeside, isRim } from './map.ts';
import { CLANS, RULES, STYLES, type ClanId, type StyleId, clan, style } from './content.ts';
import { makeRng, shuffle, type Rng } from './rng.ts';

export interface Band { clan: ClanId; style: StyleId; hand: number; turns: number }
export interface Player { id: number; name: string; ai: boolean; ryo: number; active: Band | null; faded: Band | null }
export type Holder = { player: number; faded: boolean } | 'bandits' | null;
export interface RegionState { holder: Holder; squads: number }
export interface Offer { clan: ClanId; style: StyleId; ryo: number }
export type Phase = 'draft' | 'attack' | 'redeploy' | 'over';
export type GameEvent =
  | { type: 'turn'; player: number; round: number }
  | { type: 'draft'; player: number; clan: ClanId; style: StyleId }
  | { type: 'regroup'; player: number }
  | { type: 'conquer'; player: number; region: number; from: number | null; squads: number; prev: Holder; prevSquads: number; duel: boolean }
  | { type: 'repelled'; player: number; region: number }
  | { type: 'abandon'; player: number; region: number }
  | { type: 'move'; player: number }
  | { type: 'fade'; player: number }
  | { type: 'score'; player: number; lines: ScoreLine[]; total: number }
  | { type: 'over'; ranking: number[] };
export interface ScoreLine { label: string; ryo: number }

export class Game {
  regions: RegionState[]; players: Player[]; offers: Offer[] = [];
  current = 0; round = 1; rounds: number; phase: Phase = 'draft';
  attacks = 0; pillage = 0; duelUsed = false; pendingDuel: number | null = null; fadedThisTurn = false;
  rng: Rng; listener: (e: GameEvent) => void = () => {};
  private clanDeck: ClanId[] = []; private styleDeck: StyleId[] = [];

  constructor(opts: { players: { name: string; ai: boolean }[]; seed: number }) {
    this.rng = makeRng(opts.seed);
    this.players = opts.players.map((p, id) => ({ id, ...p, ryo: RULES.startRyo, active: null, faded: null }));
    this.rounds = RULES.rounds[opts.players.length] ?? 8;
    this.regions = REGIONS.map(r => r.bandits ? { holder: 'bandits', squads: r.bandits } : { holder: null, squads: 0 });
    this.refill();
  }
  get me() { return this.players[this.current]; }
  private inPlay() { return this.players.flatMap(p => [p.active, p.faded]).filter(Boolean) as Band[]; }
  private refill() {
    while (this.offers.length < 5) {
      const usedC = new Set<string>([...this.inPlay().map(b => b.clan), ...this.offers.map(o => o.clan)]);
      const usedS = new Set<string>([...this.inPlay().map(b => b.style), ...this.offers.map(o => o.style)]);
      this.clanDeck = this.clanDeck.filter(c => !usedC.has(c));
      this.styleDeck = this.styleDeck.filter(s => !usedS.has(s));
      if (!this.clanDeck.length) this.clanDeck = shuffle(CLANS.map(c => c.id).filter(c => !usedC.has(c)), this.rng);
      if (!this.styleDeck.length) this.styleDeck = shuffle(STYLES.map(s => s.id).filter(s => !usedS.has(s)), this.rng);
      const c = this.clanDeck.pop(), s = this.styleDeck.pop();
      if (!c || !s) break;
      this.offers.push({ clan: c, style: s, ryo: 0 });
    }
  }
  start() { this.beginTurn(); }
  private beginTurn() {
    this.attacks = 0; this.pillage = 0; this.duelUsed = false; this.pendingDuel = null; this.fadedThisTurn = false;
    this.listener({ type: 'turn', player: this.current, round: this.round });
    if (!this.me.active) { this.phase = 'draft'; return; }
    this.phase = 'attack';
    this.regroup();
  }
  private regroup() {
    const b = this.me.active!;
    for (const id of this.owned(this.current)) { const r = this.regions[id]; b.hand += r.squads - 1; r.squads = 1; }
    this.listener({ type: 'regroup', player: this.current });
  }
  owned(player: number, faded = false): number[] {
    return this.regions.flatMap((r, i) => r.holder && r.holder !== 'bandits' && r.holder.player === player && r.holder.faded === faded ? [i] : []);
  }
  bandTotal(player: number) { const b = this.players[player].active; return b ? b.hand + this.owned(player).reduce((s, i) => s + this.regions[i].squads, 0) : 0; }

  offerCost(i: number) { return i; }
  canDraft(i: number) { return this.phase === 'draft' && i >= 0 && i < this.offers.length && this.me.ryo >= i; }
  draft(i: number) {
    if (!this.canDraft(i)) throw new Error('cannot draft');
    for (let k = 0; k < i; k++) this.offers[k].ryo++;
    this.me.ryo -= i;
    const [o] = this.offers.splice(i, 1);
    this.me.ryo += o.ryo;
    this.me.active = { clan: o.clan, style: o.style, hand: clan(o.clan).squads + style(o.style).squads, turns: 0 };
    this.refill();
    this.phase = 'attack';
    this.listener({ type: 'draft', player: this.current, clan: o.clan, style: o.style });
  }

  defence(id: number): number {
    const r = this.regions[id]; let d = r.squads;
    if (r.holder && r.holder !== 'bandits' && !r.holder.faded) {
      const b = this.players[r.holder.player].active!;
      if (b.clan === 'kurogane') d++;
      if (b.style === 'earth') d++;
    }
    return d;
  }
  cost(id: number): number {
    const b = this.me.active; if (!b) return Infinity;
    let c = RULES.baseCost + this.defence(id);
    const mountain = REGIONS[id].terrain === 'mountain';
    if (mountain) c++;
    if (mountain && b.clan === 'hayate') c -= 2;
    if (b.clan === 'inukai' && this.regions[id].squads > 0) c--;
    if (b.style === 'fire') c--;
    if (b.style === 'lightning' && this.attacks === 0) c -= 2;
    return Math.max(1, c);
  }
  reachable(id: number): boolean {
    const b = this.me.active; if (!b) return false;
    const h = this.regions[id].holder;
    if (h && h !== 'bandits' && h.player === this.current && !h.faded) return false;
    if (b.style === 'wind') return true;
    const own = this.owned(this.current);
    if (!own.length) return isRim(id);
    if (own.some(o => ADJ[o].includes(id))) return true;
    return b.style === 'water' && isLakeside(id) && own.some(isLakeside);
  }
  get duelReach() { return this.me.active?.style === 'genjutsu' ? 5 : RULES.duelReach; }
  /** What clicking this region would do right now. */
  attackOption(id: number): { kind: 'none' | 'attack' | 'duel'; cost: number; short: number } {
    const cost = this.cost(id), hand = this.me.active?.hand ?? 0, short = Math.max(0, cost - hand);
    if (this.phase !== 'attack' || this.pendingDuel !== null || !this.reachable(id)) return { kind: 'none', cost, short };
    if (!short) return { kind: 'attack', cost, short };
    if (hand >= 1 && short <= this.duelReach && !this.duelUsed) return { kind: 'duel', cost, short };
    return { kind: 'none', cost, short };
  }
  attack(id: number): 'taken' | 'duel' {
    const o = this.attackOption(id);
    if (o.kind === 'none') throw new Error('cannot attack');
    if (o.kind === 'duel') { this.pendingDuel = id; this.duelUsed = true; return 'duel'; }
    this.take(id, o.cost, false);
    return 'taken';
  }
  resolveDuel(won: boolean) {
    const id = this.pendingDuel; if (id === null) throw new Error('no duel');
    this.pendingDuel = null;
    if (won) this.take(id, this.me.active!.hand, true);
    else this.listener({ type: 'repelled', player: this.current, region: id });
    this.phase = 'redeploy';
  }
  autoDuelChance(short: number) { return RULES.autoDuel[Math.min(short, RULES.autoDuel.length - 1)]; }
  private take(id: number, squads: number, duel: boolean) {
    const r = this.regions[id], prev = r.holder, prevSquads = r.squads;
    if (prevSquads > 0 && this.me.active!.clan === 'kasumi') this.pillage++;
    if (prev && prev !== 'bandits' && !prev.faded) {
      const b = this.players[prev.player].active!;
      b.hand += b.clan === 'shirai' ? prevSquads : prevSquads - 1;
    }
    const from = this.owned(this.current).find(o => ADJ[o].includes(id)) ?? this.owned(this.current)[0] ?? null;
    r.holder = { player: this.current, faded: false }; r.squads = squads;
    this.me.active!.hand -= squads; this.attacks++;
    this.listener({ type: 'conquer', player: this.current, region: id, from, squads, prev, prevSquads, duel });
  }
  canAbandon(id: number) { return this.phase === 'attack' && this.attacks === 0 && this.pendingDuel === null && this.owned(this.current).includes(id); }
  abandon(id: number) {
    if (!this.canAbandon(id)) throw new Error('cannot abandon');
    const r = this.regions[id]; this.me.active!.hand += r.squads; r.squads = 0; r.holder = null;
    this.listener({ type: 'abandon', player: this.current, region: id });
  }
  canFade() {
    const b = this.me.active;
    if (!b || this.pendingDuel !== null || b.turns === 0) return false;
    return (this.phase === 'attack' && (this.attacks === 0 || b.clan === 'kugutsu')) || (this.phase === 'redeploy' && b.clan === 'kugutsu');
  }
  fade() {
    if (!this.canFade()) throw new Error('cannot fade');
    for (const i of this.owned(this.current, true)) this.regions[i] = { holder: null, squads: 0 };
    for (const i of this.owned(this.current)) this.regions[i] = { holder: { player: this.current, faded: true }, squads: 1 };
    this.me.faded = this.me.active; this.me.active = null; this.fadedThisTurn = true;
    this.listener({ type: 'fade', player: this.current });
    this.finishTurn();
  }
  endAttacks() { if (this.phase !== 'attack' || this.pendingDuel !== null) throw new Error('not attacking'); this.phase = 'redeploy'; }
  /** Moves one squad between reserve and a region you hold. */
  shift(id: number, delta: 1 | -1): boolean {
    if (this.phase !== 'redeploy' || !this.owned(this.current).includes(id)) return false;
    const r = this.regions[id], b = this.me.active!;
    if (delta === 1 ? b.hand < 1 : r.squads < 2) return false;
    r.squads += delta; b.hand -= delta;
    this.listener({ type: 'move', player: this.current });
    return true;
  }
  /** Spreads reserve squads over the regions most open to attack. */
  autoPlace(player: number) {
    const b = this.players[player].active, own = this.owned(player);
    if (!b || !own.length) return;
    while (b.hand > 0) {
      let best = own[0], low = Infinity;
      for (const i of own) {
        const threat = (ADJ[i].some(a => { const h = this.regions[a].holder; return h && h !== 'bandits' && h.player !== player && !h.faded; }) ? 0 : 1.5) + (isRim(i) ? 0 : 0.4);
        const s = this.defence(i) + (REGIONS[i].terrain === 'mountain' ? 1 : 0) + threat;
        if (s < low) { low = s; best = i; }
      }
      this.regions[best].squads++; b.hand--;
    }
  }
  endTurn() {
    if (this.phase === 'attack') this.endAttacks();
    if (this.phase !== 'redeploy') throw new Error('cannot end turn');
    this.finishTurn();
  }
  scoreLines(player: number): ScoreLine[] {
    const p = this.players[player], own = this.owned(player), old = this.owned(player, true), out: ScoreLine[] = [];
    if (own.length) out.push({ label: 'Regions held', ryo: own.length });
    if (old.length) out.push({ label: 'Legend regions', ryo: old.length });
    const b = p.active;
    if (b) {
      const n = (t: string) => own.filter(i => REGIONS[i].terrain === t).length;
      const add = (label: string, ryo: number) => { if (ryo) out.push({ label, ryo }); };
      if (b.clan === 'mizuno') add('Mizuno rice fields', n('field'));
      if (b.clan === 'moriya') add('Moriya forests', n('forest'));
      if (b.clan === 'kasumi' && player === this.current) add('Kasumi raids', this.pillage);
      if (b.style === 'water') add('Lakeside trade', own.filter(isLakeside).length);
      if (b.style === 'trader' && b.turns === 0) add('Trader stock', 7);
    }
    return out;
  }
  private finishTurn() {
    for (const p of this.players) this.autoPlace(p.id);
    const lines = this.scoreLines(this.current), total = lines.reduce((s, l) => s + l.ryo, 0);
    this.me.ryo += total;
    if (this.me.active) this.me.active.turns++;
    this.listener({ type: 'score', player: this.current, lines, total });
    this.current++;
    if (this.current >= this.players.length) { this.current = 0; this.round++; }
    if (this.round > this.rounds) {
      this.phase = 'over'; this.current = 0;
      this.listener({ type: 'over', ranking: this.ranking() });
      return;
    }
    this.beginTurn();
  }
  toJSON() { const { regions, players, offers, current, round, rounds, phase, attacks, pillage, duelUsed } = this; return { regions, players, offers, current, round, rounds, phase, attacks, pillage, duelUsed, clanDeck: this.clanDeck, styleDeck: this.styleDeck }; }
  static load(d: ReturnType<Game['toJSON']>, seed: number) { const g = new Game({ players: d.players, seed }); Object.assign(g, structuredClone(d)); return g; }
  ranking() {
    const held = (p: number) => this.owned(p).length + this.owned(p, true).length;
    return this.players.map(p => p.id).sort((a, b) => this.players[b].ryo - this.players[a].ryo || held(b) - held(a));
  }
}
