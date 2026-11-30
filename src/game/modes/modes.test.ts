import { describe, expect, it } from 'vitest';
import { simulateBattle } from '../combat/engine';
import { Rng } from '../core/rng';
import { isValidFormation, generateFormation } from '../procgen/formation';
import { decodeTeam, encodeTeam, autoFormation } from '../team';
import { allStageIds, getStage, parseStageId } from './campaign';
import { dailyRewardKeys, generateDaily, probeDifficulty, scoreDaily, simulateDaily } from './daily';
import {
  applyBattleResult,
  availableNodes,
  chooseAnomaly,
  createRun,
  enterNode,
  generateMap,
  merchantBuy,
  restChoice,
  type ExpeditionRun,
} from './expedition';
import { getTowerFloor, towerAllows } from './tower';
import { hashString } from '../core/rng';

describe('rng', () => {
  it('is deterministic and uniform enough', () => {
    const a = new Rng('x');
    const b = new Rng('x');
    const seq = Array.from({ length: 5 }, () => a.next());
    expect(seq).toEqual(Array.from({ length: 5 }, () => b.next()));
    const r = new Rng('u');
    let sum = 0;
    for (let i = 0; i < 10000; i++) sum += r.next();
    expect(sum / 10000).toBeCloseTo(0.5, 1);
    expect(hashString('abc')).toBe(hashString('abc'));
  });
});

describe('procedural formations', () => {
  it('always produce valid formations with a frontliner', () => {
    for (let i = 0; i < 200; i++) {
      const f = generateFormation(new Rng(`f${i}`), { level: 1 + (i % 30), size: 1 + (i % 5) });
      expect(isValidFormation(f)).toBe(true);
      if (f.length > 1) expect(f.some((u) => u.slot < 3)).toBe(true);
    }
  });
});

describe('campaign', () => {
  it('generates all 40 stages deterministically and validly', () => {
    const ids = allStageIds();
    expect(ids).toHaveLength(40);
    for (const id of ids) {
      const p = parseStageId(id)!;
      const s = getStage(p.chapter, p.index);
      expect(isValidFormation(s.enemy)).toBe(true);
      if (s.isBoss) expect(s.enemy.some((e) => e.isBoss)).toBe(true);
    }
  });
});

describe('daily challenge', () => {
  it('is identical for the same date and differs across dates', () => {
    expect(JSON.stringify(generateDaily('2026-12-03'))).toBe(JSON.stringify(generateDaily('2026-12-03')));
    expect(JSON.stringify(generateDaily('2026-12-03'))).not.toBe(JSON.stringify(generateDaily('2026-12-04')));
  });

  it('is solvable by at least one probe team on 30 consecutive days', () => {
    for (let d = 1; d <= 30; d++) {
      const date = `2027-01-${String(d).padStart(2, '0')}`;
      const ch = generateDaily(date);
      expect(ch.heroPool).toHaveLength(10);
      expect(probeDifficulty(ch)).toBeGreaterThan(0);
    }
  });

  it('scores victories above defeats and grants tier keys once per tier', () => {
    const ch = generateDaily('2026-12-10');
    const ids = ch.heroPool.slice(0, 5);
    const res = simulateDaily(ch, autoFormation(ids));
    const score = scoreDaily(ch, res, ids);
    if (score.won) {
      expect(score.score).toBeGreaterThanOrEqual(1000);
      const keys = dailyRewardKeys(ch.dateKey, score).map((k) => k.key);
      expect(new Set(keys).size).toBe(keys.length);
    } else {
      expect(score.score).toBeLessThan(1000);
      expect(dailyRewardKeys(ch.dateKey, score)).toHaveLength(0);
    }
  });
});

