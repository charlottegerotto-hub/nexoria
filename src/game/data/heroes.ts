/**
 * Hero database. Pure data: combat behaviour is expressed with the composable
 * effect system (see combat/engine.ts). Player-facing text lives in i18n (keys derived from ids).
 * Initial roster: 24 obtainable heroes (4 per faction) + 5 campaign bosses + 3 summons.
 */
import type {
  AbilityDefinition,
  EffectDef,
  FactionId,
  HeroDefinition,
  HeroRarity,
  HeroRole,
  HeroStats,
  PassiveDefinition,
  PortraitStyle,
  StatMods,
  SummonDefinition,
  TargetSelector,
  TraitId,
  Trigger,
} from '../types';

const ROLE_STATS: Record<HeroRole, HeroStats> = {
  tank: { health: 1500, attack: 78, defense: 105, speed: 92, criticalChance: 0.05, criticalDamage: 1.5, resistance: 25, energyGeneration: 0 },
  fighter: { health: 1220, attack: 112, defense: 78, speed: 100, criticalChance: 0.1, criticalDamage: 1.5, resistance: 15, energyGeneration: 3 },
  assassin: { health: 880, attack: 130, defense: 50, speed: 116, criticalChance: 0.18, criticalDamage: 1.6, resistance: 10, energyGeneration: 3 },
  mage: { health: 880, attack: 136, defense: 50, speed: 102, criticalChance: 0.1, criticalDamage: 1.6, resistance: 15, energyGeneration: 8 },
  support: { health: 1020, attack: 96, defense: 65, speed: 108, criticalChance: 0.05, criticalDamage: 1.5, resistance: 20, energyGeneration: 8 },
  controller: { health: 960, attack: 108, defense: 60, speed: 110, criticalChance: 0.08, criticalDamage: 1.5, resistance: 25, energyGeneration: 8 },
};

type StatAdjust = Partial<Record<'health' | 'attack' | 'defense' | 'speed', number>> &
  Partial<Record<'criticalChance' | 'criticalDamage' | 'resistance' | 'energyGeneration', number>>;

/** Role template with multiplicative (hp/atk/def/spd) and additive (others) adjustments. */
function stats(role: HeroRole, adj: StatAdjust = {}): HeroStats {
  const b = ROLE_STATS[role];
  return {
    health: Math.round(b.health * (adj.health ?? 1)),
    attack: Math.round(b.attack * (adj.attack ?? 1)),
    defense: Math.round(b.defense * (adj.defense ?? 1)),
    speed: Math.round(b.speed * (adj.speed ?? 1)),
    criticalChance: b.criticalChance + (adj.criticalChance ?? 0),
    criticalDamage: b.criticalDamage + (adj.criticalDamage ?? 0),
    resistance: b.resistance + (adj.resistance ?? 0),
    energyGeneration: b.energyGeneration + (adj.energyGeneration ?? 0),
  };
}

const GROWTH = { health: 0.06, attack: 0.06, defense: 0.06 };

function passive(
  id: string,
  trigger: Trigger,
  effects: EffectDef[],
  extra: Partial<Omit<PassiveDefinition, 'id' | 'trigger' | 'effects' | 'nameKey' | 'flavorKey'>> = {},
): PassiveDefinition {
  return { id, nameKey: `ability.${id}.name`, flavorKey: `ability.${id}.flavor`, trigger, effects, ...extra };
}

function active(id: string, effects: EffectDef[]): AbilityDefinition {
  return { id, nameKey: `ability.${id}.name`, flavorKey: `ability.${id}.flavor`, effects };
}

interface HeroSpec {
  id: string;
  faction: FactionId;
  role: HeroRole;
  rarity: HeroRarity;
  traits: TraitId[];
  stats: HeroStats;
  passive: PassiveDefinition;
  active: AbilityDefinition;
  portrait: PortraitStyle;
  basicTarget?: TargetSelector;
  tags?: string[];
  obtainable?: boolean;
  isBoss?: boolean;
}

/**
 * Stat budget compensation: simple kits (low rarity) get slightly higher raw stats,
 * complex kits pay for their utility. Rarity must never decide combat strength
 * (validated by the « bestLowVsBestHigh » metric of scripts/simulate.ts).
 */
export const RARITY_STAT_BUDGET: Record<HeroRarity, number> = {
  common: 1.05,
  rare: 1.04,
  epic: 1.0,
  legendary: 0.95,
  mythic: 0.93,
};

function budgeted(st: HeroStats, rarity: HeroRarity, applies: boolean): HeroStats {
  if (!applies) return st;
  const k = RARITY_STAT_BUDGET[rarity];
  return { ...st, health: Math.round(st.health * k), attack: Math.round(st.attack * k) };
}

function hero(s: HeroSpec): HeroDefinition {
  return {
    id: s.id,
    nameKey: `hero.${s.id}.name`,
    titleKey: `hero.${s.id}.title`,
    descriptionKey: `hero.${s.id}.desc`,
    loreKey: `hero.${s.id}.lore`,
    faction: s.faction,
    role: s.role,
    rarity: s.rarity,
    baseStats: budgeted(s.stats, s.rarity, s.obtainable ?? true),
    growthProfile: GROWTH,
    passiveAbility: s.passive,
    activeAbility: s.active,
    basicTarget: s.basicTarget,
    traits: s.traits,
    tags: s.tags ?? [],
    portrait: s.portrait,
    obtainable: s.obtainable ?? true,
    isBoss: s.isBoss,
  };
}

