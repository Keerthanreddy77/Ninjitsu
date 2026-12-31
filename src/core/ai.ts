import { REGIONS, isLakeside, ADJ } from './map.ts';
import type { Game, Offer } from './game.ts';
import { clan, style } from './content.ts';

const CLAN_VALUE: Record<string, number> = { kurogane: 3, hayate: 2, mizuno: 5, moriya: 6, kugutsu: 3, inukai: 3, kasumi: 5, shirai: 2 };
const STYLE_VALUE: Record<string, number> = { fire: 6, water: 7, earth: 4, wind: 2, lightning: 4, trader: 7, summoning: 2, genjutsu: 1 };

export function scoreOffer(g: Game, o: Offer, i: number) {
  const left = g.rounds - g.round + 1;
  const squads = clan(o.clan).squads + style(o.style).squads;
  const early = Math.min(1, left / 4);
  return squads * 1.25 * Math.min(left, 3) / 3 + (CLAN_VALUE[o.clan] + (o.style === 'trader' ? 0 : STYLE_VALUE[o.style])) * early + (o.style === 'trader' ? 7 : 0) + o.ryo - i * 1.1;
}
export function chooseDraft(g: Game) {
  let best = 0, bs = -Infinity;
  g.offers.forEach((o, i) => { if (!g.canDraft(i)) return; const s = scoreOffer(g, o, i) + g.rng() * 1.5; if (s > bs) { bs = s; best = i; } });
  return best;
}
function regionValue(g: Game, id: number) {
  const b = g.me.active!, r = REGIONS[id], h = g.regions[id].holder;
  let v = 1;
  if (b.clan === 'mizuno' && r.terrain === 'field') v++;
  if (b.clan === 'moriya' && r.terrain === 'forest') v++;
  if (b.style === 'water' && isLakeside(id)) v++;
  if (b.clan === 'kasumi' && g.regions[id].squads > 0) v += 0.5;
  if (r.terrain === 'mountain') v += 0.15;
  if (h && h !== 'bandits') {
    if (h.player === g.current) v -= 0.95;
    else v += 0.35 + (g.players[h.player].ryo >= g.me.ryo ? 0.25 : 0);
  }
  v += ADJ[id].filter(a => { const q = g.regions[a].holder; return q && q !== 'bandits' && q.player === g.current && !q.faded; }).length * 0.06;
  return v;
}
export function chooseAttack(g: Game): number | null {
  let best: number | null = null, bs = 0.12, duel: number | null = null, ds = 0;
  for (const r of REGIONS) {
    const o = g.attackOption(r.id); if (o.kind === 'none') continue;
    const v = regionValue(g, r.id);
    if (o.kind === 'attack') { const s = v / (o.cost + 0.4) + g.rng() * 0.03; if (s > bs) { bs = s; best = r.id; } }
    else { const s = v * g.autoDuelChance(o.short); if (s > ds) { ds = s; duel = r.id; } }
  }
  return best ?? duel;
}
/** Regions this clan could plausibly add with the squads in reserve. */
function outlook(g: Game) {
  let hand = g.me.active!.hand, n = 0;
  const costs = REGIONS.filter(r => g.reachable(r.id)).map(r => g.cost(r.id)).sort((a, b) => a - b);
  for (const c of costs) { if (hand >= c) { hand -= c; n++; } else break; }
  return n;
}
export function shouldFade(g: Game): boolean {
  if (!g.canFade() || g.attacks > 0) return false;
  const left = g.rounds - g.round;
  if (left < 2) return false;
  const own = g.owned(g.current).length, old = g.owned(g.current, true).length;
  const income = g.scoreLines(g.current).reduce((s, l) => s + l.ryo, 0) - old;
  const stay = income + outlook(g) * 0.9;
  return own >= 1 ? stay < 6.2 && own + 1 >= old && g.me.active!.turns >= 2 || (stay < 4 && own >= old) : true;
}
export function kugutsuLateFade(g: Game) {
  return g.canFade() && g.phase === 'redeploy' && g.me.active!.turns >= 1 && g.rounds - g.round >= 2 && g.owned(g.current).length >= Math.max(4, g.owned(g.current, true).length);
}
