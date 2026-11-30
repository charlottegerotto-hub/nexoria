import { describe, expect, it } from 'vitest';
import { CRAFT_COST, DUPLICATE_FRAGMENTS, SUMMON } from '../config/balance';
import { Rng } from '../core/rng';
import { HEROES } from '../data/heroes';
import { createNewSave } from '../save/defaults';
import { rarityRank, RARITIES } from '../types';
import { craftHero, freeSummonsAvailable, performSummons, performTutorialSummon, pickHero, rollRarity, setWish, updatePity, validateRates, heroBaseProbability } from './summon';

const NOW = Date.UTC(2026, 10, 29, 12);

function richSave(seed = 'seed') {
  const s = createNewSave(NOW, seed);
  s.resources.essence = 10_000_000;
  return s;
}

describe('summon rates', () => {
  it('sum to 100 %', () => {
    expect(validateRates()).toBe(true);
    expect(RARITIES.reduce((sum, r) => sum + SUMMON.rates[r], 0)).toBeCloseTo(1, 10);
  });

  it('follow the documented distribution without guarantees interfering (large sample)', () => {
    const rng = new Rng('dist');
    const counts: Record<string, number> = {};
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const { rarity } = rollRarity(rng, { epic: 0, legendary: 0, mythic: 0 });
      counts[rarity] = (counts[rarity] ?? 0) + 1;
    }
    for (const r of RARITIES) expect(counts[r]! / N).toBeCloseTo(SUMMON.rates[r], 2);
  });

  it('exposes exact per-hero base probability', () => {
    const total = Object.values(HEROES).filter((h) => h.obtainable).reduce((s, h) => s + heroBaseProbability(h.id), 0);
    expect(total).toBeCloseTo(1, 10);
  });
});

describe('guarantees (pity)', () => {
  it('never exceeds 10 / 40 / 100 pulls without Epic+ / Legendary+ / Mythic', () => {
    let s = richSave('pity');
    let sinceEpic = 0;
    let sinceLeg = 0;
    let sinceMyth = 0;
    let maxEpic = 0;
    let maxLeg = 0;
    let maxMyth = 0;
    for (let i = 0; i < 300; i++) {
      const r = performSummons(s, 10, 'essence', NOW);
      if (!r.ok) throw new Error('summon failed');
      s = r.save;
      for (const o of r.outcomes) {
        const rank = rarityRank(o.rarity);
        sinceEpic = rank >= 2 ? 0 : sinceEpic + 1;
        sinceLeg = rank >= 3 ? 0 : sinceLeg + 1;
        sinceMyth = rank >= 4 ? 0 : sinceMyth + 1;
        maxEpic = Math.max(maxEpic, sinceEpic);
        maxLeg = Math.max(maxLeg, sinceLeg);
        maxMyth = Math.max(maxMyth, sinceMyth);
      }
    }
    expect(maxEpic).toBeLessThan(SUMMON.pity.epic);
    expect(maxLeg).toBeLessThan(SUMMON.pity.legendary);
    expect(maxMyth).toBeLessThan(SUMMON.pity.mythic);
  });

  it('resolves simultaneous guarantees by highest rarity first', () => {
    const r = rollRarity(new Rng('x'), { epic: 9, legendary: 39, mythic: 99 });
    expect(r).toEqual({ rarity: 'mythic', guarantee: 'mythic' });
    const r2 = rollRarity(new Rng('y'), { epic: 9, legendary: 39, mythic: 10 });
    expect(r2.guarantee).toBe('legendary');
    expect(rarityRank(r2.rarity)).toBeGreaterThanOrEqual(3);
  });

  it('resets the obtained rarity counter and every lower counter', () => {
    expect(updatePity({ epic: 5, legendary: 20, mythic: 50 }, 'legendary')).toEqual({ epic: 0, legendary: 0, mythic: 51 });
    expect(updatePity({ epic: 5, legendary: 20, mythic: 50 }, 'rare')).toEqual({ epic: 6, legendary: 21, mythic: 51 });
    expect(updatePity({ epic: 5, legendary: 20, mythic: 50 }, 'mythic')).toEqual({ epic: 0, legendary: 0, mythic: 0 });
  });

  it('persists counters in the save', () => {
    const s = richSave('persist');
    const r = performSummons(s, 1, 'essence', NOW);
    expect(r.ok && r.save.summon.totalPulls).toBe(1);
    expect(r.ok && r.save.summon.pity.mythic).toBeGreaterThanOrEqual(0);
  });
});

