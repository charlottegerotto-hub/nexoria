/**
 * « Portail des Échos » — summoning engine.
 *
 * Rules (all documented in-game, see GAME_DESIGN.md §Invocation):
 *  - Base rates come from SUMMON.rates and are never altered by behaviour, spending or time.
 *  - Three independent guarantee counters (Épique 10, Légendaire 40, Mythique 100).
 *    Each counter counts pulls since the last hero of that rarity OR HIGHER.
 *    If several guarantees trigger on the same pull, the highest rarity wins; obtaining a
 *    rarity resets that counter and every lower counter.
 *    A guaranteed "X-or-better" pull re-rolls among the eligible rarities with their base weights.
 *  - Wish (« Vœu »): one chosen Épique+ hero. When a pull lands on its rarity, 50 % chance it is
 *    the wish; after one miss, the next pull of that rarity is guaranteed to be the wish.
 *  - Duplicates convert into « Fragments d'Écho ».
 *  - Results are deterministic per save seed + pull index: reloading cannot re-roll a summon.
 *  - The tutorial summon is a predefined reward and does not touch the counters.
 */
import { CRAFT_COST, ECONOMY, SUMMON } from '../config/balance';
import { Rng } from '../core/rng';
import { dayKey } from '../core/time';
import { HEROES, heroesByRarity } from '../data/heroes';
import { RARITIES, rarityRank, type HeroRarity } from '../types';
import { addHeroDraft, bumpStat, clone, type TxResult } from '../economy/economy';
import type { GuaranteeKind, SaveData, SummonRecord } from '../save/schema';

export const TUTORIAL_HERO_ID = 'sol_seraphine';

export interface PullOutcome extends SummonRecord {
  isNew: boolean;
}

export interface PityState {
  epic: number;
  legendary: number;
  mythic: number;
}

export function validateRates(rates: Record<HeroRarity, number> = SUMMON.rates): boolean {
  const sum = RARITIES.reduce((s, r) => s + rates[r], 0);
  return Math.abs(sum - 1) < 1e-9 && RARITIES.every((r) => rates[r] >= 0);
}

/** Roll a rarity honouring the guarantee counters. Pure. */
export function rollRarity(rng: Rng, pity: PityState): { rarity: HeroRarity; guarantee: GuaranteeKind | null } {
  const rates = SUMMON.rates;
  const rollAmong = (eligible: HeroRarity[]): HeroRarity => rng.weighted(eligible, (r) => rates[r]);
  if (pity.mythic + 1 >= SUMMON.pity.mythic) return { rarity: 'mythic', guarantee: 'mythic' };
  if (pity.legendary + 1 >= SUMMON.pity.legendary) {
    const r = rollAmong(['legendary', 'mythic']);
    return { rarity: r, guarantee: 'legendary' };
  }
  if (pity.epic + 1 >= SUMMON.pity.epic) {
    const r = rollAmong(['epic', 'legendary', 'mythic']);
    return { rarity: r, guarantee: 'epic' };
  }
  return { rarity: rollAmong([...RARITIES]), guarantee: null };
}

export function updatePity(pity: PityState, rarity: HeroRarity): PityState {
  const rank = rarityRank(rarity);
  return {
    epic: rank >= rarityRank('epic') ? 0 : pity.epic + 1,
    legendary: rank >= rarityRank('legendary') ? 0 : pity.legendary + 1,
    mythic: rank >= rarityRank('mythic') ? 0 : pity.mythic + 1,
  };
}

export function pickHero(
  rng: Rng,
  rarity: HeroRarity,
  wishHeroId: string | null,
  wishMisses: number,
): { heroId: string; wish: boolean; missed: boolean } {
  const pool = heroesByRarity(rarity).filter((h) => h.obtainable);
  const wish = wishHeroId ? HEROES[wishHeroId] : undefined;
  if (wish && wish.rarity === rarity && pool.length > 1) {
    if (wishMisses >= SUMMON.wishHardGuaranteeAfterMisses || rng.chance(SUMMON.wishChance)) {
      return { heroId: wish.id, wish: true, missed: false };
    }
    const others = pool.filter((h) => h.id !== wish.id);
    return { heroId: rng.pick(others).id, wish: false, missed: true };
  }
  return { heroId: rng.pick(pool).id, wish: false, missed: false };
}

export function freeSummonsAvailable(save: SaveData, now = Date.now()): number {
  const today = dayKey(now);
  const used = save.summon.freeDay === today ? save.summon.freeUsed : 0;
  return Math.max(0, ECONOMY.freeDailySummons - used) + save.summon.tickets;
}

export type SummonPayment = 'essence' | 'free';

