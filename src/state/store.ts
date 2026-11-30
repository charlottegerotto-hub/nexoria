/**
 * Application state (Zustand). Holds the validated save, navigation and transient UI state.
 * Game rules live in src/game; the store only applies their pure transactions atomically
 * and persists the result.
 */
import { create } from 'zustand';
import { recordEventDraft, type AnalyticsEventName } from '../game/analytics/analytics';
import { createNewSave } from '../game/save/defaults';
import type { SaveData } from '../game/save/schema';
import { detectStorage, loadOrCreate, type LoadNotice, type SaveStorage } from '../game/save/storage';
import { refreshPeriodic } from '../game/meta/objectives';
import { clone, type TxResult } from '../game/economy/economy';
import type { BattleContext, OutcomeSummary } from '../game/meta/outcome';
import type { BattleInput, BattleResult, CombatantSpec, VictoryCondition } from '../game/combat/types';
import type { BattleModifier, HeroRole, RewardDefinition, TacticalOrderId, TeamSlotAssignment } from '../game/types';
import type { PullOutcome } from '../game/summon/summon';
import { t } from '../i18n';
import { audio, setVibration } from '../audio/audio';

export type Tab = 'home' | 'battle' | 'summon' | 'collection' | 'profile';

export type ScreenName =
  | 'campaign'
  | 'expedition'
  | 'daily'
  | 'tower'
  | 'arena'
  | 'team'
  | 'prebattle'
  | 'battle'
  | 'hero'
  | 'achievements'
  | 'settings'
  | 'save'
  | 'events'
  | 'summonHistory'
  | 'weekly'
  | 'install'
  | 'about'
  | 'cosmetics';

export interface ScreenEntry {
  name: ScreenName;
  params?: Record<string, string | number | boolean>;
}

export interface PreBattleConfig {
  title: string;
  subtitle?: string;
  context: BattleContext;
  enemy: CombatantSpec[];
  enemyLevel: number;
  modifiers: BattleModifier[];
  ruleTexts: string[];
  victory?: VictoryCondition;
  seed: string;
  teamMode: 'active' | 'daily' | 'expedition';
  heroPool?: string[];
  bannedRole?: HeroRole;
  levelOverride?: number;
  noMastery?: boolean;
  ordersAllowed: boolean;
  allowSkip: boolean;
  rewards: { labelKey: string; rewards: RewardDefinition[] }[];
  hpOverrides?: Record<string, number>;
  aiOpponent?: boolean;
}

export interface BattleSession {
  id: number;
  config: PreBattleConfig;
  slots: TeamSlotAssignment[];
  orderLoadout: TacticalOrderId[];
  baseInput: BattleInput;
  result: BattleResult | null;
  summary: OutcomeSummary | null;
  applied: boolean;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'error' | 'reward';
}

interface PwaState {
  needRefresh: boolean;
  offlineReady: boolean;
  update: (() => void) | null;
}

interface StoreState {
  ready: boolean;
  save: SaveData;
  notice: LoadNotice;
  storageKind: SaveStorage['kind'] | null;
  tab: Tab;
  stack: ScreenEntry[];
  toasts: Toast[];
  prebattle: PreBattleConfig | null;
  dailyTeam: TeamSlotAssignment[];
  battle: BattleSession | null;
  reveal: PullOutcome[] | null;
  pwa: PwaState;
  installEvent: BeforeInstallPromptEvent | null;

  init: () => Promise<void>;
  commit: (next: SaveData, immediate?: boolean) => void;
  tx: <T extends object>(fn: (s: SaveData) => TxResult<T>, opts?: { silentError?: boolean; immediate?: boolean }) => TxResult<T>;
  track: (name: AnalyticsEventName, props?: Record<string, string | number | boolean>) => void;
  setTab: (tab: Tab) => void;
  push: (screen: ScreenEntry) => void;
  pop: () => void;
  popTo: (name: ScreenName) => void;
  resetStack: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  setPrebattle: (cfg: PreBattleConfig | null) => void;
  setDailyTeam: (slots: TeamSlotAssignment[]) => void;
  setBattle: (b: BattleSession | null) => void;
  updateBattle: (patch: Partial<BattleSession>) => void;
  setReveal: (r: PullOutcome[] | null) => void;
  setPwa: (p: Partial<PwaState>) => void;
  setInstallEvent: (e: BeforeInstallPromptEvent | null) => void;
  replaceSave: (s: SaveData) => Promise<void>;
  writeBackup: () => Promise<void>;
  readBackup: () => Promise<unknown | null>;
  clearNotice: () => void;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let storage: SaveStorage | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let toastId = 0;
let battleId = 0;
let pendingWrite: SaveData | null = null;

async function flushWrite(): Promise<void> {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  const data = pendingWrite;
  pendingWrite = null;
  if (data && storage) {
    try {
      await storage.write('main', data);
    } catch {
      /* storage errors are surfaced at load time */
    }
  }
}

function scheduleWrite(save: SaveData, immediate: boolean): void {
  pendingWrite = save;
  if (immediate) {
    void flushWrite();
    return;
  }
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => void flushWrite(), 250);
}

