/**
 * Save migrations. Each migration upgrades a raw object from version N to N+1.
 * Migrations operate on untyped data and must be idempotent and defensive.
 */
import { SAVE_VERSION } from './schema';

type Raw = Record<string, unknown>;
type Migration = (raw: Raw) => Raw;

function obj(v: unknown): Raw {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {};
}

export const MIGRATIONS: Record<number, Migration> = {
  /** v1 → v2: free summon tickets, card frames, clock-rollback marker. */
  1: (raw) => {
    const summon = obj(raw.summon);
    const cosmetics = obj(raw.cosmetics);
    return {
      ...raw,
      version: 2,
      summon: { ...summon, tickets: typeof summon.tickets === 'number' ? summon.tickets : 0 },
      cosmetics: {
        titles: Array.isArray(cosmetics.titles) ? cosmetics.titles : [],
        frames: Array.isArray(cosmetics.frames) ? cosmetics.frames : ['default'],
      },
      lastSeenDay: typeof raw.lastSeenDay === 'string' ? raw.lastSeenDay : '',
    };
  },
  /** v2 → v3: cosmetic portal themes (Atelier des apparences). */
  2: (raw) => {
    const cosmetics = obj(raw.cosmetics);
    const profile = obj(raw.profile);
    const portals = Array.isArray(cosmetics.portals) ? cosmetics.portals : ['portal_classique'];
    return {
      ...raw,
      version: 3,
      profile: { ...profile, portalId: typeof profile.portalId === 'string' ? profile.portalId : 'portal_classique' },
      cosmetics: { ...cosmetics, portals },
    };
  },
};

export class MigrationError extends Error {}

export function migrate(input: Raw): Raw {
  let raw = { ...input };
  let version = typeof raw.version === 'number' ? raw.version : 1;
  if (version > SAVE_VERSION) throw new MigrationError(`Save version ${version} is newer than supported ${SAVE_VERSION}`);
  while (version < SAVE_VERSION) {
    const m = MIGRATIONS[version];
    if (!m) throw new MigrationError(`Missing migration from v${version}`);
    raw = m(raw);
    version = typeof raw.version === 'number' ? raw.version : version + 1;
  }
  return raw;
}
