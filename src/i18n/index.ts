/**
 * Lightweight localisation layer. fr-FR is the default and reference locale.
 * - Centralised dictionaries (no player-facing strings in components).
 * - Plurals through Intl.PluralRules ({ one, other } entries, keyed by `count`).
 * - Locale-aware number/date formatting through Intl.
 * - Missing keys fall back to fr-FR; a unit test guarantees fr-FR completeness.
 */
import { fr } from './fr-FR';
import { en } from './en-US';

export type Entry = string | { zero?: string; one: string; other: string };
export type Dictionary = Record<string, Entry>;
export type Locale = 'fr-FR' | 'en-US';

const DICTIONARIES: Record<Locale, Dictionary> = { 'fr-FR': fr, 'en-US': en };

let locale: Locale = 'fr-FR';
let numberFmt = new Intl.NumberFormat(locale);
let pluralRules = new Intl.PluralRules(locale);

export function setLocale(next: Locale): void {
  locale = next;
  numberFmt = new Intl.NumberFormat(locale);
  pluralRules = new Intl.PluralRules(locale);
  if (typeof document !== 'undefined') document.documentElement.lang = locale.slice(0, 2);
}

export function getLocale(): Locale {
  return locale;
}

export type Params = Record<string, string | number>;

function resolve(key: string): Entry | undefined {
  return DICTIONARIES[locale][key] ?? fr[key];
}

export function hasKey(key: string): boolean {
  return resolve(key) !== undefined;
}

export function t(key: string, params?: Params): string {
  const entry = resolve(key);
  if (entry === undefined) {
    if (import.meta.env?.DEV) console.warn(`[i18n] missing key: ${key}`);
    return '…';
  }
  let template: string;
  if (typeof entry === 'string') template = entry;
  else {
    const count = Number(params?.count ?? 0);
    template = count === 0 && entry.zero ? entry.zero : pluralRules.select(count) === 'one' ? entry.one : entry.other;
  }
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const v = params[name];
    if (v === undefined) return '';
    return typeof v === 'number' ? numberFmt.format(v) : v;
  });
}

export function formatNumber(n: number, digits = 0): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
}

/** 0.15 → « 15 % » (French spacing handled by Intl). */
export function formatPercent(fraction: number, digits = 0): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: digits }).format(fraction);
}

export function formatDate(date: Date | number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }): string {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...opts }).format(date);
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? t('time.hm', { h, m: String(m).padStart(2, '0') }) : t('time.m', { m });
}

export function allKeys(l: Locale = 'fr-FR'): string[] {
  return Object.keys(DICTIONARIES[l]);
}

export { fr };
