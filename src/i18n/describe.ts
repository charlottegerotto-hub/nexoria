/**
 * Generates exact, player-facing descriptions from ability/effect data, so that
 * displayed numbers can never drift from the actual combat values.
 */
import { SUMMONS } from '../game/data/heroes';
import type {
  BattleModifier,
  Condition,
  EffectDef,
  PassiveDefinition,
  StatMods,
  StatModKey,
  StatusId,
  SynergyTier,
  TargetSelector,
} from '../game/types';
import { formatNumber, formatPercent, t } from './index';

const PLURAL_TARGETS: ReadonlySet<TargetSelector> = new Set<TargetSelector>([
  'allEnemies', 'frontRowEnemies', 'backRowEnemies', 'columnOfFront', 'adjacentOfFront', 'allAllies', 'adjacentAllies',
  'frontAllies', 'backAllies', 'previous', 'adjacentOfEventTarget',
]);

const pct = (v: number) => formatPercent(Math.abs(v));

export function signedPct(v: number): string {
  return `${v < 0 ? '−' : '+'}${formatPercent(Math.abs(v))}`;
}

export function signedNum(v: number): string {
  return `${v < 0 ? '−' : '+'}${formatNumber(Math.abs(v))}`;
}

let previousSingle = false;

function tgt(sel: TargetSelector, form: 'acc' | 'dat' | 'gen'): string {
  const key = sel === 'previous' && previousSingle ? 'previousOne' : sel;
  return t(`desc.target.${key}.${form}`);
}

/** Describe a list of effects, resolving « previous » targets to singular/plural wording. */
function describeList(effects: EffectDef[]): string[] {
  const out: string[] = [];
  let lastSingle = false;
  for (const e of effects) {
    previousSingle = lastSingle;
    out.push(describeEffect(e));
    if (e.target !== 'previous') lastSingle = !PLURAL_TARGETS.has(e.target);
  }
  previousSingle = false;
  return out;
}

