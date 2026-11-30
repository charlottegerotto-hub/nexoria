/**
 * Privacy-conscious analytics abstraction.
 * - Nothing is ever sent anywhere in the MVP. Events are stored locally only with consent.
 * - A future consent-based provider can implement AnalyticsSink.
 * - No personal data: event names + small anonymous props only.
 */
import type { SaveData } from '../save/schema';

export type AnalyticsEventName =
  | 'tutorial_started'
  | 'tutorial_completed'
  | 'tutorial_skipped'
  | 'first_battle_completed'
  | 'first_summon_completed'
  | 'first_rare_obtained'
  | 'first_legendary_obtained'
  | 'team_changed'
  | 'daily_started'
  | 'daily_completed'
  | 'session_started'
  | 'session_ended'
  | 'achievement_unlocked'
  | 'share_triggered'
  | 'battle_completed';

export interface AnalyticsSink {
  send(name: AnalyticsEventName, props?: Record<string, string | number | boolean>): void;
}

/** Local sink: appends to the save (bounded). The store calls it inside a commit. */
export function recordEventDraft(s: SaveData, name: AnalyticsEventName, props?: Record<string, string | number | boolean>, now = Date.now()): void {
  if (!s.analytics.consent) return;
  s.analytics.events.push({ name, at: now, props });
  if (s.analytics.events.length > 300) s.analytics.events = s.analytics.events.slice(-300);
}

/**
 * Measurement definitions (computed from real data only — never fabricated):
 *  D1/D7/D14/D30 retention: share of players with a session on day N after first session.
 *  Average session duration: mean(session_ended.at − session_started.at).
 *  Tutorial completion rate: tutorial_completed / tutorial_started.
 *  Daily participation: daily_started per active day.
 *  Team diversity: distinct compositions in battle_completed per player.
 * Locally we can only describe the current player's own history, e.g. days played.
 */
export function localRetentionDays(s: SaveData): { day1: boolean; day7: boolean; day14: boolean; day30: boolean } {
  const days = s.analytics.daysPlayed.slice().sort();
  const first = days[0];
  if (!first) return { day1: false, day7: false, day14: false, day30: false };
  const has = (n: number) => {
    const d = new Date(`${first}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return days.includes(d.toISOString().slice(0, 10));
  };
  return { day1: has(1), day7: has(7), day14: has(14), day30: has(30) };
}
