/**
 * Tour des Échos — endless, increasingly difficult floors with rotating constraints.
 * Floors are identical for every player (seeded by floor number). Each floor rewards once.
 */
import { DIFFICULTY, REWARDS } from '../config/balance';
import { Rng } from '../core/rng';
import { BOSS_LIST, HEROES } from '../data/heroes';
import { RULES } from '../data/modifiers';
import { generateFormation } from '../procgen/formation';
import type { CombatantSpec } from '../combat/types';
import type { BattleModifier, FactionId, HeroRole, RewardDefinition } from '../types';
import { FACTIONS } from '../types';

export type TowerConstraint =
  | { type: 'none' }
  | { type: 'faction'; faction: FactionId }
  | { type: 'banRole'; role: HeroRole }
  | { type: 'noOrders' }
  | { type: 'rule'; ruleId: string };

export interface TowerFloor {
  floor: number;
  level: number;
  enemy: CombatantSpec[];
  constraint: TowerConstraint;
  modifiers: BattleModifier[];
  seed: string;
  isBossFloor: boolean;
}

const BANNABLE: HeroRole[] = ['mage', 'support', 'assassin', 'tank'];

export function getTowerFloor(floor: number): TowerFloor {
  const seed = `tower:${floor}`;
  const rng = new Rng(seed);
  const level = DIFFICULTY.towerLevel(floor);
  const isBossFloor = floor % 10 === 0;
  let constraint: TowerConstraint = { type: 'none' };
  const mod = floor % 5;
  if (!isBossFloor) {
    if (mod === 1 && floor > 1) constraint = { type: 'faction', faction: FACTIONS[Math.floor(floor / 5) % FACTIONS.length]! };
    else if (mod === 2 && floor > 5) constraint = { type: 'banRole', role: BANNABLE[Math.floor(floor / 5) % BANNABLE.length]! };
    else if (mod === 3 && floor > 5) constraint = { type: 'noOrders' };
    else if (mod === 4) constraint = { type: 'rule', ruleId: rng.pick(['acceleration', 'bastions', 'fureur', 'instinct', 'nuit']) };
  }
  let enemy: CombatantSpec[];
  if (isBossFloor) {
    const boss = BOSS_LIST[(floor / 10 - 1) % BOSS_LIST.length]!;
    enemy = generateFormation(rng, { level, size: 3, factionBias: boss.faction, biasStrength: 0.7, boss: { heroId: boss.id, hpMult: 2.8 } });
  } else {
    enemy = generateFormation(rng, {
      level,
      size: floor < 4 ? 4 : 5,
      factionBias: constraint.type === 'faction' ? constraint.faction : null,
      biasStrength: constraint.type === 'faction' ? 1 : 0,
    });
  }
  const modifiers: BattleModifier[] = constraint.type === 'rule' ? (RULES[constraint.ruleId]?.modifiers ?? []) : [];
  return { floor, level, enemy, constraint, modifiers, seed, isBossFloor };
}

/** Whether a hero may be fielded on this floor. */
export function towerAllows(floor: TowerFloor, heroId: string): boolean {
  const def = HEROES[heroId];
  if (!def) return false;
  if (floor.constraint.type === 'banRole') return def.role !== floor.constraint.role;
  return true;
}

export function towerOrdersAllowed(floor: TowerFloor): boolean {
  return floor.constraint.type !== 'noOrders';
}

export function towerRewards(floor: number): RewardDefinition[] {
  const t = REWARDS.tower;
  const out: RewardDefinition[] = [
    { type: 'essence', amount: t.essencePerFloor + floor * 2 },
    { type: 'xp', amount: 25 + floor * 2 },
  ];
  if (floor % t.milestoneEvery === 0) {
    out.push({ type: 'essence', amount: t.milestoneEssence });
    out.push({ type: 'fragments', amount: t.milestoneFragments });
  }
  return out;
}
