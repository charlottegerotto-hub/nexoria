import { describe, expect, it } from 'vitest';
import { COMBAT } from '../config/balance';
import { Rng } from '../core/rng';
import { HERO_LIST } from '../data/heroes';
import { autoFormation } from '../team';
import type { BattleModifier, Slot } from '../types';
import { previewStats, simulateBattle } from './engine';
import { computeSynergies } from './synergies';
import type { BattleInput, CombatantSpec } from './types';

const ids = HERO_LIST.filter((h) => h.obtainable).map((h) => h.id);

function team(heroes: string[], level = 5): { units: CombatantSpec[] } {
  return { units: autoFormation(heroes).map((s) => ({ heroId: s.heroId, slot: s.slot, level })) };
}

function input(a: string[], b: string[], seed = 'test', extra: Partial<BattleInput> = {}): BattleInput {
  return { player: team(a), enemy: team(b), seed, ...extra };
}

describe('combat engine', () => {
  it('is deterministic for identical inputs and seed', () => {
    const i = input(['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine'], ['syl_ronceval', 'for_vex', 'for_aria', 'syl_mycelia', 'chr_ilyane']);
    expect(JSON.stringify(simulateBattle(i))).toBe(JSON.stringify(simulateBattle(i)));
  });

  it('changes outcome details with a different seed', () => {
    const a = ['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine'];
    const b = ['syl_ronceval', 'for_vex', 'for_aria', 'syl_mycelia', 'chr_ilyane'];
    const r1 = simulateBattle(input(a, b, 's1'));
    const r2 = simulateBattle(input(a, b, 's2'));
    expect(JSON.stringify(r1.events)).not.toBe(JSON.stringify(r2.events));
  });

  it('always terminates within the time and event limits for random teams (all heroes, all abilities)', () => {
    const rng = new Rng('fuzz');
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const a = rng.sample(ids, 5);
      const b = rng.sample(ids, 5);
      a.forEach((x) => seen.add(x));
      const r = simulateBattle(input(a, b, `fuzz${i}`));
      expect(['player', 'enemy', 'draw']).toContain(r.winner);
      expect(r.time).toBeLessThanOrEqual(COMBAT.maxTime);
      expect(r.events.length).toBeLessThan(COMBAT.maxEvents + 50);
      expect(r.events.at(-1)?.t).toBe('end');
    }
    expect(seen.size).toBe(ids.length);
  });

  it('declares a draw when the time limit is reached in an elimination battle', () => {
    const r = simulateBattle(input(['sol_aureon'], ['for_bastion'], 'draw', { maxTime: 15 }));
    expect(r.winner).toBe('draw');
  });

  it('supports survive victory conditions', () => {
    const r = simulateBattle(input(['sol_aureon', 'for_bastion'], ['pri_ignis'], 'surv', { victory: { type: 'survive', time: 30 } }));
    expect(r.winner).toBe('player');
  });

  it('ends a boss battle when the boss falls', () => {
    const enemy: CombatantSpec[] = [
      { heroId: 'pri_ignis', slot: 4, level: 1, isBoss: true, statMods: { hpPct: -0.9 } },
      { heroId: 'for_bastion', slot: 1, level: 20 },
    ];
    const r = simulateBattle({ player: team(['aby_nyx', 'chr_selene', 'syl_faelis'], 20), enemy: { units: enemy }, seed: 'boss', victory: { type: 'boss' } });
    expect(r.winner).toBe('player');
    expect(r.events.some((e) => e.t === 'end' && e.reason === 'boss')).toBe(true);
  });

  it('forces single-target attacks onto a taunting unit', () => {
    // Auréon taunts with his active; give him full energy at start.
    const player: CombatantSpec[] = [{ heroId: 'pri_ignis', slot: 4, level: 5 }];
    const enemy: CombatantSpec[] = [
      { heroId: 'sol_aureon', slot: 0, level: 5, statMods: { startEnergy: 100, spdPct: 1 } },
      { heroId: 'chr_tic', slot: 2, level: 5 },
    ];
    const r = simulateBattle({ player: { units: player }, enemy: { units: enemy }, seed: 'taunt' });
    const tauntIdx = r.events.findIndex((e) => e.t === 'status' && e.status === 'taunt' && e.on);
    expect(tauntIdx).toBeGreaterThanOrEqual(0);
    const nextPlayerCast = r.events.slice(tauntIdx).find((e) => e.t === 'cast' && e.uid === 'p4');
    expect(nextPlayerCast && nextPlayerCast.t === 'cast' && nextPlayerCast.targets[0]).toBe('e0');
  });

  it('absorbs damage with shields before HP', () => {
    const r = simulateBattle(input(['sol_aureon'], ['pri_ignis'], 'shield'));
    const firstHit = r.events.find((e) => e.t === 'damage' && e.tgt === 'p1' && e.source === 'hit');
    expect(firstHit && firstHit.t === 'damage' && firstHit.absorbed).toBeGreaterThan(0);
  });

  it('caps poison stacks', () => {
    const r = simulateBattle(input(['syl_faelis', 'syl_ronceval', 'aby_vesperine', 'syl_mycelia', 'aby_morwen'], ['for_bastion', 'sol_aureon'], 'poison'));
    const stacks = r.events.filter((e) => e.t === 'status' && e.status === 'poison' && e.on).map((e) => (e.t === 'status' ? e.stacks ?? 0 : 0));
    expect(Math.max(...stacks)).toBeLessThanOrEqual(COMBAT.maxPoisonStacks);
  });

  it('grants tenacity after a stun so units cannot be stun-locked', () => {
    let foundTenacity = false;
    for (let i = 0; i < 20 && !foundTenacity; i++) {
      const r = simulateBattle(input(['pri_tordak', 'for_orea', 'for_bastion'], ['sol_aureon', 'pri_ignis', 'chr_tic'], `stun${i}`));
      foundTenacity = r.events.some((e) => e.t === 'status' && e.status === 'tenacity' && e.on);
    }
    expect(foundTenacity).toBe(true);
  });

  it('lets Aevum survive a lethal blow exactly once per battle', () => {
    const enemy: CombatantSpec[] = [{ heroId: 'chr_aevum', slot: 1, level: 1 }];
    const player = team(['aby_nyx', 'chr_selene', 'pri_astrae', 'pri_ignis', 'sol_seraphine'], 15);
    const r = simulateBattle({ player, enemy: { units: enemy }, seed: 'aevum' });
    expect(r.events.filter((e) => e.t === 'lethalSave' && e.uid === 'e1')).toHaveLength(1);
    expect(r.winner).toBe('player');
  });

  it('summons a construct for Oréa at battle start', () => {
    const r = simulateBattle(input(['for_orea'], ['sol_aureon'], 'summon'));
    expect(r.events.some((e) => e.t === 'summon')).toBe(true);
  });

  it('inserting a tactical order keeps the event prefix identical (live order replay)', () => {
    const base = input(['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine'], ['syl_ronceval', 'for_vex', 'for_aria', 'syl_mycelia', 'chr_ilyane'], 'orders');
    const without = simulateBattle(base);
    const atAction = 6;
    const withOrder = simulateBattle({ ...base, orders: [{ orderId: 'shield', atAction }] });
    const cut = without.events.findIndex((e) => e.t === 'turn' && e.action === atAction);
    expect(cut).toBeGreaterThan(0);
    expect(JSON.stringify(withOrder.events.slice(0, cut))).toBe(JSON.stringify(without.events.slice(0, cut)));
    expect(withOrder.events[cut]?.t).toBe('order');
    expect(withOrder.ordersUsed).toBe(1);
  });

  it('applies battle modifiers to the matching side and filter only', () => {
    const mod: BattleModifier = { id: 'm', side: 'player', filter: { row: 0 }, statMods: { hpPct: 1 } };
    const r = simulateBattle(input(['sol_aureon', 'pri_ignis'], ['sol_aureon', 'pri_ignis'], 'mod', { modifiers: [mod] }));
    const p = r.initialUnits.find((u) => u.side === 'player' && u.heroId === 'sol_aureon')!;
    const e = r.initialUnits.find((u) => u.side === 'enemy' && u.heroId === 'sol_aureon')!;
    const pm = r.initialUnits.find((u) => u.side === 'player' && u.heroId === 'pri_ignis')!;
    const em = r.initialUnits.find((u) => u.side === 'enemy' && u.heroId === 'pri_ignis')!;
    expect(p.maxHp).toBeGreaterThan(e.maxHp * 1.9);
    expect(pm.maxHp).toBe(em.maxHp);
  });

  it('applies faction synergies (Solariens ×2) to member stats', () => {
    const syn = computeSynergies(['sol_aureon', 'sol_seraphine', 'pri_ignis']);
    const sol = syn.find((s) => s.synergyId === 'f_solariens');
    expect(sol?.tierIndex).toBe(0);
    expect(syn.find((s) => s.synergyId === 'f_primordiaux')?.tierIndex).toBe(-1);
  });

  it('scales stats with level and keeps rarity from deciding base budgets', () => {
    const l1 = previewStats('sol_aureon', 1);
    const l10 = previewStats('sol_aureon', 10);
    expect(l10.maxHp).toBeGreaterThan(l1.maxHp);
    const common = previewStats('aby_nyx', 1);
    const epic = previewStats('chr_selene', 1);
    expect(Math.abs(common.atk - epic.atk) / common.atk).toBeLessThan(0.15);
  });

  it('records statistics consistent with damage events', () => {
    const r = simulateBattle(input(['sol_aureon', 'pri_ignis'], ['for_bastion', 'chr_tic'], 'stats'));
    const dealt = r.events.filter((e) => e.t === 'damage' && e.src === 'p4').reduce((s, e) => s + (e.t === 'damage' ? e.amount : 0), 0);
    expect(r.heroStatistics.find((h) => h.uid === 'p4')!.damageDealt).toBe(dealt);
  });

  it('places units on valid distinct slots', () => {
    const r = simulateBattle(input(ids.slice(0, 5), ids.slice(5, 10), 'slots'));
    for (const side of ['player', 'enemy'] as const) {
      const slots = r.initialUnits.filter((u) => u.side === side).map((u) => u.slot as Slot);
      expect(new Set(slots).size).toBe(slots.length);
    }
  });
});
