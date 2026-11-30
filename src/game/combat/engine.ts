/**
 * Deterministic combat simulation engine (rendering-independent).
 *
 * Model: ATB gauge. Each unit fills a gauge at its speed; when full it acts.
 * At full energy (and not silenced) a unit casts its active ability, otherwise it basic-attacks.
 * Every observable change is recorded as a BattleEvent so the UI can replay the fight,
 * and identical inputs + seed always yield identical results.
 *
 * Loop safety: trigger recursion depth cap, per-turn passive caps, a re-entrancy guard,
 * a maximum event count and a battle time limit.
 */
import { COMBAT, PROGRESSION } from '../config/balance';
import { Rng } from '../core/rng';
import { ALL_UNITS, SUMMONS, basicTargetFor } from '../data/heroes';
import { ORDERS } from '../data/orders';
import { SYNERGIES } from '../data/synergies';
import type {
  BattleModifier,
  Condition,
  EffectDef,
  FactionId,
  HeroDefinition,
  HeroRarity,
  HeroRole,
  PassiveDefinition,
  PortraitStyle,
  Scaling,
  StatMods,
  StatusId,
  TargetSelector,
  TraitId,
  Trigger,
} from '../types';
import { slotCol, slotRow } from '../types';
import { addMods, computeSynergies, emptyMods } from './synergies';
import type {
  ActiveSynergy,
  BattleEvent,
  BattleInput,
  BattleResult,
  BattleWinner,
  CombatantSpec,
  HeroBattleStatistics,
  Side,
  TacticalOrderUse,
  UnitSnapshot,
} from './types';

interface StatusRule {
  debuff: boolean;
  control?: boolean;
  stack: 'refresh' | 'stack';
  maxStacks?: number;
  dot?: boolean;
  dispellable?: boolean;
}

export const STATUS_RULES: Record<StatusId, StatusRule> = {
  poison: { debuff: true, stack: 'stack', maxStacks: COMBAT.maxPoisonStacks, dot: true },
  burn: { debuff: true, stack: 'refresh', dot: true },
  bleed: { debuff: true, stack: 'refresh', dot: true },
  stun: { debuff: true, control: true, stack: 'refresh' },
  silence: { debuff: true, control: true, stack: 'refresh' },
  vulnerable: { debuff: true, stack: 'refresh' },
  atkDown: { debuff: true, stack: 'refresh' },
  defDown: { debuff: true, stack: 'refresh' },
  spdDown: { debuff: true, stack: 'refresh' },
  mark: { debuff: true, stack: 'refresh' },
  taunt: { debuff: false, stack: 'refresh', dispellable: true },
  atkUp: { debuff: false, stack: 'refresh', dispellable: true },
  defUp: { debuff: false, stack: 'refresh', dispellable: true },
  spdUp: { debuff: false, stack: 'refresh', dispellable: true },
  critUp: { debuff: false, stack: 'refresh', dispellable: true },
  regen: { debuff: false, stack: 'refresh', dispellable: true },
  immune: { debuff: false, stack: 'refresh', dispellable: true },
  tenacity: { debuff: false, stack: 'refresh', dispellable: false },
  growth: { debuff: false, stack: 'stack', maxStacks: COMBAT.maxGrowthStacks, dispellable: false },
};

const REACTIVE_TRIGGERS: ReadonlySet<Trigger> = new Set<Trigger>([
  'onDealDamage', 'onDamaged', 'onCrit', 'onStatusInflicted', 'onHealDone', 'onShieldDone', 'onKill', 'onAllyDeath',
]);

const SINGLE_ENEMY: ReadonlySet<TargetSelector> = new Set<TargetSelector>([
  'front', 'backline', 'lowestHpEnemy', 'highestAtkEnemy', 'randomEnemy',
]);

interface StatusInstance {
  id: StatusId;
  duration: number;
  value: number;
  stacks: number;
  /** Damage per stack for DoTs, snapshot at application. */
  amount: number;
  fresh: boolean;
}

interface UnitDefView {
  nameKey: string;
  faction: FactionId;
  role: HeroRole;
  rarity?: HeroRarity;
  portrait: PortraitStyle;
  traits: TraitId[];
  basicTarget: TargetSelector;
  active?: { id: string; effects: EffectDef[] };
}

interface Unit {
  uid: string;
  heroId: string;
  side: Side;
  slot: number;
  level: number;
  isSummon: boolean;
  summonerUid?: string;
  isBoss: boolean;
  def: UnitDefView;
  base: { maxHp: number; atk: number; def: number; spd: number; crit: number; critDmg: number; res: number; energyGen: number };
  mods: Required<StatMods>;
  flags: { firstActiveTwice: boolean; healingTakenPct: number; damageDealtPct: number };
  hp: number;
  shield: number;
  energy: number;
  gauge: number;
  alive: boolean;
  acting: boolean;
  statuses: StatusInstance[];
  passives: PassiveDefinition[];
  pstate: Map<string, { battle: number; turn: number }>;
  firedThresholds: Set<string>;
  firstActiveDone: boolean;
  stats: HeroBattleStatistics;
}

interface EffectContext {
  source?: Unit;
  target?: Unit;
  status?: StatusId;
  isActive?: boolean;
  /** Order effects: no caster modifiers, no reactive triggers. */
  neutral?: boolean;
}

function levelFactor(level: number): number {
  return 1 + COMBAT.levelGrowth * (level - 1);
}

/** Compute a combatant's static stats (used by the engine and the UI previews). */
export function computeBaseStats(
  def: HeroDefinition,
  level: number,
  masteryRank: number,
  mods: Required<StatMods>,
  bossHpMult = 1,
): Unit['base'] {
  const lv = Math.max(0, level - 1);
  const mf = 1 + PROGRESSION.masteryStatPerRank * masteryRank;
  const s = def.baseStats;
  const g = def.growthProfile;
  return {
    maxHp: Math.round(s.health * (1 + g.health * lv) * mf * (1 + mods.hpPct) * bossHpMult),
    atk: Math.round(s.attack * (1 + g.attack * lv) * mf * (1 + mods.atkPct)),
    def: Math.round(s.defense * (1 + g.defense * lv) * mf * (1 + mods.defPct)),
    spd: Math.max(30, Math.round(s.speed * (1 + mods.spdPct))),
    crit: Math.min(1, s.criticalChance + mods.critChance),
    critDmg: s.criticalDamage + mods.critDamage,
    res: s.resistance + mods.resistance,
    energyGen: s.energyGeneration + mods.energyGen,
  };
}

