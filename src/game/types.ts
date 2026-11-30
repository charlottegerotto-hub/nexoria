/**
 * Core domain types shared by every game system.
 * Hero/ability definitions are immutable data; player-owned instances live in the save.
 */

export type FactionId = 'solariens' | 'abyssaux' | 'sylvains' | 'forges' | 'primordiaux' | 'chroniques';
export type HeroRole = 'tank' | 'fighter' | 'assassin' | 'mage' | 'support' | 'controller';
export type HeroRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type TraitId =
  | 'gardiens'
  | 'arcanistes'
  | 'invocateurs'
  | 'executeurs'
  | 'alchimistes'
  | 'chronomanciens'
  | 'elementalistes';

export const FACTIONS: readonly FactionId[] = ['solariens', 'abyssaux', 'sylvains', 'forges', 'primordiaux', 'chroniques'];
export const ROLES: readonly HeroRole[] = ['tank', 'fighter', 'assassin', 'mage', 'support', 'controller'];
export const RARITIES: readonly HeroRarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const TRAITS: readonly TraitId[] = [
  'gardiens',
  'arcanistes',
  'invocateurs',
  'executeurs',
  'alchimistes',
  'chronomanciens',
  'elementalistes',
];

export function rarityRank(r: HeroRarity): number {
  return RARITIES.indexOf(r);
}

export interface HeroStats {
  health: number;
  attack: number;
  defense: number;
  speed: number;
  criticalChance: number;
  criticalDamage: number;
  resistance: number;
  energyGeneration: number;
}

/** Fractional growth per resonance level (applied linearly). */
export interface GrowthProfile {
  health: number;
  attack: number;
  defense: number;
}

export type StatusId =
  | 'poison'
  | 'burn'
  | 'bleed'
  | 'stun'
  | 'silence'
  | 'taunt'
  | 'vulnerable'
  | 'atkDown'
  | 'defDown'
  | 'spdDown'
  | 'atkUp'
  | 'defUp'
  | 'spdUp'
  | 'critUp'
  | 'regen'
  | 'immune'
  | 'tenacity'
  | 'mark'
  | 'growth';

export type TargetSelector =
  | 'self'
  | 'front'
  | 'backline'
  | 'lowestHpEnemy'
  | 'highestAtkEnemy'
  | 'randomEnemy'
  | 'allEnemies'
  | 'frontRowEnemies'
  | 'backRowEnemies'
  | 'columnOfFront'
  | 'adjacentOfFront'
  | 'lowestHpAlly'
  | 'allAllies'
  | 'adjacentAllies'
  | 'frontAllies'
  | 'backAllies'
  | 'highestAtkAlly'
  | 'deadAlly'
  | 'previous'
  | 'eventSource'
  | 'eventTarget'
  | 'adjacentOfEventTarget';

export type Scaling = 'atk' | 'def' | 'maxHp' | 'targetMaxHp' | 'missingHp';

export interface Condition {
  targetHpBelow?: number;
  targetHpAbove?: number;
  selfHpBelow?: number;
  targetHasStatus?: StatusId;
  targetHasAnyDebuff?: boolean;
  selfHasShield?: boolean;
}

interface EffectBase {
  target: TargetSelector;
  condition?: Condition;
}

export type EffectDef =
  | (EffectBase & {
      kind: 'damage';
      power: number;
      scaling?: Scaling;
      hits?: number;
      ignoreDef?: number;
      critBonus?: number;
      lifesteal?: number;
      /** Pure damage: ignores defense, crits and modifiers (used for self-sacrifice). */
      pure?: boolean;
      bonusIf?: { condition: Condition; power: number };
    })
  | (EffectBase & { kind: 'heal'; power: number; scaling?: Scaling })
  | (EffectBase & { kind: 'shield'; power: number; scaling?: Scaling })
  | (EffectBase & {
      kind: 'status';
      status: StatusId;
      duration: number;
      value?: number;
      chance?: number;
      stacks?: number;
    })
  | (EffectBase & { kind: 'energy'; amount: number })
  | (EffectBase & { kind: 'gauge'; amount: number })
  | (EffectBase & { kind: 'cleanse'; count: number })
  | (EffectBase & { kind: 'dispel'; count: number })
  | (EffectBase & { kind: 'summon'; summon: string })
  | (EffectBase & { kind: 'revive'; hpPct: number })
  | (EffectBase & { kind: 'extendDebuffs'; turns: number })
  | (EffectBase & { kind: 'displace' });

export type EffectKind = EffectDef['kind'];

export type Trigger =
  | 'battleStart'
  | 'turnStart'
  | 'afterAction'
  | 'onActive'
  | 'onDealDamage'
  | 'onDamaged'
  | 'onCrit'
  | 'onKill'
  | 'onAllyDeath'
  | 'onLethal'
  | 'onHealDone'
  | 'onShieldDone'
  | 'onStatusInflicted'
  | 'hpBelow';

