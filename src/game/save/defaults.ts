import { ECONOMY } from '../config/balance';
import { dayKey, weekKey } from '../core/time';
import { DEFAULT_ORDERS } from '../data/orders';
import { SAVE_VERSION, type SaveData, type Settings } from './schema';

export const DEFAULT_SETTINGS: Settings = {
  musicVolume: 0.5,
  sfxVolume: 0.8,
  muted: false,
  vibration: true,
  reducedMotion: 'system',
  lowFx: false,
  battleSpeed: 1,
  locale: 'fr-FR',
};

export function randomSeed(): string {
  const c = globalThis.crypto;
  if (c?.getRandomValues) {
    const a = new Uint32Array(2);
    c.getRandomValues(a);
    return `${a[0]!.toString(36)}${a[1]!.toString(36)}`;
  }
  return Math.floor(Math.random() * 1e12).toString(36);
}

export function createNewSave(now: number = Date.now(), seed: string = randomSeed()): SaveData {
  const today = dayKey(now);
  return {
    version: SAVE_VERSION,
    seed,
    createdAt: now,
    updatedAt: now,
    profile: { name: '', level: 1, xp: 0, titleId: null, avatarHeroId: null, frameId: 'default', portalId: 'portal_classique' },
    resources: { essence: ECONOMY.startingEssence, fragments: ECONOMY.startingFragments },
    heroes: {},
    resonance: { level: 1 },
    teams: [{ id: 'team-1', name: '', slots: [] }],
    activeTeamId: 'team-1',
    orderLoadout: [...DEFAULT_ORDERS],
    summon: {
      pity: { epic: 0, legendary: 0, mythic: 0 },
      totalPulls: 0,
      wishHeroId: null,
      wishMisses: 0,
      history: [],
      freeDay: '',
      freeUsed: 0,
      tickets: 0,
    },
    campaign: { cleared: {} },
    expedition: { run: null, completed: 0, bestDepth: 0 },
    daily: { history: {} },
    tower: { highestFloor: 0 },
    arena: { wins: 0, losses: 0, rating: 1000, dayKey: today, rewardedToday: 0 },
    achievements: {},
    stats: {},
    objectives: { dayKey: '', ids: [], baseline: {}, claimed: [], bonusClaimed: false },
    weekly: { weekKey: weekKey(now), points: 0, claimed: [] },
    claimedKeys: {},
    cosmetics: { titles: [], frames: ['default'], portals: ['portal_classique'] },
    tutorial: { completed: false, skipped: false, step: 0 },
    settings: { ...DEFAULT_SETTINGS },
    analytics: { consent: false, events: [], daysPlayed: [], sessions: 0 },
    lastSeenDay: today,
  };
}