/** Perform `count` pulls (1 or 10). Atomic: either all pulls happen or none. */
export function performSummons(
  save: SaveData,
  count: 1 | 10,
  payment: SummonPayment,
  now = Date.now(),
): TxResult<{ outcomes: PullOutcome[] }> {
  const s = clone(save);
  if (payment === 'free') {
    if (count !== 1) return { ok: false, reason: 'invalid' };
    const today = dayKey(now);
    if (s.summon.freeDay !== today) {
      s.summon.freeDay = today;
      s.summon.freeUsed = 0;
    }
    if (s.summon.freeUsed < ECONOMY.freeDailySummons) s.summon.freeUsed++;
    else if (s.summon.tickets > 0) s.summon.tickets--;
    else return { ok: false, reason: 'invalid' };
  } else {
    const cost = count === 10 ? SUMMON.costTen : SUMMON.costSingle;
    if (s.resources.essence < cost) return { ok: false, reason: 'insufficientEssence' };
    s.resources.essence -= cost;
  }

  const outcomes: PullOutcome[] = [];
  for (let i = 0; i < count; i++) {
    const rng = new Rng(`summon:${s.seed}:${s.summon.totalPulls}`);
    const { rarity, guarantee } = rollRarity(rng, s.summon.pity);
    const pick = pickHero(rng, rarity, s.summon.wishHeroId, s.summon.wishMisses);
    if (pick.wish) s.summon.wishMisses = 0;
    if (pick.missed) s.summon.wishMisses++;
    s.summon.pity = updatePity(s.summon.pity, rarity);
    s.summon.totalPulls++;
    const res = addHeroDraft(s, pick.heroId, now);
    const record: PullOutcome = {
      at: now,
      heroId: pick.heroId,
      rarity,
      duplicate: res.duplicate,
      fragments: res.fragments,
      guarantee: pick.wish ? 'wish' : guarantee,
      isNew: !res.duplicate,
    };
    outcomes.push(record);
    const { isNew: _n, ...hist } = record;
    void _n;
    s.summon.history.push(hist);
  }
  if (s.summon.history.length > SUMMON.historyLimit) s.summon.history = s.summon.history.slice(-SUMMON.historyLimit);
  bumpStat(s, 'summons', count);
  return { ok: true, save: s, outcomes };
}

/** Tutorial reward: predefined hero, clearly labelled as such, no effect on counters. */
export function performTutorialSummon(save: SaveData, now = Date.now()): TxResult<{ outcomes: PullOutcome[] }> {
  const key = 'tutorial:summon';
  if (save.claimedKeys[key]) return { ok: false, reason: 'alreadyClaimed' };
  const s = clone(save);
  s.claimedKeys[key] = now;
  const def = HEROES[TUTORIAL_HERO_ID]!;
  const res = addHeroDraft(s, def.id, now);
  const record: PullOutcome = {
    at: now, heroId: def.id, rarity: def.rarity, duplicate: res.duplicate, fragments: res.fragments, guarantee: 'tutorial', isNew: !res.duplicate,
  };
  const { isNew: _n, ...hist } = record;
  void _n;
  s.summon.history.push(hist);
  return { ok: true, save: s, outcomes: [record] };
}

export function setWish(save: SaveData, heroId: string | null): TxResult {
  if (heroId !== null) {
    const def = HEROES[heroId];
    if (!def || rarityRank(def.rarity) < rarityRank('epic')) return { ok: false, reason: 'invalid' };
  }
  const s = clone(save);
  if (s.summon.wishHeroId !== heroId) s.summon.wishMisses = 0;
  s.summon.wishHeroId = heroId;
  return { ok: true, save: s };
}

/** « Forge des Échos » — deterministic acquisition with fragments. */
export function craftHero(save: SaveData, heroId: string, now = Date.now()): TxResult {
  const def = HEROES[heroId];
  if (!def || !def.obtainable) return { ok: false, reason: 'invalid' };
  if (save.heroes[heroId]) return { ok: false, reason: 'alreadyOwned' };
  const cost = CRAFT_COST[def.rarity];
  if (save.resources.fragments < cost) return { ok: false, reason: 'insufficientFragments' };
  const s = clone(save);
  s.resources.fragments -= cost;
  addHeroDraft(s, heroId, now);
  if (s.summon.wishHeroId === heroId) {
    s.summon.wishHeroId = null;
    s.summon.wishMisses = 0;
  }
  bumpStat(s, 'heroesCrafted');
  return { ok: true, save: s };
}

/** Exact probability that a single standard pull yields a given hero (ignoring guarantees). */
export function heroBaseProbability(heroId: string): number {
  const def = HEROES[heroId];
  if (!def) return 0;
  const pool = heroesByRarity(def.rarity).filter((h) => h.obtainable).length;
  return SUMMON.rates[def.rarity] / pool;
}
