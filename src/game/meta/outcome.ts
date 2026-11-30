/**
 * Applies a finished battle to the save: statistics, mastery, mode progression and rewards.
 * Single atomic transaction; one-time rewards are protected by idempotency keys.
 */
import { ECONOMY, PROGRESSION, REWARDS } from '../config/balance';
import { dayKey } from '../core/time';
import { HEROES } from '../data/heroes';
import { addMasteryDraft, applyRewardsDraft, bumpStat, clone, emptySummary, type GrantSummary } from '../economy/economy';
import type { BattleResult } from '../combat/types';
import { getStage, parseStageId, stageRewards } from '../modes/campaign';
import { dailyRewardKeys, generateDaily, scoreDaily, type DailyScore } from '../modes/daily';
import { applyBattleResult, expeditionRewards, currentDepth, type ExpeditionRun } from '../modes/expedition';
import { towerRewards } from '../modes/tower';
import { arenaRewardAvailable } from '../modes/arena';
import type { SaveData } from '../save/schema';
import type { RewardDefinition } from '../types';
import { unlockAchievementsDraft } from './achievements';
import { masteryMultiplier } from './events';

export type BattleContext =
  | { mode: 'tutorial' }
  | { mode: 'campaign'; stageId: string }
  | { mode: 'daily'; dateKey: string; archive: boolean }
  | { mode: 'expedition' }
  | { mode: 'tower'; floor: number }
  | { mode: 'arena'; ratingGain: number; ratingLoss: number };

export interface OutcomeSummary {
  won: boolean;
  rewards: GrantSummary;
  firstClear: boolean;
  newAchievements: string[];
  dailyScore?: DailyScore;
  loreKey?: string | null;
  ratingDelta?: number;
  expeditionEnded?: boolean;
}

function mergeSummary(into: GrantSummary, add: GrantSummary): void {
  into.essence += add.essence;
  into.fragments += add.fragments;
  into.xp += add.xp;
  into.levelsGained += add.levelsGained;
  into.heroes.push(...add.heroes);
  into.freeSummons += add.freeSummons;
  into.titles.push(...add.titles);
}

function grantOnceDraft(s: SaveData, key: string, rewards: RewardDefinition[], now: number, sum: GrantSummary): boolean {
  if (s.claimedKeys[key]) return false;
  s.claimedKeys[key] = now;
  mergeSummary(sum, applyRewardsDraft(s, rewards, now));
  return true;
}

/** Finalise an ended expedition run (rewards once per run). Mutates the draft. */
export function finalizeExpeditionDraft(s: SaveData, run: ExpeditionRun, now: number, sum: GrantSummary): void {
  if (run.status === 'active') return;
  if (!run.rewardsClaimed) {
    grantOnceDraft(s, `exp:${run.id}`, expeditionRewards(run), now, sum);
    run.rewardsClaimed = true;
  }
  if (run.status === 'won') bumpStat(s, 'expeditionsCompleted');
  s.expedition.bestDepth = Math.max(s.expedition.bestDepth, currentDepth(run));
  s.expedition.completed += run.status === 'won' ? 1 : 0;
  s.expedition.run = null;
}

