/** Rotating rule modifiers used by the Défi du jour, the Tour des Échos and events. */
import type { BattleModifier, FactionId } from '../types';
import { FACTIONS } from '../types';

export interface RuleModifierDefinition {
  id: string;
  nameKey: string;
  descKey: string;
  modifiers: BattleModifier[];
}

function rule(id: string, modifiers: Omit<BattleModifier, 'id'>[]): RuleModifierDefinition {
  return {
    id,
    nameKey: `rule.${id}.name`,
    descKey: `rule.${id}.desc`,
    modifiers: modifiers.map((m, i) => ({ id: `rule:${id}:${i}`, ...m })),
  };
}

export const RULE_LIST: RuleModifierDefinition[] = [
  rule('brume', [{
    side: 'both',
    passives: [{
      id: 'rule_brume', nameKey: 'rule.brume.name', flavorKey: 'rule.brume.desc', trigger: 'battleStart',
      effects: [{ kind: 'status', target: 'self', status: 'poison', duration: 3, value: 0.15 }],
    }],
  }]),
  rule('zenith', [{ side: 'both', flags: { healingTakenPct: 0.3 } }]),
  rule('fureur', [{ side: 'both', flags: { damageDealtPct: 0.25 } }]),
  rule('acceleration', [{ side: 'both', statMods: { spdPct: 0.25 } }]),
  rule('bastions', [{ side: 'both', filter: { row: 0 }, statMods: { defPct: 0.3 } }]),
  rule('fragilite', [{ side: 'both', statMods: { hpPct: -0.2 } }]),
  rule('surcharge', [{ side: 'both', statMods: { startEnergy: 50 } }]),
  rule('echo', [{ side: 'player', flags: { firstActiveTwice: true } }]),
  rule('instinct', [{ side: 'both', statMods: { critChance: 0.15 } }]),
  rule('nuit', [{ side: 'both', filter: { row: 1 }, statMods: { atkPct: 0.2 } }]),
  rule('epines', [{
    side: 'enemy',
    passives: [{
      id: 'rule_epines', nameKey: 'rule.epines.name', flavorKey: 'rule.epines.desc', trigger: 'onDamaged', chance: 0.3,
      effects: [{ kind: 'damage', target: 'eventSource', power: 0.4 }],
    }],
  }]),
  rule('aegis', [{
    side: 'player',
    passives: [{
      id: 'rule_aegis', nameKey: 'rule.aegis.name', flavorKey: 'rule.aegis.desc', trigger: 'battleStart',
      effects: [{ kind: 'shield', target: 'self', power: 0.12, scaling: 'maxHp' }],
    }],
  }]),
  ...FACTIONS.map((f: FactionId) => rule(`faveur_${f}`, [{ side: 'player', filter: { faction: f }, statMods: { atkPct: 0.2, hpPct: 0.2 } }])),
];

export const RULES: Record<string, RuleModifierDefinition> = Object.fromEntries(RULE_LIST.map((r) => [r.id, r]));

export function ruleModifiers(ids: string[]): BattleModifier[] {
  return ids.flatMap((id) => RULES[id]?.modifiers ?? []);
}
