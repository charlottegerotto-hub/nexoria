/**
 * Expédition — the roguelite mode. A run is a branching map of encounters; the team keeps
 * its HP between fights and collects temporary « Anomalies ». Runs are persisted in the save
 * (suspend/resume) and are fully deterministic from their seed.
 */
import { DIFFICULTY, REWARDS } from '../config/balance';
import { Rng } from '../core/rng';
import { ANOMALIES, ANOMALY_LIST, ANOMALY_TIER_WEIGHT } from '../data/anomalies';
import { BOSS_LIST } from '../data/heroes';
import { generateFormation } from '../procgen/formation';
import type { CombatantSpec, BattleResult } from '../combat/types';
import type { BattleModifier, RewardDefinition, Slot, TeamSlotAssignment } from '../types';

export type ExpeditionLength = 'short' | 'standard';
export type NodeType = 'battle' | 'elite' | 'boss' | 'treasure' | 'merchant' | 'rest' | 'mystery';

export interface ExpeditionNode {
  id: string;
  layer: number;
  col: number;
  type: NodeType;
  next: string[];
}

export interface ExpeditionMember {
  heroId: string;
  slot: Slot;
  hpPct: number;
}

export type PendingChoice =
  | { kind: 'anomaly'; options: string[] }
  | { kind: 'merchant'; offers: { anomalyId: string; cost: number; sold: boolean }[]; healCost: number; healBought: boolean }
  | { kind: 'mystery'; eventId: string }
  | { kind: 'rest' };

export interface ExpeditionRun {
  id: string;
  length: ExpeditionLength;
  seed: string;
  startedAt: number;
  resonance: number;
  team: ExpeditionMember[];
  nodes: ExpeditionNode[];
  position: string | null;
  visited: string[];
  anomalies: string[];
  shards: number;
  pending: PendingChoice | null;
  /** Battle node entered but not yet resolved (survives app closure; the battle is deterministic). */
  battleNode: string | null;
  status: 'active' | 'won' | 'lost' | 'abandoned';
  nodesCleared: number;
  battlesWon: number;
  rewardsClaimed: boolean;
  /** Weekend event bonus active when the run started. */
  bonus: boolean;
}

export const MYSTERY_EVENTS = ['autel', 'errant', 'faille', 'source'] as const;
export type MysteryEventId = (typeof MYSTERY_EVENTS)[number];

const LAYERS: Record<ExpeditionLength, number> = { short: 4, standard: 8 };

function copy(run: ExpeditionRun): ExpeditionRun {
  return structuredClone(run);
}

export function generateMap(seed: string, length: ExpeditionLength): ExpeditionNode[] {
  const rng = new Rng(`${seed}:map`);
  const layers = LAYERS[length];
  const nodes: ExpeditionNode[] = [];
  const byLayer: ExpeditionNode[][] = [];
  for (let l = 0; l < layers; l++) {
    const width = l === 0 ? 2 : rng.int(2, 3);
    const cols = width === 2 ? [0, 2] : [0, 1, 2];
    const layerNodes: ExpeditionNode[] = cols.map((col) => {
      let type: NodeType = 'battle';
      if (l > 0) {
        type = rng.weighted<NodeType>(
          ['battle', 'elite', 'treasure', 'merchant', 'rest', 'mystery'],
          (t) => ({ battle: 40, elite: l >= 2 ? 14 : 0, treasure: 10, merchant: l >= 2 ? 10 : 0, rest: l >= 2 ? 9 : 0, mystery: 14 })[t as Exclude<NodeType, 'boss'>],
        );
      }
      return { id: `n${l}-${col}`, layer: l, col, type, next: [] };
    });
    if (l === layers - 1 && !layerNodes.some((n) => n.type === 'rest')) {
      const n = layerNodes[rng.int(0, layerNodes.length - 1)]!;
      n.type = 'rest';
    }
    byLayer.push(layerNodes);
    nodes.push(...layerNodes);
  }
  if (length === 'standard' && !nodes.some((n) => n.type === 'merchant')) {
    const mid = byLayer[Math.floor(layers / 2)]!;
    mid[0]!.type = 'merchant';
  }
  const boss: ExpeditionNode = { id: `n${layers}-1`, layer: layers, col: 1, type: 'boss', next: [] };
  nodes.push(boss);
  // Edges
  for (let l = 0; l < layers - 1; l++) {
    const cur = byLayer[l]!;
    const nxt = byLayer[l + 1]!;
    for (const n of cur) {
      const close = nxt.filter((m) => Math.abs(m.col - n.col) <= 1);
      const targets = close.length > 0 ? close : [nxt.slice().sort((a, b) => Math.abs(a.col - n.col) - Math.abs(b.col - n.col))[0]!];
      n.next = targets.map((t) => t.id);
    }
    for (const m of nxt) {
      if (!cur.some((n) => n.next.includes(m.id))) {
        const nearest = cur.slice().sort((a, b) => Math.abs(a.col - m.col) - Math.abs(b.col - m.col))[0]!;
        nearest.next.push(m.id);
      }
    }
  }
  for (const n of byLayer[layers - 1]!) n.next = [boss.id];
  return nodes;
}

