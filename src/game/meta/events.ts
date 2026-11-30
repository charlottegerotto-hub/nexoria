/**
 * Event scheduler — deterministic, date-based, fully offline.
 * Ethical FOMO: nothing essential is exclusive; every rotation comes back; timers are honest.
 *  - « Faction en résonance » rotates weekly (6-week cycle): +15 % stats for that faction in
 *    Expédition, Tour and Arène, and double mastery XP.
 *  - « Week-end des Anomalies » (Sat–Sun UTC): 4 anomaly choices instead of 3, +50 % éclats.
 *  - Seasons: cosmetic title on the weekly track; season themes return in later cycles.
 */
import { isWeekend, weekStart } from '../core/time';
import type { BattleModifier, FactionId } from '../types';
import { FACTIONS } from '../types';

export interface SeasonDefinition {
  id: string;
  nameKey: string;
  start: string;
  end: string;
}

export const SEASONS: SeasonDefinition[] = [
  { id: 's1', nameKey: 'season.s1.name', start: '2026-11-01', end: '2027-01-31' },
  { id: 's2', nameKey: 'season.s2.name', start: '2027-02-01', end: '2027-04-30' },
];

/** Reference Monday for the faction rotation. */
const ROTATION_EPOCH = Date.UTC(2026, 0, 5);

export function featuredFaction(date: Date | number = Date.now()): FactionId {
  const monday = weekStart(date).getTime();
  const weeks = Math.floor((monday - ROTATION_EPOCH) / (7 * 86_400_000));
  return FACTIONS[((weeks % FACTIONS.length) + FACTIONS.length) % FACTIONS.length]!;
}

export function featuredModifier(date: Date | number = Date.now()): BattleModifier {
  return { id: 'event:featured', side: 'player', filter: { faction: featuredFaction(date) }, statMods: { atkPct: 0.15, hpPct: 0.15 } };
}

export function anomalyWeekend(date: Date | number = Date.now()): boolean {
  return isWeekend(date);
}

export function currentSeason(date: Date | number = Date.now()): SeasonDefinition | null {
  const key = new Date(typeof date === 'number' ? date : date.getTime()).toISOString().slice(0, 10);
  return SEASONS.find((s) => key >= s.start && key <= s.end) ?? null;
}

export interface CalendarEntry {
  weekStart: Date;
  faction: FactionId;
  current: boolean;
}

export function upcomingCalendar(weeks = 4, now: number = Date.now()): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  const start = weekStart(now).getTime();
  for (let i = 0; i < weeks; i++) {
    const d = new Date(start + i * 7 * 86_400_000);
    out.push({ weekStart: d, faction: featuredFaction(d), current: i === 0 });
  }
  return out;
}

export function masteryMultiplier(heroFaction: FactionId, date: Date | number = Date.now()): number {
  return heroFaction === featuredFaction(date) ? 2 : 1;
}
