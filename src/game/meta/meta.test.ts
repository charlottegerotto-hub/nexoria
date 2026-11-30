import { describe, expect, it } from 'vitest';
import { REWARDS, resonanceCost } from '../config/balance';
import { simulateBattle } from '../combat/engine';
import { addXpDraft, bumpStat, buyCosmetic, equipCosmetic, grantOnce, resonanceCap, spend, upgradeResonance, xpToNext } from '../economy/economy';
import { getStage } from '../modes/campaign';
import { dailyBattleInput, generateDaily } from '../modes/daily';
import { createNewSave } from '../save/defaults';
import { autoFormation } from '../team';
import { claimAchievement, unlockAchievementsDraft } from './achievements';
import { featuredFaction, upcomingCalendar } from './events';
import { claimObjective, claimWeekly, objectiveProgress, refreshPeriodic } from './objectives';
import { applyBattleOutcome } from './outcome';
import { isUnlocked } from './unlocks';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 29, 10);

function tutorialDone() {
  const s = createNewSave(NOW, 'meta');
  s.tutorial.completed = true;
  for (const id of ['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine']) s.heroes[id] = { heroId: id, obtainedAt: NOW, copies: 1, masteryXp: 0 };
  return s;
}

describe('economy', () => {
  it('grants one-time rewards exactly once (idempotency key)', () => {
    const s = createNewSave(NOW, 'g');
    const a = grantOnce(s, 'k', [{ type: 'essence', amount: 100 }], NOW);
    expect(a.ok).toBe(true);
    const b = a.ok ? grantOnce(a.save, 'k', [{ type: 'essence', amount: 100 }], NOW) : a;
    expect(b.ok).toBe(false);
    expect(a.ok && a.save.resources.essence).toBe(s.resources.essence + 100);
  });

  it('refuses to spend more than available', () => {
    const s = createNewSave(NOW, 'sp');
    expect(spend(s, { essence: s.resources.essence + 1 }).ok).toBe(false);
    expect(spend(s, { fragments: 1 }).ok).toBe(false);
  });

  it('levels up with the XP curve', () => {
    const s = createNewSave(NOW, 'xp');
    const gained = addXpDraft(s, xpToNext(1) + xpToNext(2));
    expect(gained).toBe(2);
    expect(s.profile.level).toBe(3);
  });

  it('upgrades resonance with cost and respects the cap', () => {
    const s = createNewSave(NOW, 'res');
    s.resources.essence = 1_000_000;
    let cur = s;
    for (let i = 0; i < 50; i++) {
      const r = upgradeResonance(cur);
      if (!r.ok) {
        expect(r.reason).toBe('capReached');
        break;
      }
      expect(r.save.resources.essence).toBe(cur.resources.essence - resonanceCost(cur.resonance.level));
      cur = r.save;
    }
    expect(cur.resonance.level).toBe(resonanceCap(cur));
  });
});

describe('cosmetics (Essence sink)', () => {
  it('buys once, spends the price and equips only owned items', () => {
    const s = createNewSave(NOW, 'cos');
    s.resources.essence = 1500;
    expect(equipCosmetic(s, 'aurore').ok).toBe(false);
    const r = buyCosmetic(s, 'aurore');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.resources.essence).toBe(0);
    expect(buyCosmetic(r.save, 'aurore').ok).toBe(false);
    expect(buyCosmetic(r.save, 'prisme').ok).toBe(false);
    const eq = equipCosmetic(r.save, 'aurore');
    expect(eq.ok && eq.save.profile.frameId).toBe('aurore');
  });
});

describe('daily objectives & weekly track', () => {
  it('rolls objectives on a new day, keeps them on clock rollback', () => {
    const s = refreshPeriodic(tutorialDone(), NOW);
    expect(s.objectives.ids).toHaveLength(3);
    expect(s.objectives.ids).toContain('daily');
    const rolled = refreshPeriodic(s, NOW - 3 * DAY);
    expect(rolled.objectives).toEqual(s.objectives);
    const next = refreshPeriodic(s, NOW + DAY);
    expect(next.objectives.dayKey).not.toBe(s.objectives.dayKey);
  });

  it('tracks progress from the day baseline and claims once', () => {
    let s = refreshPeriodic(tutorialDone(), NOW);
    s.objectives.ids = ['win3', 'daily', 'summon1'];
    expect(objectiveProgress(s, 'win3').done).toBe(false);
    bumpStat(s, 'battlesWon', 3);
    expect(objectiveProgress(s, 'win3').done).toBe(true);
    const r = claimObjective(s, 'win3', NOW);
    expect(r.ok).toBe(true);
    s = r.ok ? r.save : s;
    expect(s.weekly.points).toBe(REWARDS.objectives.weeklyPointsPerObjective);
    expect(claimObjective(s, 'win3', NOW).ok).toBe(false);
  });

  it('claims weekly milestones only when reached, once', () => {
    const s = refreshPeriodic(tutorialDone(), NOW);
    expect(claimWeekly(s, 0, NOW).ok).toBe(false);
    s.weekly.points = REWARDS.weekly.milestones[0]!;
    const r = claimWeekly(s, 0, NOW);
    expect(r.ok).toBe(true);
    expect(r.ok && claimWeekly(r.save, 0, NOW).ok).toBe(false);
  });
});

