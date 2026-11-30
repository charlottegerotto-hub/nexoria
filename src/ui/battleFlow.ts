/** Builds battle configurations for every mode and drives the battle lifecycle. */
import { DIFFICULTY, REWARDS } from '../game/config/balance';
import { simulateBattle } from '../game/combat/engine';
import type { BattleInput, TacticalOrderUse } from '../game/combat/types';
import { dayKey, parseDayKey } from '../game/core/time';
import { HEROES } from '../game/data/heroes';
import { ruleModifiers, RULES } from '../game/data/modifiers';
import { recordEventDraft } from '../game/analytics/analytics';
import { featuredModifier } from '../game/meta/events';
import { applyBattleOutcome } from '../game/meta/outcome';
import { CHAPTERS, getStage, stageRewards } from '../game/modes/campaign';
import { generateDaily } from '../game/modes/daily';
import { battleForNode, getNode, type ExpeditionRun } from '../game/modes/expedition';
import { getTowerFloor, towerOrdersAllowed, towerRewards } from '../game/modes/tower';
import type { ArenaOpponent } from '../game/modes/arena';
import type { SaveData } from '../game/save/schema';
import { masteryRank } from '../game/economy/economy';
import type { TacticalOrderId, TeamSlotAssignment } from '../game/types';
import { formatDate, t } from '../i18n';
import { describeModifier } from '../i18n/describe';
import { nextBattleId, useGame, type PreBattleConfig } from '../state/store';
import { audio } from '../audio/audio';

export const TUTORIAL_ENEMY = getStage(1, 1).enemy;

export function campaignConfig(save: SaveData, chapter: number, index: number): PreBattleConfig {
  const stage = getStage(chapter, index);
  const ch = CHAPTERS[chapter - 1]!;
  const cleared = !!save.campaign.cleared[stage.id];
  return {
    title: t('campaign.stage', { id: `${chapter}-${index}` }),
    subtitle: t(ch.nameKey),
    context: { mode: 'campaign', stageId: stage.id },
    enemy: stage.enemy,
    enemyLevel: stage.level,
    modifiers: stage.modifiers,
    ruleTexts: [t(`env.${ch.environment.id}`)],
    victory: { type: 'eliminate' },
    seed: stage.seed,
    teamMode: 'active',
    ordersAllowed: true,
    allowSkip: cleared,
    rewards: cleared
      ? [{ labelKey: 'pre.replay', rewards: stageRewards(stage, false) }]
      : [{ labelKey: 'pre.firstClear', rewards: stageRewards(stage, true) }],
  };
}

export function dailyConfig(date: string, archive: boolean): PreBattleConfig {
  const ch = generateDaily(date);
  const victoryText =
    ch.victory.type === 'eliminate'
      ? t('pre.victory.eliminate')
      : ch.victory.type === 'boss'
        ? t('pre.victory.boss')
        : t('pre.victory.survive', { rounds: Math.round(ch.victory.time / 10) });
  const d = REWARDS.daily;
  return {
    title: t('daily.title'),
    subtitle: formatDate(parseDayKey(date)),
    context: { mode: 'daily', dateKey: date, archive },
    enemy: ch.enemy,
    enemyLevel: ch.level,
    modifiers: ruleModifiers(ch.rules),
    ruleTexts: [victoryText, ...ch.rules.map((r) => `${t(RULES[r]!.nameKey)} : ${t(RULES[r]!.descKey)}`)],
    victory: ch.victory,
    seed: `${ch.seed}:battle`,
    teamMode: 'daily',
    heroPool: ch.heroPool,
    levelOverride: DIFFICULTY.dailyLevel,
    noMastery: true,
    ordersAllowed: true,
    allowSkip: false,
    rewards: archive
      ? []
      : [
          {
            labelKey: 'pre.firstClear',
            rewards: [
              { type: 'essence', amount: d.completionEssence },
              { type: 'fragments', amount: d.completionFragments },
            ],
          },
        ],
  };
}

export function towerConfig(save: SaveData, floor: number): PreBattleConfig {
  const f = getTowerFloor(floor);
  const c = f.constraint;
  const text =
    c.type === 'none'
      ? t('tower.constraint.none')
      : c.type === 'faction'
        ? t('tower.constraint.faction', { faction: t(`faction.${c.faction}.name`) })
        : c.type === 'banRole'
          ? t('tower.constraint.banRole', { role: t(`role.${c.role}.plural`) })
          : c.type === 'noOrders'
            ? t('tower.constraint.noOrders')
            : t('tower.constraint.rule', { rule: `${t(RULES[c.ruleId]!.nameKey)} (${t(RULES[c.ruleId]!.descKey)})` });
  const featured = featuredModifier();
  return {
    title: t('tower.floor', { n: floor }),
    subtitle: t('tower.title'),
    context: { mode: 'tower', floor },
    enemy: f.enemy,
    enemyLevel: f.level,
    modifiers: [...f.modifiers, featured],
    ruleTexts: [text, describeModifier(featured)],
    victory: { type: 'eliminate' },
    seed: f.seed,
    teamMode: 'active',
    bannedRole: c.type === 'banRole' ? c.role : undefined,
    ordersAllowed: towerOrdersAllowed(f),
    allowSkip: false,
    rewards: floor > save.tower.highestFloor ? [{ labelKey: 'pre.firstClear', rewards: towerRewards(floor) }] : [],
  };
}