describe('wish', () => {
  it('gives the wish on a 50/50 and guarantees it after one miss', () => {
    const wish = 'aby_vesperine';
    let wins = 0;
    let missesThenWin = 0;
    for (let i = 0; i < 2000; i++) {
      const a = pickHero(new Rng(`w${i}`), 'mythic', wish, 0);
      if (a.wish) wins++;
      const b = pickHero(new Rng(`w${i}`), 'mythic', wish, 1);
      if (b.wish) missesThenWin++;
    }
    expect(wins / 2000).toBeGreaterThan(0.45);
    expect(wins / 2000).toBeLessThan(0.55);
    expect(missesThenWin).toBe(2000);
  });

  it('only accepts Epic or better heroes as wish', () => {
    const s = createNewSave(NOW, 'w');
    expect(setWish(s, 'aby_nyx').ok).toBe(false);
    expect(setWish(s, 'chr_aevum').ok).toBe(true);
  });
});

describe('transactions', () => {
  it('fails atomically on insufficient essence', () => {
    const s = createNewSave(NOW, 'poor');
    s.resources.essence = SUMMON.costTen - 1;
    const r = performSummons(s, 10, 'essence', NOW);
    expect(r.ok).toBe(false);
    expect(s.summon.totalPulls).toBe(0);
  });

  it('converts duplicates into documented fragment amounts', () => {
    let s = richSave('dups');
    const r = performSummons(s, 10, 'essence', NOW);
    if (!r.ok) throw new Error();
    s = r.save;
    for (let i = 0; i < 5; i++) {
      const rr = performSummons(s, 10, 'essence', NOW);
      if (!rr.ok) throw new Error();
      for (const o of rr.outcomes) if (o.duplicate) expect(o.fragments).toBe(DUPLICATE_FRAGMENTS[o.rarity]);
      s = rr.save;
    }
    const expected = s.summon.history.filter((h) => h.duplicate).reduce((sum, h) => sum + DUPLICATE_FRAGMENTS[h.rarity], 0);
    expect(s.resources.fragments).toBe(expected);
  });

  it('is deterministic per save seed and pull index (reloading cannot re-roll)', () => {
    const a = performSummons(richSave('same'), 10, 'essence', NOW);
    const b = performSummons(richSave('same'), 10, 'essence', NOW);
    expect(a.ok && a.outcomes.map((o) => o.heroId)).toEqual(b.ok && b.outcomes.map((o) => o.heroId));
  });

  it('offers one free summon per UTC day', () => {
    let s = createNewSave(NOW, 'free');
    expect(freeSummonsAvailable(s, NOW)).toBe(1);
    const r = performSummons(s, 1, 'free', NOW);
    expect(r.ok).toBe(true);
    s = r.ok ? r.save : s;
    expect(freeSummonsAvailable(s, NOW)).toBe(0);
    expect(performSummons(s, 1, 'free', NOW).ok).toBe(false);
    expect(freeSummonsAvailable(s, NOW + 86_400_000)).toBe(1);
  });

  it('grants the predefined tutorial hero once, without touching counters', () => {
    const s = createNewSave(NOW, 'tuto');
    const r = performTutorialSummon(s, NOW);
    expect(r.ok && r.outcomes[0]?.heroId).toBe('sol_seraphine');
    expect(r.ok && r.save.summon.pity).toEqual({ epic: 0, legendary: 0, mythic: 0 });
    expect(r.ok && performTutorialSummon(r.save, NOW).ok).toBe(false);
  });

  it('crafts a hero deterministically with fragments', () => {
    const s = createNewSave(NOW, 'craft');
    s.resources.fragments = CRAFT_COST.legendary;
    const r = craftHero(s, 'pri_astrae', NOW);
    expect(r.ok).toBe(true);
    expect(r.ok && r.save.heroes.pri_astrae).toBeTruthy();
    expect(r.ok && r.save.resources.fragments).toBe(0);
    expect(r.ok && craftHero(r.save, 'pri_astrae', NOW).ok).toBe(false);
    expect(craftHero(createNewSave(NOW, 'x'), 'chr_aevum', NOW).ok).toBe(false);
  });
});
