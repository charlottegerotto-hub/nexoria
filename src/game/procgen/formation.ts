/**
 * Constrained procedural enemy formations.
 * Generated formations respect: valid hero ids, size 1–5, no duplicates, at least one frontliner,
 * at most two assassins, a target power budget (closest of N candidates), and an optional faction bias.
 */
import { unitPower } from '../combat/engine';
import type { CombatantSpec } from '../combat/types';
import { Rng } from '../core/rng';
import { HERO_LIST, HEROES } from '../data/heroes';
import { autoFormation } from '../team';
import type { FactionId, HeroRole, Slot } from '../types';

export interface FormationRequest {
  level: number;
  size: number;
  factionBias?: FactionId | null;
  /** 0 = none, 1 = strong (mono-faction tendency). */
  biasStrength?: number;
  /** Relative difficulty budget (1 = average team of `size` heroes at `level`). */
  budget?: number;
  pool?: string[];
  exclude?: string[];
  boss?: { heroId: string; hpMult: number; slot?: Slot };
  candidates?: number;
}

const MAX_ASSASSINS = 2;
const MAX_TANKS = 2;

function averagePower(level: number): number {
  const all = HERO_LIST.filter((h) => h.obtainable);
  return all.reduce((s, h) => s + unitPower(h.id, level), 0) / all.length;
}

const avgCache = new Map<number, number>();
function avgPowerCached(level: number): number {
  let v = avgCache.get(level);
  if (v === undefined) {
    v = averagePower(level);
    avgCache.set(level, v);
  }
  return v;
}

export function pickComposition(rng: Rng, req: FormationRequest): string[] {
  const exclude = new Set(req.exclude ?? []);
  const pool = (req.pool ?? HERO_LIST.filter((h) => h.obtainable).map((h) => h.id)).filter((id) => HEROES[id] && !exclude.has(id));
  const size = Math.max(1, Math.min(5, req.size, pool.length));
  const chosen: string[] = [];
  const count = (role: HeroRole) => chosen.filter((id) => HEROES[id]?.role === role).length;
  const weight = (id: string) => {
    const def = HEROES[id]!;
    let w = 1;
    if (req.factionBias && def.faction === req.factionBias) w += 4 * (req.biasStrength ?? 0.5);
    if (def.role === 'assassin' && count('assassin') >= MAX_ASSASSINS) return 0;
    if (def.role === 'tank' && count('tank') >= MAX_TANKS) return 0;
    return w;
  };
  // Guarantee a frontliner first.
  const fronts = pool.filter((id) => ['tank', 'fighter'].includes(HEROES[id]!.role));
  if (fronts.length > 0 && size > 1) chosen.push(rng.weighted(fronts, weight));
  while (chosen.length < size) {
    const remaining = pool.filter((id) => !chosen.includes(id));
    if (remaining.length === 0) break;
    const viable = remaining.filter((id) => weight(id) > 0);
    chosen.push(rng.weighted(viable.length ? viable : remaining, weight));
  }
  return chosen;
}

export function generateFormation(rng: Rng, req: FormationRequest): CombatantSpec[] {
  const tries = Math.max(1, req.candidates ?? 5);
  const target = avgPowerCached(req.level) * Math.max(1, req.size) * (req.budget ?? 1);
  let best: string[] = [];
  let bestDelta = Infinity;
  for (let i = 0; i < tries; i++) {
    const comp = pickComposition(rng, req);
    const power = comp.reduce((s, id) => s + unitPower(id, req.level), 0);
    const delta = Math.abs(power - target);
    if (delta < bestDelta) {
      best = comp;
      bestDelta = delta;
    }
  }
  const specs: CombatantSpec[] = autoFormation(best).map((a) => ({ heroId: a.heroId, slot: a.slot, level: req.level }));
  if (req.boss) {
    const bossDef = req.boss;
    const preferred: Slot = bossDef.slot ?? 1;
    const occupant = specs.find((s) => s.slot === preferred);
    if (occupant) {
      const used = new Set(specs.map((s) => s.slot));
      const free = ([0, 1, 2, 3, 4, 5] as Slot[]).find((s) => !used.has(s));
      if (free !== undefined) occupant.slot = free;
      else specs.splice(specs.indexOf(occupant), 1);
    }
    specs.push({ heroId: bossDef.heroId, slot: preferred, level: req.level + 1, isBoss: true, bossHpMult: bossDef.hpMult });
    if (specs.length > 6) specs.length = 6;
  }
  return specs;
}

/** Sanity check used by tests and generators. */
export function isValidFormation(specs: CombatantSpec[]): boolean {
  if (specs.length === 0 || specs.length > 6) return false;
  const slots = new Set(specs.map((s) => s.slot));
  const ids = new Set(specs.map((s) => s.heroId));
  if (slots.size !== specs.length || ids.size !== specs.length) return false;
  return specs.every((s) => s.slot >= 0 && s.slot <= 5 && s.level >= 1);
}