export function arenaConfig(op: ArenaOpponent): PreBattleConfig {
  const featured = featuredModifier();
  return {
    title: t('arena.opponent', { code: op.codename }),
    subtitle: t('arena.title'),
    context: { mode: 'arena', ratingGain: op.ratingGain, ratingLoss: op.ratingLoss },
    enemy: op.enemy,
    enemyLevel: op.level,
    modifiers: [featured],
    ruleTexts: [t('arena.desc'), describeModifier(featured)],
    victory: { type: 'eliminate' },
    seed: op.seed,
    teamMode: 'active',
    ordersAllowed: true,
    allowSkip: true,
    rewards: [],
    aiOpponent: true,
  };
}

export function expeditionConfig(run: ExpeditionRun): PreBattleConfig | null {
  if (!run.battleNode) return null;
  const node = getNode(run, run.battleNode);
  if (!node) return null;
  const b = battleForNode(run, node);
  const featured = featuredModifier();
  const hp: Record<string, number> = {};
  for (const m of run.team) hp[m.heroId] = m.hpPct;
  return {
    title: t(`expedition.node.${node.type}`),
    subtitle: t('expedition.title'),
    context: { mode: 'expedition' },
    enemy: b.enemy,
    enemyLevel: b.level,
    modifiers: [...b.modifiers, featured],
    ruleTexts: [describeModifier(featured), ...b.modifiers.filter((m) => m.id.startsWith('anomaly:')).map((m) => describeModifier(m))],
    victory: { type: 'eliminate' },
    seed: b.seed,
    teamMode: 'expedition',
    ordersAllowed: true,
    allowSkip: false,
    rewards: [],
    hpOverrides: hp,
  };
}

export function tutorialConfig(): PreBattleConfig {
  return {
    title: t('tuto.battle'),
    context: { mode: 'tutorial' },
    enemy: TUTORIAL_ENEMY,
    enemyLevel: 1,
    modifiers: [],
    ruleTexts: [],
    victory: { type: 'eliminate' },
    seed: 'tutorial:battle',
    teamMode: 'active',
    ordersAllowed: true,
    allowSkip: false,
    rewards: [],
  };
}

export function openPrebattle(cfg: PreBattleConfig): void {
  const st = useGame.getState();
  st.setPrebattle(cfg);
  st.push({ name: 'prebattle' });
}

export function teamForConfig(save: SaveData, cfg: PreBattleConfig): TeamSlotAssignment[] {
  if (cfg.teamMode === 'daily') return useGame.getState().dailyTeam;
  if (cfg.teamMode === 'expedition') {
    const run = save.expedition.run;
    return (run?.team ?? []).filter((m) => m.hpPct > 0).map((m) => ({ heroId: m.heroId, slot: m.slot }));
  }
  const team = save.teams.find((x) => x.id === save.activeTeamId) ?? save.teams[0];
  return (team?.slots ?? []).filter((s) => !!save.heroes[s.heroId]);
}

export function buildInput(save: SaveData, cfg: PreBattleConfig, slots: TeamSlotAssignment[], orders: TacticalOrderUse[] = []): BattleInput {
  return {
    player: {
      units: slots.map((s) => ({
        heroId: s.heroId,
        slot: s.slot,
        level: cfg.levelOverride ?? save.resonance.level,
        masteryRank: cfg.noMastery ? 0 : masteryRank(save.heroes[s.heroId]?.masteryXp ?? 0),
        hpPct: cfg.hpOverrides?.[s.heroId],
      })),
    },
    enemy: { units: cfg.enemy },
    seed: cfg.seed,
    modifiers: cfg.modifiers,
    victory: cfg.victory,
    orders,
  };
}

export function startBattle(cfg: PreBattleConfig, slots: TeamSlotAssignment[], loadout: TacticalOrderId[]): void {
  const st = useGame.getState();
  const input = buildInput(st.save, cfg, slots);
  if (cfg.context.mode === 'daily' && !cfg.context.archive) st.track('daily_started');
  st.setBattle({
    id: nextBattleId(),
    config: cfg,
    slots,
    orderLoadout: cfg.ordersAllowed ? loadout : [],
    baseInput: input,
    result: null,
    summary: null,
    applied: false,
  });
  st.push({ name: 'battle' });
}

/** Simulate with the given orders (deterministic; used for live order insertion). */
export function simulateWithOrders(input: BattleInput, orders: TacticalOrderUse[]) {
  return simulateBattle({ ...input, orders });
}

/** Apply the outcome exactly once per battle session. */
export function finishBattle(orders: TacticalOrderUse[]): void {
  const st = useGame.getState();
  const b = st.battle;
  if (!b || b.applied) return;
  const result = simulateWithOrders(b.baseInput, orders);
  const ids = b.slots.map((s) => s.heroId);
  const { save, summary } = applyBattleOutcome(st.save, b.config.context, result, ids);
  const firstBattle = (st.save.stats.battlesPlayed ?? 0) === 0;
  if (firstBattle) recordEventDraft(save, 'first_battle_completed');
  recordEventDraft(save, 'battle_completed', { mode: b.config.context.mode, won: result.winner === 'player' });
  if (b.config.context.mode === 'daily' && result.winner === 'player') recordEventDraft(save, 'daily_completed');
  for (const a of summary.newAchievements) recordEventDraft(save, 'achievement_unlocked', { id: a });
  st.commit(save, true);
  st.updateBattle({ result, summary, applied: true });
  audio.play(result.winner === 'player' ? 'victory' : 'defeat');
  if (summary.newAchievements.length) setTimeout(() => audio.play('achievement'), 900);
}

export function heroName(id: string): string {
  const def = HEROES[id];
  return def ? t(def.nameKey) : id;
}

export function todayKey(): string {
  return dayKey();
}