export function createRun(
  length: ExpeditionLength,
  team: TeamSlotAssignment[],
  resonance: number,
  baseSeed: string,
  now: number,
  bonus = false,
): ExpeditionRun {
  const seed = `exp:${baseSeed}:${now}`;
  return {
    id: seed,
    length,
    seed,
    startedAt: now,
    resonance,
    team: team.map((t) => ({ heroId: t.heroId, slot: t.slot, hpPct: 1 })),
    nodes: generateMap(seed, length),
    position: null,
    visited: [],
    anomalies: [],
    shards: 10,
    pending: null,
    battleNode: null,
    status: 'active',
    nodesCleared: 0,
    battlesWon: 0,
    rewardsClaimed: false,
    bonus,
  };
}

export function getNode(run: ExpeditionRun, id: string): ExpeditionNode | undefined {
  return run.nodes.find((n) => n.id === id);
}

export function availableNodes(run: ExpeditionRun): ExpeditionNode[] {
  if (run.status !== 'active' || run.pending || run.battleNode) return [];
  if (!run.position) return run.nodes.filter((n) => n.layer === 0);
  const cur = getNode(run, run.position);
  return (cur?.next ?? []).map((id) => getNode(run, id)).filter((n): n is ExpeditionNode => !!n);
}

export function totalLayers(run: ExpeditionRun): number {
  return LAYERS[run.length] + 1;
}

export function isBattleNode(type: NodeType): boolean {
  return type === 'battle' || type === 'elite' || type === 'boss';
}

export function aliveMembers(run: ExpeditionRun): ExpeditionMember[] {
  return run.team.filter((m) => m.hpPct > 0);
}

export function anomalyModifiers(run: ExpeditionRun): BattleModifier[] {
  return run.anomalies.map((id) => ANOMALIES[id]?.modifier).filter((m): m is BattleModifier => !!m);
}

export interface ExpeditionBattle {
  enemy: CombatantSpec[];
  modifiers: BattleModifier[];
  seed: string;
  level: number;
}

export function battleForNode(run: ExpeditionRun, node: ExpeditionNode): ExpeditionBattle {
  const rng = new Rng(`${run.seed}:${node.id}`);
  const level = DIFFICULTY.expeditionLevel(run.resonance, node.layer) + (node.type === 'elite' ? 2 : node.type === 'boss' ? 2 : 0);
  const modifiers = [...anomalyModifiers(run)];
  let enemy: CombatantSpec[];
  if (node.type === 'boss') {
    const boss = rng.pick(BOSS_LIST);
    enemy = generateFormation(rng, { level, size: 3, factionBias: boss.faction, biasStrength: 0.7, boss: { heroId: boss.id, hpMult: 2.6 } });
  } else {
    enemy = generateFormation(rng, {
      level,
      size: node.layer === 0 ? 4 : 5,
      factionBias: rng.chance(0.6) ? rng.pick(['solariens', 'abyssaux', 'sylvains', 'forges', 'primordiaux', 'chroniques'] as const) : null,
      biasStrength: 0.6,
      budget: node.type === 'elite' ? 1.1 : 0.95,
    });
    if (node.type === 'elite') modifiers.push({ id: 'elite', side: 'enemy', statMods: { hpPct: 0.15, atkPct: 0.1 } });
  }
  return { enemy, modifiers, seed: `${run.seed}:${node.id}:battle`, level };
}

