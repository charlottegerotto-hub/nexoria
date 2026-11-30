/**
 * Central balancing configuration.
 * Every tunable number of the combat, summoning, economy and progression systems lives here,
 * so that the game and the offline balancing simulator (scripts/simulate.ts) share one source of truth.
 * All values are initial hypotheses validated by simulation — see BALANCING.md.
 */
import type { HeroRarity } from '../types';

export const COMBAT = {
  /** Gauge value a unit must reach to act. Base speed ~100 → one action every 10 time units. */
  gaugeMax: 1000,
  /** Battle time limit (time units). ~25 actions per unit at speed 100. */
  maxTime: 260,
  energyMax: 100,
  energyPerAction: 25,
  energyOnHit: 8,
  /** Defense mitigation: reduction = def / (def + defK * levelFactor). */
  defK: 320,
  levelGrowth: 0.06,
  damageVariance: 0.06,
  /** Global multiplier on hit and DoT damage (not healing) — tunes battle length. */
  damageScale: 1.4,
  shieldCapPctMaxHp: 0.6,
  burnHealingReduction: 0.3,
  maxPoisonStacks: 5,
  maxGrowthStacks: 8,
  /** Trigger recursion limit to prevent infinite loops. */
  maxTriggerDepth: 4,
  maxEvents: 6000,
  /** Control statuses grant a short immunity window after expiring. */
  tenacityTurns: 1,
  /** Hard cap on resistance-based control resist chance. */
  maxControlResist: 0.5,
  lowHpThreshold: 0.4,
} as const;

export const SUMMON = {
  costSingle: 150,
  costTen: 1500,
  rates: {
    common: 0.45,
    rare: 0.3,
    epic: 0.18,
    legendary: 0.06,
    mythic: 0.01,
  } satisfies Record<HeroRarity, number>,
  pity: {
    /** Guarantee Epic-or-better within N pulls (the N-th pull is forced if needed). */
    epic: 10,
    legendary: 40,
    mythic: 100,
  },
  /** When a pull lands on the wished hero's rarity: chance it is the wish. */
  wishChance: 0.5,
  /** After this many misses on the wish rarity, the next one is guaranteed to be the wish. */
  wishHardGuaranteeAfterMisses: 1,
  historyLimit: 200,
} as const;

export const DUPLICATE_FRAGMENTS: Record<HeroRarity, number> = {
  common: 5,
  rare: 15,
  epic: 40,
  legendary: 100,
  mythic: 250,
};

/** Forge des Échos: deterministic hero acquisition cost in fragments. */
export const CRAFT_COST: Record<HeroRarity, number> = {
  common: 60,
  rare: 160,
  epic: 400,
  legendary: 900,
  mythic: 1800,
};

export const ECONOMY = {
  startingEssence: 450,
  startingFragments: 0,
  freeDailySummons: 1,
  /** Resonance level L → L+1 costs base + perLevel * L essence. */
  resonanceCostBase: 40,
  resonanceCostPerLevel: 35,
  /** Max resonance = playerLevel + resonanceCapOffset. */
  resonanceCapOffset: 4,
  resonanceMax: 60,
  arenaRewardedWinsPerDay: 5,
  arenaWinEssence: 10,
} as const;

export const PROGRESSION = {
  /** XP to reach level L+1 from L. */
  xpForLevel: (level: number): number => 100 + level * 60,
  maxPlayerLevel: 60,
  /** Hero mastery: XP per battle participation and thresholds per rank. */
  masteryXpPerBattle: 10,
  masteryRanks: [0, 50, 150, 300, 500, 800],
  /** Stat bonus per mastery rank (kept small on purpose). */
  masteryStatPerRank: 0.01,
} as const;

export const REWARDS = {
  campaign: {
    essenceBase: 12,
    essencePerStage: 1,
    xpBase: 30,
    firstClearEssence: 40,
    firstClearFragments: 0,
    bossFirstClearEssence: 150,
    bossFirstClearFragments: 25,
    replayEssenceFactor: 0.4,
  },
  daily: {
    completionEssence: 80,
    completionFragments: 5,
    scoreTierEssence: [0, 20, 30, 40],
    scoreTierThresholds: [0, 1500, 2200, 2800],
    xp: 80,
  },
  objectives: {
    perObjectiveEssence: 20,
    allCompleteEssence: 60,
    weeklyPointsPerObjective: 10,
  },
  weekly: {
    /** Points thresholds for the weekly track milestones. */
    milestones: [20, 40, 70, 100, 140, 180],
    essence: [30, 40, 50, 60, 80, 100],
    fragments: [0, 5, 0, 10, 0, 20],
    dailyChallengePoints: 15,
  },
  expedition: {
    essencePerNode: 8,
    completionEssence: { short: 80, standard: 180 },
    completionFragments: { short: 3, standard: 8 },
    xpPerNode: 15,
  },
  tower: {
    essencePerFloor: 20,
    milestoneEvery: 5,
    milestoneEssence: 100,
    milestoneFragments: 10,
  },
  collection: {
    milestones: [6, 12, 18, 24, 30, 36],
    essence: [60, 90, 120, 150, 200, 300],
    fragments: [10, 20, 30, 40, 50, 100],
  },
} as const;

/** Enemy level curves. */
export const DIFFICULTY = {
  campaignLevel: (chapter: number, stage: number): number => 1 + (chapter - 1) * 6 + Math.floor((stage - 1) * 0.75),
  towerLevel: (floor: number): number => 2 + Math.floor(floor * 0.9),
  dailyLevel: 20,
  expeditionLevel: (playerResonance: number, depth: number): number => Math.max(1, playerResonance - 1 + Math.floor(depth / 2)),
} as const;

export function resonanceCost(level: number): number {
  return ECONOMY.resonanceCostBase + ECONOMY.resonanceCostPerLevel * level;
}
