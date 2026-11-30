/**
 * NEXORIA — offline balancing simulator (no UI).
 *
 *   npm run simulate                 # full run (combat + 10 000 trajectories per profile)
 *   npm run simulate -- --quick      # fast smoke run
 *
 * Deterministic seeded Monte Carlo: the same inputs always produce the same report.
 * Outputs JSON + CSV files in balancing/output/ and refreshes the generated section of BALANCING.md.
 * Simulated engagement profiles are ASSUMPTIONS, not real player data.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateBattle } from '../src/game/combat/engine';
import { computeSynergies } from '../src/game/combat/synergies';
import { CRAFT_COST, DIFFICULTY, DUPLICATE_FRAGMENTS, ECONOMY, PROGRESSION, REWARDS, SUMMON, resonanceCost } from '../src/game/config/balance';
import { Rng } from '../src/game/core/rng';
import { HERO_LIST } from '../src/game/data/heroes';
import { COSMETIC_LIST } from '../src/game/data/cosmetics';
import { pickHero, rollRarity, updatePity, validateRates } from '../src/game/summon/summon';
import { autoFormation } from '../src/game/team';
import { FACTIONS, rarityRank, type FactionId } from '../src/game/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'balancing', 'output');
mkdirSync(OUT, { recursive: true });

const QUICK = process.argv.includes('--quick');
const COMBAT_ONLY = process.argv.includes('--combat-only');
const TRAJECTORIES = QUICK ? 500 : 10_000;
const HORIZON = 240;
const COMBAT_BATTLES = QUICK ? 400 : 3000;

const HEROES = HERO_LIST.filter((h) => h.obtainable);
const ids = HEROES.map((h) => h.id);
const byId = Object.fromEntries(HEROES.map((h) => [h.id, h]));

function pct(arr: number[], p: number): number {
  if (arr.length === 0) return NaN;
  const s = arr.slice().sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * (s.length - 1))));
  return s[idx]!;
}
const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

// ═══════════════════════════ Part A — Combat balance ═══════════════════════════

interface CombatReport {
  battles: number;
  level: number;
  actions: { p10: number; median: number; p90: number; mean: number };
  rounds: { median: number; p90: number };
  estSecondsAtX1: { median: number; p90: number };
  drawRate: number;
  sideAWinRate: number;
  heroWinRate: Record<string, { picks: number; winRate: number }>;
  factionWinRate: Record<string, { teams: number; winRate: number }>;
  monoVsMixed: { monoTeams: number; monoWinRate: number; monoVsSynergisedMixed: number };
  rarity: { randomLowVsHigh: { battles: number; lowWinRate: number }; bestLowVsBestHigh: { battles: number; lowWinRate: number; bestLow: string[][]; bestHigh: string[][] } };
  synergyCountWinRate: Record<string, { teams: number; winRate: number }>;
}

function randomTeam(rng: Rng, pool = ids): string[] {
  const front = rng.pick(pool.filter((id) => byId[id]!.role === 'tank' || byId[id]!.role === 'fighter'));
  const rest = rng.sample(pool.filter((id) => id !== front), 4);
  return [front, ...rest];
}

function battle(a: string[], b: string[], seed: string, level: number) {
  return simulateBattle({
    player: { units: autoFormation(a).map((s) => ({ heroId: s.heroId, slot: s.slot, level })) },
    enemy: { units: autoFormation(b).map((s) => ({ heroId: s.heroId, slot: s.slot, level })) },
    seed,
  });
}

function runCombat(): CombatReport {
  const rng = new Rng('balance:combat');
  const level = 10;
  const actions: number[] = [];
  const rounds: number[] = [];
  let draws = 0;
  const hero: Record<string, { picks: number; wins: number }> = Object.fromEntries(ids.map((id) => [id, { picks: 0, wins: 0 }]));
  const faction: Record<string, { teams: number; wins: number }> = Object.fromEntries(FACTIONS.map((f) => [f, { teams: 0, wins: 0 }]));
  const syn: Record<string, { teams: number; wins: number }> = {};
  let monoTeams = 0;
  let monoWins = 0;
  let playerWins = 0;
  for (let i = 0; i < COMBAT_BATTLES; i++) {
    const a = randomTeam(rng);
    // Every 4th battle: a mono-faction team (all 4 heroes of a faction + 1 random)
    let b: string[];
    if (i % 4 === 0) {
      const f = rng.pick(FACTIONS);
      const all = ids.filter((id) => byId[id]!.faction === f);
      const fh = rng.sample(all, 4);
      b = [...fh, rng.pick(ids.filter((id) => !all.includes(id)))];
    } else b = randomTeam(rng);
    const res = battle(a, b, `combat:${i}`, level);
    actions.push(res.actions);
    rounds.push(res.rounds);
    if (res.winner === 'draw') draws++;
    if (res.winner === 'player') playerWins++;
    const sides: [string[], boolean][] = [
      [a, res.winner === 'player'],
      [b, res.winner === 'enemy'],
    ];
    for (const [team, won] of sides) {
      for (const id of team) {
        hero[id]!.picks++;
        if (won) hero[id]!.wins++;
      }
      const counts = new Map<FactionId, number>();
      for (const id of team) counts.set(byId[id]!.faction, (counts.get(byId[id]!.faction) ?? 0) + 1);
      for (const [f, c] of counts) {
        if (c >= 2) {
          faction[f]!.teams++;
          if (won) faction[f]!.wins++;
        }
      }
      if ([...counts.values()].some((c) => c >= 4)) {
        monoTeams++;
        if (won) monoWins++;
      }
      const active = computeSynergies(team).filter((s) => s.tierIndex >= 0).length;
      const key = active >= 3 ? '3+' : String(active);
      syn[key] ??= { teams: 0, wins: 0 };
      syn[key]!.teams++;
      if (won) syn[key]!.wins++;
    }
  }
  // Mono-faction vs synergised mixed teams (≥ 4 active synergies, ≤ 2 heroes per faction).
  const mixedPool: string[][] = [];
  while (mixedPool.length < 40) {
    const cand = randomTeam(rng);
    const counts = new Map<string, number>();
    for (const id of cand) counts.set(byId[id]!.faction, (counts.get(byId[id]!.faction) ?? 0) + 1);
    if ([...counts.values()].every((c) => c <= 2) && computeSynergies(cand).filter((s) => s.tierIndex >= 0).length >= 4) mixedPool.push(cand);
  }
  let mvmWins = 0;
  const mvmBattles = QUICK ? 120 : 600;
  for (let i = 0; i < mvmBattles; i++) {
    const f = FACTIONS[i % FACTIONS.length]!;
    const all = ids.filter((id) => byId[id]!.faction === f);
    const mono = [...rng.sample(all, 4), rng.pick(ids.filter((id) => !all.includes(id)))];
    const res = battle(mono, mixedPool[i % mixedPool.length]!, `mvm:${i}`, level);
    if (res.winner === 'player') mvmWins++;
  }
  // Rarity should not decide. Two fair measures:
  //  1. random Common/Rare-only teams vs random teams with ≥ 2 Legendary/Mythic;
  //  2. the best teams found by search in each class (each candidate scored against the same gauntlet).
  const low = ids.filter((id) => rarityRank(byId[id]!.rarity) <= 1);
  const high = ids.filter((id) => rarityRank(byId[id]!.rarity) >= 3);
  const lowBattles = QUICK ? 100 : 600;
  const randomLow = () => randomTeam(rng, low);
  const randomHigh = () => {
    const h = rng.sample(high, 2);
    const fronts = ids.filter((id) => !h.includes(id) && (byId[id]!.role === 'tank' || byId[id]!.role === 'fighter'));
    const f = rng.pick(fronts);
    return [...h, f, ...rng.sample(ids.filter((id) => !h.includes(id) && id !== f), 2)];
  };
  let randLowWins = 0;
  for (let i = 0; i < lowBattles; i++) if (battle(randomLow(), randomHigh(), `rarity:${i}`, level).winner === 'player') randLowWins++;
  const gauntlet = Array.from({ length: QUICK ? 8 : 30 }, () => randomTeam(rng));
  const scoreTeam = (team: string[], tag: string) =>
    gauntlet.reduce((s, g, gi) => s + (battle(team, g, `g:${tag}:${gi}`, level).winner === 'player' ? 1 : 0), 0);
  const best = (gen: () => string[], tag: string) =>
    Array.from({ length: QUICK ? 20 : 100 }, (_, i) => {
      const team = gen();
      return { team, score: scoreTeam(team, `${tag}${i}`) };
    })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.team);
  const bestLow = best(randomLow, 'low');
  const bestHigh = best(randomHigh, 'high');
  let optLowWins = 0;
  let optBattles = 0;
  bestLow.forEach((a, i) =>
    bestHigh.forEach((b, j) => {
      for (const seed of [0, 1, 2, 3, 4, 5]) {
        optBattles++;
        if (battle(a, b, `opt:${i}:${j}:${seed}`, level).winner === 'player') optLowWins++;
      }
    }),
  );
  return {
    battles: COMBAT_BATTLES,
    level,
    actions: { p10: pct(actions, 10), median: pct(actions, 50), p90: pct(actions, 90), mean: r2(mean(actions)) },
    rounds: { median: pct(rounds, 50), p90: pct(rounds, 90) },
    estSecondsAtX1: { median: Math.round(pct(actions, 50) * 0.6), p90: Math.round(pct(actions, 90) * 0.6) },
    drawRate: r2(draws / COMBAT_BATTLES),
    sideAWinRate: r2(playerWins / COMBAT_BATTLES),
    heroWinRate: Object.fromEntries(Object.entries(hero).map(([k, v]) => [k, { picks: v.picks, winRate: r2(v.wins / Math.max(1, v.picks)) }])),
    factionWinRate: Object.fromEntries(Object.entries(faction).map(([k, v]) => [k, { teams: v.teams, winRate: r2(v.wins / Math.max(1, v.teams)) }])),
    monoVsMixed: { monoTeams, monoWinRate: r2(monoWins / Math.max(1, monoTeams)), monoVsSynergisedMixed: r2(mvmWins / mvmBattles) },
    rarity: {
      randomLowVsHigh: { battles: lowBattles, lowWinRate: r2(randLowWins / lowBattles) },
      bestLowVsBestHigh: { battles: optBattles, lowWinRate: r2(optLowWins / optBattles), bestLow, bestHigh },
    },
    synergyCountWinRate: Object.fromEntries(Object.entries(syn).map(([k, v]) => [k, { teams: v.teams, winRate: r2(v.wins / Math.max(1, v.teams)) }])),
  };
}

// ═══════════════════════════ Part B — Economy Monte Carlo ═══════════════════════════

interface Profile {
  id: 'casual' | 'regular' | 'engaged' | 'returning';
  playChance: number;
  battlesPerDay: number;
  stagesPerDay: number;
  dailyChance: number;
  dailyTierEssence: number;
  objectivesChance: number;
  expeditionChance: number;
  towerFloorsPerDay: number;
  inactive?: [number, number];
}

const PROFILES: Profile[] = [
  { id: 'casual', playChance: 0.45, battlesPerDay: 3, stagesPerDay: 2, dailyChance: 0.6, dailyTierEssence: 50, objectivesChance: 0.5, expeditionChance: 0.1, towerFloorsPerDay: 0 },
  { id: 'regular', playChance: 0.85, battlesPerDay: 8, stagesPerDay: 3, dailyChance: 0.9, dailyTierEssence: 150, objectivesChance: 0.85, expeditionChance: 0.4, towerFloorsPerDay: 0.5 },
  { id: 'engaged', playChance: 1, battlesPerDay: 20, stagesPerDay: 6, dailyChance: 1, dailyTierEssence: 300, objectivesChance: 1, expeditionChance: 1, towerFloorsPerDay: 1.5 },
  { id: 'returning', playChance: 0.85, battlesPerDay: 8, stagesPerDay: 3, dailyChance: 0.9, dailyTierEssence: 150, objectivesChance: 0.85, expeditionChance: 0.4, towerFloorsPerDay: 0.5, inactive: [10, 40] },
];

const STARTER = ['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine'];
const TOTAL_STAGES = 40;
const SNAP_DAYS = [1, 7, 14, 30, 60, 90, 180];

interface Trajectory {
  ownedByDay: number[];
  essenceByDay: number[];
  fragmentsByDay: number[];
  resonanceByDay: number[];
  firstLegendary: number | null;
  chosenHeroDay: number | null;
  firstFullSynergy: number | null;
  factionComplete: Record<string, number | null>;
  completeDay: number | null;
  pulls: number;
  duplicates: number;
  pullsBeforeComplete: number;
  dupBeforeComplete: number;
  pity: { epic: number; legendary: number; mythic: number };
  crafted: number;
  longestDrought: number;
  pullsToHero: Record<string, number | null>;
  heroByDay30: Record<string, boolean>;
}

function simulatePlayer(profile: Profile, index: number): Trajectory {
  const rng = new Rng(`eco:${profile.id}:${index}`);
  const owned = new Set<string>(STARTER);
  let essence = ECONOMY.startingEssence + 100; // + tutorial battle reward
  let fragments = 0;
  let resonance = 1;
  let level = 1;
  let xp = 60;
  let stage = 0; // stages cleared
  let tower = 0;
  let pity = { epic: 0, legendary: 0, mythic: 0 };
  let wishMisses = 0;
  const candidates = HEROES.filter((h) => rarityRank(h.rarity) >= 3 && !owned.has(h.id));
  const chosen = rng.pick(candidates).id;
  let wish: string | null = chosen;
  const claimedMilestones = new Set<number>();
  const cosmeticsOwned = new Set<string>();
  const t: Trajectory = {
    ownedByDay: [],
    essenceByDay: [],
    fragmentsByDay: [],
    resonanceByDay: [],
    firstLegendary: null,
    chosenHeroDay: null,
    firstFullSynergy: null,
    factionComplete: Object.fromEntries(FACTIONS.map((f) => [f, null])),
    completeDay: null,
    pulls: 0,
    duplicates: 0,
    pullsBeforeComplete: 0,
    dupBeforeComplete: 0,
    pity: { epic: 0, legendary: 0, mythic: 0 },
    crafted: 0,
    longestDrought: 0,
    pullsToHero: Object.fromEntries(ids.map((id) => [id, STARTER.includes(id) ? 0 : null])),
    heroByDay30: {},
  };
  let drought = 0;
  let weeklyPoints = 0;
  const weeklyClaimed = new Set<number>();

  const addXp = (n: number) => {
    xp += n;
    while (level < PROGRESSION.maxPlayerLevel && xp >= PROGRESSION.xpForLevel(level)) {
      xp -= PROGRESSION.xpForLevel(level);
      level++;
    }
  };
  const gain = (id: string, day: number) => {
    const def = byId[id]!;
    if (owned.has(id)) {
      fragments += DUPLICATE_FRAGMENTS[def.rarity];
      t.duplicates++;
      if (owned.size < HEROES.length) t.dupBeforeComplete++;
      return false;
    }
    owned.add(id);
    if (t.pullsToHero[id] === null) t.pullsToHero[id] = t.pulls;
    if (rarityRank(def.rarity) >= 3 && t.firstLegendary === null) t.firstLegendary = day;
    if (id === chosen && t.chosenHeroDay === null) t.chosenHeroDay = day;
    for (const f of FACTIONS) {
      if (t.factionComplete[f] === null && HEROES.filter((h) => h.faction === f).every((h) => owned.has(h.id))) t.factionComplete[f] = day;
    }
    if (t.firstFullSynergy === null && FACTIONS.some((f) => HEROES.filter((h) => h.faction === f && owned.has(h.id)).length >= 4)) t.firstFullSynergy = day;
    if (owned.size === HEROES.length && t.completeDay === null) t.completeDay = day;
    if (wish && owned.has(wish)) {
      const next = HEROES.filter((h) => rarityRank(h.rarity) >= 2 && !owned.has(h.id));
      wish = next.length ? rng.pick(next).id : null;
      wishMisses = 0;
    }
    return true;
  };
  const pull = (day: number): boolean => {
    const { rarity, guarantee } = rollRarity(rng, pity);
    if (guarantee === 'epic' || guarantee === 'legendary' || guarantee === 'mythic') t.pity[guarantee]++;
    const pick = pickHero(rng, rarity, wish, wishMisses);
    if (pick.wish) wishMisses = 0;
    if (pick.missed) wishMisses++;
    pity = updatePity(pity, rarity);
    t.pulls++;
    if (owned.size < HEROES.length) t.pullsBeforeComplete++;
    return gain(pick.heroId, day);
  };

  for (let day = 1; day <= HORIZON; day++) {
    const inactive = profile.inactive && day >= profile.inactive[0] && day < profile.inactive[1];
    const plays = !inactive && (day === 1 || rng.chance(profile.playChance));
    let newHero = false;
    if (plays) {
      // Campaign progression gated by resonance level.
      let battlesLeft = profile.battlesPerDay;
      for (let s = 0; s < profile.stagesPerDay && stage < TOTAL_STAGES && battlesLeft > 0; s++) {
        const ch = Math.floor(stage / 8) + 1;
        const idx = (stage % 8) + 1;
        if (resonance < DIFFICULTY.campaignLevel(ch, idx) - 1) break;
        const n = stage + 1;
        const boss = idx === 8;
        essence += REWARDS.campaign.essenceBase + REWARDS.campaign.essencePerStage * n + (boss ? REWARDS.campaign.bossFirstClearEssence : REWARDS.campaign.firstClearEssence);
        if (boss) fragments += REWARDS.campaign.bossFirstClearFragments;
        addXp(REWARDS.campaign.xpBase + n * 2);
        stage++;
        battlesLeft--;
      }
      // Remaining battles: arena (if unlocked, capped) else campaign replays.
      const arenaUnlocked = stage >= 8;
      const arenaWins = arenaUnlocked ? Math.min(ECONOMY.arenaRewardedWinsPerDay, Math.floor(battlesLeft * 0.6)) : 0;
      essence += arenaWins * ECONOMY.arenaWinEssence;
      addXp(arenaWins * 20);
      const replays = battlesLeft - arenaWins;
      essence += Math.round(replays * (REWARDS.campaign.essenceBase + REWARDS.campaign.essencePerStage * Math.max(1, stage)) * REWARDS.campaign.replayEssenceFactor);
      addXp(replays * 30);
      // Daily challenge
      if (rng.chance(profile.dailyChance)) {
        essence += REWARDS.daily.completionEssence + profile.dailyTierEssence;
        fragments += REWARDS.daily.completionFragments;
        addXp(REWARDS.daily.xp);
        weeklyPoints += REWARDS.weekly.dailyChallengePoints;
      }
      // Objectives
      const freeTickets = owned.size < HEROES.length ? 1 : 0; // daily free summon
      if (rng.chance(profile.objectivesChance)) {
        essence += 3 * REWARDS.objectives.perObjectiveEssence + REWARDS.objectives.allCompleteEssence;
        weeklyPoints += 3 * REWARDS.objectives.weeklyPointsPerObjective;
      }
      // Expedition (short) when unlocked
      if (stage >= 3 && rng.chance(profile.expeditionChance)) {
        const won = rng.chance(0.7);
        essence += 5 * REWARDS.expedition.essencePerNode + (won ? REWARDS.expedition.completionEssence.short : 0);
        if (won) fragments += REWARDS.expedition.completionFragments.short;
        addXp(5 * REWARDS.expedition.xpPerNode);
      }
      // Tower
      if (stage >= 5) {
        let floors = Math.floor(profile.towerFloorsPerDay) + (rng.chance(profile.towerFloorsPerDay % 1) ? 1 : 0);
        while (floors-- > 0 && DIFFICULTY.towerLevel(tower + 1) <= resonance + 2) {
          tower++;
          essence += REWARDS.tower.essencePerFloor + tower * 2;
          if (tower % REWARDS.tower.milestoneEvery === 0) {
            essence += REWARDS.tower.milestoneEssence;
            fragments += REWARDS.tower.milestoneFragments;
          }
        }
      }
      // Weekly track (reset every 7 days)
      REWARDS.weekly.milestones.forEach((m, i) => {
        if (weeklyPoints >= m && !weeklyClaimed.has(i)) {
          weeklyClaimed.add(i);
          essence += REWARDS.weekly.essence[i] ?? 0;
          fragments += REWARDS.weekly.fragments[i] ?? 0;
        }
      });
      // Spending policy: resonance up to what the next stage needs (+1), then summons.
      const cap = Math.min(ECONOMY.resonanceMax, level + ECONOMY.resonanceCapOffset);
      const ch = Math.floor(stage / 8) + 1;
      const idx = (stage % 8) + 1;
      const need = stage < TOTAL_STAGES ? DIFFICULTY.campaignLevel(ch, idx) + 1 : DIFFICULTY.towerLevel(tower + 1);
      while (resonance < Math.min(cap, need) && essence >= resonanceCost(resonance)) {
        essence -= resonanceCost(resonance);
        resonance++;
      }
      for (let i = 0; i < freeTickets; i++) newHero = pull(day) || newHero;
      while (essence >= SUMMON.costSingle && owned.size < HEROES.length) {
        essence -= SUMMON.costSingle;
        newHero = pull(day) || newHero;
      }
      // Crafting: the wish first, otherwise the cheapest missing hero if fragments are plentiful.
      const missing = HEROES.filter((h) => !owned.has(h.id));
      if (wish && fragments >= CRAFT_COST[byId[wish]!.rarity]) {
        fragments -= CRAFT_COST[byId[wish]!.rarity];
        t.crafted++;
        newHero = gain(wish, day) || newHero;
      } else if (missing.length) {
        const cheapest = missing.sort((a, b) => CRAFT_COST[a.rarity] - CRAFT_COST[b.rarity])[0]!;
        if (fragments >= CRAFT_COST[cheapest.rarity] * 2) {
          fragments -= CRAFT_COST[cheapest.rarity];
          t.crafted++;
          newHero = gain(cheapest.id, day) || newHero;
        }
      }
      // Cosmetics (Atelier des apparences): bought once the collection is complete.
      if (owned.size === HEROES.length) {
        for (const c of COSMETIC_LIST) {
          if (cosmeticsOwned.has(c.id) || (!c.price.essence && !c.price.fragments)) continue;
          if (essence >= (c.price.essence ?? 0) && fragments >= (c.price.fragments ?? 0)) {
            essence -= c.price.essence ?? 0;
            fragments -= c.price.fragments ?? 0;
            cosmeticsOwned.add(c.id);
          }
        }
      }
      // Collection milestones
      REWARDS.collection.milestones.forEach((m, i) => {
        if (owned.size >= m && !claimedMilestones.has(i)) {
          claimedMilestones.add(i);
          essence += REWARDS.collection.essence[i] ?? 0;
          fragments += REWARDS.collection.fragments[i] ?? 0;
        }
      });
      if (owned.size < HEROES.length) {
        drought = newHero ? 0 : drought + 1;
        t.longestDrought = Math.max(t.longestDrought, drought);
      }
    }
    if (day % 7 === 0) {
      weeklyPoints = 0;
      weeklyClaimed.clear();
    }
    t.ownedByDay.push(owned.size);
    t.essenceByDay.push(essence);
    t.fragmentsByDay.push(fragments);
    t.resonanceByDay.push(resonance);
    if (day === 30) for (const id of ids) t.heroByDay30[id] = owned.has(id);
  }
  return t;
}

function summarise(profile: Profile, list: Trajectory[]) {
  const dayMetric = (sel: (t: Trajectory) => number[], d: number) => {
    const v = list.map((t) => sel(t)[d - 1]!);
    return { mean: r2(mean(v)), p10: pct(v, 10), median: pct(v, 50), p90: pct(v, 90) };
  };
  const timeTo = (sel: (t: Trajectory) => number | null) => {
    const v = list.map(sel);
    const reached = v.filter((x): x is number => x !== null);
    return {
      reachedShare: r2(reached.length / v.length),
      p10: reached.length ? pct(reached, 10) : null,
      median: reached.length >= v.length / 2 ? pct(v.map((x) => x ?? Infinity), 50) : null,
      p90: reached.length >= v.length * 0.9 ? pct(v.map((x) => x ?? Infinity), 90) : null,
    };
  };
  const totalPulls = list.reduce((s, t) => s + t.pulls, 0);
  const totalDup = list.reduce((s, t) => s + t.dupBeforeComplete, 0);
  const pullsBefore = list.reduce((s, t) => s + t.pullsBeforeComplete, 0);
  return {
    profile: profile.id,
    assumptions: profile,
    trajectories: list.length,
    collection: Object.fromEntries(SNAP_DAYS.map((d) => [`day${d}`, dayMetric((t) => t.ownedByDay, d)])),
    essenceUnspent: Object.fromEntries([30, 90, 180, HORIZON].map((d) => [`day${d}`, dayMetric((t) => t.essenceByDay, d)])),
    fragmentsUnspent: Object.fromEntries([30, 90, 180, HORIZON].map((d) => [`day${d}`, dayMetric((t) => t.fragmentsByDay, d)])),
    resonance: Object.fromEntries([7, 30, 90, 180].map((d) => [`day${d}`, dayMetric((t) => t.resonanceByDay, d)])),
    timeToFirstLegendary: timeTo((t) => t.firstLegendary),
    timeToChosenHero: timeTo((t) => t.chosenHeroDay),
    timeToFirstFullFactionSynergy: timeTo((t) => t.firstFullSynergy),
    timeToCompleteFaction: Object.fromEntries(FACTIONS.map((f) => [f, timeTo((t) => t.factionComplete[f] ?? null)])),
    timeToFullCollection: timeTo((t) => t.completeDay),
    pullsPerPlayer: { mean: r2(totalPulls / list.length) },
    /** Share of duplicates among pulls made while the collection was incomplete. */
    duplicateRate: r2(totalDup / Math.max(1, pullsBefore)),
    pullsBeforeComplete: r2(pullsBefore / list.length),
    pityActivationPerPull: {
      epic: r4(list.reduce((s, t) => s + t.pity.epic, 0) / Math.max(1, totalPulls)),
      legendary: r4(list.reduce((s, t) => s + t.pity.legendary, 0) / Math.max(1, totalPulls)),
      mythic: r4(list.reduce((s, t) => s + t.pity.mythic, 0) / Math.max(1, totalPulls)),
    },
    craftedPerPlayer: r2(mean(list.map((t) => t.crafted))),
    bottleneckProbability: {
      droughtOver7PlayDays: r2(list.filter((t) => t.longestDrought > 7).length / list.length),
      droughtOver14PlayDays: r2(list.filter((t) => t.longestDrought > 14).length / list.length),
    },
    ownedAtDay30Probability: Object.fromEntries(ids.map((id) => [id, r2(list.filter((t) => t.heroByDay30[id]).length / list.length)])),
  };
}