export function applyBattleOutcome(
  save: SaveData,
  ctx: BattleContext,
  result: BattleResult,
  teamHeroIds: string[],
  now = Date.now(),
): { save: SaveData; summary: OutcomeSummary } {
  const s = clone(save);
  const won = result.winner === 'player';
  const sum = emptySummary();
  const summary: OutcomeSummary = { won, rewards: sum, firstClear: false, newAchievements: [] };

  // ── Generic statistics ──
  bumpStat(s, 'battlesPlayed');
  bumpStat(s, 'ordersUsed', result.ordersUsed);
  const enemyDeaths = result.heroStatistics.filter((h) => h.side === 'enemy' && !h.isSummon && !h.survived).length;
  bumpStat(s, 'enemiesDefeated', enemyDeaths);
  if (won) {
    bumpStat(s, 'battlesWon');
    const activeSyn = result.synergies.player.filter((x) => x.tierIndex >= 0).length;
    if (activeSyn >= 2) bumpStat(s, 'synergyWins');
    const defs = teamHeroIds.map((id) => HEROES[id]).filter((d) => !!d);
    const factionCounts = new Map<string, number>();
    for (const d of defs) factionCounts.set(d.faction, (factionCounts.get(d.faction) ?? 0) + 1);
    if ([...factionCounts.values()].some((c) => c >= 4)) bumpStat(s, 'monoFactionWins');
    if (factionCounts.size >= 5) bumpStat(s, 'fiveFactionWins');
    const hard = (ctx.mode === 'campaign' && (parseStageId(ctx.stageId)?.chapter ?? 1) >= 2) || (ctx.mode === 'tower' && ctx.floor >= 5) || ctx.mode === 'daily';
    if (hard && defs.length >= 4 && defs.every((d) => d.rarity === 'common' || d.rarity === 'rare')) bumpStat(s, 'lowRarityWins');
    const lost = result.heroStatistics.some((h) => h.side === 'player' && !h.isSummon && !h.survived);
    if (!lost) bumpStat(s, 'flawlessWins');
  }

  // ── Mastery (daily challenge uses standardised heroes: no mastery gain there) ──
  if (ctx.mode !== 'daily') {
    for (const id of teamHeroIds) {
      const def = HEROES[id];
      if (!def) continue;
      const xp = Math.round(PROGRESSION.masteryXpPerBattle * (won ? 1 : 0.5) * masteryMultiplier(def.faction, now));
      addMasteryDraft(s, [id], xp);
    }
  }

  // ── Mode specific ──
  switch (ctx.mode) {
    case 'tutorial':
      if (won) grantOnceDraft(s, 'tutorial:battle', [{ type: 'essence', amount: 100 }, { type: 'xp', amount: 60 }], now, sum);
      break;
    case 'campaign': {
      const parsed = parseStageId(ctx.stageId);
      if (!parsed || !won) break;
      const stage = getStage(parsed.chapter, parsed.index);
      const first = !s.campaign.cleared[stage.id];
      summary.firstClear = first;
      if (first) {
        grantOnceDraft(s, `campaign:${stage.id}:first`, stageRewards(stage, true), now, sum);
        summary.loreKey = stage.loreKey;
      } else {
        mergeSummary(sum, applyRewardsDraft(s, stageRewards(stage, false), now));
      }
      const prev = s.campaign.cleared[stage.id];
      s.campaign.cleared[stage.id] = { at: prev?.at ?? now, bestRounds: Math.min(prev?.bestRounds ?? Infinity, result.rounds) };
      bumpStat(s, 'campaignStages');
      break;
    }
    case 'daily': {
      const ch = generateDaily(ctx.dateKey);
      const score = scoreDaily(ch, result, teamHeroIds);
      summary.dailyScore = score;
      const rec = s.daily.history[ctx.dateKey] ?? { bestScore: 0, won: false, attempts: 0, rewardClaimed: false };
      const firstWin = won && !rec.won;
      rec.attempts++;
      rec.bestScore = Math.max(rec.bestScore, score.score);
      rec.won = rec.won || won;
      const isToday = ctx.dateKey === dayKey(now);
      if (!ctx.archive && isToday && won) {
        for (const r of dailyRewardKeys(ctx.dateKey, score)) grantOnceDraft(s, r.key, r.rewards, now, sum);
        rec.rewardClaimed = true;
        if (firstWin) {
          bumpStat(s, 'dailyCompleted');
          s.weekly.points += REWARDS.weekly.dailyChallengePoints;
        }
      }
      s.daily.history[ctx.dateKey] = rec;
      break;
    }
    case 'expedition': {
      const run = s.expedition.run;
      if (!run) break;
      if (won) bumpStat(s, 'expeditionNodes');
      const updated = applyBattleResult(run, result);
      s.expedition.run = updated;
      s.expedition.bestDepth = Math.max(s.expedition.bestDepth, currentDepth(updated));
      if (updated.status !== 'active') {
        finalizeExpeditionDraft(s, updated, now, sum);
        summary.expeditionEnded = true;
      }
      break;
    }
    case 'tower': {
      if (!won) break;
      if (ctx.floor === s.tower.highestFloor + 1) {
        s.tower.highestFloor = ctx.floor;
        summary.firstClear = grantOnceDraft(s, `tower:${ctx.floor}`, towerRewards(ctx.floor), now, sum);
        bumpStat(s, 'towerFloors');
      }
      break;
    }
    case 'arena': {
      const today = dayKey(now);
      if (s.arena.dayKey !== today) s.arena = { ...s.arena, dayKey: today, rewardedToday: 0 };
      if (won) {
        s.arena.wins++;
        s.arena.rating += ctx.ratingGain;
        summary.ratingDelta = ctx.ratingGain;
        bumpStat(s, 'arenaWins');
        if (arenaRewardAvailable(s, today)) {
          s.arena.rewardedToday++;
          mergeSummary(sum, applyRewardsDraft(s, [{ type: 'essence', amount: ECONOMY.arenaWinEssence }, { type: 'xp', amount: 20 }], now));
        }
      } else {
        s.arena.losses++;
        s.arena.rating = Math.max(0, s.arena.rating - ctx.ratingLoss);
        summary.ratingDelta = -ctx.ratingLoss;
      }
      break;
    }
  }

  summary.newAchievements = unlockAchievementsDraft(s, now);
  s.updatedAt = now;
  return { save: s, summary };
}