export class BattleSimulator {
  private readonly rng: Rng;
  private readonly units: Unit[] = [];
  private readonly events: BattleEvent[] = [];
  private time = 0;
  private actionCount = 0;
  private depth = 0;
  private readonly activeStack: string[] = [];
  private ended: BattleWinner | null = null;
  private endReason: Extract<BattleEvent, { t: 'end' }>['reason'] = 'elimination';
  private uidCounter = 0;
  private readonly orders: TacticalOrderUse[];
  private ordersApplied = 0;
  private readonly synergies: { player: ActiveSynergy[]; enemy: ActiveSynergy[] };
  private readonly maxTime: number;

  constructor(private readonly input: BattleInput) {
    this.rng = new Rng(input.seed);
    this.maxTime = input.victory?.type === 'survive' ? input.victory.time : (input.maxTime ?? COMBAT.maxTime);
    this.orders = [...(input.orders ?? [])].sort((a, b) => a.atAction - b.atAction);
    const playerIds = input.player.units.map((u) => u.heroId);
    const enemyIds = input.enemy.units.map((u) => u.heroId);
    this.synergies = {
      player: input.player.synergies === false ? [] : computeSynergies(playerIds),
      enemy: input.enemy.synergies === false ? [] : computeSynergies(enemyIds),
    };
    this.createTeam('player', input.player.units);
    this.createTeam('enemy', input.enemy.units);
  }

  // ───────────────────────── setup ─────────────────────────

  private createTeam(side: Side, specs: CombatantSpec[]): void {
    const own = this.synergies[side];
    const opp = this.synergies[side === 'player' ? 'enemy' : 'player'];
    for (const spec of specs) {
      const def = ALL_UNITS[spec.heroId];
      if (!def) continue;
      const mods = emptyMods();
      const passives: PassiveDefinition[] = [def.passiveAbility];
      addMods(mods, def.passiveAbility.statMods);
      // Synergies
      for (const act of own) {
        const syn = SYNERGIES[act.synergyId];
        const tier = syn && act.tierIndex >= 0 ? syn.tiers[act.tierIndex] : undefined;
        if (!tier) continue;
        addMods(mods, tier.teamMods);
        if (act.heroIds.includes(spec.heroId)) {
          addMods(mods, tier.memberMods);
          if (tier.memberPassives) passives.push(...tier.memberPassives);
        }
      }
      for (const act of opp) {
        const syn = SYNERGIES[act.synergyId];
        const tier = syn && act.tierIndex >= 0 ? syn.tiers[act.tierIndex] : undefined;
        if (tier) addMods(mods, tier.enemyMods);
      }
      const flags = { firstActiveTwice: false, healingTakenPct: 0, damageDealtPct: 0 };
      for (const m of this.input.modifiers ?? []) {
        if (!this.modifierApplies(m, side, def, spec.slot)) continue;
        addMods(mods, m.statMods);
        if (m.passives) passives.push(...m.passives);
        if (m.flags?.firstActiveTwice) flags.firstActiveTwice = true;
        flags.healingTakenPct += m.flags?.healingTakenPct ?? 0;
        flags.damageDealtPct += m.flags?.damageDealtPct ?? 0;
      }
      addMods(mods, spec.statMods);
      for (const p of passives) if (p !== def.passiveAbility) addMods(mods, p.statMods);
      const base = computeBaseStats(def, spec.level, spec.masteryRank ?? 0, mods, spec.bossHpMult ?? 1);
      const uid = `${side === 'player' ? 'p' : 'e'}${spec.slot}`;
      const unit: Unit = {
        uid,
        heroId: def.id,
        side,
        slot: spec.slot,
        level: spec.level,
        isSummon: false,
        isBoss: !!(spec.isBoss || def.isBoss),
        def: {
          nameKey: def.nameKey,
          faction: def.faction,
          role: def.role,
          rarity: def.rarity,
          portrait: def.portrait,
          traits: def.traits,
          basicTarget: basicTargetFor(def.role, def.basicTarget),
          active: { id: def.activeAbility.id, effects: def.activeAbility.effects },
        },
        base,
        mods,
        flags,
        hp: Math.max(1, Math.round(base.maxHp * Math.min(1, Math.max(0.01, spec.hpPct ?? 1)))),
        shield: 0,
        energy: Math.min(COMBAT.energyMax, mods.startEnergy),
        gauge: Math.min(COMBAT.gaugeMax - 1, Math.max(0, mods.startGauge * COMBAT.gaugeMax)) + this.rng.int(0, 20),
        alive: true,
        acting: false,
        statuses: [],
        passives,
        pstate: new Map(),
        firedThresholds: new Set(),
        firstActiveDone: false,
        stats: this.emptyStats(uid, def.id, side, false),
      };
      this.units.push(unit);
    }
  }

  private modifierApplies(m: BattleModifier, side: Side, def: HeroDefinition, slot: number): boolean {
    if (m.side !== 'both' && m.side !== side) return false;
    const f = m.filter;
    if (!f) return true;
    if (f.faction && def.faction !== f.faction) return false;
    if (f.role && def.role !== f.role) return false;
    if (f.trait && !def.traits.includes(f.trait)) return false;
    if (f.row !== undefined && slotRow(slot) !== f.row) return false;
    return true;
  }

  private emptyStats(uid: string, heroId: string, side: Side, isSummon: boolean): HeroBattleStatistics {
    return {
      uid, heroId, side, isSummon, damageDealt: 0, damageTaken: 0, healingDone: 0, shieldingDone: 0, kills: 0, activesUsed: 0,
      survived: true, hpPct: 1,
    };
  }

  private snapshot(u: Unit): UnitSnapshot {
    return {
      uid: u.uid, heroId: u.heroId, side: u.side, slot: u.slot, level: u.level, maxHp: u.base.maxHp, hp: u.hp, shield: u.shield,
      energy: u.energy, isSummon: u.isSummon, isBoss: u.isBoss, nameKey: u.def.nameKey, faction: u.def.faction, role: u.def.role,
      rarity: u.def.rarity, portrait: u.def.portrait,
    };
  }

