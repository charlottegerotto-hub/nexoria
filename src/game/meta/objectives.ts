/**
 * Daily objectives (« Objectifs du jour ») and the weekly track (« Piste hebdomadaire »).
 * Objectives are achievable through normal play; missing a day loses nothing permanent,
 * and the weekly track can be completed in ~4–5 active days out of 7 (catch-up friendly).
 */
import { REWARDS } from '../config/balance';
import { Rng } from '../core/rng';
import { dayKey, weekKey } from '../core/time';
import { clone, applyRewardsDraft, type TxResult, type GrantSummary } from '../economy/economy';
import type { SaveData, StatKey } from '../save/schema';
import type { RewardDefinition } from '../types';
import { isUnlocked, type Feature } from './unlocks';

export interface ObjectiveDefinition {
  id: string;
  nameKey: string;
  stat: StatKey;
  target: number;
  requires?: Feature;
}

export const OBJECTIVE_LIST: ObjectiveDefinition[] = [
  { id: 'win3', nameKey: 'objective.win3', stat: 'battlesWon', target: 3 },
  { id: 'summon1', nameKey: 'objective.summon1', stat: 'summons', target: 1, requires: 'summon' },
  { id: 'daily', nameKey: 'objective.daily', stat: 'dailyCompleted', target: 1, requires: 'daily' },
  { id: 'orders2', nameKey: 'objective.orders2', stat: 'ordersUsed', target: 2 },
  { id: 'defeat15', nameKey: 'objective.defeat15', stat: 'enemiesDefeated', target: 15 },
  { id: 'synergy', nameKey: 'objective.synergy', stat: 'synergyWins', target: 1 },
  { id: 'teamEdit', nameKey: 'objective.teamEdit', stat: 'teamEdits', target: 1 },
  { id: 'campaign2', nameKey: 'objective.campaign2', stat: 'campaignStages', target: 2 },
  { id: 'expedition3', nameKey: 'objective.expedition3', stat: 'expeditionNodes', target: 3, requires: 'expedition' },
  { id: 'tower1', nameKey: 'objective.tower1', stat: 'towerFloors', target: 1, requires: 'tower' },
  { id: 'arena2', nameKey: 'objective.arena2', stat: 'arenaWins', target: 2, requires: 'arena' },
];

export const OBJECTIVES: Record<string, ObjectiveDefinition> = Object.fromEntries(OBJECTIVE_LIST.map((o) => [o.id, o]));
export const OBJECTIVES_PER_DAY = 3;

export function rollObjectives(day: string, save: SaveData): string[] {
  const rng = new Rng(`objectives:${day}`);
  const pool = OBJECTIVE_LIST.filter((o) => !o.requires || isUnlocked(save, o.requires));
  // The daily challenge objective is always offered once unlocked: it is the core return reason.
  const fixed = pool.filter((o) => o.id === 'daily');
  const rest = rng.sample(pool.filter((o) => o.id !== 'daily'), OBJECTIVES_PER_DAY - fixed.length);
  return [...fixed, ...rest].map((o) => o.id);
}

/**
 * Called at startup and on resume. Resets daily/weekly state when the UTC day/week changed.
 * If the device clock moved backwards, the current state is kept (no re-grant).
 */
export function refreshPeriodic(save: SaveData, now = Date.now()): SaveData {
  const today = dayKey(now);
  const s = clone(save);
  const rollback = today < s.lastSeenDay;
  if (!rollback) {
    s.lastSeenDay = today;
    if (s.objectives.dayKey !== today && s.tutorial.completed) {
      s.objectives = { dayKey: today, ids: rollObjectives(today, s), baseline: { ...s.stats }, claimed: [], bonusClaimed: false };
    }
    const wk = weekKey(now);
    if (s.weekly.weekKey !== wk) s.weekly = { weekKey: wk, points: 0, claimed: [] };
    if (s.arena.dayKey !== today) s.arena = { ...s.arena, dayKey: today, rewardedToday: 0 };
    if (!s.analytics.daysPlayed.includes(today)) {
      s.analytics.daysPlayed.push(today);
      if (s.analytics.daysPlayed.length > 400) s.analytics.daysPlayed = s.analytics.daysPlayed.slice(-400);
    }
  }
  return s;
}

export function objectiveProgress(save: SaveData, id: string): { current: number; target: number; done: boolean } {
  const def = OBJECTIVES[id];
  if (!def) return { current: 0, target: 1, done: false };
  const current = Math.max(0, (save.stats[def.stat] ?? 0) - (save.objectives.baseline[def.stat] ?? 0));
  return { current: Math.min(current, def.target), target: def.target, done: current >= def.target };
}

export function claimObjective(save: SaveData, id: string, now = Date.now()): TxResult<{ summary: GrantSummary }> {
  if (!save.objectives.ids.includes(id) || save.objectives.claimed.includes(id)) return { ok: false, reason: 'alreadyClaimed' };
  if (!objectiveProgress(save, id).done) return { ok: false, reason: 'invalid' };
  const s = clone(save);
  s.objectives.claimed.push(id);
  s.weekly.points += REWARDS.objectives.weeklyPointsPerObjective;
  const summary = applyRewardsDraft(s, [{ type: 'essence', amount: REWARDS.objectives.perObjectiveEssence }], now);
  return { ok: true, save: s, summary };
}

export function bonusRewards(): RewardDefinition[] {
  return [{ type: 'essence', amount: REWARDS.objectives.allCompleteEssence }];
}

export function claimObjectivesBonus(save: SaveData, now = Date.now()): TxResult<{ summary: GrantSummary }> {
  const o = save.objectives;
  if (o.bonusClaimed || o.ids.length === 0 || !o.ids.every((id) => o.claimed.includes(id))) return { ok: false, reason: 'invalid' };
  const s = clone(save);
  s.objectives.bonusClaimed = true;
  const summary = applyRewardsDraft(s, bonusRewards(), now);
  return { ok: true, save: s, summary };
}

export function weeklyMilestoneRewards(index: number): RewardDefinition[] {
  const w = REWARDS.weekly;
  const out: RewardDefinition[] = [{ type: 'essence', amount: w.essence[index] ?? 0 }];
  const frag = w.fragments[index] ?? 0;
  if (frag > 0) out.push({ type: 'fragments', amount: frag });
  if (index === w.milestones.length - 1) out.push({ type: 'title', titleId: 'pionnier' });
  return out;
}

export function claimWeekly(save: SaveData, index: number, now = Date.now()): TxResult<{ summary: GrantSummary }> {
  const need = REWARDS.weekly.milestones[index];
  if (need === undefined || save.weekly.points < need || save.weekly.claimed.includes(index)) return { ok: false, reason: 'invalid' };
  const s = clone(save);
  s.weekly.claimed.push(index);
  const summary = applyRewardsDraft(s, weeklyMilestoneRewards(index), now);
  return { ok: true, save: s, summary };
}