// ═══════════════════════════ Run ═══════════════════════════

const t0 = Date.now();
if (!validateRates()) throw new Error('Summon rates do not sum to 100 %');
const combat = runCombat();
const tCombat = Date.now() - t0;
if (COMBAT_ONLY) {
  const hs = Object.entries(combat.heroWinRate).sort((a, b) => b[1].winRate - a[1].winRate);
  console.log(JSON.stringify({ actions: combat.actions, draw: combat.drawRate, sideA: combat.sideAWinRate, mono: combat.monoVsMixed, low: combat.rarity, syn: combat.synergyCountWinRate, factions: combat.factionWinRate }, null, 0));
  console.log(hs.map(([k, v]) => `${k}:${v.winRate}`).join(' '));
  process.exit(0);
}
const economy = PROFILES.map((p) => summarise(p, Array.from({ length: TRAJECTORIES }, (_, i) => simulatePlayer(p, i))));
const elapsed = Date.now() - t0;

const report = {
  generatedBy: 'scripts/simulate.ts',
  deterministic: true,
  quick: QUICK,
  horizonDays: HORIZON,
  trajectoriesPerProfile: TRAJECTORIES,
  totalTrajectories: TRAJECTORIES * PROFILES.length,
  config: { rates: SUMMON.rates, pity: SUMMON.pity, duplicateFragments: DUPLICATE_FRAGMENTS, craftCost: CRAFT_COST },
  combat,
  economy,
  runtimeMs: { combat: tCombat, total: elapsed },
  disclaimer: 'Simulated engagement profiles are assumptions, not player data.',
};
writeFileSync(join(OUT, 'simulation-report.json'), JSON.stringify(report, null, 2));