  private emit(e: BattleEvent): void {
    this.events.push(e);
  }

  // ───────────────────────── run ─────────────────────────

  run(): BattleResult {
    const initialUnits = this.units.map((u) => this.snapshot(u));
    this.emit({ t: 'start' });
    for (const u of this.units.slice()) this.trigger(u, 'battleStart', {});
    this.checkEnd();

    while (!this.ended) {
      if (this.events.length > COMBAT.maxEvents) {
        this.finish('draw', 'overflow');
        break;
      }
      const actor = this.nextActor();
      if (!actor) {
        this.checkEnd();
        if (!this.ended) this.finish('draw', 'overflow');
        break;
      }
      const dt = (COMBAT.gaugeMax - actor.gauge) / this.speed(actor);
      if (this.time + dt > this.maxTime) {
        this.time = this.maxTime;
        this.finishByTime();
        break;
      }
      for (const u of this.units) if (u.alive) u.gauge += this.speed(u) * dt;
      this.time += dt;
      actor.gauge = 0;
      this.applyPendingOrders();
      if (!this.ended && actor.alive) this.takeTurn(actor);
      this.actionCount++;
      this.checkEnd();
    }

    const heroStatistics = this.units.map((u) => ({
      ...u.stats,
      survived: u.alive,
      hpPct: u.alive ? u.hp / u.base.maxHp : 0,
    }));
    const playerHeroes = this.units.filter((u) => u.side === 'player' && !u.isSummon);
    const alivePlayers = playerHeroes.filter((u) => u.alive);
    const playerHpRemaining =
      playerHeroes.length === 0 ? 0 : alivePlayers.reduce((s, u) => s + u.hp / u.base.maxHp, 0) / playerHeroes.length;
    return {
      winner: this.ended ?? 'draw',
      duration: Math.round(this.actionCount * 0.55),
      rounds: Math.max(1, Math.ceil(this.time / 10)),
      time: this.time,
      actions: this.actionCount,
      events: this.events,
      heroStatistics,
      rewards: [],
      initialUnits,
      synergies: this.synergies,
      playerHpRemaining,
      ordersUsed: this.ordersApplied,
    };
  }

  private nextActor(): Unit | null {
    let best: Unit | null = null;
    let bestT = Infinity;
    for (const u of this.units) {
      if (!u.alive) continue;
      const t = (COMBAT.gaugeMax - u.gauge) / this.speed(u);
      if (
        t < bestT - 1e-9 ||
        (Math.abs(t - bestT) <= 1e-9 && best && this.tieBreak(u, best) < 0)
      ) {
        best = u;
        bestT = t;
      }
    }
    return best;
  }

  private tieBreak(a: Unit, b: Unit): number {
    const sa = this.speed(a);
    const sb = this.speed(b);
    if (sa !== sb) return sb - sa;
    if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
    return a.slot - b.slot;
  }

  private applyPendingOrders(): void {
    while (this.ordersApplied < this.orders.length) {
      const o = this.orders[this.ordersApplied];
      if (!o || o.atAction > this.actionCount) break;
      this.ordersApplied++;
      const def = ORDERS[o.orderId];
      const caster = this.units.find((u) => u.alive && u.side === 'player');
      if (!def || !caster) continue;
      let target: Unit | undefined;
      if (def.needsTarget) {
        target = this.units.find((u) => u.uid === o.targetUid && u.alive && u.side === 'enemy');
        if (!target) target = this.byLowestHp(this.enemiesOf(caster))[0];
      }
      this.emit({ t: 'order', orderId: o.orderId, targetUid: target?.uid });
      this.executeEffects(caster, def.effects, { neutral: true, target });
    }
  }

  private takeTurn(u: Unit): void {
    u.acting = true;
    for (const st of u.pstate.values()) st.turn = 0;
    this.emit({ t: 'turn', uid: u.uid, time: Math.round(this.time * 10) / 10, action: this.actionCount });

    // Damage / healing over time
    for (const s of u.statuses.slice()) {
      if (!u.alive) break;
      if (STATUS_RULES[s.id].dot) {
        const amount = Math.max(1, Math.round(s.amount * s.stacks * COMBAT.damageScale * this.takenMultiplier(u)));
        this.applyDamage(null, u, amount, { source: 'dot', status: s.id, crit: false });
      } else if (s.id === 'regen') {
        this.heal(null, u, u.base.maxHp * s.value, true);
      }
    }
    if (!u.alive) return this.endTurn(u);
    this.trigger(u, 'turnStart', {});
    if (!u.alive || this.ended) return this.endTurn(u);

    if (this.hasStatus(u, 'stun')) {
      this.emit({ t: 'skip', uid: u.uid });
      return this.endTurn(u);
    }

    if (u.energy >= COMBAT.energyMax && !this.hasStatus(u, 'silence') && u.def.active) {
      this.castActive(u);
    } else {
      this.basicAttack(u);
    }
    if (u.alive && !this.ended) this.trigger(u, 'afterAction', {});
    this.endTurn(u);
  }

  private endTurn(u: Unit): void {
    u.acting = false;
    for (const s of u.statuses.slice()) {
      if (s.fresh) {
        s.fresh = false;
        continue;
      }
      if (s.duration >= 50) continue; // permanent
      s.duration -= 1;
      if (s.duration <= 0) {
        this.removeStatus(u, s);
        if (STATUS_RULES[s.id].control && u.alive) {
          this.addStatusRaw(u, 'tenacity', COMBAT.tenacityTurns, 0, 1, 0, false);
        }
      }
    }
  }

  private basicAttack(u: Unit): void {
    const targets = this.resolveTargets(u, u.def.basicTarget, {}, []);
    const tgt = targets[0];
    this.emit({ t: 'cast', uid: u.uid, kind: 'basic', targets: tgt ? [tgt.uid] : [] });
    if (tgt) this.hit(u, tgt, 1, 'atk', { isActive: false, isAoe: false });
    this.gainEnergy(u, COMBAT.energyPerAction + u.base.energyGen);
  }