describe('expedition', () => {
  it('generates connected maps where the boss is reachable from every start', () => {
    for (let i = 0; i < 50; i++) {
      for (const len of ['short', 'standard'] as const) {
        const nodes = generateMap(`m${i}`, len);
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const boss = nodes.find((n) => n.type === 'boss')!;
        const starts = nodes.filter((n) => n.layer === 0);
        for (const st of starts) {
          const seen = new Set<string>();
          const stack = [st.id];
          while (stack.length) {
            const id = stack.pop()!;
            if (seen.has(id)) continue;
            seen.add(id);
            stack.push(...(byId.get(id)?.next ?? []));
          }
          expect(seen.has(boss.id)).toBe(true);
        }
        // every non-start node has an incoming edge
        for (const n of nodes.filter((x) => x.layer > 0)) expect(nodes.some((m) => m.next.includes(n.id))).toBe(true);
      }
    }
  });

  it('carries HP between battles, offers anomalies, and ends on defeat', () => {
    const team = autoFormation(['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine']);
    let run: ExpeditionRun = createRun('short', team, 5, 'seed', 1000);
    const first = availableNodes(run)[0]!;
    run = enterNode(run, first.id)!;
    expect(run.battleNode).toBe(first.id);
    expect(availableNodes(run)).toHaveLength(0);
    const res = simulateBattle({
      player: { units: team.map((t) => ({ ...t, level: 15 })) },
      enemy: { units: [{ heroId: 'chr_tic', slot: 1, level: 1 }] },
      seed: 'exp',
    });
    run = applyBattleResult(run, res);
    expect(run.battleNode).toBeNull();
    expect(run.pending?.kind).toBe('anomaly');
    const pick = run.pending?.kind === 'anomaly' ? run.pending.options[0]! : '';
    run = chooseAnomaly(run, pick)!;
    expect(run.anomalies).toContain(pick);
    expect(availableNodes(run).length).toBeGreaterThan(0);
    const lost = applyBattleResult({ ...run, battleNode: 'x' }, { ...res, winner: 'enemy' });
    expect(lost.status).toBe('lost');
  });

  it('enforces merchant costs and rest choices', () => {
    const team = autoFormation(['sol_aureon']);
    const run = createRun('standard', team, 5, 'shop', 1);
    const merchantRun: ExpeditionRun = { ...run, shards: 0, pending: { kind: 'merchant', offers: [{ anomalyId: 'lames', cost: 18, sold: false }], healCost: 15, healBought: false } };
    expect(merchantBuy(merchantRun, 'lames')).toBeNull();
    const rich = { ...merchantRun, shards: 50 };
    expect(merchantBuy(rich, 'lames')?.anomalies).toContain('lames');
    const rest: ExpeditionRun = { ...run, team: [{ heroId: 'sol_aureon', slot: 1, hpPct: 0 }], pending: { kind: 'rest' } };
    expect(restChoice(rest, 'heal')?.team[0]?.hpPct).toBe(0.25);
  });
});

describe('tower', () => {
  it('generates valid floors with rotating constraints', () => {
    const constraints = new Set<string>();
    for (let f = 1; f <= 40; f++) {
      const floor = getTowerFloor(f);
      expect(isValidFormation(floor.enemy)).toBe(true);
      constraints.add(floor.constraint.type);
      if (floor.constraint.type === 'banRole') {
        const banned = floor.constraint.role;
        expect(towerAllows(floor, banned === 'mage' ? 'pri_ignis' : banned === 'support' ? 'chr_tic' : banned === 'assassin' ? 'aby_nyx' : 'sol_aureon')).toBe(false);
      }
    }
    expect(constraints.size).toBeGreaterThanOrEqual(4);
    expect(getTowerFloor(10).isBossFloor).toBe(true);
  });
});

describe('team codes', () => {
  it('round-trips and rejects invalid codes', () => {
    const team = autoFormation(['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine']);
    const code = encodeTeam(team);
    expect(code.startsWith('NX1-')).toBe(true);
    expect(decodeTeam(code)?.sort((a, b) => a.slot - b.slot)).toEqual(team.slice().sort((a, b) => a.slot - b.slot));
    expect(decodeTeam('hello')).toBeNull();
    expect(decodeTeam('NX1-ZZ9')).toBeNull();
    expect(decodeTeam('NX1-001001')).toBeNull();
  });
});
