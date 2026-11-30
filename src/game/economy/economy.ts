/**
 * Economy & progression transactions. All functions are pure: they take a save and
 * return a new save (or a typed failure). The store applies results atomically.
 */
import { DUPLICATE_FRAGMENTS, ECONOMY, PROGRESSION, resonanceCost } from '../config/balance';
import { COSMETICS } from '../data/cosmetics';
import { HEROES } from '../data/heroes';
import type { RewardDefinition } from '../types';
import type { SaveData, StatKey } from '../save/schema';

export type TxFailure = 'insufficientEssence' | 'insufficientFragments' | 'alreadyClaimed' | 'alreadyOwned' | 'capReached' | 'invalid';

export type TxResult<T = object> = ({ ok: true; save: SaveData } & T) | { ok: false; reason: TxFailure };

export function clone(save: SaveData): SaveData {
  return structuredClone(save);
}

export function canAfford(save: SaveData, cost: { essence?: number; fragments?: number }): boolean {
  return save.resources.essence >= (cost.essence ?? 0) && save.resources.fragments >= (cost.fragments ?? 0);
}

export function spend(save: SaveData, cost: { essence?: number; fragments?: number }): TxResult {
  if (save.resources.essence < (cost.essence ?? 0)) return { ok: false, reason: 'insufficientEssence' };
  if (save.resources.fragments < (cost.fragments ?? 0)) return { ok: false, reason: 'insufficientFragments' };
  const s = clone(save);
  s.resources.essence -= cost.essence ?? 0;
  s.resources.fragments -= cost.fragments ?? 0;
  return { ok: true, save: s };
}

export function bumpStat(s: SaveData, key: StatKey, amount = 1): void {
  s.stats[key] = (s.stats[key] ?? 0) + amount;
}

export function xpToNext(level: number): number {
  return PROGRESSION.xpForLevel(level);
}

/** Mutates the draft. Returns number of levels gained. */
export function addXpDraft(s: SaveData, amount: number): number {
  let gained = 0;
  s.profile.xp += amount;
  while (s.profile.level < PROGRESSION.maxPlayerLevel && s.profile.xp >= xpToNext(s.profile.level)) {
    s.profile.xp -= xpToNext(s.profile.level);
    s.profile.level++;
    gained++;
  }
  if (s.profile.level >= PROGRESSION.maxPlayerLevel) s.profile.xp = 0;
  return gained;
}

/** Mutates the draft. Adds a hero or converts the duplicate. Returns fragments gained (0 if new). */
export function addHeroDraft(s: SaveData, heroId: string, now: number): { duplicate: boolean; fragments: number } {
  const def = HEROES[heroId];
  if (!def) return { duplicate: false, fragments: 0 };
  const owned = s.heroes[heroId];
  if (owned) {
    owned.copies++;
    const fragments = DUPLICATE_FRAGMENTS[def.rarity];
    s.resources.fragments += fragments;
    return { duplicate: true, fragments };
  }
  s.heroes[heroId] = { heroId, obtainedAt: now, copies: 1, masteryXp: 0 };
  return { duplicate: false, fragments: 0 };
}

export interface GrantSummary {
  essence: number;
  fragments: number;
  xp: number;
  levelsGained: number;
  heroes: string[];
  freeSummons: number;
  titles: string[];
}

export function emptySummary(): GrantSummary {
  return { essence: 0, fragments: 0, xp: 0, levelsGained: 0, heroes: [], freeSummons: 0, titles: [] };
}

/** Mutates the draft. */
export function applyRewardsDraft(s: SaveData, rewards: RewardDefinition[], now: number): GrantSummary {
  const sum = emptySummary();
  for (const r of rewards) {
    switch (r.type) {
      case 'essence':
        s.resources.essence += Math.max(0, Math.floor(r.amount));
        sum.essence += r.amount;
        break;
      case 'fragments':
        s.resources.fragments += Math.max(0, Math.floor(r.amount));
        sum.fragments += r.amount;
        break;
      case 'xp':
        sum.xp += r.amount;
        sum.levelsGained += addXpDraft(s, r.amount);
        break;
      case 'hero': {
        const res = addHeroDraft(s, r.heroId, now);
        sum.heroes.push(r.heroId);
        sum.fragments += res.fragments;
        break;
      }
      case 'freeSummon':
        s.summon.tickets += r.amount;
        sum.freeSummons += r.amount;
        break;
      case 'title':
        if (!s.cosmetics.titles.includes(r.titleId)) s.cosmetics.titles.push(r.titleId);
        sum.titles.push(r.titleId);
        break;
    }
  }
  return sum;
}