export function rollAnomalyOptions(run: ExpeditionRun, salt: string, count: number, minTier?: 'rare' | 'epic'): string[] {
  const rng = new Rng(`${run.seed}:${salt}:anomalies`);
  let pool = ANOMALY_LIST.filter((a) => !run.anomalies.includes(a.id));
  if (minTier === 'rare') pool = pool.filter((a) => a.tier !== 'common');
  if (minTier === 'epic') pool = pool.filter((a) => a.tier === 'epic');
  if (pool.length === 0) pool = ANOMALY_LIST.filter((a) => !run.anomalies.includes(a.id));
  const out: string[] = [];
  while (out.length < count && pool.length > 0) {
    const pick = rng.weighted(pool, (a) => ANOMALY_TIER_WEIGHT[a.tier]);
    out.push(pick.id);
    pool = pool.filter((a) => a.id !== pick.id);
  }
  return out;
}

function optionCount(run: ExpeditionRun): number {
  return run.bonus ? 4 : 3;
}

function shardGain(run: ExpeditionRun, base: number): number {
  return Math.round(base * (run.bonus ? 1.5 : 1));
}

/** Move to a node. Non-battle nodes immediately produce a pending choice. */
export function enterNode(run: ExpeditionRun, nodeId: string): ExpeditionRun | null {
  const node = availableNodes(run).find((n) => n.id === nodeId);
  if (!node) return null;
  const r = copy(run);
  r.position = node.id;
  r.visited.push(node.id);
  const rng = new Rng(`${r.seed}:${node.id}:enter`);
  switch (node.type) {
    case 'treasure':
      r.shards += shardGain(r, rng.int(15, 25));
      r.nodesCleared++;
      r.pending = { kind: 'anomaly', options: rollAnomalyOptions(r, node.id, optionCount(r)) };
      break;
    case 'merchant': {
      const offers = rollAnomalyOptions(r, node.id, 3).map((id) => ({
        anomalyId: id,
        cost: ANOMALIES[id]!.tier === 'epic' ? 40 : ANOMALIES[id]!.tier === 'rare' ? 28 : 18,
        sold: false,
      }));
      r.pending = { kind: 'merchant', offers, healCost: 15, healBought: false };
      r.nodesCleared++;
      break;
    }
    case 'rest':
      r.pending = { kind: 'rest' };
      r.nodesCleared++;
      break;
    case 'mystery':
      r.pending = { kind: 'mystery', eventId: rng.pick(MYSTERY_EVENTS) };
      r.nodesCleared++;
      break;
    default:
      r.battleNode = node.id;
      break;
  }
  return r;
}

export function applyBattleResult(run: ExpeditionRun, result: BattleResult): ExpeditionRun {
  const r = copy(run);
  const node = r.position ? getNode(r, r.position) : undefined;
  r.battleNode = null;
  for (const m of r.team) {
    const stat = result.heroStatistics.find((h) => h.side === 'player' && !h.isSummon && h.heroId === m.heroId);
    if (stat) m.hpPct = stat.survived ? Math.max(0.01, stat.hpPct) : 0;
  }
  if (result.winner !== 'player') {
    r.status = 'lost';
    return r;
  }
  r.battlesWon++;
  r.nodesCleared++;
  if (node?.type === 'boss') {
    r.status = 'won';
    return r;
  }
  r.shards += shardGain(r, node?.type === 'elite' ? 22 : 12);
  r.pending = {
    kind: 'anomaly',
    options: rollAnomalyOptions(r, `${node?.id ?? 'x'}:reward`, optionCount(r), node?.type === 'elite' ? 'rare' : undefined),
  };
  return r;
}

export function chooseAnomaly(run: ExpeditionRun, anomalyId: string | null): ExpeditionRun | null {
  if (run.pending?.kind !== 'anomaly') return null;
  if (anomalyId !== null && !run.pending.options.includes(anomalyId)) return null;
  const r = copy(run);
  if (anomalyId) r.anomalies.push(anomalyId);
  else r.shards += 8;
  r.pending = null;
  return r;
}

