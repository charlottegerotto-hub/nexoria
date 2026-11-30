/** Achievements (« Succès ») and collection milestones. */
import { REWARDS } from '../config/balance';
import { HERO_LIST } from '../data/heroes';
import { applyRewardsDraft, clone, type GrantSummary, type TxResult } from '../economy/economy';
import { CHAPTERS, STAGES_PER_CHAPTER, stageId } from '../modes/campaign';
import type { SaveData, StatKey } from '../save/schema';
import { FACTIONS, rarityRank, type RewardDefinition } from '../types';

export interface AchievementDefinition {
  id: string;
  nameKey: string;
  descKey: string;
  progress: (s: SaveData) => [number, number];
  rewards: RewardDefinition[];
  hidden?: boolean;
}

const stat = (key: StatKey, target: number) => (s: SaveData): [number, number] => [Math.min(target, s.stats[key] ?? 0), target];
const owned = (s: SaveData) => Object.keys(s.heroes).length;

function a(id: string, progress: AchievementDefinition['progress'], rewards: RewardDefinition[], hidden = false): AchievementDefinition {
  return { id, nameKey: `achievement.${id}.name`, descKey: `achievement.${id}.desc`, progress, rewards, hidden };
}

const E = (n: number): RewardDefinition => ({ type: 'essence', amount: n });
const F = (n: number): RewardDefinition => ({ type: 'fragments', amount: n });
const T = (id: string): RewardDefinition => ({ type: 'title', titleId: id });

export const ACHIEVEMENT_LIST: AchievementDefinition[] = [
  a('first_win', stat('battlesWon', 1), [E(50)]),
  a('wins_25', stat('battlesWon', 25), [E(200)]),
  a('wins_100', stat('battlesWon', 100), [E(500), T('veteran')]),
  a('first_summon', stat('summons', 1), [E(50)]),
  a('summons_50', stat('summons', 50), [F(50)]),
  a('collect_8', (s) => [Math.min(8, owned(s)), 8], [E(200)]),
  a('collect_16', (s) => [Math.min(16, owned(s)), 16], [F(60)]),
  a('collect_24', (s) => [Math.min(24, owned(s)), 24], [F(100)]),
  a('collect_36', (s) => [Math.min(36, owned(s)), 36], [F(200), T('archiviste')]),
  a('first_legendary', (s) => [Object.values(s.heroes).some((h) => rarityRank(HERO_LIST.find((d) => d.id === h.heroId)?.rarity ?? 'common') >= 3) ? 1 : 0, 1], [E(150)]),
  a('first_mythic', (s) => [Object.values(s.heroes).some((h) => HERO_LIST.find((d) => d.id === h.heroId)?.rarity === 'mythic') ? 1 : 0, 1], [F(50), T('elu')]),
  ...FACTIONS.map((f) =>
    a(`faction_${f}`, (s) => {
      const all = HERO_LIST.filter((h) => h.faction === f && h.obtainable);
      return [all.filter((h) => s.heroes[h.id]).length, all.length];
    }, [F(40), T(`maitre_${f}`)]),
  ),
  ...CHAPTERS.map((c) =>
    a(`chapter_${c.id}`, (s) => [s.campaign.cleared[stageId(c.id, STAGES_PER_CHAPTER)] ? 1 : 0, 1], [E(150 + c.id * 50)]),
  ),
  a('daily_1', stat('dailyCompleted', 1), [E(100)]),
  a('daily_7', stat('dailyCompleted', 7), [F(40), T('stratege')]),
  a('daily_30', stat('dailyCompleted', 30), [F(120)]),
  a('tower_10', (s) => [Math.min(10, s.tower.highestFloor), 10], [E(300)]),
  a('tower_25', (s) => [Math.min(25, s.tower.highestFloor), 25], [F(80), T('grimpeur')]),
  a('expedition_1', stat('expeditionsCompleted', 1), [E(150)]),
  a('expedition_5', stat('expeditionsCompleted', 5), [F(60)]),
  a('mono_faction', stat('monoFactionWins', 1), [E(150)]),
  a('low_rarity', stat('lowRarityWins', 1), [F(30), T('modeste')]),
  a('five_factions', stat('fiveFactionWins', 1), [E(150)]),
  a('flawless', stat('flawlessWins', 1), [E(100)]),
  a('resonance_10', (s) => [Math.min(10, s.resonance.level), 10], [E(200)]),
  a('crafter', stat('heroesCrafted', 1), [E(100)]),
  a('sharer', stat('shares', 1), [E(50)]),
  a('anomalies_20', stat('anomaliesPicked', 20), [F(30)], true),
];

export const ACHIEVEMENTS: Record<string, AchievementDefinition> = Object.fromEntries(ACHIEVEMENT_LIST.map((x) => [x.id, x]));

export function isComplete(s: SaveData, def: AchievementDefinition): boolean {
  const [cur, target] = def.progress(s);
  return cur >= target;
}

/** Mutates the draft: unlocks newly completed achievements. Returns their ids. */
export function unlockAchievementsDraft(s: SaveData, now: number): string[] {
  const unlocked: string[] = [];
  for (const def of ACHIEVEMENT_LIST) {
    if (s.achievements[def.id]) continue;
    if (isComplete(s, def)) {
      s.achievements[def.id] = { unlockedAt: now, claimed: false };
      unlocked.push(def.id);
    }
  }
  return unlocked;
}

export function claimAchievement(save: SaveData, id: string, now = Date.now()): TxResult<{ summary: GrantSummary }> {
  const st = save.achievements[id];
  const def = ACHIEVEMENTS[id];
  if (!st || !def || st.claimed) return { ok: false, reason: 'alreadyClaimed' };
  const s = clone(save);
  s.achievements[id] = { ...st, claimed: true };
  const summary = applyRewardsDraft(s, def.rewards, now);
  return { ok: true, save: s, summary };
}

// ───────────── Collection milestones ─────────────

export function collectionMilestones(): { count: number; rewards: RewardDefinition[] }[] {
  const c = REWARDS.collection;
  return c.milestones.map((count, i) => ({
    count,
    rewards: [E(c.essence[i] ?? 0), F(c.fragments[i] ?? 0)],
  }));
}

export function claimCollectionMilestone(save: SaveData, index: number, now = Date.now()): TxResult<{ summary: GrantSummary }> {
  const m = collectionMilestones()[index];
  const key = `collection:${index}`;
  if (!m || owned(save) < m.count || save.claimedKeys[key]) return { ok: false, reason: 'invalid' };
  const s = clone(save);
  s.claimedKeys[key] = now;
  const summary = applyRewardsDraft(s, m.rewards, now);
  return { ok: true, save: s, summary };
}

export const TITLE_IDS = [
  'veteran', 'archiviste', 'elu', 'stratege', 'grimpeur', 'modeste', 'pionnier',
  ...FACTIONS.map((f) => `maitre_${f}`),
] as const;
