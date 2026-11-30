/**
 * Versioned save schema. Bump SAVE_VERSION and add a migration in migrations.ts
 * whenever the persisted shape changes.
 */
import type { HeroRarity, TacticalOrderId, TeamPreset } from '../types';
import type { ExpeditionRun } from '../modes/expedition';

export const SAVE_VERSION = 3;

export interface OwnedHero {
  heroId: string;
  obtainedAt: number;
  copies: number;
  masteryXp: number;
}

export type GuaranteeKind = 'epic' | 'legendary' | 'mythic' | 'wish' | 'tutorial';

export interface SummonRecord {
  at: number;
  heroId: string;
  rarity: HeroRarity;
  duplicate: boolean;
  fragments: number;
  guarantee: GuaranteeKind | null;
}

export interface SummonState {
  pity: { epic: number; legendary: number; mythic: number };
  totalPulls: number;
  wishHeroId: string | null;
  wishMisses: number;
  history: SummonRecord[];
  freeDay: string;
  freeUsed: number;
  tickets: number;
}

export interface DailyRecord {
  bestScore: number;
  won: boolean;
  attempts: number;
  rewardClaimed: boolean;
}

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  vibration: boolean;
  reducedMotion: 'system' | 'on' | 'off';
  lowFx: boolean;
  battleSpeed: 1 | 2;
  locale: 'fr-FR';
}

export type StatKey =
  | 'battlesPlayed'
  | 'battlesWon'
  | 'enemiesDefeated'
  | 'summons'
  | 'ordersUsed'
  | 'dailyCompleted'
  | 'expeditionsCompleted'
  | 'expeditionNodes'
  | 'towerFloors'
  | 'heroesCrafted'
  | 'synergyWins'
  | 'campaignStages'
  | 'arenaWins'
  | 'teamEdits'
  | 'shares'
  | 'resonanceUps'
  | 'anomaliesPicked'
  | 'monoFactionWins'
  | 'lowRarityWins'
  | 'fiveFactionWins'
  | 'flawlessWins';

export interface AnalyticsEventRecord {
  name: string;
  at: number;
  props?: Record<string, string | number | boolean>;
}

export interface SaveData {
  version: number;
  /** Random per-save seed: summons are deterministic per save + pull index (no save-scumming). */
  seed: string;
  createdAt: number;
  updatedAt: number;
  profile: { name: string; level: number; xp: number; titleId: string | null; avatarHeroId: string | null; frameId: string; portalId: string };
  resources: { essence: number; fragments: number };
  heroes: Record<string, OwnedHero>;
  resonance: { level: number };
  teams: TeamPreset[];
  activeTeamId: string;
  orderLoadout: TacticalOrderId[];
  summon: SummonState;
  campaign: { cleared: Record<string, { at: number; bestRounds: number }> };
  expedition: { run: ExpeditionRun | null; completed: number; bestDepth: number };
  daily: { history: Record<string, DailyRecord> };
  tower: { highestFloor: number };
  arena: { wins: number; losses: number; rating: number; dayKey: string; rewardedToday: number };
  achievements: Record<string, { unlockedAt: number; claimed: boolean }>;
  stats: Partial<Record<StatKey, number>>;
  objectives: { dayKey: string; ids: string[]; baseline: Partial<Record<StatKey, number>>; claimed: string[]; bonusClaimed: boolean };
  weekly: { weekKey: string; points: number; claimed: number[] };
  /** Idempotency keys for one-time rewards (first clears, daily claims…). */
  claimedKeys: Record<string, number>;
  cosmetics: { titles: string[]; frames: string[]; portals: string[] };
  tutorial: { completed: boolean; skipped: boolean; step: number };
  settings: Settings;
  analytics: { consent: boolean; events: AnalyticsEventRecord[]; daysPlayed: string[]; sessions: number };
  /** Highest UTC day seen — used to detect device clock rollback. */
  lastSeenDay: string;
}

export interface SaveExport {
  game: 'nexoria';
  exportedAt: number;
  save: SaveData;
}
