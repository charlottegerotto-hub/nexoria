/**
 * Localisation completeness: every key referenced by code or data must exist in fr-FR,
 * every generated description must resolve, and no placeholder text may leak.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANOMALY_LIST } from '../game/data/anomalies';
import { ALL_UNITS, SUMMON_LIST } from '../game/data/heroes';
import { RULE_LIST } from '../game/data/modifiers';
import { ORDER_LIST } from '../game/data/orders';
import { SYNERGY_LIST } from '../game/data/synergies';
import { ACHIEVEMENT_LIST, TITLE_IDS } from '../game/meta/achievements';
import { OBJECTIVE_LIST } from '../game/meta/objectives';
import { SEASONS } from '../game/meta/events';
import { CHAPTERS } from '../game/modes/campaign';
import { MYSTERY_EVENTS } from '../game/modes/expedition';
import { FACTIONS, RARITIES, ROLES, TRAITS, type StatusId } from '../game/types';
import { STATUS_RULES } from '../game/combat/engine';
import { describeEffects, describeModifier, describePassive, describeTier } from './describe';
import { allKeys, fr, hasKey, t } from './index';
import { en } from './en-US';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(f) && !f.endsWith('.test.ts') ? [p] : [];
  });
}

describe('fr-FR dictionary', () => {
  it('contains every literal key used in the source code', () => {
    const files = walk(join(__dirname, '..'));
    const missing: string[] = [];
    const re = /\bt\(\s*'([a-zA-Z0-9_.]+)'/g;
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(re)) if (!hasKey(m[1]!)) missing.push(`${m[1]} (${f.split('/src/')[1]})`);
    }
    expect(missing).toEqual([]);
  });

  it('contains every key referenced by game data', () => {
    const keys: string[] = [];
    for (const h of Object.values(ALL_UNITS)) {
      keys.push(h.nameKey, h.titleKey, h.descriptionKey, h.loreKey, h.passiveAbility.nameKey, h.passiveAbility.flavorKey, h.activeAbility.nameKey, h.activeAbility.flavorKey);
    }
    for (const s of SUMMON_LIST) keys.push(s.nameKey);
    for (const s of SYNERGY_LIST) {
      keys.push(s.nameKey, s.flavorKey);
      for (const tier of s.tiers) for (const p of tier.memberPassives ?? []) keys.push(p.nameKey);
    }
    for (const f of FACTIONS) for (const k of ['name', 'motto', 'desc', 'strengths', 'weaknesses', 'synergy']) keys.push(`faction.${f}.${k}`);
    for (const tr of TRAITS) keys.push(`trait.${tr}.name`, `trait.${tr}.flavor`);
    for (const r of ROLES) keys.push(`role.${r}`, `role.${r}.desc`, `role.${r}.plural`);
    for (const r of RARITIES) keys.push(`rarity.${r}`);
    for (const st of Object.keys(STATUS_RULES) as StatusId[]) keys.push(`status.${st}`, `status.${st}.desc`);
    for (const o of ORDER_LIST) keys.push(o.nameKey, o.descKey);
    for (const a of ANOMALY_LIST) keys.push(a.nameKey, a.descKey, `anomaly.tier.${a.tier}`);
    for (const r of RULE_LIST) keys.push(r.nameKey, r.descKey);
    for (const a of ACHIEVEMENT_LIST) keys.push(a.nameKey, a.descKey);
    for (const o of OBJECTIVE_LIST) keys.push(o.nameKey);
    for (const ti of TITLE_IDS) keys.push(`title.${ti}`);
    for (const s of SEASONS) keys.push(s.nameKey);
    for (const c of CHAPTERS) {
      keys.push(c.nameKey, c.descKey, `env.${c.environment.id}`);
      for (const ls of c.loreStages) keys.push(`lore.c${c.id}.s${ls}`);
    }
    for (const m of MYSTERY_EVENTS) for (const k of ['title', 'text', 'a', 'b']) keys.push(`mystery.${m}.${k}`);
    for (const d of ['noOrders', 'factionCount', 'roleDiversity', 'fastWin', 'noLoss']) keys.push(`daily.bonus.${d}`, `daily.bonusScore.${d}`);
    for (const n of ['battle', 'elite', 'boss', 'treasure', 'merchant', 'rest', 'mystery']) keys.push(`expedition.node.${n}`);
    for (const d of ['easy', 'normal', 'hard']) keys.push(`arena.difficulty.${d}`);
    for (const g of ['epic', 'legendary', 'mythic', 'wish', 'tutorial']) keys.push(`summon.tag.${g}`);
    for (let i = 1; i <= 6; i++) keys.push(`tip.${i}`);
    for (let i = 1; i <= 3; i++) keys.push(`intro.${i}`);
    const missing = keys.filter((k) => !hasKey(k));
    expect(missing).toEqual([]);
  });

  it('has no empty values, placeholders or inclusive-writing dots', () => {
    for (const k of allKeys('fr-FR')) {
      const v = fr[k]!;
      const texts = typeof v === 'string' ? [v] : [v.one, v.other, v.zero ?? 'x'];
      for (const s of texts) {
        expect(s.trim().length, k).toBeGreaterThan(0);
        expect(/TODO|FIXME|lorem/i.test(s), k).toBe(false);
        expect(s.includes('·e') || /\w·\w+·/.test(s), k).toBe(false);
      }
    }
  });

  it('keeps future locales a subset of fr-FR', () => {
    for (const k of Object.keys(en)) expect(hasKey(k), k).toBe(true);
  });

  it('interpolates numbers with French formatting and handles plurals', () => {
    expect(t('reward.essence', { n: 1500 })).toBe('+1 500 Essence');
    expect(t('result.rounds', { count: 1 })).toBe('1 tour');
    expect(t('result.rounds', { count: 3 })).toBe('3 tours');
  });
});

describe('generated descriptions', () => {
  it('describe every hero ability without missing fragments', () => {
    for (const h of Object.values(ALL_UNITS)) {
      const texts = [describePassive(h.passiveAbility), describeEffects(h.activeAbility.effects)];
      for (const s of texts) {
        expect(s.length, h.id).toBeGreaterThan(10);
        expect(s.includes('…') || s.includes('undefined') || s.includes('{'), `${h.id}: ${s}`).toBe(false);
      }
    }
  });

  it('describe every synergy tier, anomaly and rule', () => {
    for (const s of SYNERGY_LIST) for (const tier of s.tiers) for (const line of describeTier(tier)) expect(line.includes('…') || line.includes('{'), line).toBe(false);
    for (const a of ANOMALY_LIST) expect(describeModifier(a.modifier).includes('…'), a.id).toBe(false);
    for (const r of RULE_LIST) for (const m of r.modifiers) expect(describeModifier(m).includes('…'), r.id).toBe(false);
  });
});