const mods = (m: StatMods): StatMods => m;

export const HERO_LIST: HeroDefinition[] = [
  // ───────────── SOLARIENS — boucliers, soins, discipline ─────────────
  hero({
    id: 'sol_aureon', faction: 'solariens', role: 'tank', rarity: 'common', traits: ['gardiens'],
    stats: stats('tank'),
    passive: passive('p_sol_aureon', 'battleStart', [{ kind: 'shield', target: 'self', power: 0.2, scaling: 'maxHp' }]),
    active: active('a_sol_aureon', [
      { kind: 'damage', target: 'front', power: 1.0 },
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
      { kind: 'shield', target: 'self', power: 0.2, scaling: 'maxHp' },
    ]),
    portrait: { shape: 'helm', hue: 45, accent: 200, eyes: 'glow', ornament: 'runes' },
    tags: ['bouclier', 'provocation'],
  }),
  hero({
    id: 'sol_lysandre', faction: 'solariens', role: 'support', rarity: 'rare', traits: ['arcanistes'],
    stats: stats('support', { health: 1.05 }),
    passive: passive('p_sol_lysandre', 'afterAction', [{ kind: 'heal', target: 'lowestHpAlly', power: 0.5 }]),
    active: active('a_sol_lysandre', [
      { kind: 'heal', target: 'allAllies', power: 1.2 },
      { kind: 'cleanse', target: 'allAllies', count: 1 },
    ]),
    portrait: { shape: 'halo', hue: 50, accent: 30, eyes: 'round', ornament: 'stars' },
    tags: ['soins', 'purge'],
  }),
  hero({
    id: 'sol_seraphine', faction: 'solariens', role: 'fighter', rarity: 'epic', traits: ['gardiens', 'executeurs'],
    stats: stats('fighter', { defense: 1.05 }),
    passive: passive(
      'p_sol_seraphine',
      'hpBelow',
      [
        { kind: 'shield', target: 'self', power: 0.3, scaling: 'maxHp' },
        { kind: 'status', target: 'self', status: 'atkUp', duration: 3, value: 0.25 },
      ],
      { threshold: 0.5, oncePerBattle: true },
    ),
    active: active('a_sol_seraphine', [
      { kind: 'damage', target: 'front', power: 1.9, bonusIf: { condition: { targetHpBelow: 0.4 }, power: 0.9 } },
      { kind: 'shield', target: 'self', power: 0.8 },
    ]),
    portrait: { shape: 'crown', hue: 42, accent: 0, eyes: 'glow', ornament: 'runes' },
    tags: ['exécution', 'bouclier'],
  }),
  hero({
    id: 'sol_helior', faction: 'solariens', role: 'mage', rarity: 'legendary', traits: ['elementalistes', 'arcanistes'],
    stats: stats('mage', { health: 1.05, attack: 0.97 }),
    passive: passive('p_sol_helior', 'onActive', [{ kind: 'shield', target: 'allAllies', power: 0.35 }]),
    active: active('a_sol_helior', [
      { kind: 'damage', target: 'allEnemies', power: 0.95 },
      { kind: 'status', target: 'previous', status: 'burn', duration: 2, value: 0.25, chance: 0.6 },
    ]),
    portrait: { shape: 'crystal', hue: 38, accent: 15, eyes: 'glow', ornament: 'flames' },
    tags: ['zone', 'brûlure', 'bouclier'],
  }),

  // ───────────── ABYSSAUX — altérations, drain, risque ─────────────
  hero({
    id: 'aby_nyx', faction: 'abyssaux', role: 'assassin', rarity: 'common', traits: ['executeurs'],
    stats: stats('assassin', { attack: 0.92 }),
    passive: passive('p_aby_nyx', 'onKill', [{ kind: 'gauge', target: 'self', amount: 0.5 }], { statMods: mods({ lifesteal: 0.1 }), maxPerTurn: 1 }),
    active: active('a_aby_nyx', [
      { kind: 'damage', target: 'backline', power: 1.9, bonusIf: { condition: { targetHpBelow: 0.5 }, power: 0.6 } },
      { kind: 'status', target: 'previous', status: 'bleed', duration: 2, value: 0.3 },
    ]),
    portrait: { shape: 'hood', hue: 275, accent: 320, eyes: 'slit', ornament: 'none' },
    tags: ['ligne arrière', 'saignement', 'vol de vie'],
  }),
  hero({
    id: 'aby_morwen', faction: 'abyssaux', role: 'controller', rarity: 'rare', traits: ['alchimistes', 'arcanistes'],
    stats: stats('controller', { attack: 1.1 }),
    passive: passive('p_aby_morwen', 'onDealDamage', [
      { kind: 'status', target: 'eventTarget', status: 'defDown', duration: 2, value: 0.2 },
    ], { chance: 0.5 }),
    active: active('a_aby_morwen', [
      { kind: 'damage', target: 'allEnemies', power: 0.7 },
      { kind: 'status', target: 'previous', status: 'vulnerable', duration: 2, value: 0.25 },
      { kind: 'status', target: 'highestAtkEnemy', status: 'silence', duration: 1, chance: 0.7 },
    ]),
    portrait: { shape: 'mask', hue: 290, accent: 260, eyes: 'glow', ornament: 'runes' },
    tags: ['vulnérabilité', 'silence'],
  }),
  hero({
    id: 'aby_kael', faction: 'abyssaux', role: 'fighter', rarity: 'epic', traits: ['executeurs'],
    stats: stats('fighter', { attack: 1.05, defense: 0.95 }),
    passive: passive(
      'p_aby_kael',
      'hpBelow',
      [
        { kind: 'status', target: 'self', status: 'atkUp', duration: 3, value: 0.4 },
        { kind: 'status', target: 'self', status: 'spdUp', duration: 3, value: 0.2 },
      ],
      { threshold: 0.5, oncePerBattle: true, statMods: mods({ lifesteal: 0.15 }) },
    ),
    active: active('a_aby_kael', [
      { kind: 'damage', target: 'self', power: 0.08, scaling: 'maxHp', pure: true },
      { kind: 'damage', target: 'front', power: 2.3, lifesteal: 0.4 },
    ]),
    portrait: { shape: 'horns', hue: 265, accent: 0, eyes: 'slit', ornament: 'shards' },
    tags: ['risque', 'vol de vie'],
  }),
  hero({
    id: 'aby_vesperine', faction: 'abyssaux', role: 'mage', rarity: 'mythic', traits: ['alchimistes', 'chronomanciens'],
    stats: stats('mage'),
    passive: passive('p_aby_vesperine', 'onStatusInflicted', [{ kind: 'energy', target: 'self', amount: 10 }], {
      maxPerTurn: 2,
      statMods: mods({ dmgVsDebuffed: 0.15 }),
    }),
    active: active('a_aby_vesperine', [
      { kind: 'damage', target: 'allEnemies', power: 0.85, bonusIf: { condition: { targetHasAnyDebuff: true }, power: 0.6 } },
      { kind: 'status', target: 'previous', status: 'poison', duration: 2, value: 0.15 },
      { kind: 'extendDebuffs', target: 'previous', turns: 1 },
    ]),
    portrait: { shape: 'crown', hue: 280, accent: 190, eyes: 'glow', ornament: 'stars' },
    tags: ['zone', 'poison', 'prolongation'],
  }),

  // ───────────── SYLVAINS — régénération, poison, invocations ─────────────
  hero({
    id: 'syl_ronceval', faction: 'sylvains', role: 'tank', rarity: 'common', traits: ['gardiens', 'alchimistes'],
    stats: stats('tank', { health: 1.03, attack: 1.1, defense: 0.97 }),
    passive: passive('p_syl_ronceval', 'onDamaged', [
      { kind: 'status', target: 'eventSource', status: 'poison', duration: 2, value: 0.15 },
    ], { chance: 0.4 }),
    active: active('a_syl_ronceval', [
      { kind: 'damage', target: 'frontRowEnemies', power: 0.85 },
      { kind: 'status', target: 'previous', status: 'poison', duration: 3, value: 0.18 },
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
    ]),
    portrait: { shape: 'antlers', hue: 130, accent: 90, eyes: 'round', ornament: 'leaves' },
    tags: ['épines', 'poison', 'provocation'],
  }),
  hero({
    id: 'syl_mycelia', faction: 'sylvains', role: 'support', rarity: 'rare', traits: ['invocateurs', 'alchimistes'],
    stats: stats('support'),
    passive: passive('p_syl_mycelia', 'turnStart', [{ kind: 'heal', target: 'adjacentAllies', power: 0.3 }]),
    active: active('a_syl_mycelia', [
      { kind: 'summon', target: 'self', summon: 'sprout' },
      { kind: 'status', target: 'allAllies', status: 'regen', duration: 3, value: 0.04 },
    ]),
    portrait: { shape: 'hood', hue: 100, accent: 300, eyes: 'round', ornament: 'leaves' },
    tags: ['invocation', 'régénération'],
  }),
  hero({
    id: 'syl_faelis', faction: 'sylvains', role: 'assassin', rarity: 'epic', traits: ['alchimistes'],
    stats: stats('assassin', { health: 1.0, attack: 0.97 }),
    passive: passive('p_syl_faelis', 'onDealDamage', [
      { kind: 'status', target: 'eventTarget', status: 'poison', duration: 2, value: 0.1 },
    ], { maxPerTurn: 1 }),
    active: active('a_syl_faelis', [
      { kind: 'damage', target: 'backline', power: 1.6, bonusIf: { condition: { targetHasStatus: 'poison' }, power: 0.7 } },
    ]),
    portrait: { shape: 'mask', hue: 145, accent: 60, eyes: 'slit', ornament: 'leaves' },
    tags: ['poison', 'ligne arrière'],
  }),
  hero({
    id: 'syl_orm', faction: 'sylvains', role: 'controller', rarity: 'legendary', traits: ['invocateurs', 'gardiens'],
    stats: stats('controller', { health: 1.05, defense: 1.0, speed: 0.92 }),
    passive: passive('p_syl_orm', 'turnStart', [{ kind: 'status', target: 'self', status: 'growth', duration: 99, value: 0.035, stacks: 1 }]),
    active: active('a_syl_orm', [
      { kind: 'damage', target: 'allEnemies', power: 0.65 },
      { kind: 'status', target: 'previous', status: 'spdDown', duration: 2, value: 0.25 },
      { kind: 'summon', target: 'self', summon: 'treant' },
    ]),
    portrait: { shape: 'antlers', hue: 110, accent: 40, eyes: 'glow', ornament: 'leaves' },
    tags: ['croissance', 'invocation', 'ralentissement'],
  }),

  // ───────────── FORGÉS — armure, précision, énergie, constructs ─────────────
  hero({
    id: 'for_bastion', faction: 'forges', role: 'tank', rarity: 'common', traits: ['gardiens'],
    stats: stats('tank', { health: 1.05, defense: 1.08, speed: 0.95 }),
    passive: passive('p_for_bastion', 'onDamaged', [{ kind: 'shield', target: 'self', power: 0.06, scaling: 'maxHp' }], { maxPerTurn: 1 }),
    active: active('a_for_bastion', [
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
      { kind: 'status', target: 'allAllies', status: 'defUp', duration: 2, value: 0.3 },
      { kind: 'damage', target: 'front', power: 1.0 },
    ]),
    portrait: { shape: 'visor', hue: 195, accent: 30, eyes: 'visor', ornament: 'gears' },
    tags: ['armure', 'provocation'],
  }),
  hero({
    id: 'for_vex', faction: 'forges', role: 'fighter', rarity: 'rare', traits: ['executeurs'],
    stats: stats('fighter', { health: 1.0, attack: 1.06 }),
    basicTarget: 'lowestHpEnemy',
    passive: passive('p_for_vex', 'onCrit', [{ kind: 'energy', target: 'self', amount: 15 }], {
      maxPerTurn: 1,
      statMods: mods({ critChance: 0.12, critDamage: 0.2 }),
    }),
    active: active('a_for_vex', [{ kind: 'damage', target: 'randomEnemy', power: 0.95, hits: 3, critBonus: 0.15 }]),
    portrait: { shape: 'visor', hue: 190, accent: 0, eyes: 'visor', ornament: 'gears' },
    tags: ['précision', 'critique'],
  }),
  hero({
    id: 'for_aria', faction: 'forges', role: 'support', rarity: 'epic', traits: ['arcanistes'],
    stats: stats('support', { health: 1.2, defense: 1.15 }),
    passive: passive('p_for_aria', 'onActive', [{ kind: 'energy', target: 'allAllies', amount: 20 }]),
    active: active('a_for_aria', [
      { kind: 'shield', target: 'allAllies', power: 1.25 },
      { kind: 'status', target: 'allAllies', status: 'critUp', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'halo', hue: 185, accent: 280, eyes: 'glow', ornament: 'gears' },
    tags: ['énergie', 'bouclier'],
  }),
  hero({
    id: 'for_orea', faction: 'forges', role: 'controller', rarity: 'legendary', traits: ['invocateurs', 'elementalistes'],
    stats: stats('controller', { health: 1.05 }),
    passive: passive('p_for_orea', 'battleStart', [{ kind: 'summon', target: 'self', summon: 'turret' }]),
    active: active('a_for_orea', [
      { kind: 'damage', target: 'allEnemies', power: 0.55 },
      { kind: 'energy', target: 'previous', amount: -30 },
      { kind: 'status', target: 'randomEnemy', status: 'stun', duration: 1, chance: 0.6 },
    ]),
    portrait: { shape: 'helm', hue: 200, accent: 40, eyes: 'visor', ornament: 'gears' },
    tags: ['tourelle', 'drain d’énergie', 'étourdissement'],
  }),

  // ───────────── PRIMORDIAUX — explosions, zone, éléments ─────────────
  hero({
    id: 'pri_ignis', faction: 'primordiaux', role: 'mage', rarity: 'common', traits: ['elementalistes'],
    stats: stats('mage'),
    passive: passive('p_pri_ignis', 'onCrit', [{ kind: 'status', target: 'eventTarget', status: 'burn', duration: 2, value: 0.2 }], {
      maxPerTurn: 1,
      statMods: mods({ critChance: 0.05 }),
    }),
    active: active('a_pri_ignis', [
      { kind: 'damage', target: 'adjacentOfFront', power: 1.4 },
      { kind: 'status', target: 'previous', status: 'burn', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'horns', hue: 15, accent: 45, eyes: 'glow', ornament: 'flames' },
    tags: ['brûlure', 'zone'],
  }),
  hero({
    id: 'pri_zephyrine', faction: 'primordiaux', role: 'controller', rarity: 'rare', traits: ['elementalistes', 'chronomanciens'],
    stats: stats('controller', { speed: 1.05 }),
    passive: passive('p_pri_zephyrine', 'battleStart', [{ kind: 'status', target: 'allAllies', status: 'spdUp', duration: 2, value: 0.12 }]),
    active: active('a_pri_zephyrine', [
      { kind: 'damage', target: 'backRowEnemies', power: 0.95 },
      { kind: 'gauge', target: 'previous', amount: -0.3 },
      { kind: 'status', target: 'previous', status: 'spdDown', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'hood', hue: 170, accent: 20, eyes: 'round', ornament: 'shards' },
    tags: ['retard', 'ralentissement'],
  }),
  hero({
    id: 'pri_tordak', faction: 'primordiaux', role: 'fighter', rarity: 'epic', traits: ['executeurs'],
    stats: stats('fighter', { health: 1.05 }),
    passive: passive('p_pri_tordak', 'onDamaged', [{ kind: 'energy', target: 'self', amount: 10 }], {
      maxPerTurn: 1,
      statMods: mods({ hpPct: 0.1 }),
    }),
    active: active('a_pri_tordak', [
      { kind: 'damage', target: 'frontRowEnemies', power: 1.5 },
      { kind: 'status', target: 'previous', status: 'stun', duration: 1, chance: 0.35 },
    ]),
    portrait: { shape: 'horns', hue: 25, accent: 10, eyes: 'slit', ornament: 'shards' },
    tags: ['zone', 'étourdissement'],
  }),
  hero({
    id: 'pri_astrae', faction: 'primordiaux', role: 'mage', rarity: 'legendary', traits: ['elementalistes', 'arcanistes'],
    stats: stats('mage', { speed: 1.03 }),
    passive: passive('p_pri_astrae', 'onKill', [{ kind: 'energy', target: 'self', amount: 30 }], { statMods: mods({ startEnergy: 40 }) }),
    active: active('a_pri_astrae', [
      { kind: 'damage', target: 'randomEnemy', power: 0.9, hits: 4 },
      { kind: 'status', target: 'previous', status: 'vulnerable', duration: 2, value: 0.12 },
    ]),
    portrait: { shape: 'crystal', hue: 205, accent: 50, eyes: 'glow', ornament: 'stars' },
    tags: ['foudre', 'vulnérabilité'],
  }),

  // ───────────── CHRONIQUES — temps, énergie, ordre des tours ─────────────
  hero({
    id: 'chr_tic', faction: 'chroniques', role: 'support', rarity: 'common', traits: ['chronomanciens'],
    stats: stats('support', { health: 1.15, speed: 1.08 }),
    passive: passive('p_chr_tic', 'battleStart', [{ kind: 'gauge', target: 'allAllies', amount: 0.2 }]),
    active: active('a_chr_tic', [
      { kind: 'energy', target: 'allAllies', amount: 30 },
      { kind: 'status', target: 'allAllies', status: 'spdUp', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'mask', hue: 330, accent: 50, eyes: 'round', ornament: 'gears' },
    tags: ['énergie', 'célérité'],
  }),
  hero({
    id: 'chr_ilyane', faction: 'chroniques', role: 'mage', rarity: 'rare', traits: ['arcanistes', 'chronomanciens'],
    stats: stats('mage', { health: 1.05 }),
    passive: passive('p_chr_ilyane', 'onDamaged', [{ kind: 'gauge', target: 'self', amount: 0.3 }], {
      chance: 0.25,
      statMods: mods({ resistance: 15 }),
    }),
    active: active('a_chr_ilyane', [
      { kind: 'damage', target: 'highestAtkEnemy', power: 2.1 },
      { kind: 'energy', target: 'previous', amount: -40 },
      { kind: 'displace', target: 'previous' },
    ]),
    portrait: { shape: 'halo', hue: 320, accent: 200, eyes: 'glow', ornament: 'stars' },
    tags: ['drain d’énergie', 'déplacement'],
  }),
  hero({
    id: 'chr_selene', faction: 'chroniques', role: 'assassin', rarity: 'epic', traits: ['executeurs'],
    stats: stats('assassin'),
    passive: passive('p_chr_selene', 'onKill', [{ kind: 'gauge', target: 'self', amount: 1 }], { maxPerTurn: 1 }),
    active: active('a_chr_selene', [
      { kind: 'damage', target: 'lowestHpEnemy', power: 1.8, bonusIf: { condition: { targetHpBelow: 0.35 }, power: 0.9 } },
    ]),
    portrait: { shape: 'hood', hue: 315, accent: 0, eyes: 'slit', ornament: 'shards' },
    tags: ['exécution', 'tour supplémentaire'],
  }),
  hero({
    id: 'chr_aevum', faction: 'chroniques', role: 'tank', rarity: 'mythic', traits: ['gardiens', 'chronomanciens'],
    stats: stats('tank', { health: 0.9 }),
    passive: passive('p_chr_aevum', 'onLethal', [
      { kind: 'heal', target: 'self', power: 0.35, scaling: 'maxHp' },
      { kind: 'cleanse', target: 'self', count: 5 },
    ], { oncePerBattle: true }),
    active: active('a_chr_aevum', [
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
      { kind: 'shield', target: 'self', power: 0.15, scaling: 'maxHp' },
      { kind: 'status', target: 'allEnemies', status: 'spdDown', duration: 2, value: 0.2 },
      { kind: 'gauge', target: 'allEnemies', amount: -0.15 },
    ]),
    portrait: { shape: 'halo', hue: 335, accent: 190, eyes: 'glow', ornament: 'runes' },
    tags: ['survie', 'ralentissement', 'provocation'],
  }),

  // ───────────── Extension : 12 héros (2 par faction) ─────────────
  hero({
    id: 'sol_lumis', faction: 'solariens', role: 'assassin', rarity: 'common', traits: ['executeurs'],
    stats: stats('assassin', { health: 1.05 }),
    passive: passive('p_sol_lumis', 'onKill', [{ kind: 'shield', target: 'self', power: 0.15, scaling: 'maxHp' }], { maxPerTurn: 1 }),
    active: active('a_sol_lumis', [
      { kind: 'damage', target: 'backline', power: 1.6, bonusIf: { condition: { targetHasAnyDebuff: true }, power: 0.4 } },
      { kind: 'status', target: 'previous', status: 'atkDown', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'hood', hue: 48, accent: 190, eyes: 'slit', ornament: 'stars' },
    tags: ['ligne arrière', 'aveuglement'],
  }),
  hero({
    id: 'sol_vestalis', faction: 'solariens', role: 'controller', rarity: 'mythic', traits: ['arcanistes'],
    stats: stats('controller', { health: 1.05 }),
    passive: passive('p_sol_vestalis', 'onActive', [{ kind: 'cleanse', target: 'allAllies', count: 1 }]),
    active: active('a_sol_vestalis', [
      { kind: 'damage', target: 'allEnemies', power: 0.6 },
      { kind: 'status', target: 'previous', status: 'atkDown', duration: 2, value: 0.25 },
      { kind: 'status', target: 'highestAtkEnemy', status: 'silence', duration: 1, chance: 0.6 },
      { kind: 'shield', target: 'allAllies', power: 0.5 },
    ]),
    portrait: { shape: 'halo', hue: 44, accent: 280, eyes: 'glow', ornament: 'runes' },
    tags: ['affaiblissement', 'silence', 'bouclier'],
  }),
  hero({
    id: 'aby_sombrelune', faction: 'abyssaux', role: 'support', rarity: 'common', traits: ['alchimistes'],
    stats: stats('support'),
    passive: passive('p_aby_sombrelune', 'afterAction', [{ kind: 'heal', target: 'lowestHpAlly', power: 0.45 }]),
    active: active('a_aby_sombrelune', [
      { kind: 'damage', target: 'lowestHpEnemy', power: 0.8 },
      { kind: 'status', target: 'previous', status: 'vulnerable', duration: 2, value: 0.15 },
      { kind: 'heal', target: 'allAllies', power: 0.9 },
    ]),
    portrait: { shape: 'crown', hue: 270, accent: 210, eyes: 'round', ornament: 'stars' },
    tags: ['soins', 'vulnérabilité'],
  }),
  hero({
    id: 'aby_gorgath', faction: 'abyssaux', role: 'tank', rarity: 'legendary', traits: ['gardiens'],
    stats: stats('tank', { health: 1.1 }),
    passive: passive('p_aby_gorgath', 'onDamaged', [{ kind: 'heal', target: 'self', power: 0.03, scaling: 'maxHp' }], {
      maxPerTurn: 1,
      statMods: mods({ lifesteal: 0.15 }),
    }),
    active: active('a_aby_gorgath', [
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
      { kind: 'damage', target: 'frontRowEnemies', power: 1.1 },
      { kind: 'status', target: 'previous', status: 'defDown', duration: 2, value: 0.3 },
      { kind: 'heal', target: 'self', power: 0.1, scaling: 'maxHp' },
    ]),
    portrait: { shape: 'horns', hue: 285, accent: 120, eyes: 'glow', ornament: 'shards' },
    tags: ['provocation', 'vol de vie', 'défense réduite'],
  }),
  hero({
    id: 'syl_lianne', faction: 'sylvains', role: 'mage', rarity: 'rare', traits: ['arcanistes'],
    stats: stats('mage'),
    passive: passive('p_syl_lianne', 'onStatusInflicted', [{ kind: 'gauge', target: 'self', amount: 0.1 }], { statusFilter: ['poison'], maxPerTurn: 1 }),
    active: active('a_syl_lianne', [
      { kind: 'damage', target: 'allEnemies', power: 0.6 },
      { kind: 'status', target: 'previous', status: 'poison', duration: 3, value: 0.15 },
    ]),
    portrait: { shape: 'crown', hue: 140, accent: 320, eyes: 'round', ornament: 'leaves' },
    tags: ['zone', 'poison'],
  }),
  hero({
    id: 'syl_brakk', faction: 'sylvains', role: 'fighter', rarity: 'epic', traits: ['executeurs'],
    stats: stats('fighter'),
    passive: passive('p_syl_brakk', 'turnStart', [{ kind: 'status', target: 'self', status: 'growth', duration: 99, value: 0.03, stacks: 1 }], {
      statMods: mods({ hpPct: 0.05 }),
    }),
    active: active('a_syl_brakk', [
      { kind: 'damage', target: 'columnOfFront', power: 1.8 },
      { kind: 'heal', target: 'self', power: 0.12, scaling: 'maxHp' },
    ]),
    portrait: { shape: 'antlers', hue: 90, accent: 20, eyes: 'slit', ornament: 'leaves' },
    tags: ['croissance', 'colonne'],
  }),
  hero({
    id: 'for_rivet', faction: 'forges', role: 'assassin', rarity: 'common', traits: ['executeurs'],
    stats: stats('assassin', { attack: 0.95 }),
    passive: passive('p_for_rivet', 'onCrit', [{ kind: 'gauge', target: 'self', amount: 0.25 }], {
      maxPerTurn: 1,
      statMods: mods({ critChance: 0.05 }),
    }),
    active: active('a_for_rivet', [{ kind: 'damage', target: 'backline', power: 0.95, hits: 2, critBonus: 0.05 }]),
    portrait: { shape: 'visor', hue: 25, accent: 190, eyes: 'visor', ornament: 'gears' },
    tags: ['critique', 'ligne arrière'],
  }),
  hero({
    id: 'for_volta', faction: 'forges', role: 'mage', rarity: 'epic', traits: ['elementalistes', 'arcanistes'],
    stats: stats('mage'),
    passive: passive('p_for_volta', 'battleStart', [], { statMods: mods({ energyGen: 10 }) }),
    active: active('a_for_volta', [
      { kind: 'damage', target: 'frontRowEnemies', power: 1.1 },
      { kind: 'status', target: 'previous', status: 'stun', duration: 1, chance: 0.25 },
      { kind: 'energy', target: 'previous', amount: -20 },
    ]),
    portrait: { shape: 'crystal', hue: 195, accent: 60, eyes: 'glow', ornament: 'gears' },
    tags: ['foudre', 'drain d’énergie'],
  }),
  hero({
    id: 'pri_basalte', faction: 'primordiaux', role: 'tank', rarity: 'rare', traits: ['gardiens'],
    stats: stats('tank'),
    passive: passive('p_pri_basalte', 'onDamaged', [{ kind: 'status', target: 'eventSource', status: 'burn', duration: 2, value: 0.15 }], { chance: 0.35 }),
    active: active('a_pri_basalte', [
      { kind: 'status', target: 'self', status: 'taunt', duration: 2 },
      { kind: 'shield', target: 'self', power: 0.2, scaling: 'maxHp' },
      { kind: 'damage', target: 'front', power: 0.9 },
      { kind: 'status', target: 'previous', status: 'burn', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'helm', hue: 12, accent: 35, eyes: 'glow', ornament: 'flames' },
    tags: ['provocation', 'brûlure'],
  }),
  hero({
    id: 'pri_ondine', faction: 'primordiaux', role: 'support', rarity: 'epic', traits: ['alchimistes'],
    stats: stats('support'),
    passive: passive('p_pri_ondine', 'turnStart', [{ kind: 'heal', target: 'lowestHpAlly', power: 0.4 }]),
    active: active('a_pri_ondine', [
      { kind: 'heal', target: 'allAllies', power: 1.1 },
      { kind: 'cleanse', target: 'allAllies', count: 1 },
      { kind: 'status', target: 'allAllies', status: 'regen', duration: 2, value: 0.03 },
    ]),
    portrait: { shape: 'halo', hue: 200, accent: 170, eyes: 'round', ornament: 'shards' },
    tags: ['soins', 'purge'],
  }),
  hero({
    id: 'chr_varek', faction: 'chroniques', role: 'fighter', rarity: 'legendary', traits: ['executeurs'],
    stats: stats('fighter', { health: 1.1, attack: 1.1 }),
    passive: passive('p_chr_varek', 'onActive', [{ kind: 'gauge', target: 'self', amount: 0.6 }]),
    active: active('a_chr_varek', [
      { kind: 'damage', target: 'front', power: 2.4 },
      { kind: 'energy', target: 'previous', amount: -30 },
      { kind: 'status', target: 'previous', status: 'spdDown', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'helm', hue: 325, accent: 50, eyes: 'slit', ornament: 'runes' },
    tags: ['drain d’énergie', 'ralentissement'],
  }),
  hero({
    id: 'chr_ombline', faction: 'chroniques', role: 'controller', rarity: 'rare', traits: ['arcanistes'],
    stats: stats('controller', { health: 1.1 }),
    passive: passive('p_chr_ombline', 'battleStart', [{ kind: 'gauge', target: 'allEnemies', amount: -0.1 }]),
    active: active('a_chr_ombline', [
      { kind: 'damage', target: 'randomEnemy', power: 1.15, hits: 2 },
      { kind: 'extendDebuffs', target: 'allEnemies', turns: 1 },
      { kind: 'status', target: 'allEnemies', status: 'spdDown', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'mask', hue: 300, accent: 160, eyes: 'glow', ornament: 'stars' },
    tags: ['ralentissement', 'prolongation'],
  }),
];

/** Campaign bosses (not obtainable). Extra boss stat multipliers are applied by encounter specs. */
export const BOSS_LIST: HeroDefinition[] = [
  hero({
    id: 'boss_prismarque', faction: 'solariens', role: 'tank', rarity: 'legendary', traits: ['gardiens'], obtainable: false, isBoss: true,
    stats: stats('tank', { attack: 1.2 }),
    passive: passive('p_boss_prismarque', 'turnStart', [{ kind: 'shield', target: 'self', power: 0.04, scaling: 'maxHp' }]),
    active: active('a_boss_prismarque', [
      { kind: 'damage', target: 'allEnemies', power: 0.8 },
      { kind: 'status', target: 'previous', status: 'atkDown', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'crystal', hue: 48, accent: 210, eyes: 'glow', ornament: 'shards' },
  }),
  hero({
    id: 'boss_ombremere', faction: 'abyssaux', role: 'mage', rarity: 'legendary', traits: ['alchimistes'], obtainable: false, isBoss: true,
    stats: stats('mage', { health: 1.4 }),
    passive: passive('p_boss_ombremere', 'onDealDamage', [{ kind: 'status', target: 'eventTarget', status: 'poison', duration: 2, value: 0.15 }], {
      maxPerTurn: 2,
      statMods: mods({ lifesteal: 0.2 }),
    }),
    active: active('a_boss_ombremere', [
      { kind: 'damage', target: 'allEnemies', power: 0.9 },
      { kind: 'status', target: 'randomEnemy', status: 'silence', duration: 1 },
    ]),
    portrait: { shape: 'hood', hue: 285, accent: 330, eyes: 'glow', ornament: 'runes' },
  }),
  hero({
    id: 'boss_coeurronce', faction: 'sylvains', role: 'controller', rarity: 'legendary', traits: ['invocateurs'], obtainable: false, isBoss: true,
    stats: stats('controller', { health: 1.3, defense: 1.2 }),
    passive: passive('p_boss_coeurronce', 'onAllyDeath', [{ kind: 'summon', target: 'self', summon: 'sprout' }], { maxPerTurn: 1 }),
    active: active('a_boss_coeurronce', [
      { kind: 'damage', target: 'frontRowEnemies', power: 1.1 },
      { kind: 'status', target: 'previous', status: 'poison', duration: 3, value: 0.2 },
      { kind: 'status', target: 'self', status: 'regen', duration: 3, value: 0.05 },
    ]),
    portrait: { shape: 'antlers', hue: 120, accent: 330, eyes: 'glow', ornament: 'leaves' },
  }),
  hero({
    id: 'boss_colosse', faction: 'forges', role: 'tank', rarity: 'legendary', traits: ['gardiens'], obtainable: false, isBoss: true,
    stats: stats('tank', { attack: 1.3 }),
    passive: passive('p_boss_colosse', 'hpBelow', [
      { kind: 'status', target: 'self', status: 'defUp', duration: 99, value: 0.4 },
      { kind: 'status', target: 'self', status: 'atkUp', duration: 99, value: 0.3 },
    ], { threshold: 0.5, oncePerBattle: true }),
    active: active('a_boss_colosse', [
      { kind: 'damage', target: 'columnOfFront', power: 1.6 },
      { kind: 'status', target: 'previous', status: 'stun', duration: 1, chance: 0.5 },
    ]),
    portrait: { shape: 'visor', hue: 200, accent: 0, eyes: 'visor', ornament: 'gears' },
  }),
  hero({
    id: 'boss_fracture', faction: 'chroniques', role: 'mage', rarity: 'mythic', traits: ['chronomanciens'], obtainable: false, isBoss: true,
    stats: stats('mage', { health: 1.5 }),
    passive: passive('p_boss_fracture', 'onActive', [{ kind: 'gauge', target: 'self', amount: 0.3 }], { statMods: mods({ startEnergy: 50 }) }),
    active: active('a_boss_fracture', [
      { kind: 'damage', target: 'allEnemies', power: 1.0 },
      { kind: 'energy', target: 'previous', amount: -25 },
      { kind: 'status', target: 'previous', status: 'vulnerable', duration: 2, value: 0.2 },
    ]),
    portrait: { shape: 'crystal', hue: 300, accent: 180, eyes: 'glow', ornament: 'shards' },
  }),
];

export const SUMMON_LIST: SummonDefinition[] = [
  {
    id: 'sprout', nameKey: 'summon.sprout.name', faction: 'sylvains', role: 'tank',
    factor: { health: 0.55, attack: 0.35, defense: 0.8, speed: 0.9 },
    portrait: { shape: 'antlers', hue: 115, accent: 80, eyes: 'round', ornament: 'leaves' },
  },
  {
    id: 'treant', nameKey: 'summon.treant.name', faction: 'sylvains', role: 'fighter',
    factor: { health: 0.6, attack: 0.6, defense: 0.7, speed: 1 },
    portrait: { shape: 'antlers', hue: 95, accent: 30, eyes: 'glow', ornament: 'leaves' },
  },
  {
    id: 'turret', nameKey: 'summon.turret.name', faction: 'forges', role: 'mage',
    factor: { health: 0.35, attack: 0.45, defense: 0.6, speed: 1.1 },
    basicTarget: 'backline',
    portrait: { shape: 'visor', hue: 190, accent: 10, eyes: 'visor', ornament: 'gears' },
  },
];

export const HEROES: Record<string, HeroDefinition> = Object.fromEntries(HERO_LIST.map((h) => [h.id, h]));
export const BOSSES: Record<string, HeroDefinition> = Object.fromEntries(BOSS_LIST.map((h) => [h.id, h]));
export const ALL_UNITS: Record<string, HeroDefinition> = { ...HEROES, ...BOSSES };
export const SUMMONS: Record<string, SummonDefinition> = Object.fromEntries(SUMMON_LIST.map((s) => [s.id, s]));

export function getUnitDef(id: string): HeroDefinition {
  const def = ALL_UNITS[id];
  if (!def) throw new Error(`Unknown hero id: ${id}`);
  return def;
}

export function heroesByRarity(rarity: HeroRarity): HeroDefinition[] {
  return HERO_LIST.filter((h) => h.rarity === rarity);
}

/** Default basic-attack targeting by role. */
export function basicTargetFor(role: HeroRole, override?: TargetSelector): TargetSelector {
  if (override) return override;
  return role === 'assassin' ? 'backline' : 'front';
}