export function merchantBuy(run: ExpeditionRun, anomalyId: string): ExpeditionRun | null {
  if (run.pending?.kind !== 'merchant') return null;
  const offer = run.pending.offers.find((o) => o.anomalyId === anomalyId && !o.sold);
  if (!offer || run.shards < offer.cost) return null;
  const r = copy(run);
  const p = r.pending as Extract<PendingChoice, { kind: 'merchant' }>;
  r.shards -= offer.cost;
  r.anomalies.push(anomalyId);
  p.offers = p.offers.map((o) => (o.anomalyId === anomalyId ? { ...o, sold: true } : o));
  return r;
}

export function merchantHeal(run: ExpeditionRun): ExpeditionRun | null {
  if (run.pending?.kind !== 'merchant' || run.pending.healBought || run.shards < run.pending.healCost) return null;
  const r = copy(run);
  const p = r.pending as Extract<PendingChoice, { kind: 'merchant' }>;
  r.shards -= p.healCost;
  p.healBought = true;
  for (const m of r.team) if (m.hpPct > 0) m.hpPct = Math.min(1, m.hpPct + 0.4);
  return r;
}

export function leavePending(run: ExpeditionRun): ExpeditionRun | null {
  if (!run.pending || run.pending.kind === 'anomaly') return null;
  const r = copy(run);
  r.pending = null;
  return r;
}

export function restChoice(run: ExpeditionRun, choice: 'heal' | 'meditate'): ExpeditionRun | null {
  if (run.pending?.kind !== 'rest') return null;
  const r = copy(run);
  if (choice === 'heal') {
    for (const m of r.team) m.hpPct = m.hpPct > 0 ? Math.min(1, m.hpPct + 0.35) : 0.25;
    r.pending = null;
  } else {
    r.pending = { kind: 'anomaly', options: rollAnomalyOptions(r, `${r.position}:meditate`, 2, 'rare') };
  }
  return r;
}

export function mysteryChoice(run: ExpeditionRun, option: 0 | 1): ExpeditionRun | null {
  if (run.pending?.kind !== 'mystery') return null;
  const r = copy(run);
  const ev = run.pending.eventId as MysteryEventId;
  r.pending = null;
  switch (ev) {
    case 'autel':
      if (option === 0) {
        for (const m of r.team) if (m.hpPct > 0) m.hpPct = Math.max(0.05, m.hpPct - 0.15);
        r.pending = { kind: 'anomaly', options: rollAnomalyOptions(r, `${r.position}:autel`, 3, 'rare') };
      } else r.shards += 5;
      break;
    case 'errant':
      if (option === 0) {
        r.shards += shardGain(r, 25);
      } else {
        for (const m of r.team) if (m.hpPct > 0) m.hpPct = Math.min(1, m.hpPct + 0.25);
      }
      break;
    case 'faille':
      if (option === 0) {
        for (const m of r.team) if (m.hpPct > 0) m.hpPct = Math.max(0.05, m.hpPct - 0.1);
        const opts = rollAnomalyOptions(r, `${r.position}:faille`, 1);
        if (opts[0]) r.anomalies.push(opts[0]);
      }
      break;
    case 'source':
      if (option === 0) {
        for (const m of r.team) if (m.hpPct <= 0) m.hpPct = 0.2;
      } else {
        r.shards += 15;
      }
      break;
  }
  return r;
}

export function abandonRun(run: ExpeditionRun): ExpeditionRun {
  const r = copy(run);
  r.status = 'abandoned';
  r.pending = null;
  return r;
}

export function expeditionRewards(run: ExpeditionRun): RewardDefinition[] {
  const c = REWARDS.expedition;
  const out: RewardDefinition[] = [
    { type: 'essence', amount: run.nodesCleared * c.essencePerNode },
    { type: 'xp', amount: run.nodesCleared * c.xpPerNode },
  ];
  if (run.status === 'won') {
    out.push({ type: 'essence', amount: c.completionEssence[run.length] });
    out.push({ type: 'fragments', amount: c.completionFragments[run.length] });
  }
  return out;
}

export function currentDepth(run: ExpeditionRun): number {
  const node = run.position ? getNode(run, run.position) : undefined;
  return node ? node.layer + 1 : 0;
}
