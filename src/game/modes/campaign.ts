/**
 * Campagne — 5 chapters × 8 stages. Ordinary stages are generated deterministically from
 * validated templates (same for every player); stage 1-1 and each chapter boss are handcrafted.
 */
import { DIFFICULTY, REWARDS } from '../config/balance';
import { Rng } from '../core/rng';
import { generateFormation } from '../procgen/formation';
import type { CombatantSpec } from '../combat/types';
import type { BattleModifier, FactionId, RewardDefinition } from '../types';
import type { SaveData } from '../save/schema';

export interface ChapterDefinition {
  id: number;
  nameKey: string;
  descKey: string;
  faction: FactionId;
  bossId: string;
  environment: BattleModifier;
  /** Stages that reveal a lore fragment on first clear. */
  loreStages: number[];
}

export const STAGES_PER_CHAPTER = 8;

export const CHAPTERS: ChapterDefinition[] = [
  {
    id: 1, nameKey: 'campaign.ch1.name', descKey: 'campaign.ch1.desc', faction: 'solariens', bossId: 'boss_prismarque', loreStages: [3, 6],
    environment: { id: 'env_lumen', side: 'both', flags: { healingTakenPct: 0.1 } },
  },
  {
    id: 2, nameKey: 'campaign.ch2.name', descKey: 'campaign.ch2.desc', faction: 'abyssaux', bossId: 'boss_ombremere', loreStages: [3, 6],
    environment: { id: 'env_abysse', side: 'both', statMods: { critChance: -0.05, dotPower: 0.15 } },
  },
  {
    id: 3, nameKey: 'campaign.ch3.name', descKey: 'campaign.ch3.desc', faction: 'sylvains', bossId: 'boss_coeurronce', loreStages: [3, 6],
    environment: { id: 'env_sylve', side: 'both', statMods: { hpPct: 0.1 } },
  },
  {
    id: 4, nameKey: 'campaign.ch4.name', descKey: 'campaign.ch4.desc', faction: 'forges', bossId: 'boss_colosse', loreStages: [3, 6],
    environment: { id: 'env_forge', side: 'both', statMods: { defPct: 0.1 } },
  },
  {
    id: 5, nameKey: 'campaign.ch5.name', descKey: 'campaign.ch5.desc', faction: 'chroniques', bossId: 'boss_fracture', loreStages: [3, 6],
    environment: { id: 'env_faille', side: 'both', statMods: { spdPct: 0.1 } },
  },
];

export interface StageDefinition {
  id: string;
  chapter: number;
  index: number;
  level: number;
  isBoss: boolean;
  enemy: CombatantSpec[];
  modifiers: BattleModifier[];
  seed: string;
  loreKey: string | null;
}

export function stageId(chapter: number, index: number): string {
  return `c${chapter}-${index}`;
}

export function parseStageId(id: string): { chapter: number; index: number } | null {
  const m = /^c(\d+)-(\d+)$/.exec(id);
  if (!m) return null;
  return { chapter: Number(m[1]), index: Number(m[2]) };
}

export function stageSize(chapter: number, index: number): number {
  if (chapter === 1) return index <= 2 ? 3 : index <= 5 ? 4 : 5;
  return index <= 2 ? 4 : 5;
}

const stageCache = new Map<string, StageDefinition>();

export function getStage(chapter: number, index: number): StageDefinition {
  const id = stageId(chapter, index);
  const cached = stageCache.get(id);
  if (cached) return cached;
  const ch = CHAPTERS[chapter - 1];
  if (!ch) throw new Error(`Unknown chapter ${chapter}`);
  const level = DIFFICULTY.campaignLevel(chapter, index);
  const seed = `campaign:${id}`;
  const rng = new Rng(seed);
  const isBoss = index === STAGES_PER_CHAPTER;
  let enemy: CombatantSpec[];
  if (chapter === 1 && index === 1) {
    // Handcrafted introduction: two weak echoes.
    enemy = [
      { heroId: 'syl_ronceval', slot: 1, level: 1, statMods: { hpPct: -0.35, atkPct: -0.3 } },
      { heroId: 'pri_ignis', slot: 4, level: 1, statMods: { hpPct: -0.35, atkPct: -0.3 } },
    ];
  } else if (isBoss) {
    enemy = generateFormation(rng, {
      level,
      size: chapter === 1 ? 2 : 3,
      factionBias: ch.faction,
      biasStrength: 0.8,
      boss: { heroId: ch.bossId, hpMult: 2.6 + chapter * 0.2, slot: 1 },
    });
  } else {
    enemy = generateFormation(rng, {
      level,
      size: stageSize(chapter, index),
      factionBias: ch.faction,
      biasStrength: 0.55,
      budget: chapter === 1 && index <= 3 ? 0.8 : 1,
    });
  }
  const loreKey = ch.loreStages.includes(index) ? `lore.c${chapter}.s${index}` : null;
  const def: StageDefinition = { id, chapter, index, level, isBoss, enemy, modifiers: [ch.environment], seed, loreKey };
  stageCache.set(id, def);
  return def;
}

export function allStageIds(): string[] {
  const out: string[] = [];
  for (const ch of CHAPTERS) for (let i = 1; i <= STAGES_PER_CHAPTER; i++) out.push(stageId(ch.id, i));
  return out;
}

export function isStageUnlocked(save: SaveData, chapter: number, index: number): boolean {
  if (chapter === 1 && index === 1) return true;
  const prev = index > 1 ? stageId(chapter, index - 1) : stageId(chapter - 1, STAGES_PER_CHAPTER);
  return !!save.campaign.cleared[prev];
}

export function isStageCleared(save: SaveData, id: string): boolean {
  return !!save.campaign.cleared[id];
}

export function nextStage(save: SaveData): { chapter: number; index: number } | null {
  for (const ch of CHAPTERS) {
    for (let i = 1; i <= STAGES_PER_CHAPTER; i++) {
      if (!save.campaign.cleared[stageId(ch.id, i)]) return { chapter: ch.id, index: i };
    }
  }
  return null;
}

export function stageRewards(stage: StageDefinition, firstClear: boolean): RewardDefinition[] {
  const c = REWARDS.campaign;
  const stageNumber = (stage.chapter - 1) * STAGES_PER_CHAPTER + stage.index;
  const base = c.essenceBase + c.essencePerStage * stageNumber;
  const out: RewardDefinition[] = [
    { type: 'essence', amount: Math.round(firstClear ? base : base * c.replayEssenceFactor) },
    { type: 'xp', amount: c.xpBase + stageNumber * 2 },
  ];
  if (firstClear) {
    out.push({ type: 'essence', amount: stage.isBoss ? c.bossFirstClearEssence : c.firstClearEssence });
    if (stage.isBoss) out.push({ type: 'fragments', amount: c.bossFirstClearFragments });
  }
  return out;
}
