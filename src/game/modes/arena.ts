/**
 * Arène d'entraînement — battles against AI-generated teams.
 * Opponents are ALWAYS labelled as AI; no fake player names or fabricated activity.
 * The interface (ArenaOpponentSource) is designed so a future server-authoritative
 * asynchronous PvP backend can provide real defensive teams.
 */
import { ECONOMY } from '../config/balance';
import { Rng } from '../core/rng';
import { generateFormation } from '../procgen/formation';
import type { CombatantSpec } from '../combat/types';
import type { SaveData } from '../save/schema';

export type ArenaDifficulty = 'easy' | 'normal' | 'hard';

export interface ArenaOpponent {
  id: string;
  isAI: true;
  difficulty: ArenaDifficulty;
  /** Generated codename, e.g. « Simulacre Ν-12 ». Never presented as a player. */
  codename: string;
  level: number;
  enemy: CombatantSpec[];
  seed: string;
  ratingGain: number;
  ratingLoss: number;
}

export interface ArenaOpponentSource {
  getOpponents(save: SaveData, day: string): ArenaOpponent[];
}

const GREEK = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η', 'Θ', 'Κ', 'Λ', 'Μ', 'Ν', 'Ξ', 'Σ', 'Φ', 'Ω'];
const OFFSETS: Record<ArenaDifficulty, number> = { easy: -2, normal: 0, hard: 3 };

export const localArenaSource: ArenaOpponentSource = {
  getOpponents(save, day) {
    const round = save.arena.wins + save.arena.losses;
    const rng = new Rng(`arena:${save.seed}:${day}:${round}`);
    return (['easy', 'normal', 'hard'] as ArenaDifficulty[]).map((difficulty, i) => {
      const level = Math.max(1, save.resonance.level + OFFSETS[difficulty]);
      return {
        id: `arena-${day}-${round}-${i}`,
        isAI: true as const,
        difficulty,
        codename: `${rng.pick(GREEK)}-${rng.int(10, 99)}`,
        level,
        enemy: generateFormation(rng, { level, size: 5, factionBias: rng.chance(0.5) ? null : undefined, budget: 1 }),
        seed: `arena:${save.seed}:${day}:${round}:${i}`,
        ratingGain: difficulty === 'easy' ? 8 : difficulty === 'normal' ? 15 : 25,
        ratingLoss: difficulty === 'easy' ? 12 : difficulty === 'normal' ? 10 : 6,
      };
    });
  },
};

export function arenaRewardAvailable(save: SaveData, day: string): boolean {
  const used = save.arena.dayKey === day ? save.arena.rewardedToday : 0;
  return used < ECONOMY.arenaRewardedWinsPerDay;
}