  private castActive(u: Unit): void {
    const active = u.def.active;
    if (!active) return;
    u.energy = 0;
    this.emit({ t: 'energy', uid: u.uid, energy: 0, delta: -COMBAT.energyMax });
    const first = active.effects[0];
    const preview = first ? this.resolveTargets(u, first.target, {}, []) : [];
    this.emit({ t: 'cast', uid: u.uid, kind: 'active', abilityId: active.id, targets: preview.map((p) => p.uid) });
    u.stats.activesUsed++;
    this.executeEffects(u, active.effects, { isActive: true });
    if (u.flags.firstActiveTwice && !u.firstActiveDone && u.alive && !this.ended) {
      u.firstActiveDone = true;
      this.emit({ t: 'cast', uid: u.uid, kind: 'active', abilityId: active.id, targets: preview.filter((p) => p.alive).map((p) => p.uid) });
      this.executeEffects(u, active.effects, { isActive: true });
    }
    u.firstActiveDone = true;
    if (u.alive) this.trigger(u, 'onActive', {});
  }

  // ───────────────────────── effects ─────────────────────────

  private executeEffects(src: Unit, effects: EffectDef[], ctx: EffectContext): void {
    let previous: Unit[] = [];
    for (const eff of effects) {
      if (this.ended) return;
      if (!src.alive && !ctx.neutral) return;
      if (eff.condition && !this.selfConditionOk(src, eff.condition)) {
        previous = [];
        continue;
      }
      let targets = this.resolveTargets(src, eff.target, ctx, previous);
      if (eff.condition) targets = targets.filter((t) => this.targetConditionOk(t, eff.condition as Condition));
      const hitTargets = this.applyEffect(src, eff, targets, ctx);
      previous = hitTargets;
    }
  }

  private applyEffect(src: Unit, eff: EffectDef, targets: Unit[], ctx: EffectContext): Unit[] {
    switch (eff.kind) {
      case 'damage': {
        const hits = eff.hits ?? 1;
        if (eff.pure) {
          for (const t of targets) {
            let amount = Math.max(1, Math.round(this.scaleValue(src, t, eff.scaling ?? 'atk') * eff.power));
            // Self-sacrifice can never be lethal.
            if (t === src) amount = Math.min(amount, t.hp - 1);
            if (amount > 0) this.applyDamage(t === src ? null : src, t, amount, { source: 'pure', crit: false });
          }
          return targets;
        }
        const isAoe = targets.length > 1;
        if (hits > 1 && eff.target === 'randomEnemy') {
          const touched: Unit[] = [];
          for (let i = 0; i < hits; i++) {
            const t = i === 0 ? targets[0] : this.resolveTargets(src, 'randomEnemy', ctx, [])[0];
            if (!t || !src.alive) break;
            this.hit(src, t, eff.power, eff.scaling ?? 'atk', this.hitOpts(eff, t, ctx, false));
            if (!touched.includes(t)) touched.push(t);
            if (this.ended) break;
          }
          return touched.filter((t) => t.alive);
        }
        for (let i = 0; i < hits; i++) {
          for (const t of targets) {
            if (!t.alive || !src.alive) continue;
            this.hit(src, t, eff.power, eff.scaling ?? 'atk', this.hitOpts(eff, t, ctx, isAoe));
            if (this.ended) break;
          }
        }
        return targets.filter((t) => t.alive);
      }
      case 'heal':
        for (const t of targets) {
          const amt = this.scaleValue(src, t, eff.scaling ?? 'atk') * eff.power * (ctx.neutral ? 1 : 1 + src.mods.healPower);
          const done = this.heal(ctx.neutral ? null : src, t, amt, false);
          if (done > 0 && !ctx.neutral) this.trigger(src, 'onHealDone', { target: t });
        }
        return targets;
      case 'shield':
        for (const t of targets) {
          const amt = this.scaleValue(src, t, eff.scaling ?? 'atk') * eff.power * (ctx.neutral ? 1 : 1 + src.mods.shieldPower);
          const done = this.addShield(ctx.neutral ? null : src, t, amt);
          if (done > 0 && !ctx.neutral) this.trigger(src, 'onShieldDone', { target: t });
        }
        return targets;
      case 'status':
        for (const t of targets) {
          this.applyStatus(src, t, eff.status, eff.duration, eff.value ?? 0, eff.chance, eff.stacks ?? 1, ctx);
        }
        return targets;
      case 'energy':
        for (const t of targets) this.gainEnergy(t, eff.amount);
        return targets;
      case 'gauge':
        for (const t of targets) {
          const before = t.gauge;
          t.gauge = Math.min(COMBAT.gaugeMax - 1e-6, Math.max(0, t.gauge + eff.amount * COMBAT.gaugeMax));
          this.emit({ t: 'gauge', uid: t.uid, delta: Math.round((t.gauge - before) / 10) });
        }
        return targets;
      case 'cleanse':
        for (const t of targets) {
          const debuffs = t.statuses
            .filter((s) => STATUS_RULES[s.id].debuff)
            .sort((a, b) => Number(!!STATUS_RULES[b.id].control) - Number(!!STATUS_RULES[a.id].control));
          for (const s of debuffs.slice(0, eff.count)) this.removeStatus(t, s);
        }
        return targets;
      case 'dispel':
        for (const t of targets) {
          const buffs = t.statuses.filter((s) => !STATUS_RULES[s.id].debuff && STATUS_RULES[s.id].dispellable);
          for (const s of buffs.slice(0, eff.count)) this.removeStatus(t, s);
        }
        return targets;
      case 'summon':
        this.summon(src, eff.summon);
        return targets;
      case 'revive':
        for (const t of targets) {
          if (t.alive) continue;
          t.alive = true;
          t.hp = Math.max(1, Math.round(t.base.maxHp * eff.hpPct));
          t.energy = 0;
          t.shield = 0;
          t.statuses = [];
          t.gauge = 0;
          this.emit({ t: 'revive', uid: t.uid, hp: t.hp });
        }
        return targets;
      case 'extendDebuffs':
        for (const t of targets) {
          for (const s of t.statuses) {
            if (STATUS_RULES[s.id].debuff && s.duration < 50) {
              s.duration += eff.turns;
              this.emit({ t: 'status', tgt: t.uid, status: s.id, on: true, stacks: s.stacks });
            }
          }
        }
        return targets;
      case 'displace':
        for (const t of targets) this.displace(t);
        return targets;
    }
  }