// CSVs
const csvDays = ['profile,day,owned_mean,owned_p10,owned_median,owned_p90,essence_median,fragments_median,resonance_median'];
for (const e of economy) {
  for (const d of SNAP_DAYS) {
    const c = e.collection[`day${d}`]!;
    const ess = e.essenceUnspent[`day${Math.min(d, 30) === d ? 30 : d}`] ?? e.essenceUnspent.day30!;
    const fr = e.fragmentsUnspent[`day${Math.min(d, 30) === d ? 30 : d}`] ?? e.fragmentsUnspent.day30!;
    const res = e.resonance[`day${d}`] ?? e.resonance.day180!;
    csvDays.push([e.profile, d, c.mean, c.p10, c.median, c.p90, ess.median, fr.median, res.median].join(','));
  }
}
writeFileSync(join(OUT, 'economy-collection.csv'), csvDays.join('\n') + '\n');
const csvHeroes = ['hero,rarity,faction,role,picks,win_rate,owned_day30_casual,owned_day30_regular,owned_day30_engaged'];
for (const id of ids) {
  const d = byId[id]!;
  const w = combat.heroWinRate[id]!;
  csvHeroes.push([id, d.rarity, d.faction, d.role, w.picks, w.winRate, ...['casual', 'regular', 'engaged'].map((p) => economy.find((e) => e.profile === p)!.ownedAtDay30Probability[id])].join(','));
}
writeFileSync(join(OUT, 'combat-heroes.csv'), csvHeroes.join('\n') + '\n');

