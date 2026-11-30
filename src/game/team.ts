/** Team helpers: formation, validation, combatant specs, share codes. */
import { masteryRank } from './economy/economy';
import { HERO_LIST, HEROES } from './data/heroes';
import type { CombatantSpec } from './combat/types';
import type { SaveData } from './save/schema';
import { SLOTS, TEAM_SIZE, type HeroRole, type Slot, type TeamPreset, type TeamSlotAssignment } from './types';

const FRONT_ROLES: ReadonlySet<HeroRole> = new Set<HeroRole>(['tank', 'fighter']);
const FRONT_ORDER: Slot[] = [1, 0, 2];
const BACK_ORDER: Slot[] = [4, 3, 5];

/** Place heroes sensibly: tanks/fighters front (centre first), others back. */
export function autoFormation(heroIds: string[]): TeamSlotAssignment[] {
  const ids = heroIds.filter((id) => HEROES[id] || id.startsWith('boss_')).slice(0, 6);
  const front: string[] = [];
  const back: string[] = [];
  for (const id of ids) {
    const def = HEROES[id];
    if (def && FRONT_ROLES.has(def.role)) front.push(id);
    else back.push(id);
  }
  // Tanks before fighters in the centre.
  front.sort((a, b) => Number(HEROES[b]?.role === 'tank') - Number(HEROES[a]?.role === 'tank'));
  const out: TeamSlotAssignment[] = [];
  const free = new Set<Slot>(SLOTS);
  const place = (id: string, order: Slot[]) => {
    const slot = order.find((s) => free.has(s)) ?? SLOTS.find((s) => free.has(s));
    if (slot === undefined) return;
    free.delete(slot);
    out.push({ heroId: id, slot });
  };
  // Keep at least one frontliner when possible; overflow goes to the other row.
  for (const id of front.slice(0, 3)) place(id, FRONT_ORDER);
  for (const id of back.slice(0, 3)) place(id, BACK_ORDER);
  for (const id of [...front.slice(3), ...back.slice(3)]) place(id, [...FRONT_ORDER, ...BACK_ORDER]);
  return out;
}

export function activeTeam(save: SaveData): TeamPreset {
  return save.teams.find((t) => t.id === save.activeTeamId) ?? save.teams[0] ?? { id: 'team-1', name: '', slots: [] };
}

export type TeamIssue = 'empty' | 'tooMany' | 'notOwned' | 'duplicate' | 'slotConflict' | 'restricted';

export function validateTeam(
  slots: TeamSlotAssignment[],
  owned: (heroId: string) => boolean,
  restriction?: (heroId: string) => boolean,
): TeamIssue | null {
  if (slots.length === 0) return 'empty';
  if (slots.length > TEAM_SIZE) return 'tooMany';
  const ids = new Set<string>();
  const used = new Set<number>();
  for (const s of slots) {
    if (!owned(s.heroId)) return 'notOwned';
    if (ids.has(s.heroId)) return 'duplicate';
    if (used.has(s.slot)) return 'slotConflict';
    if (restriction && !restriction(s.heroId)) return 'restricted';
    ids.add(s.heroId);
    used.add(s.slot);
  }
  return null;
}

export function playerSpecs(save: SaveData, slots: TeamSlotAssignment[], opts: { level?: number; mastery?: boolean } = {}): CombatantSpec[] {
  return slots.map((s) => ({
    heroId: s.heroId,
    slot: s.slot,
    level: opts.level ?? save.resonance.level,
    masteryRank: opts.mastery === false ? 0 : masteryRank(save.heroes[s.heroId]?.masteryXp ?? 0),
  }));
}

/** Role coverage summary for the team builder (identifies missing roles without solving the team). */
export function roleCoverage(slots: TeamSlotAssignment[]): Record<HeroRole, number> {
  const out: Record<HeroRole, number> = { tank: 0, fighter: 0, assassin: 0, mage: 0, support: 0, controller: 0 };
  for (const s of slots) {
    const def = HEROES[s.heroId];
    if (def) out[def.role]++;
  }
  return out;
}

// ───────────── Share codes ─────────────
// Format: "NX1-" + 5 pairs of (hero index in base36 ×2 chars + slot digit).

const CODE_PREFIX = 'NX1-';

export function encodeTeam(slots: TeamSlotAssignment[]): string {
  const parts = slots
    .slice()
    .sort((a, b) => a.slot - b.slot)
    .map((s) => {
      const idx = HERO_LIST.findIndex((h) => h.id === s.heroId);
      return `${idx.toString(36).padStart(2, '0')}${s.slot}`;
    });
  return CODE_PREFIX + parts.join('').toUpperCase();
}

export function decodeTeam(code: string): TeamSlotAssignment[] | null {
  const clean = code.trim().toUpperCase();
  if (!clean.startsWith(CODE_PREFIX)) return null;
  const body = clean.slice(CODE_PREFIX.length);
  if (body.length === 0 || body.length % 3 !== 0 || body.length > 15) return null;
  const out: TeamSlotAssignment[] = [];
  for (let i = 0; i < body.length; i += 3) {
    const idx = parseInt(body.slice(i, i + 2).toLowerCase(), 36);
    const slot = Number(body[i + 2]);
    const hero = HERO_LIST[idx];
    if (!hero || !SLOTS.includes(slot as Slot)) return null;
    if (out.some((o) => o.slot === slot || o.heroId === hero.id)) return null;
    out.push({ heroId: hero.id, slot: slot as Slot });
  }
  return out;
}