export function nextBattleId(): number {
  battleId += 1;
  return battleId;
}

function applySettingsSideEffects(save: SaveData): void {
  audio.setVolumes({ music: save.settings.musicVolume, sfx: save.settings.sfxVolume, muted: save.settings.muted });
  setVibration(save.settings.vibration);
  if (typeof document !== 'undefined') {
    const rm = save.settings.reducedMotion;
    const reduce = rm === 'on' || (rm === 'system' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    document.documentElement.dataset.reducedMotion = reduce ? 'true' : 'false';
    document.documentElement.dataset.lowFx = save.settings.lowFx ? 'true' : 'false';
  }
}

export const useGame = create<StoreState>((set, get) => ({
  ready: false,
  save: createNewSave(0, 'placeholder'),
  notice: null,
  storageKind: null,
  tab: 'home',
  stack: [],
  toasts: [],
  prebattle: null,
  dailyTeam: [],
  battle: null,
  reveal: null,
  pwa: { needRefresh: false, offlineReady: false, update: null },
  installEvent: null,

  init: async () => {
    storage = await detectStorage();
    const { save, notice } = await loadOrCreate(storage);
    const refreshed = refreshPeriodic(save);
    refreshed.analytics.sessions++;
    recordEventDraft(refreshed, 'session_started');
    // Keep a rolling backup of the last save that loaded and validated successfully.
    await storage.write('backup', save).catch(() => undefined);
    applySettingsSideEffects(refreshed);
    set({ save: refreshed, notice, storageKind: storage.kind, ready: true });
    scheduleWrite(refreshed, true);
    if (typeof window !== 'undefined') {
      const flush = () => void flushWrite();
      window.addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flush();
        } else {
          // Day may have changed while the app was in background.
          const cur = get().save;
          const next = refreshPeriodic(cur);
          if (JSON.stringify(next.objectives) !== JSON.stringify(cur.objectives) || next.weekly.weekKey !== cur.weekly.weekKey) {
            get().commit(next);
          }
        }
      });
    }
  },

  commit: (next, immediate = false) => {
    const prev = get().save;
    next.updatedAt = Date.now();
    set({ save: next });
    if (prev.settings !== next.settings) applySettingsSideEffects(next);
    scheduleWrite(next, immediate);
  },

  tx: (fn, opts = {}) => {
    const res = fn(get().save);
    if (res.ok) {
      get().commit(res.save, opts.immediate ?? true);
    } else if (!opts.silentError) {
      get().toast(t(`error.${res.reason}`), 'error');
      audio.play('error');
    }
    return res;
  },

  track: (name, props) => {
    const s = get().save;
    if (!s.analytics.consent) return;
    const next = clone(s);
    recordEventDraft(next, name, props);
    get().commit(next);
  },

  setTab: (tab) => set({ tab, stack: [] }),
  push: (screen) => {
    set({ stack: [...get().stack, screen] });
    if (typeof history !== 'undefined') history.pushState({ nx: get().stack.length }, '');
  },
  pop: () => set({ stack: get().stack.slice(0, -1) }),
  popTo: (name) => {
    const stack = get().stack;
    const idx = stack.map((s) => s.name).lastIndexOf(name);
    set({ stack: idx >= 0 ? stack.slice(0, idx + 1) : stack });
  },
  resetStack: () => set({ stack: [] }),

  toast: (text, kind = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-3), { id, text, kind }] });
    setTimeout(() => get().dismissToast(id), kind === 'error' ? 3500 : 2800);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),

  setPrebattle: (cfg) => set({ prebattle: cfg }),
  setDailyTeam: (slots) => set({ dailyTeam: slots }),
  setBattle: (b) => set({ battle: b }),
  updateBattle: (patch) => {
    const b = get().battle;
    if (b) set({ battle: { ...b, ...patch } });
  },
  setReveal: (r) => set({ reveal: r }),
  setPwa: (p) => set({ pwa: { ...get().pwa, ...p } }),
  setInstallEvent: (e) => set({ installEvent: e }),

  replaceSave: async (s) => {
    applySettingsSideEffects(s);
    set({ save: s, stack: [], tab: 'home', battle: null, prebattle: null });
    scheduleWrite(s, true);
    await flushWrite();
  },
  writeBackup: async () => {
    if (storage) await storage.write('backup', get().save);
  },
  readBackup: async () => (storage ? storage.read('backup') : null),
  clearNotice: () => set({ notice: null }),
}));

/** Browser back button pops the in-app stack. */
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const { stack, battle } = useGame.getState();
    if (stack.length > 0 && !(stack[stack.length - 1]?.name === 'battle' && battle && !battle.result)) {
      useGame.getState().pop();
    }
  });
}