  private hitOpts(
    eff: Extract<EffectDef, { kind: 'damage' }>,
    t: Unit,
    ctx: EffectContext,
    isAoe: boolean,
  ): HitOptions {
    const bonus = eff.bonusIf && this.targetConditionOk(t, eff.bonusIf.condition) ? eff.bonusIf.power : 0;
    return {
      isActive: !!ctx.isActive,
      isAoe,
      bonusPower: bonus,
      critBonus: eff.critBonus,
      ignoreDef: eff.ignoreDef,
      lifesteal: eff.lifesteal,
    };
  }

  private hit(src: Unit, tgt: Unit, power: number, scaling: Scaling, o: HitOptions): void {
    if (!tgt.alive) return;
    const raw = this.scaleValue(src, tgt, scaling) * (power + (o.bonusPower ?? 0));
    let mult = 1;
    if (this.hasAnyDebuff(tgt)) mult += src.mods.dmgVsDebuffed;
    if (tgt.hp / tgt.base.maxHp < COMBAT.lowHpThreshold) mult += src.mods.dmgVsLowHp;
    if (o.isActive) mult += src.mods.activePower;
    if (o.isAoe) mult += src.mods.aoePower;
    mult *= 1 + src.flags.damageDealtPct;
    const crit = this.rng.chance(this.critChance(src) + (o.critBonus ?? 0));
    const critMult = crit ? src.base.critDmg : 1;
    const defEff = this.defense(tgt) * (1 - (o.ignoreDef ?? 0));
    const k = COMBAT.defK * levelFactor(src.level);
    const reduction = defEff / (defEff + k);
    const variance = 1 + this.rng.range(-COMBAT.damageVariance, COMBAT.damageVariance);
    const amount = Math.max(1, Math.round(raw * COMBAT.damageScale * mult * critMult * (1 - reduction) * this.takenMultiplier(tgt) * variance));
    const wasAlive = tgt.alive;
    const dealt = this.applyDamage(src, tgt, amount, { source: 'hit', crit });
    const ls = src.mods.lifesteal + (o.lifesteal ?? 0);
    if (ls > 0 && src.alive && dealt > 0) this.heal(src, src, dealt * ls, true);
    if (tgt.alive) this.gainEnergy(tgt, COMBAT.energyOnHit, true);
    if (crit) this.trigger(src, 'onCrit', { target: tgt });
    this.trigger(src, 'onDealDamage', { target: tgt });
    if (tgt.alive) this.trigger(tgt, 'onDamaged', { source: src });
    if (wasAlive && !tgt.alive) {
      src.stats.kills++;
      this.trigger(src, 'onKill', { target: tgt });
    }
  }

  /** Returns damage dealt to HP + shield. */
  private applyDamage(
    src: Unit | null,
    tgt: Unit,
    amount: number,
    info: { source: 'hit' | 'dot' | 'pure'; status?: StatusId; crit: boolean },
  ): number {
    if (!tgt.alive) return 0;
    let absorbed = 0;
    if (tgt.shield > 0 && info.source !== 'pure') {
      absorbed = Math.min(tgt.shield, amount);
      tgt.shield -= absorbed;
    }
    const toHp = amount - absorbed;
    tgt.hp = Math.max(0, tgt.hp - toHp);
    tgt.stats.damageTaken += amount;
    if (src) src.stats.damageDealt += amount;
    this.emit({
      t: 'damage', src: src?.uid ?? null, tgt: tgt.uid, amount, absorbed, crit: info.crit, source: info.source, status: info.status,
      hp: tgt.hp, shield: Math.round(tgt.shield),
    });
    if (tgt.hp <= 0) {
      this.handleLethal(tgt);
    } else {
      this.checkThresholds(tgt);
    }
    return amount;
  }

  private handleLethal(u: Unit): void {
    const save = u.passives.find((p) => p.trigger === 'onLethal' && (u.pstate.get(p.id)?.battle ?? 0) === 0);
    if (save) {
      u.hp = 1;
      u.pstate.set(save.id, { battle: 1, turn: 1 });
      this.emit({ t: 'lethalSave', uid: u.uid });
      this.emit({ t: 'passive', uid: u.uid, abilityId: save.id });
      this.depth++;
      this.executeEffects(u, save.effects, {});
      this.depth--;
      return;
    }
    u.alive = false;
    u.hp = 0;
    u.shield = 0;
    u.statuses = [];
    this.emit({ t: 'death', uid: u.uid });
    for (const ally of this.units) {
      if (ally.alive && ally.side === u.side && ally !== u) this.trigger(ally, 'onAllyDeath', { target: u });
    }
  }

  private checkThresholds(u: Unit): void {
    for (const p of u.passives) {
      if (p.trigger !== 'hpBelow' || p.threshold === undefined) continue;
      if (u.firedThresholds.has(p.id)) continue;
      if (u.hp / u.base.maxHp < p.threshold) {
        u.firedThresholds.add(p.id);
        this.runPassive(u, p, {});
      }
    }
  }

  private heal(src: Unit | null, tgt: Unit, rawAmount: number, silent: boolean): number {
    if (!tgt.alive) return 0;
    let amount = rawAmount;
    if (this.hasStatus(tgt, 'burn')) amount *= 1 - COMBAT.burnHealingReduction;
    amount *= 1 + tgt.flags.healingTakenPct;
    const done = Math.max(0, Math.min(tgt.base.maxHp - tgt.hp, Math.round(amount)));
    if (done <= 0) return 0;
    tgt.hp += done;
    if (src) src.stats.healingDone += done;
    this.emit({ t: 'heal', src: src?.uid ?? null, tgt: tgt.uid, amount: done, hp: tgt.hp });
    void silent;
    return done;
  }

  private addShield(src: Unit | null, tgt: Unit, rawAmount: number): number {
    if (!tgt.alive) return 0;
    const cap = tgt.base.maxHp * COMBAT.shieldCapPctMaxHp;
    const done = Math.max(0, Math.min(cap - tgt.shield, Math.round(rawAmount)));
    if (done <= 0) return 0;
    tgt.shield += done;
    if (src) src.stats.shieldingDone += done;
    this.emit({ t: 'shield', src: src?.uid ?? null, tgt: tgt.uid, amount: done, shield: Math.round(tgt.shield) });
    return done;
  }

