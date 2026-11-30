import { HEROES, ALL_UNITS } from '../data/heroes';
import { SYNERGY_LIST } from '../data/synergies';
import type { FactionId, StatMods, SynergyDefinition, SynergyTier, TraitId } from '../types';
import type { ActiveSynergy } from './types';

/** Compute synergy progress for a set of hero ids (duplicates counted once). */
export function computeSynergies(heroIds: readonly string[]): ActiveSynergy[] {
  const unique = Array.from(new Set(heroIds)).filter((id) => ALL_UNITS[id]);
  const out: ActiveSynergy[] = [];
  for (const syn of SYNERGY_LIST) {
    const members = unique.filter((id) => heroMatches(id, syn));
    if (members.length === 0) continue;
    let tierIndex = -1;
    syn.tiers.forEach((tier, i) => {
      if (members.length >= tier.count) tierIndex = i;
    });
    const next = syn.tiers.find((t) => t.count > members.length);
    out.push({ synergyId: syn.id, count: members.length, tierIndex, nextCount: next ? next.count : null, heroIds: members });
  }
  // Active first, then closest to activation.
  return out.sort((a, b) => b.tierIndex - a.tierIndex || b.count - a.count || a.synergyId.localeCompare(b.synergyId));
}

export function heroMatches(heroId: string, syn: SynergyDefinition): boolean {
  const def = ALL_UNITS[heroId] ?? HEROES[heroId];
  if (!def) return false;
  if (syn.kind === 'faction') return def.faction === (syn.key as FactionId);
  return def.traits.includes(syn.key as TraitId);
}

export function activeTier(syn: SynergyDefinition, active: ActiveSynergy): SynergyTier | null {
  return active.tierIndex >= 0 ? (syn.tiers[active.tierIndex] ?? null) : null;
}

export function addMods(target: Required<StatMods>, add: StatMods | undefined): void {
  if (!add) return;
  for (const [k, v] of Object.entries(add) as [keyof StatMods, number][]) {
    target[k] = (target[k] ?? 0) + v;
  }
}

export function emptyMods(): Required<StatMods> {
  return {
    hpPct: 0, atkPct: 0, defPct: 0, spdPct: 0, critChance: 0, critDamage: 0, resistance: 0, energyGen: 0,
    startEnergy: 0, startGauge: 0, healPower: 0, shieldPower: 0, lifesteal: 0, dmgVsDebuffed: 0, dmgVsLowHp: 0,
    dotPower: 0, activePower: 0, aoePower: 0, summonPower: 0, damageTaken: 0,
  };
}
