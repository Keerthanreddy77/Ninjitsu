import { BEATS, CLASSIC, JUTSU, type Jutsu, type Sign } from './content.ts';
import type { Rng } from './rng.ts';

export const DUEL = { hp: 60, chakra: 60, maxChakra: 100, regen: 4, minInterval: 0.4, travel: 0.95, fizzle: 0.5, stun: 0.6, feintCost: 10, feintRest: 6, time: 45 };
export interface Fighter {
  hp: number; maxHp: number; chakra: number; seq: Sign[]; ready: number; guard: boolean; feintAt: number;
  last: string | null; repeats: number; incoming: { jutsu: Jutsu; t: number; power: number } | null;
}
export type DuelEvent =
  | { type: 'sign'; who: 0 | 1; sign: Sign; index: number }
  | { type: 'fizzle'; who: 0 | 1; reason: 'unknown' | 'chakra' }
  | { type: 'feint'; who: 0 | 1 }
  | { type: 'launch'; who: 0 | 1; jutsu: Jutsu; power: number }
  | { type: 'clash'; winner: 0 | 1 | null; a: Jutsu; b: Jutsu }
  | { type: 'hit'; who: 0 | 1; jutsu: Jutsu; damage: number; guarded: boolean }
  | { type: 'end'; winner: 0 | 1 };

export const matching = (seq: Sign[], book: Jutsu[] = JUTSU) => book.filter(j => seq.every((s, i) => j.signs[i] === s));
const fighter = (hp: number): Fighter => ({ hp, maxHp: hp, chakra: DUEL.chakra, seq: [], ready: 0, guard: false, feintAt: -99, last: null, repeats: 0, incoming: null });

/** Two ninja weaving hand signs in real time. Fighter 0 attacks, fighter 1 defends. */
export class Duel {
  f: [Fighter, Fighter]; time = 0; over = false; winner: 0 | 1 | null = null; events: DuelEvent[] = []; slow: number; books: [Jutsu[], Jutsu[]]; edge: Record<string, number>;
  /** `book`, `bonus` and `edge` are what the first ninja brings: jutsu, extra health, and power gained by practice. */
  constructor(opts: { short: number; slow?: number; defenderBonus?: number; book?: Jutsu[]; bonus?: number; edge?: Record<string, number> }) {
    this.books = [opts.book ?? CLASSIC, CLASSIC]; this.edge = opts.edge ?? {};
    this.f = [fighter(DUEL.hp + (opts.bonus ?? 0)), fighter(DUEL.hp + Math.max(0, opts.short - 1) * 8 + (opts.defenderBonus ?? 0))];
    this.slow = opts.slow ?? 1;
  }
  canSign(who: 0 | 1) { return !this.over && !this.f[who].guard && this.time >= this.f[who].ready; }
  sign(who: 0 | 1, s: Sign): boolean {
    if (!this.canSign(who)) return false;
    const me = this.f[who];
    me.seq.push(s); me.ready = this.time + DUEL.minInterval;
    this.events.push({ type: 'sign', who, sign: s, index: me.seq.length - 1 });
    const m = matching(me.seq, this.books[who]);
    if (!m.length) { this.fail(who, 'unknown'); return true; }
    const done = m.find(j => j.signs.length === me.seq.length);
    if (done) this.launch(who, done);
    return true;
  }
  private fail(who: 0 | 1, reason: 'unknown' | 'chakra') {
    const me = this.f[who]; me.seq = []; me.ready = this.time + DUEL.fizzle;
    this.events.push({ type: 'fizzle', who, reason });
  }
  canFeint(who: 0 | 1) { const m = this.f[who]; return !this.over && m.seq.length > 0 && m.chakra >= DUEL.feintCost && this.time - m.feintAt >= DUEL.feintRest; }
  feint(who: 0 | 1) {
    if (!this.canFeint(who)) return false;
    const m = this.f[who]; m.seq = []; m.chakra -= DUEL.feintCost; m.feintAt = this.time; m.ready = this.time;
    this.events.push({ type: 'feint', who }); return true;
  }
  guard(who: 0 | 1, on: boolean) { if (this.over) return; const m = this.f[who]; if (on && !m.guard) m.seq = []; m.guard = on; }
  private launch(who: 0 | 1, j: Jutsu) {
    const me = this.f[who], foe = (1 - who) as 0 | 1;
    if (me.chakra < j.chakra) return this.fail(who, 'chakra');
    me.chakra -= j.chakra; me.seq = [];
    me.repeats = me.last === j.id ? me.repeats + 1 : 0; me.last = j.id;
    const power = Math.max(0.25, Math.pow(0.5, me.repeats)) * (who === 0 ? this.edge[j.id] ?? 1 : 1);
    const inc = me.incoming;
    if (inc) {
      me.incoming = null;
      if (BEATS[j.nature] === inc.jutsu.nature) {
        this.events.push({ type: 'clash', winner: who, a: j, b: inc.jutsu });
        this.send(foe, who, j, power);
      } else if (BEATS[inc.jutsu.nature] === j.nature) {
        this.events.push({ type: 'clash', winner: foe, a: j, b: inc.jutsu });
        me.incoming = inc;
      } else {
        this.events.push({ type: 'clash', winner: null, a: j, b: inc.jutsu });
        const diff = j.damage * power - inc.jutsu.damage * inc.power;
        if (diff > 5) this.send(foe, who, j, diff / j.damage);
        else if (diff < -5) me.incoming = { ...inc, power: -diff / inc.jutsu.damage };
      }
      return;
    }
    this.send(foe, who, j, power);
  }
  private send(target: 0 | 1, who: 0 | 1, jutsu: Jutsu, power: number) {
    this.events.push({ type: 'launch', who, jutsu, power });
    const t = this.f[target];
    if (t.incoming) this.land(target);
    if (!this.over) t.incoming = { jutsu, t: DUEL.travel * this.slow, power };
  }
  private land(who: 0 | 1) {
    const m = this.f[who], inc = m.incoming!; m.incoming = null;
    const damage = Math.round(inc.jutsu.damage * inc.power * (m.guard ? 0.5 : 1));
    m.hp = Math.max(0, m.hp - damage);
    if (!m.guard) { m.seq = []; m.ready = this.time + DUEL.stun; }
    this.events.push({ type: 'hit', who, jutsu: inc.jutsu, damage, guarded: m.guard });
    if (m.hp <= 0) this.finish((1 - who) as 0 | 1);
  }
  private finish(w: 0 | 1) { if (this.over) return; this.over = true; this.winner = w; this.events.push({ type: 'end', winner: w }); }
  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    for (const who of [0, 1] as const) {
      const m = this.f[who];
      m.chakra = Math.min(DUEL.maxChakra, m.chakra + DUEL.regen * dt);
      if (m.incoming) { m.incoming.t -= dt; if (m.incoming.t <= 0) this.land(who); if (this.over) return; }
    }
    if (this.time >= DUEL.time) {
      const a = this.f[0].hp / this.f[0].maxHp, b = this.f[1].hp / this.f[1].maxHp;
      this.finish(a > b ? 0 : 1);
    }
  }
  drain() { const e = this.events; this.events = []; return e; }
}

