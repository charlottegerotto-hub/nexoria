import type {
  BattleModifier,
  FactionId,
  HeroRarity,
  HeroRole,
  PortraitStyle,
  RewardDefinition,
  Slot,
  StatMods,
  StatusId,
  TacticalOrderId,
} from '../types';

export type Side = 'player' | 'enemy';
export type BattleWinner = 'player' | 'enemy' | 'draw';

export interface CombatantSpec {
  heroId: string;
  slot: Slot;
  level: number;
  masteryRank?: number;
  statMods?: StatMods;
  /** Starting HP ratio (expedition carry-over). */
  hpPct?: number;
  isBoss?: boolean;
  bossHpMult?: number;
}

export interface TeamSpec {
  units: CombatantSpec[];
  /** Synergies are applied by default. */
  synergies?: boolean;
}

export interface TacticalOrderUse {
  orderId: TacticalOrderId;
  /** Applied right before the N-th action of the battle (0-based). */
  atAction: number;
  targetUid?: string;
}

export type VictoryCondition = { type: 'eliminate' } | { type: 'survive'; time: number } | { type: 'boss' };

export interface BattleInput {
  player: TeamSpec;
  enemy: TeamSpec;
  seed: string;
  modifiers?: BattleModifier[];
  orders?: TacticalOrderUse[];
  victory?: VictoryCondition;
  maxTime?: number;
}

export interface UnitSnapshot {
  uid: string;
  heroId: string;
  side: Side;
  slot: number;
  level: number;
  maxHp: number;
  hp: number;
  shield: number;
  energy: number;
  isSummon: boolean;
  isBoss: boolean;
  nameKey: string;
  faction: FactionId;
  role: HeroRole;
  rarity?: HeroRarity;
  portrait: PortraitStyle;
}

export type BattleEvent =
  | { t: 'start' }
  | { t: 'turn'; uid: string; time: number; action: number }
  | { t: 'skip'; uid: string }
  | { t: 'cast'; uid: string; kind: 'basic' | 'active'; abilityId?: string; targets: string[] }
  | {
      t: 'damage';
      src: string | null;
      tgt: string;
      amount: number;
      absorbed: number;
      crit: boolean;
      source: 'hit' | 'dot' | 'pure';
      status?: StatusId;
      hp: number;
      shield: number;
    }
  | { t: 'heal'; src: string | null; tgt: string; amount: number; hp: number }
  | { t: 'shield'; src: string | null; tgt: string; amount: number; shield: number }
  | { t: 'status'; tgt: string; status: StatusId; on: boolean; stacks?: number; resisted?: boolean }
  | { t: 'energy'; uid: string; energy: number; delta: number }
  | { t: 'gauge'; uid: string; delta: number }
  | { t: 'death'; uid: string }
  | { t: 'revive'; uid: string; hp: number }
  | { t: 'lethalSave'; uid: string }
  | { t: 'summon'; unit: UnitSnapshot; by: string }
  | { t: 'displace'; uid: string; from: number; to: number; other: string | null }
  | { t: 'order'; orderId: TacticalOrderId; targetUid?: string }
  | { t: 'passive'; uid: string; abilityId: string }
  | { t: 'end'; winner: BattleWinner; reason: 'elimination' | 'boss' | 'time' | 'survived' | 'overflow' };

export interface HeroBattleStatistics {
  uid: string;
  heroId: string;
  side: Side;
  isSummon: boolean;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  shieldingDone: number;
  kills: number;
  activesUsed: number;
  survived: boolean;
  hpPct: number;
}

export interface ActiveSynergy {
  synergyId: string;
  count: number;
  /** Index of reached tier, -1 if none. */
  tierIndex: number;
  nextCount: number | null;
  heroIds: string[];
}

export interface BattleResult {
  winner: BattleWinner;
  /** Estimated duration in seconds at normal speed. */
  duration: number;
  rounds: number;
  time: number;
  actions: number;
  events: BattleEvent[];
  heroStatistics: HeroBattleStatistics[];
  rewards: RewardDefinition[];
  initialUnits: UnitSnapshot[];
  synergies: { player: ActiveSynergy[]; enemy: ActiveSynergy[] };
  /** Average remaining HP ratio of surviving player heroes (0 if none). */
  playerHpRemaining: number;
  ordersUsed: number;
}
