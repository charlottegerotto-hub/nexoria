import { describe, expect, it } from 'vitest';
import { createNewSave } from './defaults';
import { migrate, MigrationError } from './migrations';
import { SAVE_VERSION } from './schema';
import { loadOrCreate, MemoryStorage } from './storage';
import { exportSave, importSave, SaveValidationError, validateSave } from './validate';

const NOW = Date.UTC(2026, 10, 29);

describe('save schema & migrations', () => {
  it('creates a valid current-version save', () => {
    const s = createNewSave(NOW, 'x');
    expect(s.version).toBe(SAVE_VERSION);
    expect(validateSave(s)).toEqual(s);
  });

  it('migrates a v1 save to the current version', () => {
    const v1: Record<string, unknown> = { ...createNewSave(NOW, 'old'), version: 1 };
    delete (v1.summon as Record<string, unknown>).tickets;
    delete v1.lastSeenDay;
    (v1 as { cosmetics: unknown }).cosmetics = { titles: ['veteran'] };
    const m = migrate(v1);
    expect(m.version).toBe(SAVE_VERSION);
    expect((m.summon as { tickets: number }).tickets).toBe(0);
    expect((m.cosmetics as { frames: string[]; titles: string[] }).titles).toEqual(['veteran']);
    const valid = validateSave(v1);
    expect(valid.summon.tickets).toBe(0);
  });

  it('migrates a v2 save to v3 (portal themes)', () => {
    const v2: Record<string, unknown> = { ...createNewSave(NOW, 'v2'), version: 2 };
    delete (v2.profile as Record<string, unknown>).portalId;
    (v2 as { cosmetics: unknown }).cosmetics = { titles: [], frames: ['default', 'aurore'] };
    const v = validateSave(v2);
    expect(v.version).toBe(SAVE_VERSION);
    expect(v.profile.portalId).toBe('portal_classique');
    expect(v.cosmetics.frames).toEqual(['default', 'aurore']);
    expect(v.cosmetics.portals).toEqual(['portal_classique']);
  });

  it('unequips cosmetics that are not owned', () => {
    const s = createNewSave(NOW, 'cos');
    s.profile.frameId = 'prisme';
    expect(validateSave(s).profile.frameId).toBe('default');
  });

  it('refuses saves from a newer version', () => {
    expect(() => migrate({ version: SAVE_VERSION + 1 })).toThrow(MigrationError);
  });

  it('repairs invalid data: unknown heroes, negative resources, broken teams', () => {
    const s = createNewSave(NOW, 'bad') as unknown as Record<string, unknown>;
    (s.heroes as Record<string, unknown>) = {
      sol_aureon: { heroId: 'sol_aureon', obtainedAt: NOW, copies: 1, masteryXp: 10 },
      fake_hero: { heroId: 'fake_hero', obtainedAt: NOW, copies: 1, masteryXp: 0 },
    };
    (s.resources as Record<string, unknown>) = { essence: -50, fragments: 'lots' };
    (s.teams as unknown[]) = [{ id: 't', name: 'A', slots: [{ heroId: 'sol_aureon', slot: 1 }, { heroId: 'fake_hero', slot: 2 }, { heroId: 'sol_aureon', slot: 3 }] }];
    const v = validateSave(s);
    expect(Object.keys(v.heroes)).toEqual(['sol_aureon']);
    expect(v.resources).toEqual({ essence: 0, fragments: 0 });
    expect(v.teams[0]!.slots).toEqual([{ heroId: 'sol_aureon', slot: 1 }]);
  });

  it('round-trips through export and import', () => {
    const s = createNewSave(NOW, 'rt');
    s.resources.essence = 1234;
    s.heroes.pri_ignis = { heroId: 'pri_ignis', obtainedAt: NOW, copies: 2, masteryXp: 40 };
    expect(importSave(exportSave(s, NOW))).toEqual(s);
  });

  it('rejects invalid import files', () => {
    expect(() => importSave('not json')).toThrow(SaveValidationError);
    expect(() => importSave(JSON.stringify({ game: 'other', save: {} }))).toThrow(SaveValidationError);
    expect(() => importSave(JSON.stringify({ hello: 1 }))).toThrow(SaveValidationError);
  });
});

describe('storage & recovery', () => {
  it('creates a new save when storage is empty and persists it', async () => {
    const st = new MemoryStorage();
    const { save, isNew } = await loadOrCreate(st, NOW);
    expect(isNew).toBe(true);
    expect(await st.read('main')).toEqual(save);
  });

  it('restores the backup when the main save is corrupted', async () => {
    const st = new MemoryStorage();
    const backup = createNewSave(NOW, 'backup');
    backup.resources.essence = 999;
    await st.write('backup', backup);
    await st.write('main', 'corrupted-garbage');
    const r = await loadOrCreate(st, NOW);
    expect(r.notice).toBe('recovered');
    expect(r.save.resources.essence).toBe(999);
    expect(await st.read('corrupt')).toBe('corrupted-garbage');
  });

  it('starts fresh (and keeps the corrupt copy) when nothing is recoverable', async () => {
    const st = new MemoryStorage();
    await st.write('main', 42);
    const r = await loadOrCreate(st, NOW);
    expect(r.notice).toBe('corruptedFresh');
    expect(r.isNew).toBe(true);
  });
});
