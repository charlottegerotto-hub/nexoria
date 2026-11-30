/** UTC-based calendar helpers. Daily content is keyed by UTC date so every player shares it. */

export function dayKey(date: Date | number = Date.now()): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

export function parseDayKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(key: string, delta: number): string {
  const d = parseDayKey(key);
  d.setUTCDate(d.getUTCDate() + delta);
  return dayKey(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDayKey(b).getTime() - parseDayKey(a).getTime()) / 86_400_000);
}

/** ISO-8601 week key, e.g. 2026-W48 (UTC). */
export function weekKey(date: Date | number = Date.now()): string {
  const d = new Date(typeof date === 'number' ? date : date.getTime());
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Monday 00:00 UTC of the week containing date. */
export function weekStart(date: Date | number = Date.now()): Date {
  const d = new Date(typeof date === 'number' ? date : date.getTime());
  const day = d.getUTCDay() || 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (day - 1)));
}

export function msUntilNextUtcDay(now: number = Date.now()): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return next - now;
}

export function isWeekend(date: Date | number = Date.now()): boolean {
  const d = new Date(typeof date === 'number' ? date : date.getTime());
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}