export interface DuelSkill { tempo: number; notice: number; react: number; feints: number; guards: number }
export const SKILLS: Record<'calm' | 'fair' | 'fierce', DuelSkill> = {
  calm: { tempo: 1.05, notice: 0.35, react: 0.9, feints: 0, guards: 0.25 },
  fair: { tempo: 0.8, notice: 0.6, react: 0.65, feints: 0.12, guards: 0.45 },
  fierce: { tempo: 0.6, notice: 0.85, react: 0.5, feints: 0.22, guards: 0.65 },
};
/** Opponent that only acts on signs already shown, after a reaction delay. */
export class DuelMind {
  private plan: Jutsu | null = null; private next = 1.2; private seen: { at: number; seq: Sign[] }[] = []; private judged = ''; private guardUntil = 0; private incomingSeen = false; private feintAt = -1;
  who: 0 | 1; skill: DuelSkill; rng: Rng;
  constructor(who: 0 | 1, skill: DuelSkill, rng: Rng) { this.who = who; this.skill = skill; this.rng = rng; }
  private pick(d: Duel): Jutsu {
    const me = d.f[this.who];
    const book = d.books[this.who], can = book.filter(j => j.chakra <= me.chakra + 6 && j.id !== me.last);
    const open = (can.length ? can : book.slice(0, 1)).filter(j => me.seq.every((s, i) => j.signs[i] === s));
    const pool = open.length ? open : matching(me.seq, book);
    return pool[Math.floor(this.rng() * pool.length)];
  }
  update(d: Duel) {
    if (d.over) return;
    const me = d.f[this.who], foe = d.f[1 - this.who], t = d.time, k = d.slow;
    const last = this.seen[this.seen.length - 1];
    if (!last || last.seq.join() !== foe.seq.join()) this.seen.push({ at: t, seq: foe.seq.slice() });
    while (this.seen.length > 1 && t - this.seen[1].at >= this.skill.react * k) this.seen.shift();
    const known = t - this.seen[0].at >= this.skill.react * k ? this.seen[0].seq : [];
    if (me.incoming && !this.incomingSeen) {
      this.incomingSeen = true;
      const left = this.plan && BEATS[this.plan.nature] === me.incoming.jutsu.nature ? (this.plan.signs.length - me.seq.length) * this.skill.tempo * k : 9;
      if (left > me.incoming.t && this.rng() < this.skill.guards) this.guardUntil = t + me.incoming.t + 0.1;
    }
    if (!me.incoming) this.incomingSeen = false;
    const guarding = t < this.guardUntil;
    if (guarding !== me.guard) { d.guard(this.who, guarding); if (guarding) { this.plan = null; this.next = this.guardUntil + 0.3; } }
    if (guarding) return;
    if (known.length >= 2 && known.join() !== this.judged) {
      this.judged = known.join();
      const m = matching(known, d.books[1 - this.who]);
      if (m.length === 1 && this.rng() < this.skill.notice) {
        const counter = d.books[this.who].find(j => BEATS[j.nature] === m[0].nature && j.chakra <= me.chakra);
        const fits = counter && me.seq.every((s, i) => counter.signs[i] === s);
        if (counter && (fits || d.feint(this.who))) this.plan = counter;
      }
    }
    if (t < this.next || !d.canSign(this.who)) return;
    if (!this.plan || !me.seq.every((s, i) => this.plan!.signs[i] === s)) { this.plan = this.pick(d); this.feintAt = this.rng() < this.skill.feints ? 2 : -1; }
    if (me.seq.length === this.feintAt && d.canFeint(this.who)) { d.feint(this.who); this.plan = this.pick(d); this.feintAt = -1; }
    const s = this.plan.signs[me.seq.length];
    d.sign(this.who, s);
    this.next = t + this.skill.tempo * k * (0.9 + this.rng() * 0.25);
    if (!me.seq.length) { this.plan = null; this.next += (0.5 + this.rng() * 0.6) * k; }
  }
}
