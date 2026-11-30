/**
 * Défi du jour — one shared deterministic challenge per UTC date.
 * Every player gets the same enemies, rules, hero pool (standardised level, no mastery)
 * and bonus objective, so scores are comparable. Generation is validated by simulation
 * so that the challenge is solvable but not trivial.
 */
import { DIFFICULTY, REWARDS } from '../config/balance';
import { simulateBattle } from '../combat/engine';
import type { BattleInput, BattleResult, CombatantSpec, TacticalOrderUse, VictoryCondition } from '../combat/types';
import { Rng } from '../core/rng';
import { HERO_LIST, HEROES } from '../data/heroes';
import { RULE_LIST, ruleModifiers } from '../data/modifiers';
import { generateFormation } from '../procgen/formation';
import { autoFormation } from '../team';
import type { FactionId, RewardDefinition, TeamSlotAssignment } from '../types';
import { FACTIONS } from '../types';

export type DailyBonusId = 'noOrders' | 'factionCount' | 'roleDiversity' | 'fastWin' | 'noLoss';

export interface DailyChallenge {
  dateKey: string;
  seed: string;
  level: number;
  enemy: CombatantSpec[];
  heroPool: string[];
  rules: string[];
  victory: VictoryCondition;
  bonus: { id: DailyBonusId; faction?: FactionId };
  attempt: number;
}

export const DAILY_POOL_SIZE = 10;
const MAX_ATTEMPTS = 6;
const VALIDATION_TEAMS = 10;

function pickPool(rng: Rng): string[] {
  const all = HERO_LIST.filter((h) => h.obtainable);
  const fronts = rng.sample(all.filter((h) => h.role === 'tank' || h.role === 'fighter'), 3);
  const support = rng.sample(all.filter((h) => h.role === 'support' && !fronts.includes(h)), 1);
  const rest = rng.sample(all.filter((h) => !fronts.includes(h) && !support.includes(h)), DAILY_POOL_SIZE - fronts.length - support.length);
  return [...fronts, ...support, ...rest].map((h) => h.id).sort();
}

function buildCandidate(dateKey: string, attempt: number, levelShift: number): DailyChallenge {
  const seed = `daily:${dateKey}:${attempt}`;
  const rng = new Rng(seed);
  const roll = rng.next();
  const victory: VictoryCondition = roll < 0.6 ? { type: 'eliminate' } : roll < 0.8 ? { type: 'boss' } : { type: 'survive', time: 120 };
  const level = DIFFICULTY.dailyLevel + levelShift + (victory.type === 'survive' ? 4 : 0);
  const enemyFaction = rng.chance(0.5) ? rng.pick(FACTIONS) : null;
  const enemy = generateFormation(rng, { level, size: 5, factionBias: enemyFaction, biasStrength: 0.7, budget: 1.05 });
  if (victory.type === 'boss') {
    const champion = enemy.slice().sort((a, b) => b.slot - a.slot)[0];
    if (champion) {
      champion.isBoss = true;
      champion.bossHpMult = 1.8;
    }
  }
  const generic = RULE_LIST.filter((r) => !r.id.startsWith('faveur_'));
  const rules = rng.sample(generic, 2).map((r) => r.id);
  const bonusId = rng.pick<DailyBonusId>(['noOrders', 'factionCount', 'roleDiversity', 'fastWin', 'noLoss']);
  const heroPool = pickPool(rng);
  let faction: FactionId | undefined;
  if (bonusId === 'factionCount') {
    const counts = new Map<FactionId, number>();
    for (const id of heroPool) {
      const f = HEROES[id]!.faction;
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    faction = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
    rules.push(`faveur_${faction}`);
  }
  return { dateKey, seed, level, enemy, heroPool, rules, victory, bonus: { id: bonusId, faction }, attempt };
}

/** Standardised player units: fixed level, no mastery, regardless of the player's collection. */
export function dailyPlayerSpecs(slots: TeamSlotAssignment[]): CombatantSpec[] {
  return slots.map((s) => ({ heroId: s.heroId, slot: s.slot, level: DIFFICULTY.dailyLevel, masteryRank: 0 }));
}

export function dailyBattleInput(ch: DailyChallenge, slots: TeamSlotAssignment[], orders: TacticalOrderUse[] = [], seedSuffix = ''): BattleInput {
  return {
    player: { units: dailyPlayerSpecs(slots) },
    enemy: { units: ch.enemy },
    seed: `${ch.seed}:battle${seedSuffix}`,
    modifiers: ruleModifiers(ch.rules),
    victory: ch.victory,
    orders,
  };
}

export function simulateDaily(ch: DailyChallenge, slots: TeamSlotAssignment[], seedSuffix = ''): BattleResult {
  return simulateBattle(dailyBattleInput(ch, slots, [], seedSuffix));
}

/** Count how many random pool teams beat the candidate (solvability probe). */
export function probeDifficulty(ch: DailyChallenge, teams = VALIDATION_TEAMS): number {
  const rng = new Rng(`${ch.seed}:probe`);
  let wins = 0;
  for (let i = 0; i < teams; i++) {
    const ids = rng.sample(ch.heroPool, 5);
    const res = simulateDaily(ch, autoFormation(ids), `:probe${i}`);
    if (res.winner === 'player') wins++;
  }
  return wins;
}

const cache = new Map<string, DailyChallenge>();

export function generateDaily(dateKey: string): DailyChallenge {
  const hit = cache.get(dateKey);
  if (hit) return hit;
  let shift = 0;
  let chosen: DailyChallenge | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const cand = buildCandidate(dateKey, attempt, shift);
    const wins = probeDifficulty(cand);
    if (wins >= 1 && wins <= VALIDATION_TEAMS - 2) {
      chosen = cand;
      break;
    }
    shift += wins === 0 ? -3 : 2;
    chosen = cand;
  }
  // Last resort: guarantee solvability by easing the level until a probe team wins.
  if (chosen && probeDifficulty(chosen) === 0) {
    for (let ease = 1; ease <= 6; ease++) {
      const eased = { ...chosen, level: chosen.level - ease * 2, enemy: chosen.enemy.map((e) => ({ ...e, level: Math.max(1, e.level - ease * 2) })) };
      if (probeDifficulty(eased) > 0) {
        chosen = eased;
        break;
      }
    }
  }
  const final = chosen!;
  cache.set(dateKey, final);
  return final;
}