function scaleText(scaling: string | undefined, plural: boolean): string {
  const s = scaling ?? 'atk';
  if (s === 'targetMaxHp') return t(plural ? 'desc.scale.targetMaxHp.pl' : 'desc.scale.targetMaxHp');
  return t(`desc.scale.${s}`);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function conditionText(c: Condition): string {
  const parts: string[] = [];
  if (c.targetHpBelow !== undefined) parts.push(t('desc.cond.targetHpBelow', { pct: pct(c.targetHpBelow) }));
  if (c.targetHpAbove !== undefined) parts.push(t('desc.cond.targetHpAbove', { pct: pct(c.targetHpAbove) }));
  if (c.selfHpBelow !== undefined) parts.push(t('desc.cond.selfHpBelow', { pct: pct(c.selfHpBelow) }));
  if (c.targetHasStatus) parts.push(t('desc.cond.targetHasStatus', { status: t(`status.${c.targetHasStatus}`) }));
  if (c.targetHasAnyDebuff) parts.push(t('desc.cond.targetHasAnyDebuff'));
  if (c.selfHasShield) parts.push(t('desc.cond.selfHasShield'));
  return parts.join(t('desc.and'));
}

function statusValue(status: StatusId, value: number): string {
  switch (status) {
    case 'poison':
    case 'burn':
    case 'bleed':
      return t('desc.sv.dot', { v: pct(value) });
    case 'vulnerable':
    case 'mark':
      return t('desc.sv.taken', { v: pct(value) });
    case 'atkDown':
    case 'defDown':
    case 'spdDown':
      return t('desc.sv.minus', { v: pct(value) });
    case 'atkUp':
    case 'defUp':
    case 'spdUp':
    case 'critUp':
      return t('desc.sv.plus', { v: pct(value) });
    case 'regen':
      return t('desc.sv.regen', { v: pct(value) });
    case 'growth':
      return t('desc.sv.growth', { v: pct(value) });
    default:
      return '';
  }
}

function durationText(n: number): string {
  return n >= 50 ? t('desc.untilEnd') : t('desc.turns', { count: n });
}

const BUFFS: ReadonlySet<StatusId> = new Set<StatusId>(['taunt', 'atkUp', 'defUp', 'spdUp', 'critUp', 'regen', 'immune', 'tenacity', 'growth']);

export function describeEffect(e: EffectDef): string {
  const plural = e.target === 'previous' ? !previousSingle : PLURAL_TARGETS.has(e.target);
  const self = e.target === 'self';
  switch (e.kind) {
    case 'damage': {
      if (e.pure && self) return t('desc.sacrifice', { power: pct(e.power), scale: scaleText(e.scaling, false) });
      let s =
        (e.hits ?? 1) > 1
          ? t('desc.damageHits', { hits: e.hits ?? 1, power: pct(e.power), scale: scaleText(e.scaling, plural), target: tgt(e.target, 'dat') })
          : t('desc.damage', { power: pct(e.power), scale: scaleText(e.scaling, plural), target: tgt(e.target, 'dat') });
      if ((e.hits ?? 1) > 1 && e.target === 'randomEnemy') s += t('desc.retarget');
      if (e.bonusIf) s += t('desc.bonusIf', { bonus: pct(e.bonusIf.power), cond: conditionText(e.bonusIf.condition) });
      if (e.critBonus) s += t('desc.critBonus', { v: pct(e.critBonus) });
      if (e.ignoreDef) s += t('desc.ignoreDef', { v: pct(e.ignoreDef) });
      s += '.';
      if (e.lifesteal) s += ` ${t('desc.lifesteal', { v: pct(e.lifesteal) })}`;
      return s;
    }
    case 'heal':
      return self
        ? t('desc.healSelf', { power: pct(e.power), scale: scaleText(e.scaling, false) })
        : t('desc.heal', { power: pct(e.power), scale: scaleText(e.scaling, plural), target: tgt(e.target, 'acc') });
    case 'shield':
      return self
        ? t('desc.shieldSelf', { power: pct(e.power), scale: scaleText(e.scaling, false) })
        : t('desc.shield', { power: pct(e.power), scale: scaleText(e.scaling, plural), target: tgt(e.target, 'dat') });
    case 'status': {
      const name = t(`status.${e.status}`);
      const value = statusValue(e.status, e.value ?? 0);
      const chance = e.chance !== undefined ? t('desc.chance', { v: pct(e.chance) }) : '';
      if (e.status === 'taunt' && self) return t('desc.taunt', { duration: durationText(e.duration) });
      if (e.status === 'growth' && self) return t('desc.growth', { value });
      if (BUFFS.has(e.status)) {
        return self
          ? t('desc.buffSelf', { status: name, value, duration: durationText(e.duration), chance })
          : t('desc.buff', { status: name, value, duration: durationText(e.duration), target: tgt(e.target, 'dat'), chance });
      }
      return t('desc.debuff', { status: name, value, duration: durationText(e.duration), target: tgt(e.target, 'dat'), chance });
    }
    case 'energy':
      if (e.amount < 0) return t('desc.energyDrain', { n: -e.amount, target: tgt(e.target, 'dat') });
      return self ? t('desc.energySelf', { n: e.amount }) : t('desc.energy', { n: e.amount, target: tgt(e.target, 'dat') });
    case 'gauge':
      if (self && e.amount >= 1) return t('desc.replay');
      if (e.amount > 0) return self ? t('desc.gaugeSelf', { v: pct(e.amount) }) : t('desc.gaugeUp', { v: pct(e.amount), target: tgt(e.target, 'gen') });
      return t('desc.gaugeDown', { v: pct(e.amount), target: tgt(e.target, 'gen') });
    case 'cleanse':
      if (self) return e.count >= 5 ? t('desc.cleanseSelfAll') : t('desc.cleanseSelf', { count: e.count });
      return t('desc.cleanse', { count: e.count, target: tgt(e.target, 'gen') });
    case 'dispel':
      return t('desc.dispel', { count: e.count, target: tgt(e.target, 'gen') });
    case 'summon':
      return t('desc.summon', { name: t(SUMMONS[e.summon]?.nameKey ?? 'summon.sprout.name') });
    case 'revive':
      return t('desc.revive', { target: tgt(e.target, 'acc'), v: pct(e.hpPct) });
    case 'extendDebuffs':
      return t('desc.extend', { count: e.turns, target: tgt(e.target, 'gen') });
    case 'displace':
      return t('desc.displace', { target: tgt(e.target, 'acc') });
  }
}

export function describeEffects(effects: EffectDef[]): string {
  return describeList(effects).map(capitalize).join(' ');
}

const REACTIVE = new Set(['onDealDamage', 'onDamaged', 'onCrit', 'onStatusInflicted', 'onHealDone', 'onShieldDone', 'onKill', 'onAllyDeath']);

export function describePassive(p: PassiveDefinition): string {
  const parts: string[] = [];
  if (p.effects.length > 0) {
    let trig = p.trigger === 'hpBelow' ? t('desc.trigger.hpBelow', { pct: pct(p.threshold ?? 0.5) }) : t(`desc.trigger.${p.trigger}`);
    if (p.trigger === 'onStatusInflicted' && p.statusFilter?.length) {
      trig = t('desc.trigger.onStatusInflictedFilter', { status: p.statusFilter.map((s) => t(`status.${s}`)).join(', ') });
    }
    const notes: string[] = [];
    if (p.chance !== undefined) notes.push(t('desc.chanceShort', { v: pct(p.chance) }));
    if (REACTIVE.has(p.trigger)) notes.push(t('desc.perTurn', { count: p.maxPerTurn ?? 1 }));
    if (p.oncePerBattle && p.trigger !== 'onLethal' && p.trigger !== 'hpBelow') notes.push(t('desc.oncePerBattle'));
    const head = notes.length ? `${trig} (${notes.join(', ')})` : trig;
    const body = describeList(p.effects).map((d, i) => (i === 0 ? lowerFirst(d) : capitalize(d))).join(' ');
    parts.push(`${head} : ${body}`);
  }
  if (p.statMods) {
    const mods = describeStatMods(p.statMods);
    if (mods.length) parts.push(`${t('desc.permanent')} : ${mods.join(', ')}.`);
  }
  return parts.join(' ');
}

export function describeStatMod(key: StatModKey, v: number): string {
  const absolute = key === 'resistance' || key === 'energyGen' || key === 'startEnergy';
  return t(`desc.mod.${key}`, { v: absolute ? signedNum(v) : signedPct(v) });
}

export function describeStatMods(m: StatMods): string[] {
  return (Object.entries(m) as [StatModKey, number][]).filter(([, v]) => v !== 0).map(([k, v]) => describeStatMod(k, v));
}

/** Lines describing a synergy tier (members / whole team / enemies). */
export function describeTier(tier: SynergyTier): string[] {
  const lines: string[] = [];
  const memberMods = describeStatMods(tier.memberMods ?? {});
  const member = [
    ...(memberMods.length ? [memberMods.join(', ')] : []),
    ...(tier.memberPassives ?? []).map((p) => lowerFirst(describePassive(p)).replace(/\.$/, '')),
  ];
  if (member.length) lines.push(`${t('desc.scope.members')} : ${member.join(' ; ')}.`);
  const team = describeStatMods(tier.teamMods ?? {});
  if (team.length) lines.push(`${t('desc.scope.team')} : ${team.join(', ')}.`);
  const enemy = describeStatMods(tier.enemyMods ?? {});
  if (enemy.length) lines.push(`${t('desc.scope.enemies')} : ${enemy.join(', ')}.`);
  return lines;
}

export function describeModifier(m: BattleModifier): string {
  let who: string;
  if (m.filter?.faction) who = t('desc.who.faction', { faction: t(`faction.${m.filter.faction}.name`) });
  else if (m.filter?.role) who = t('desc.who.role', { role: t(`role.${m.filter.role}.plural`) });
  else if (m.filter?.row !== undefined) who = t(m.filter.row === 0 ? 'desc.who.front' : 'desc.who.back');
  else who = t(`desc.who.${m.side}`);
  const parts: string[] = [];
  const mods = describeStatMods(m.statMods ?? {});
  if (mods.length) parts.push(mods.join(', '));
  for (const p of m.passives ?? []) parts.push(lowerFirst(describePassive(p)).replace(/\.$/, ''));
  if (m.flags?.firstActiveTwice) parts.push(t('desc.flag.firstActiveTwice'));
  if (m.flags?.healingTakenPct) parts.push(t('desc.flag.healingTaken', { v: signedPct(m.flags.healingTakenPct) }));
  if (m.flags?.damageDealtPct) parts.push(t('desc.flag.damageDealt', { v: signedPct(m.flags.damageDealtPct) }));
  return `${who} : ${parts.join(' ; ')}.`;
}