/** Additive stat modifiers. Percentages are fractions (0.15 = +15 %). */
export interface StatMods {
  hpPct?: number;
  atkPct?: number;
  defPct?: number;
  spdPct?: number;
  critChance?: number;
  critDamage?: number;
  resistance?: number;
  energyGen?: number;
  startEnergy?: number;
  startGauge?: number;
  healPower?: number;
  shieldPower?: number;
  lifesteal?: number;
  dmgVsDebuffed?: number;
  dmgVsLowHp?: number;
  dotPower?: number;
  activePower?: number;
  aoePower?: number;
  summonPower?: number;
  damageTaken?: number;
}

export type StatModKey = keyof StatMods;

export interface AbilityDefinition {
  id: string;
  nameKey: string;
  flavorKey: string;
  effects: EffectDef[];
}

export interface PassiveDefinition {
  id: string;
  nameKey: string;
  flavorKey: string;
  trigger: Trigger;
  effects: EffectDef[];
  statMods?: StatMods;
  chance?: number;
  oncePerBattle?: boolean;
  /** Reactive passives default to 1 activation per owner turn window. */
  maxPerTurn?: number;
  /** For hpBelow trigger. */
  threshold?: number;
  /** For onStatusInflicted: only these statuses count (default: any debuff). */
  statusFilter?: StatusId[];
}

export type UnlockCondition =
  | { type: 'tutorial' }
  | { type: 'campaign'; stageId: string };

export interface PortraitStyle {
  /** Silhouette archetype. */
  shape: 'helm' | 'hood' | 'crown' | 'mask' | 'horns' | 'visor' | 'halo' | 'antlers' | 'crystal';
  /** Primary hue (0–360). */
  hue: number;
  /** Secondary accent hue. */
  accent: number;
  /** Eye style. */
  eyes: 'slit' | 'round' | 'glow' | 'visor' | 'none';
  ornament: 'none' | 'runes' | 'gears' | 'leaves' | 'stars' | 'flames' | 'shards';
}

export interface HeroDefinition {
  id: string;
  nameKey: string;
  titleKey: string;
  descriptionKey: string;
  loreKey: string;
  faction: FactionId;
  role: HeroRole;
  rarity: HeroRarity;
  baseStats: HeroStats;
  growthProfile: GrowthProfile;
  passiveAbility: PassiveDefinition;
  activeAbility: AbilityDefinition;
  /** Overrides the role default basic attack targeting. */
  basicTarget?: TargetSelector;
  traits: TraitId[];
  tags: string[];
  portrait: PortraitStyle;
  unlockConditions?: UnlockCondition[];
  /** Bosses and summons are not obtainable. */
  obtainable: boolean;
  isBoss?: boolean;
}

export interface SummonDefinition {
  id: string;
  nameKey: string;
  faction: FactionId;
  role: HeroRole;
  /** Multipliers applied to the summoner's stats. */
  factor: { health: number; attack: number; defense: number; speed: number };
  basicTarget?: TargetSelector;
  passive?: PassiveDefinition;
  portrait: PortraitStyle;
}

/** Only the highest reached tier applies; each tier describes its full effect. */
export interface SynergyTier {
  count: number;
  /** Applied to heroes that carry the faction/trait. */
  memberMods?: StatMods;
  memberPassives?: PassiveDefinition[];
  /** Applied to every allied unit. */
  teamMods?: StatMods;
  /** Applied to every enemy unit. */
  enemyMods?: StatMods;
}

export interface SynergyDefinition {
  id: string;
  kind: 'faction' | 'trait';
  key: FactionId | TraitId;
  nameKey: string;
  flavorKey: string;
  tiers: SynergyTier[];
}

/** Grid: slots 0–2 front row (left→right), 3–5 back row. */
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export const SLOTS: readonly Slot[] = [0, 1, 2, 3, 4, 5];
export const TEAM_SIZE = 5;

export function slotRow(slot: number): 0 | 1 {
  return slot < 3 ? 0 : 1;
}
export function slotCol(slot: number): number {
  return slot % 3;
}

export interface TeamSlotAssignment {
  heroId: string;
  slot: Slot;
}

export interface TeamPreset {
  id: string;
  name: string;
  slots: TeamSlotAssignment[];
}

export type TacticalOrderId = 'focus' | 'shield' | 'surge' | 'regroup' | 'target';

export interface ModifierFilter {
  faction?: FactionId;
  role?: HeroRole;
  row?: 0 | 1;
  trait?: TraitId;
}

/** Battle-wide modifier (daily rules, anomalies, environments, events). */
export interface BattleModifier {
  id: string;
  side: 'player' | 'enemy' | 'both';
  filter?: ModifierFilter;
  statMods?: StatMods;
  passives?: PassiveDefinition[];
  /** Special engine flags. */
  flags?: { firstActiveTwice?: boolean; healingTakenPct?: number; damageDealtPct?: number };
}

export type RewardDefinition =
  | { type: 'essence'; amount: number }
  | { type: 'fragments'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'hero'; heroId: string }
  | { type: 'freeSummon'; amount: number }
  | { type: 'title'; titleId: string };
