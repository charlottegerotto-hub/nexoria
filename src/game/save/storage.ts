/**
 * Persistence layer. IndexedDB (via Dexie) with a localStorage fallback and an in-memory
 * implementation for tests. The SaveStorage interface is the seam for a future cloud save.
 */
import Dexie, { type Table } from 'dexie';
import { createNewSave } from './defaults';
import type { SaveData } from './schema';
import { validateSave } from './validate';

export type SlotId = 'main' | 'backup' | 'corrupt';

export interface SaveStorage {
  readonly kind: 'indexeddb' | 'localStorage' | 'memory';
  read(slot: SlotId): Promise<unknown | null>;
  write(slot: SlotId, data: unknown): Promise<void>;
  remove(slot: SlotId): Promise<void>;
}

interface Row {
  id: SlotId;
  data: unknown;
  savedAt: number;
}

class NexoriaDb extends Dexie {
  saves!: Table<Row, SlotId>;
  constructor() {
    super('nexoria');
    this.version(1).stores({ saves: 'id' });
  }
}

export class IndexedDbStorage implements SaveStorage {
  readonly kind = 'indexeddb' as const;
  private db = new NexoriaDb();
  async read(slot: SlotId): Promise<unknown | null> {
    const row = await this.db.saves.get(slot);
    return row?.data ?? null;
  }
  async write(slot: SlotId, data: unknown): Promise<void> {
    await this.db.saves.put({ id: slot, data, savedAt: Date.now() });
  }
  async remove(slot: SlotId): Promise<void> {
    await this.db.saves.delete(slot);
  }
}

export class LocalStorageStorage implements SaveStorage {
  readonly kind = 'localStorage' as const;
  async read(slot: SlotId): Promise<unknown | null> {
    const raw = localStorage.getItem(`nexoria:${slot}`);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return { __corrupt: raw };
    }
  }
  async write(slot: SlotId, data: unknown): Promise<void> {
    localStorage.setItem(`nexoria:${slot}`, JSON.stringify(data));
  }
  async remove(slot: SlotId): Promise<void> {
    localStorage.removeItem(`nexoria:${slot}`);
  }
}

export class MemoryStorage implements SaveStorage {
  readonly kind = 'memory' as const;
  readonly slots = new Map<SlotId, unknown>();
  async read(slot: SlotId): Promise<unknown | null> {
    const v = this.slots.get(slot);
    return v === undefined ? null : structuredClone(v);
  }
  async write(slot: SlotId, data: unknown): Promise<void> {
    this.slots.set(slot, structuredClone(data));
  }
  async remove(slot: SlotId): Promise<void> {
    this.slots.delete(slot);
  }
}

/** Pick the best available storage. */
export async function detectStorage(): Promise<SaveStorage> {
  try {
    if (typeof indexedDB !== 'undefined') {
      const s = new IndexedDbStorage();
      await s.read('main');
      return s;
    }
  } catch {
    /* fall through */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('nexoria:probe', '1');
      localStorage.removeItem('nexoria:probe');
      return new LocalStorageStorage();
    }
  } catch {
    /* fall through */
  }
  return new MemoryStorage();
}

export type LoadNotice = 'recovered' | 'corruptedFresh' | 'storageUnavailable' | null;

export async function loadOrCreate(storage: SaveStorage, now = Date.now()): Promise<{ save: SaveData; notice: LoadNotice; isNew: boolean }> {
  const notice: LoadNotice = storage.kind === 'memory' ? 'storageUnavailable' : null;
  let raw: unknown;
  try {
    raw = await storage.read('main');
  } catch {
    raw = { __unreadable: true };
  }
  if (raw === null) {
    const save = createNewSave(now);
    await storage.write('main', save);
    return { save, notice, isNew: true };
  }
  try {
    return { save: validateSave(raw), notice, isNew: false };
  } catch {
    await storage.write('corrupt', raw).catch(() => undefined);
    try {
      const backup = await storage.read('backup');
      if (backup) {
        const save = validateSave(backup);
        await storage.write('main', save);
        return { save, notice: 'recovered', isNew: false };
      }
    } catch {
      /* fall through */
    }
    const save = createNewSave(now);
    await storage.write('main', save);
    return { save, notice: 'corruptedFresh', isNew: true };
  }
}