/**
 * Grant rewards once per idempotency key. Replaying the same key is a no-op failure,
 * which protects against duplicate claims (double taps, reloads, clock changes).
 */
export function grantOnce(save: SaveData, key: string, rewards: RewardDefinition[], now = Date.now()): TxResult<{ summary: GrantSummary }> {
  if (save.claimedKeys[key]) return { ok: false, reason: 'alreadyClaimed' };
  const s = clone(save);
  s.claimedKeys[key] = now;
  const summary = applyRewardsDraft(s, rewards, now);
  return { ok: true, save: s, summary };
}

export function grant(save: SaveData, rewards: RewardDefinition[], now = Date.now()): TxResult<{ summary: GrantSummary }> {
  const s = clone(save);
  const summary = applyRewardsDraft(s, rewards, now);
  return { ok: true, save: s, summary };
}

// ───────────── Résonance (shared hero level) ─────────────

export function resonanceCap(save: SaveData): number {
  return Math.min(ECONOMY.resonanceMax, save.profile.level + ECONOMY.resonanceCapOffset);
}

export function upgradeResonance(save: SaveData): TxResult {
  const level = save.resonance.level;
  if (level >= resonanceCap(save)) return { ok: false, reason: 'capReached' };
  const cost = resonanceCost(level);
  const paid = spend(save, { essence: cost });
  if (!paid.ok) return paid;
  paid.save.resonance.level++;
  bumpStat(paid.save, 'resonanceUps');
  return { ok: true, save: paid.save };
}

// ───────────── Hero mastery ─────────────

export function masteryRank(xp: number): number {
  const ranks = PROGRESSION.masteryRanks;
  let r = 0;
  for (let i = 0; i < ranks.length; i++) if (xp >= (ranks[i] ?? Infinity)) r = i;
  return r;
}

export function nextMasteryThreshold(xp: number): number | null {
  const next = PROGRESSION.masteryRanks.find((t) => t > xp);
  return next ?? null;
}

/** Mutates the draft. */
export function addMasteryDraft(s: SaveData, heroIds: string[], xp: number): void {
  for (const id of heroIds) {
    const h = s.heroes[id];
    if (h) h.masteryXp += xp;
  }
}

export function factionMastery(save: SaveData, faction: string): number {
  return Object.values(save.heroes)
    .filter((h) => HEROES[h.heroId]?.faction === faction)
    .reduce((sum, h) => sum + masteryRank(h.masteryXp), 0);
}

// ───────────── Atelier des apparences (cosmetics, Essence sink) ─────────────

export function ownsCosmetic(save: SaveData, id: string): boolean {
  const def = COSMETICS[id];
  if (!def) return false;
  return def.kind === 'frame' ? save.cosmetics.frames.includes(id) : save.cosmetics.portals.includes(id);
}

export function buyCosmetic(save: SaveData, id: string): TxResult {
  const def = COSMETICS[id];
  if (!def) return { ok: false, reason: 'invalid' };
  if (ownsCosmetic(save, id)) return { ok: false, reason: 'alreadyOwned' };
  const paid = spend(save, def.price);
  if (!paid.ok) return paid;
  if (def.kind === 'frame') paid.save.cosmetics.frames.push(id);
  else paid.save.cosmetics.portals.push(id);
  return { ok: true, save: paid.save };
}

export function equipCosmetic(save: SaveData, id: string): TxResult {
  const def = COSMETICS[id];
  if (!def || !ownsCosmetic(save, id)) return { ok: false, reason: 'invalid' };
  const s = clone(save);
  if (def.kind === 'frame') s.profile.frameId = id;
  else s.profile.portalId = id;
  return { ok: true, save: s };
}
