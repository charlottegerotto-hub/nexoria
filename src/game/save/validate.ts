/**
 * Save validation & repair. Untrusted data (imports, possibly corrupted storage) is
 * migrated, merged over defaults, and sanitised. Unknown heroes are dropped,
 * resources are clamped, team slots are validated.
 * Client-side saves are NOT tamper-proof; competitive features will need server authority.
 */
import { COSMETICS } from '../data/cosmetics';
import { HEROES } from '../data/heroes';
import { ORDERS } from '../data/orders';
import { SLOTS, type TacticalOrderId, type TeamPreset } from '../types';
import { createNewSave } from './defaults';
import { migrate } from './migrations';
import { SAVE_VERSION, type SaveData, type SaveExport } from './schema';

export class SaveValidationError extends Error {}

type Raw = Record<string, unknown>;

function isObj(v: unknown): v is Raw {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function num(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

/** Deep-merge plain objects: values from `src` override `base` when types match. */
function mergeDefaults<T>(base: T, src: unknown): T {
  if (!isObj(base) || !isObj(src)) {
    if (Array.isArray(base)) return (Array.isArray(src) ? src : base) as T;
    if (base === null) return (src === undefined ? base : src) as T;
    return (typeof src === typeof base ? src : base) as T;
  }
  const out: Raw = { ...base };
  for (const key of Object.keys(src)) {
    const b = (base as Raw)[key];
    const s = src[key];
    if (b === undefined) out[key] = s;
    else out[key] = mergeDefaults(b, s);
  }
  return out as T;
}

function sanitizeTeams(teams: unknown, owned: Set<string>): TeamPreset[] {
  if (!Array.isArray(teams)) return [];
  const out: TeamPreset[] = [];
  for (const t of teams.slice(0, 6)) {
    if (!isObj(t)) continue;
    const usedSlots = new Set<number>();
    const usedHeroes = new Set<string>();
    const slots = (Array.isArray(t.slots) ? t.slots : []).filter((s): s is { heroId: string; slot: number } => {
      if (!isObj(s) || typeof s.heroId !== 'string' || typeof s.slot !== 'number') return false;
      if (!owned.has(s.heroId) || !SLOTS.includes(s.slot as never)) return false;
      if (usedSlots.has(s.slot) || usedHeroes.has(s.heroId)) return false;
      usedSlots.add(s.slot);
      usedHeroes.add(s.heroId);
      return true;
    });
    out.push({
      id: str(t.id, `team-${out.length + 1}`),
      name: str(t.name, '').slice(0, 24),
      slots: slots.slice(0, 5).map((s) => ({ heroId: s.heroId, slot: s.slot as TeamPreset['slots'][number]['slot'] })),
    });
  }
  return out;
}

export function validateSave(input: unknown): SaveData {
  if (!isObj(input)) throw new SaveValidationError('not an object');
  const migrated = migrate(input);
  const defaults = createNewSave(num(migrated.createdAt, Date.now()), str(migrated.seed, 'restored'));
  const s = mergeDefaults(defaults, migrated);
  s.version = SAVE_VERSION;

  // Heroes: drop unknown ids, sanitise numbers.
  const heroes: SaveData['heroes'] = {};
  if (isObj(s.heroes)) {
    for (const [id, h] of Object.entries(s.heroes)) {
      if (!HEROES[id] || !isObj(h)) continue;
      heroes[id] = {
        heroId: id,
        obtainedAt: num(h.obtainedAt, Date.now()),
        copies: num(h.copies, 1, 1, 9999),
        masteryXp: num(h.masteryXp, 0, 0, 1e7),
      };
    }
  }
  s.heroes = heroes;
  s.resources = {
    essence: Math.floor(num(s.resources.essence, 0, 0, 1e9)),
    fragments: Math.floor(num(s.resources.fragments, 0, 0, 1e9)),
  };
  s.profile.level = Math.floor(num(s.profile.level, 1, 1, 60));
  s.profile.xp = Math.floor(num(s.profile.xp, 0, 0, 1e9));
  s.resonance.level = Math.floor(num(s.resonance.level, 1, 1, 60));
  s.summon.pity = {
    epic: Math.floor(num(s.summon.pity?.epic, 0, 0, 1000)),
    legendary: Math.floor(num(s.summon.pity?.legendary, 0, 0, 1000)),
    mythic: Math.floor(num(s.summon.pity?.mythic, 0, 0, 1000)),
  };
  if (s.summon.wishHeroId && !HEROES[s.summon.wishHeroId]) s.summon.wishHeroId = null;
  s.summon.history = (Array.isArray(s.summon.history) ? s.summon.history : []).filter((r) => isObj(r) && HEROES[(r as { heroId: string }).heroId]).slice(-200);
  const owned = new Set(Object.keys(heroes));
  const teams = sanitizeTeams(s.teams, owned);
  s.teams = teams.length > 0 ? teams : defaults.teams;
  if (!s.teams.some((t) => t.id === s.activeTeamId)) s.activeTeamId = s.teams[0]!.id;
  s.orderLoadout = (Array.isArray(s.orderLoadout) ? s.orderLoadout : [])
    .filter((o): o is TacticalOrderId => typeof o === 'string' && o in ORDERS)
    .slice(0, 2);
  if (s.orderLoadout.length === 0) s.orderLoadout = defaults.orderLoadout;
  if (s.profile.avatarHeroId && !owned.has(s.profile.avatarHeroId)) s.profile.avatarHeroId = null;
  // Cosmetics: keep only known ids; equipped items must be owned.
  s.cosmetics.frames = Array.from(new Set(['default', ...s.cosmetics.frames.filter((id) => COSMETICS[id]?.kind === 'frame')]));
  s.cosmetics.portals = Array.from(new Set(['portal_classique', ...s.cosmetics.portals.filter((id) => COSMETICS[id]?.kind === 'portal')]));
  if (!s.cosmetics.frames.includes(s.profile.frameId)) s.profile.frameId = 'default';
  if (!s.cosmetics.portals.includes(s.profile.portalId)) s.profile.portalId = 'portal_classique';
  s.analytics.events = (Array.isArray(s.analytics.events) ? s.analytics.events : []).slice(-300);
  return s;
}

export function exportSave(save: SaveData, now = Date.now()): string {
  const payload: SaveExport = { game: 'nexoria', exportedAt: now, save };
  return JSON.stringify(payload, null, 2);
}

/** Parse an exported save file. Throws SaveValidationError on invalid content. */
export function importSave(text: string): SaveData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SaveValidationError('invalid json');
  }
  if (!isObj(parsed) || parsed.game !== 'nexoria' || !isObj(parsed.save)) {
    throw new SaveValidationError('not a nexoria save');
  }
  return validateSave(parsed.save);
}