export interface DailyScore {
  score: number;
  won: boolean;
  tier: number;
  breakdown: { key: string; value: number }[];
}

export function scoreDaily(ch: DailyChallenge, result: BattleResult, teamHeroIds: string[]): DailyScore {
  const breakdown: { key: string; value: number }[] = [];
  const won = result.winner === 'player';
  if (!won) {
    const enemies = result.initialUnits.filter((u) => u.side === 'enemy' && !u.isSummon);
    const total = enemies.reduce((s, u) => s + u.maxHp, 0) || 1;
    const dealt = result.heroStatistics.filter((h) => h.side === 'enemy' && !h.isSummon).reduce((s, h) => s + (1 - h.hpPct), 0);
    const value = Math.round((dealt / Math.max(1, enemies.length)) * 600);
    void total;
    breakdown.push({ key: 'daily.score.partial', value });
    return { score: value, won, tier: 0, breakdown };
  }
  breakdown.push({ key: 'daily.score.victory', value: 1000 });
  breakdown.push({ key: 'daily.score.health', value: Math.round(result.playerHpRemaining * 800) });
  breakdown.push({ key: 'daily.score.speed', value: Math.max(0, 30 - result.rounds) * 25 });
  let bonus = 0;
  const lost = result.heroStatistics.filter((h) => h.side === 'player' && !h.isSummon && !h.survived).length;
  switch (ch.bonus.id) {
    case 'noOrders':
      bonus = result.ordersUsed === 0 ? 300 : 0;
      break;
    case 'factionCount':
      bonus = teamHeroIds.filter((id) => HEROES[id]?.faction === ch.bonus.faction).length * 120;
      break;
    case 'roleDiversity': {
      const roles = new Set(teamHeroIds.map((id) => HEROES[id]?.role));
      bonus = Math.max(0, roles.size - 2) * 100;
      break;
    }
    case 'fastWin':
      bonus = Math.max(0, 20 - result.rounds) * 40;
      break;
    case 'noLoss':
      bonus = lost === 0 ? 400 : 0;
      break;
  }
  breakdown.push({ key: `daily.bonusScore.${ch.bonus.id}`, value: bonus });
  const score = breakdown.reduce((s, b) => s + b.value, 0);
  return { score, won, tier: scoreTier(score), breakdown };
}

export function scoreTier(score: number): number {
  const th = REWARDS.daily.scoreTierThresholds;
  let tier = 0;
  for (let i = 1; i < th.length; i++) if (score >= (th[i] ?? Infinity)) tier = i;
  return tier;
}

/** Rewards for a given day: completion once, then each reached score tier once. */
export function dailyRewardKeys(dateKey: string, score: DailyScore): { key: string; rewards: RewardDefinition[] }[] {
  if (!score.won) return [];
  const d = REWARDS.daily;
  const out: { key: string; rewards: RewardDefinition[] }[] = [
    {
      key: `daily:${dateKey}:win`,
      rewards: [
        { type: 'essence', amount: d.completionEssence },
        { type: 'fragments', amount: d.completionFragments },
        { type: 'xp', amount: d.xp },
      ],
    },
  ];
  for (let t = 1; t <= score.tier; t++) {
    out.push({ key: `daily:${dateKey}:tier${t}`, rewards: [{ type: 'essence', amount: d.scoreTierEssence[t] ?? 0 }] });
  }
  return out;
}