  private gainEnergy(u: Unit, delta: number, silent = false): void {
    if (!u.alive) return;
    const before = u.energy;
    u.energy = Math.max(0, Math.min(COMBAT.energyMax, u.energy + delta));
    if (!silent || u.energy !== before) this.emit({ t: 'energy', uid: u.uid, energy: u.energy, delta: u.energy - before });
  }

  private applyStatus(
    src: Unit,
    tgt: Unit,
    status: StatusId,
    duration: number,
    value: number,
    chance: number | undefined,
    stacks: number,
    ctx: EffectContext,
  ): void {
    if (!tgt.alive) return;
    if (chance !== undefined && !this.rng.chance(chance)) return;
    const rule = STATUS_RULES[status];
    const hostile = rule.debuff && src.side !== tgt.side;
    if (hostile) {
      if (this.hasStatus(tgt, 'immune')) {
        this.emit({ t: 'status', tgt: tgt.uid, status, on: false, resisted: true });
        return;
      }
      if (rule.control) {
        const resist = Math.min(COMBAT.maxControlResist, tgt.base.res / 100);
        if (this.hasStatus(tgt, 'tenacity') || this.rng.chance(resist)) {
          this.emit({ t: 'status', tgt: tgt.uid, status, on: false, resisted: true });
          return;
        }
      }
    }
    let amount = 0;
    if (rule.dot) amount = value * this.attack(src) * (ctx.neutral ? 1 : 1 + src.mods.dotPower);
    this.addStatusRaw(tgt, status, duration, value, stacks, amount, tgt.acting);
    if (hostile && !ctx.neutral) this.trigger(src, 'onStatusInflicted', { target: tgt, status });
  }

