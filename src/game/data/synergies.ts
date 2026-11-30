/**
 * Faction and trait synergies. Thresholds are balancing hypotheses (see BALANCING.md):
 * factions activate at 2 and 4 heroes (4 heroes per faction in the initial roster),
 * traits at 2 and 4 (Invocateurs: 2 and 3).
 */
import type { PassiveDefinition, SynergyDefinition } from '../types';

function sp(id: string, p: Omit<PassiveDefinition, 'id' | 'nameKey' | 'flavorKey'>): PassiveDefinition {
  return { id, nameKey: `synergy.passive.${id}`, flavorKey: `synergy.passive.${id}`, ...p };
}

export const SYNERGY_LIST: SynergyDefinition[] = [
  // ── Factions ──
  {
    id: 'f_solariens', kind: 'faction', key: 'solariens', nameKey: 'faction.solariens.name', flavorKey: 'faction.solariens.synergy',
    tiers: [
      { count: 2, memberMods: { healPower: 0.2, shieldPower: 0.2 } },
      {
        count: 4,
        memberMods: { healPower: 0.22, shieldPower: 0.22 },
        memberPassives: [sp('s_sol4', { trigger: 'battleStart', effects: [{ kind: 'shield', target: 'self', power: 0.03, scaling: 'maxHp' }] })],
      },
    ],
  },
  {
    id: 'f_abyssaux', kind: 'faction', key: 'abyssaux', nameKey: 'faction.abyssaux.name', flavorKey: 'faction.abyssaux.synergy',
    tiers: [
      { count: 2, memberMods: { lifesteal: 0.1, dmgVsDebuffed: 0.1 } },
      { count: 4, memberMods: { lifesteal: 0.1, dmgVsDebuffed: 0.12 } },
    ],
  },
  {
    id: 'f_sylvains', kind: 'faction', key: 'sylvains', nameKey: 'faction.sylvains.name', flavorKey: 'faction.sylvains.synergy',
    tiers: [
      { count: 2, memberPassives: [sp('s_syl2', { trigger: 'battleStart', effects: [{ kind: 'status', target: 'self', status: 'regen', duration: 99, value: 0.03 }] })] },
      {
        count: 4,
        memberPassives: [sp('s_syl4', { trigger: 'battleStart', effects: [{ kind: 'status', target: 'self', status: 'regen', duration: 99, value: 0.035 }] })],
      },
    ],
  },
  {
    id: 'f_forges', kind: 'faction', key: 'forges', nameKey: 'faction.forges.name', flavorKey: 'faction.forges.synergy',
    tiers: [
      { count: 2, memberMods: { defPct: 0.2, startEnergy: 20 } },
      { count: 4, memberMods: { defPct: 0.22, startEnergy: 25, energyGen: 3 } },
    ],
  },
  {
    id: 'f_primordiaux', kind: 'faction', key: 'primordiaux', nameKey: 'faction.primordiaux.name', flavorKey: 'faction.primordiaux.synergy',
    tiers: [
      { count: 2, memberMods: { atkPct: 0.15 } },
      { count: 4, memberMods: { atkPct: 0.16 } },
    ],
  },
  {
    id: 'f_chroniques', kind: 'faction', key: 'chroniques', nameKey: 'faction.chroniques.name', flavorKey: 'faction.chroniques.synergy',
    tiers: [
      { count: 2, memberMods: { spdPct: 0.12 } },
      { count: 4, memberMods: { spdPct: 0.13 } },
    ],
  },
  // ── Traits transverses ──
  {
    id: 't_gardiens', kind: 'trait', key: 'gardiens', nameKey: 'trait.gardiens.name', flavorKey: 'trait.gardiens.flavor',
    tiers: [
      { count: 2, memberMods: { defPct: 0.12, resistance: 10 } },
      { count: 4, memberMods: { defPct: 0.15, resistance: 15 }, teamMods: { hpPct: 0.1 } },
    ],
  },
  {
    id: 't_arcanistes', kind: 'trait', key: 'arcanistes', nameKey: 'trait.arcanistes.name', flavorKey: 'trait.arcanistes.flavor',
    tiers: [
      { count: 2, memberMods: { startEnergy: 20 } },
      { count: 4, memberMods: { startEnergy: 30, activePower: 0.15 } },
    ],
  },
  {
    id: 't_invocateurs', kind: 'trait', key: 'invocateurs', nameKey: 'trait.invocateurs.name', flavorKey: 'trait.invocateurs.flavor',
    tiers: [
      { count: 2, memberMods: { summonPower: 0.35, hpPct: 0.05 } },
      { count: 3, memberMods: { summonPower: 0.7, hpPct: 0.1 } },
    ],
  },
  {
    id: 't_executeurs', kind: 'trait', key: 'executeurs', nameKey: 'trait.executeurs.name', flavorKey: 'trait.executeurs.flavor',
    tiers: [
      { count: 2, memberMods: { dmgVsLowHp: 0.2 } },
      {
        count: 4,
        memberMods: { dmgVsLowHp: 0.35 },
        memberPassives: [sp('s_exe4', { trigger: 'onKill', effects: [{ kind: 'energy', target: 'self', amount: 20 }], maxPerTurn: 1 })],
      },
    ],
  },
  {
    id: 't_alchimistes', kind: 'trait', key: 'alchimistes', nameKey: 'trait.alchimistes.name', flavorKey: 'trait.alchimistes.flavor',
    tiers: [
      { count: 2, teamMods: { dotPower: 0.2 } },
      { count: 4, teamMods: { dotPower: 0.4 }, memberMods: { dmgVsDebuffed: 0.1 } },
    ],
  },
  {
    id: 't_chronomanciens', kind: 'trait', key: 'chronomanciens', nameKey: 'trait.chronomanciens.name', flavorKey: 'trait.chronomanciens.flavor',
    tiers: [
      { count: 2, teamMods: { startGauge: 0.1 } },
      { count: 4, teamMods: { startGauge: 0.2 }, enemyMods: { startGauge: -0.1 } },
    ],
  },
  {
    id: 't_elementalistes', kind: 'trait', key: 'elementalistes', nameKey: 'trait.elementalistes.name', flavorKey: 'trait.elementalistes.flavor',
    tiers: [
      { count: 2, memberMods: { critChance: 0.1 } },
      { count: 4, memberMods: { critChance: 0.12 }, teamMods: { aoePower: 0.15 } },
    ],
  },
];

export const SYNERGIES: Record<string, SynergyDefinition> = Object.fromEntries(SYNERGY_LIST.map((s) => [s.id, s]));
