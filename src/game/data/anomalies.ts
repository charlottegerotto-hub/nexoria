/**
 * « Anomalies » — temporary expedition upgrades. Each one is a player-side BattleModifier
 * that interacts with hero abilities and synergies. They reset at the end of an expedition.
 */
import type { BattleModifier, PassiveDefinition } from '../types';

export type AnomalyTier = 'common' | 'rare' | 'epic';

export interface AnomalyDefinition {
  id: string;
  nameKey: string;
  descKey: string;
  tier: AnomalyTier;
  modifier: BattleModifier;
}

function ap(id: string, p: Omit<PassiveDefinition, 'id' | 'nameKey' | 'flavorKey'>): PassiveDefinition {
  return { id: `an_${id}`, nameKey: `anomaly.${id}.name`, flavorKey: `anomaly.${id}.desc`, ...p };
}

function anomaly(id: string, tier: AnomalyTier, modifier: Omit<BattleModifier, 'id' | 'side'>): AnomalyDefinition {
  return { id, nameKey: `anomaly.${id}.name`, descKey: `anomaly.${id}.desc`, tier, modifier: { id: `anomaly:${id}`, side: 'player', ...modifier } };
}

export const ANOMALY_LIST: AnomalyDefinition[] = [
  anomaly('lames', 'common', { filter: { role: 'assassin' }, statMods: { critChance: 0.2 } }),
  anomaly('rempart', 'common', { filter: { row: 0 }, statMods: { resistance: 20, defPct: 0.15 } }),
  anomaly('cadence', 'common', { statMods: { spdPct: 0.08 } }),
  anomaly('vigueur', 'common', { statMods: { hpPct: 0.12 } }),
  anomaly('etincelle', 'common', { statMods: { startEnergy: 25 } }),
  anomaly('venin', 'common', { statMods: { dotPower: 0.3 } }),
  anomaly('aube', 'rare', {
    passives: [ap('aube', { trigger: 'onShieldDone', effects: [{ kind: 'heal', target: 'eventTarget', power: 0.25 }], maxPerTurn: 2 })],
  }),
  anomaly('contagion', 'rare', {
    passives: [ap('contagion', {
      trigger: 'onStatusInflicted',
      statusFilter: ['poison'],
      effects: [{ kind: 'status', target: 'adjacentOfEventTarget', status: 'poison', duration: 2, value: 0.12 }],
      maxPerTurn: 1,
    })],
  }),
  anomaly('moisson', 'rare', {
    passives: [ap('moisson', { trigger: 'onKill', effects: [{ kind: 'energy', target: 'allAllies', amount: 15 }], maxPerTurn: 1 })],
  }),
  anomaly('ferveur', 'rare', {
    passives: [ap('ferveur', { trigger: 'onHealDone', effects: [{ kind: 'status', target: 'self', status: 'atkUp', duration: 2, value: 0.15 }], maxPerTurn: 1 })],
  }),
  anomaly('represailles', 'rare', {
    filter: { row: 0 },
    passives: [ap('represailles', { trigger: 'onDamaged', chance: 0.3, effects: [{ kind: 'damage', target: 'eventSource', power: 0.5 }] })],
  }),
  anomaly('braise', 'rare', {
    passives: [ap('braise', { trigger: 'onCrit', effects: [{ kind: 'status', target: 'eventTarget', status: 'burn', duration: 2, value: 0.15 }], maxPerTurn: 1 })],
  }),
  anomaly('executeur', 'rare', { statMods: { dmgVsLowHp: 0.3 } }),
  anomaly('conducteur', 'rare', { filter: { role: 'support' }, statMods: { energyGen: 12, healPower: 0.2 } }),
  anomaly('echo_double', 'epic', { flags: { firstActiveTwice: true } }),
  anomaly('sablier', 'epic', {
    passives: [ap('sablier', { trigger: 'battleStart', effects: [{ kind: 'gauge', target: 'self', amount: 0.35 }] })],
  }),
  anomaly('egide', 'epic', {
    passives: [ap('egide', { trigger: 'battleStart', effects: [{ kind: 'shield', target: 'self', power: 0.18, scaling: 'maxHp' }] })],
  }),
  anomaly('vampirisme', 'epic', { statMods: { lifesteal: 0.15 } }),
  anomaly('surcharge', 'epic', { statMods: { activePower: 0.3 } }),
  anomaly('symbiose', 'epic', {
    passives: [ap('symbiose', { trigger: 'onActive', effects: [{ kind: 'heal', target: 'adjacentAllies', power: 0.4 }] })],
  }),
];

export const ANOMALIES: Record<string, AnomalyDefinition> = Object.fromEntries(ANOMALY_LIST.map((a) => [a.id, a]));

export const ANOMALY_TIER_WEIGHT: Record<AnomalyTier, number> = { common: 6, rare: 3, epic: 1 };