  private addStatusRaw(
    tgt: Unit,
    status: StatusId,
    duration: number,
    value: number,
    stacks: number,
    amount: number,
    fresh: boolean,
  ): void {
    const rule = STATUS_RULES[status];
    const existing = tgt.statuses.find((s) => s.id === status);
    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      existing.value = Math.max(existing.value, value);
      existing.amount = Math.max(existing.amount, amount);
      if (rule.stack === 'stack') existing.stacks = Math.min(rule.maxStacks ?? 99, existing.stacks + stacks);
      existing.fresh = existing.fresh || fresh;
      this.emit({ t: 'status', tgt: tgt.uid, status, on: true, stacks: existing.stacks });
      return;
    }
    const inst: StatusInstance = {
      id: status,
      duration,
      value,
      stacks: rule.stack === 'stack' ? Math.min(rule.maxStacks ?? 99, stacks) : 1,
      amount,
      fresh,
    };
    tgt.statuses.push(inst);
    this.emit({ t: 'status', tgt: tgt.uid, status, on: true, stacks: inst.stacks });
  }

  private removeStatus(u: Unit, s: StatusInstance): void {
    const idx = u.statuses.indexOf(s);
    if (idx >= 0) {
      u.statuses.splice(idx, 1);
      this.emit({ t: 'status', tgt: u.uid, status: s.id, on: false });
    }
  }

  private summon(src: Unit, summonId: string): void {
    const def = SUMMONS[summonId];
    if (!def || !src.alive) return;
    const existing = this.units.find((u) => u.alive && u.isSummon && u.summonerUid === src.uid);
    if (existing) {
      this.heal(src, existing, existing.base.maxHp, false);
      return;
    }
    const occupied = new Set(this.units.filter((u) => u.alive && u.side === src.side).map((u) => u.slot));
    const frontFirst = def.role === 'tank' || def.role === 'fighter';
    const rows = frontFirst ? [0, 1] : [1, 0];
    let slot: number | undefined;
    for (const row of rows) {
      const cols = [0, 1, 2].sort((a, b) => Math.abs(a - slotCol(src.slot)) - Math.abs(b - slotCol(src.slot)) || a - b);
      for (const c of cols) {
        const s = row * 3 + c;
        if (!occupied.has(s)) {
          slot = s;
          break;
        }
      }
      if (slot !== undefined) break;
    }
    if (slot === undefined) return;
    const power = 1 + src.mods.summonPower;
    const mods = emptyMods();
    const base = {
      maxHp: Math.round(src.base.maxHp * def.factor.health * power),
      atk: Math.round(src.base.atk * def.factor.attack * power),
      def: Math.round(src.base.def * def.factor.defense * power),
      spd: Math.round(src.base.spd * def.factor.speed),
      crit: 0.05,
      critDmg: 1.5,
      res: 10,
      energyGen: 0,
    };
    this.uidCounter++;
    const uid = `${src.side === 'player' ? 'p' : 'e'}s${this.uidCounter}`;
    const unit: Unit = {
      uid,
      heroId: def.id,
      side: src.side,
      slot,
      level: src.level,
      isSummon: true,
      summonerUid: src.uid,
      isBoss: false,
      def: {
        nameKey: def.nameKey,
        faction: def.faction,
        role: def.role,
        portrait: def.portrait,
        traits: [],
        basicTarget: basicTargetFor(def.role, def.basicTarget),
      },
      base,
      mods,
      flags: { firstActiveTwice: false, healingTakenPct: 0, damageDealtPct: 0 },
      hp: base.maxHp,
      shield: 0,
      energy: 0,
      gauge: 0,
      alive: true,
      acting: false,
      statuses: [],
      passives: def.passive ? [def.passive] : [],
      pstate: new Map(),
      firedThresholds: new Set(),
      firstActiveDone: false,
      stats: this.emptyStats(uid, def.id, src.side, true),
    };
    this.units.push(unit);
    this.emit({ t: 'summon', unit: this.snapshot(unit), by: src.uid });
  }

  private displace(t: Unit): void {
    const to = slotRow(t.slot) === 0 ? t.slot + 3 : t.slot - 3;
    const other = this.units.find((u) => u.alive && u.side === t.side && u.slot === to) ?? null;
    const from = t.slot;
    t.slot = to;
    if (other) other.slot = from;
    this.emit({ t: 'displace', uid: t.uid, from, to, other: other?.uid ?? null });
  }

  // ───────────────────────── triggers ─────────────────────────

  private trigger(owner: Unit, trig: Trigger, ctx: EffectContext): void {
    if (!owner.alive || this.ended) return;
    if (this.depth >= COMBAT.maxTriggerDepth) return;
    for (const p of owner.passives) {
      if (p.trigger !== trig) continue;
      if (trig === 'onStatusInflicted' && p.statusFilter && ctx.status && !p.statusFilter.includes(ctx.status)) continue;
      this.runPassive(owner, p, ctx);
      if (!owner.alive || this.ended) return;
    }
  }

  private runPassive(owner: Unit, p: PassiveDefinition, ctx: EffectContext): void {
    if (p.effects.length === 0) return;
    const st = owner.pstate.get(p.id) ?? { battle: 0, turn: 0 };
    owner.pstate.set(p.id, st);
    if (p.oncePerBattle && st.battle > 0) return;
    const maxTurn = p.maxPerTurn ?? (REACTIVE_TRIGGERS.has(p.trigger) ? 1 : Infinity);
    if (st.turn >= maxTurn) return;
    const key = `${owner.uid}:${p.id}`;
    if (this.activeStack.includes(key)) return;
    if (p.chance !== undefined && !this.rng.chance(p.chance)) return;
    st.battle++;
    st.turn++;
    this.emit({ t: 'passive', uid: owner.uid, abilityId: p.id });
    this.depth++;
    this.activeStack.push(key);
    this.executeEffects(owner, p.effects, ctx);
    this.activeStack.pop();
    this.depth--;
  }

  // ───────────────────────── targeting ─────────────────────────

  private enemiesOf(u: Unit): Unit[] {
    return this.units.filter((x) => x.alive && x.side !== u.side);
  }

  private alliesOf(u: Unit): Unit[] {
    return this.units.filter((x) => x.alive && x.side === u.side);
  }

  private byLowestHp(list: Unit[]): Unit[] {
    return list.slice().sort((a, b) => a.hp / a.base.maxHp - b.hp / b.base.maxHp || a.slot - b.slot);
  }

  private nearest(u: Unit, list: Unit[]): Unit | undefined {
    const col = slotCol(u.slot);
    return list.slice().sort((a, b) => Math.abs(slotCol(a.slot) - col) - Math.abs(slotCol(b.slot) - col) || a.slot - b.slot)[0];
  }

  private rowOrFallback(list: Unit[], row: 0 | 1): Unit[] {
    const r = list.filter((x) => slotRow(x.slot) === row);
    return r.length > 0 ? r : list.filter((x) => slotRow(x.slot) !== row);
  }

  private pickFront(u: Unit): Unit | undefined {
    const enemies = this.enemiesOf(u);
    const forced = this.forcedTarget(u, enemies);
    if (forced) return forced;
    return this.nearest(u, this.rowOrFallback(enemies, 0));
  }

  private forcedTarget(u: Unit, enemies: Unit[]): Unit | undefined {
    const taunters = enemies.filter((e) => this.hasStatus(e, 'taunt'));
    if (taunters.length > 0) return this.nearest(u, taunters);
    const marked = enemies.filter((e) => this.hasStatus(e, 'mark'));
    if (marked.length > 0) return marked[0];
    return undefined;
  }

  private resolveTargets(u: Unit, sel: TargetSelector, ctx: EffectContext, previous: Unit[]): Unit[] {
    const enemies = this.enemiesOf(u);
    if (SINGLE_ENEMY.has(sel)) {
      if (enemies.length === 0) return [];
      const forced = this.forcedTarget(u, enemies);
      if (forced) return [forced];
    }
    switch (sel) {
      case 'self':
        return [u];
      case 'front': {
        const t = this.pickFront(u);
        return t ? [t] : [];
      }
      case 'backline': {
        const t = this.byLowestHp(this.rowOrFallback(enemies, 1))[0];
        return t ? [t] : [];
      }
      case 'lowestHpEnemy': {
        const t = this.byLowestHp(enemies)[0];
        return t ? [t] : [];
      }
      case 'highestAtkEnemy': {
        const t = enemies.slice().sort((a, b) => this.attack(b) - this.attack(a) || a.slot - b.slot)[0];
        return t ? [t] : [];
      }
      case 'randomEnemy':
        return enemies.length ? [this.rng.pick(enemies)] : [];
      case 'allEnemies':
        return enemies;
      case 'frontRowEnemies':
        return this.rowOrFallback(enemies, 0);
      case 'backRowEnemies':
        return this.rowOrFallback(enemies, 1);
      case 'columnOfFront': {
        const p = this.pickFront(u);
        if (!p) return [];
        return [p, ...enemies.filter((e) => e !== p && slotCol(e.slot) === slotCol(p.slot))];
      }
      case 'adjacentOfFront': {
        const p = this.pickFront(u);
        if (!p) return [];
        return [p, ...enemies.filter((e) => e !== p && slotRow(e.slot) === slotRow(p.slot) && Math.abs(slotCol(e.slot) - slotCol(p.slot)) === 1)];
      }
      case 'lowestHpAlly': {
        const t = this.byLowestHp(this.alliesOf(u))[0];
        return t ? [t] : [];
      }
      case 'allAllies':
        return this.alliesOf(u);
      case 'adjacentAllies':
        return this.alliesOf(u).filter((a) => a !== u && isAdjacent(a.slot, u.slot));
      case 'frontAllies':
        return this.alliesOf(u).filter((a) => slotRow(a.slot) === 0);
      case 'backAllies':
        return this.alliesOf(u).filter((a) => slotRow(a.slot) === 1);
      case 'highestAtkAlly': {
        const others = this.alliesOf(u).filter((a) => a !== u);
        const pool = others.length > 0 ? others : [u];
        const t = pool.sort((a, b) => this.attack(b) - this.attack(a) || a.slot - b.slot)[0];
        return t ? [t] : [];
      }
      case 'deadAlly': {
        const occupied = new Set(this.alliesOf(u).map((a) => a.slot));
        const t = this.units.find((x) => !x.alive && !x.isSummon && x.side === u.side && !occupied.has(x.slot));
        return t ? [t] : [];
      }
      case 'previous':
        return previous.filter((p) => p.alive);
      case 'eventSource':
        return ctx.source && ctx.source.alive ? [ctx.source] : [];
      case 'eventTarget':
        return ctx.target && ctx.target.alive ? [ctx.target] : [];
      case 'adjacentOfEventTarget': {
        const t = ctx.target;
        if (!t) return [];
        return this.units.filter((x) => x.alive && x.side === t.side && x !== t && slotRow(x.slot) === slotRow(t.slot) && Math.abs(slotCol(x.slot) - slotCol(t.slot)) === 1);
      }
    }
  }

  // ───────────────────────── stats & conditions ─────────────────────────

  private sumStatus(u: Unit, id: StatusId): number {
    let v = 0;
    for (const s of u.statuses) if (s.id === id) v += s.value * s.stacks;
    return v;
  }

  private hasStatus(u: Unit, id: StatusId): boolean {
    return u.statuses.some((s) => s.id === id);
  }

  private hasAnyDebuff(u: Unit): boolean {
    return u.statuses.some((s) => STATUS_RULES[s.id].debuff);
  }

  private attack(u: Unit): number {
    const m = 1 + this.sumStatus(u, 'atkUp') - this.sumStatus(u, 'atkDown') + this.sumStatus(u, 'growth');
    return u.base.atk * Math.max(0.2, m);
  }

  private defense(u: Unit): number {
    const m = 1 + this.sumStatus(u, 'defUp') - this.sumStatus(u, 'defDown') + this.sumStatus(u, 'growth');
    return u.base.def * Math.max(0.1, m);
  }

  private speed(u: Unit): number {
    const m = 1 + this.sumStatus(u, 'spdUp') - this.sumStatus(u, 'spdDown');
    return Math.max(25, u.base.spd * Math.max(0.3, m));
  }

  private critChance(u: Unit): number {
    return Math.min(1, u.base.crit + this.sumStatus(u, 'critUp'));
  }

  private takenMultiplier(u: Unit): number {
    return Math.max(0.1, 1 + this.sumStatus(u, 'vulnerable') + this.sumStatus(u, 'mark') + u.mods.damageTaken);
  }

  private scaleValue(src: Unit, tgt: Unit, scaling: Scaling): number {
    switch (scaling) {
      case 'atk':
        return this.attack(src);
      case 'def':
        return this.defense(src);
      case 'maxHp':
        return src.base.maxHp;
      case 'targetMaxHp':
        return tgt.base.maxHp;
      case 'missingHp':
        return tgt.base.maxHp - tgt.hp;
    }
  }

  private selfConditionOk(src: Unit, c: Condition): boolean {
    if (c.selfHpBelow !== undefined && !(src.hp / src.base.maxHp < c.selfHpBelow)) return false;
    if (c.selfHasShield && !(src.shield > 0)) return false;
    return true;
  }

  private targetConditionOk(t: Unit, c: Condition): boolean {
    const r = t.hp / t.base.maxHp;
    if (c.targetHpBelow !== undefined && !(r < c.targetHpBelow)) return false;
    if (c.targetHpAbove !== undefined && !(r > c.targetHpAbove)) return false;
    if (c.targetHasStatus && !this.hasStatus(t, c.targetHasStatus)) return false;
    if (c.targetHasAnyDebuff && !this.hasAnyDebuff(t)) return false;
    return true;
  }

  // ───────────────────────── end conditions ─────────────────────────

  private checkEnd(): void {
    if (this.ended) return;
    const playerAlive = this.units.some((u) => u.alive && u.side === 'player' && !u.isSummon);
    const enemyAlive = this.units.some((u) => u.alive && u.side === 'enemy' && !u.isSummon);
    if (this.input.victory?.type === 'boss') {
      const boss = this.units.find((u) => u.side === 'enemy' && u.isBoss);
      if (boss && !boss.alive) return this.finish('player', 'boss');
    }
    if (!enemyAlive && !playerAlive) return this.finish('draw', 'elimination');
    if (!enemyAlive) return this.finish('player', 'elimination');
    if (!playerAlive) return this.finish('enemy', 'elimination');
  }

  private finishByTime(): void {
    if (this.input.victory?.type === 'survive') {
      const playerAlive = this.units.some((u) => u.alive && u.side === 'player' && !u.isSummon);
      return this.finish(playerAlive ? 'player' : 'enemy', 'survived');
    }
    this.finish('draw', 'time');
  }

  private finish(winner: BattleWinner, reason: Extract<BattleEvent, { t: 'end' }>['reason']): void {
    if (this.ended) return;
    this.ended = winner;
    this.endReason = reason;
    this.emit({ t: 'end', winner, reason: this.endReason });
  }
}