// Markdown summary inserted into BALANCING.md
const md: string[] = [];
md.push(`_Généré par \`npm run simulate\` — ${TRAJECTORIES.toLocaleString('fr-FR')} trajectoires par profil (${(TRAJECTORIES * PROFILES.length).toLocaleString('fr-FR')} au total), horizon ${HORIZON} jours, ${COMBAT_BATTLES} combats. Profils = hypothèses, pas des données réelles._`);
md.push('');
md.push('### Combat (niveau 10, équipes aléatoires valides)');
md.push('');
md.push(`- Actions par combat : p10 ${combat.actions.p10} · médiane ${combat.actions.median} · p90 ${combat.actions.p90} (≈ ${combat.estSecondsAtX1.median} s médian à ×1, ${combat.estSecondsAtX1.p90} s p90)`);
md.push(`- Taux d’égalité (limite de temps) : ${(combat.drawRate * 100).toFixed(1)} %`);
md.push(`- Équipes mono-faction (4+) : ${(combat.monoVsMixed.monoWinRate * 100).toFixed(1)} % de victoires contre des équipes aléatoires, ${(combat.monoVsMixed.monoVsSynergisedMixed * 100).toFixed(1)} % contre des équipes mixtes synergisées (≥ 4 synergies actives, ≤ 2 héros par faction)`);
md.push(`- Rareté — équipes aléatoires Commun/Rare contre équipes aléatoires avec 2 Légendaires/Mythiques : ${(combat.rarity.randomLowVsHigh.lowWinRate * 100).toFixed(1)} % de victoires ; meilleures équipes Commun/Rare contre meilleures équipes avec Légendaires (recherche, ${combat.rarity.bestLowVsBestHigh.battles} combats) : ${(combat.rarity.bestLowVsBestHigh.lowWinRate * 100).toFixed(1)} %`);
md.push(`- Meilleure équipe Commun/Rare trouvée : ${combat.rarity.bestLowVsBestHigh.bestLow[0]!.join(', ')}`);
md.push(`- Victoires selon le nombre de synergies actives : ${Object.entries(combat.synergyCountWinRate).sort().map(([k, v]) => `${k} → ${(v.winRate * 100).toFixed(0)} %`).join(' · ')}`);
md.push('');
md.push('| Faction (≥ 2 héros) | Équipes | Victoires |');
md.push('|---|---:|---:|');
for (const [f, v] of Object.entries(combat.factionWinRate)) md.push(`| ${f} | ${v.teams} | ${(v.winRate * 100).toFixed(1)} % |`);
md.push('');
const sortedHeroes = Object.entries(combat.heroWinRate).sort((a, b) => b[1].winRate - a[1].winRate);
md.push(`Héros — taux de victoire min/max : ${sortedHeroes.at(-1)![0]} ${(sortedHeroes.at(-1)![1].winRate * 100).toFixed(1)} % → ${sortedHeroes[0]![0]} ${(sortedHeroes[0]![1].winRate * 100).toFixed(1)} % (détail : \`balancing/output/combat-heroes.csv\`).`);
md.push('');
md.push('### Économie & collection');
md.push('');
md.push('| Profil | J1 | J7 | J14 | J30 | J90 | 1er Légendaire (médiane, j) | Héros choisi (médiane, j) | 1re faction complète à 4 (médiane, j) | Collection complète (médiane, j) | Doublons | Garantie Épique / Lég. / Myth. par tirage |');
md.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
for (const e of economy) {
  const c = e.collection;
  const fmt = (x: { median: number | null; reachedShare: number }) => (x.median === null ? `> ${HORIZON} (${(x.reachedShare * 100).toFixed(0)} % atteint)` : String(x.median));
  md.push(
    `| ${e.profile} | ${c.day1!.median} | ${c.day7!.median} | ${c.day14!.median} | ${c.day30!.median} | ${c.day90!.median} | ${fmt(e.timeToFirstLegendary)} | ${fmt(e.timeToChosenHero)} | ${fmt(e.timeToFirstFullFactionSynergy)} | ${fmt(e.timeToFullCollection)} | ${(e.duplicateRate * 100).toFixed(0)} % | ${(e.pityActivationPerPull.epic * 100).toFixed(2)} / ${(e.pityActivationPerPull.legendary * 100).toFixed(2)} / ${(e.pityActivationPerPull.mythic * 100).toFixed(2)} % |`,
  );
}
md.push('');
md.push('| Profil | Essence non dépensée J30 / J180 (médiane) | Fragments J30 / J180 (médiane) | Résonance J30 (médiane) | Sécheresse > 7 jours joués | Héros forgés (moy.) |');
md.push('|---|---:|---:|---:|---:|---:|');
for (const e of economy) {
  md.push(
    `| ${e.profile} | ${e.essenceUnspent.day30!.median} / ${e.essenceUnspent.day180!.median} | ${e.fragmentsUnspent.day30!.median} / ${e.fragmentsUnspent.day180!.median} | ${e.resonance.day30!.median} | ${(e.bottleneckProbability.droughtOver7PlayDays * 100).toFixed(1)} % | ${e.craftedPerPlayer} |`,
  );
}
md.push('');
md.push(`Temps de calcul : ${(elapsed / 1000).toFixed(1)} s.`);

const balancingPath = join(ROOT, 'BALANCING.md');
try {
  const doc = readFileSync(balancingPath, 'utf8');
  const start = '<!-- SIMULATION:START -->';
  const end = '<!-- SIMULATION:END -->';
  if (doc.includes(start) && doc.includes(end)) {
    const next = doc.slice(0, doc.indexOf(start) + start.length) + '\n' + md.join('\n') + '\n' + doc.slice(doc.indexOf(end));
    writeFileSync(balancingPath, next);
  }
} catch {
  /* BALANCING.md not present yet */
}
writeFileSync(join(OUT, 'summary.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