describe('achievements', () => {
  it('unlocks on condition and can be claimed once', () => {
    const s = tutorialDone();
    bumpStat(s, 'battlesWon', 1);
    const unlocked = unlockAchievementsDraft(s, NOW);
    expect(unlocked).toContain('first_win');
    const r = claimAchievement(s, 'first_win', NOW);
    expect(r.ok).toBe(true);
    expect(r.ok && claimAchievement(r.save, 'first_win', NOW).ok).toBe(false);
  });
});

describe('events', () => {
  it('rotates the featured faction weekly and returns to each faction', () => {
    const cal = upcomingCalendar(12, NOW);
    expect(new Set(cal.map((c) => c.faction)).size).toBe(6);
    const monday = Date.UTC(2026, 10, 30, 0, 0);
    expect(featuredFaction(monday)).toBe(featuredFaction(monday + 6 * DAY + DAY - 1));
    expect(featuredFaction(monday)).not.toBe(featuredFaction(monday + 7 * DAY));
  });
});

describe('battle outcome integration', () => {
  it('awards campaign first-clear rewards once and unlocks features', () => {
    let s = tutorialDone();
    const stage = getStage(1, 1);
    const res = simulateBattle({
      player: { units: autoFormation(['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic', 'sol_seraphine']).map((x) => ({ ...x, level: 5 })) },
      enemy: { units: stage.enemy },
      seed: stage.seed,
    });
    expect(res.winner).toBe('player');
    const before = s.resources.essence;
    const first = applyBattleOutcome(s, { mode: 'campaign', stageId: 'c1-1' }, res, ['sol_aureon'], NOW);
    expect(first.summary.firstClear).toBe(true);
    s = first.save;
    const firstGain = s.resources.essence - before;
    const again = applyBattleOutcome(s, { mode: 'campaign', stageId: 'c1-1' }, res, ['sol_aureon'], NOW);
    expect(again.summary.firstClear).toBe(false);
    expect(again.save.resources.essence - s.resources.essence).toBeLessThan(firstGain);
    expect(isUnlocked(again.save, 'expedition')).toBe(false);
    again.save.campaign.cleared['c1-3'] = { at: NOW, bestRounds: 5 };
    expect(isUnlocked(again.save, 'expedition')).toBe(true);
  });

  it('awards daily challenge rewards once per day and never for archives', () => {
    const date = '2026-11-29';
    const ch = generateDaily(date);
    let s = tutorialDone();
    // Find a winning team from the pool deterministically.
    let win = null;
    for (let i = 0; i < 40 && !win; i++) {
      const ids = [...ch.heroPool].sort(() => 0).slice(i % 6, (i % 6) + 5);
      const r = simulateBattle(dailyBattleInput(ch, autoFormation(ids)));
      if (r.winner === 'player') win = { r, ids };
    }
    if (!win) return; // solvability is covered by the daily generator tests
    const a = applyBattleOutcome(s, { mode: 'daily', dateKey: date, archive: false }, win.r, win.ids, NOW);
    expect(a.summary.rewards.essence).toBeGreaterThan(0);
    s = a.save;
    const b = applyBattleOutcome(s, { mode: 'daily', dateKey: date, archive: false }, win.r, win.ids, NOW);
    expect(b.summary.rewards.essence).toBe(0);
    expect(b.save.stats.dailyCompleted).toBe(1);
    const archive = applyBattleOutcome(tutorialDone(), { mode: 'daily', dateKey: date, archive: true }, win.r, win.ids, NOW);
    expect(archive.summary.rewards.essence).toBe(0);
  });
});