interface HitOptions {
  isActive: boolean;
  isAoe: boolean;
  bonusPower?: number;
  critBonus?: number;
  ignoreDef?: number;
  lifesteal?: number;
}

export function isAdjacent(a: number, b: number): boolean {
  if (a === b) return false;
  if (slotRow(a) === slotRow(b)) return Math.abs(slotCol(a) - slotCol(b)) === 1;
  return slotCol(a) === slotCol(b);
}

/** Run a full battle simulation. Pure function of its input. */
export function simulateBattle(input: BattleInput): BattleResult {
  return new BattleSimulator(input).run();
}

/** Stats preview for UI (hero detail, team builder): level + mastery + passive stat mods only. */
export function previewStats(heroId: string, level: number, masteryRank = 0, extra?: StatMods): Unit['base'] {
  const def = ALL_UNITS[heroId];
  if (!def) throw new Error(`Unknown hero ${heroId}`);
  const mods = emptyMods();
  addMods(mods, def.passiveAbility.statMods);
  addMods(mods, extra);
  return computeBaseStats(def, level, masteryRank, mods);
}

/** Rough power estimate used by procedural difficulty budgets. */
export function unitPower(heroId: string, level: number): number {
  const s = previewStats(heroId, level);
  const ehp = s.maxHp * (1 + s.def / COMBAT.defK);
  const dps = s.atk * (1 + s.crit * (s.critDmg - 1)) * (s.spd / 100);
  return Math.sqrt(ehp * dps);
}
