/** Faction visual identity and metadata. Text in i18n under faction.<id>.* */
import type { FactionId, HeroRarity, HeroRole } from '../types';

export interface FactionVisual {
  id: FactionId;
  color: string;
  colorDeep: string;
  glyph: 'sun' | 'eye' | 'leaf' | 'gear' | 'flame' | 'hourglass';
}

export const FACTION_VISUALS: Record<FactionId, FactionVisual> = {
  solariens: { id: 'solariens', color: '#F4C95D', colorDeep: '#7a5510', glyph: 'sun' },
  abyssaux: { id: 'abyssaux', color: '#A970FF', colorDeep: '#3a1670', glyph: 'eye' },
  sylvains: { id: 'sylvains', color: '#5BD18B', colorDeep: '#14502e', glyph: 'leaf' },
  forges: { id: 'forges', color: '#43C6E0', colorDeep: '#0f4656', glyph: 'gear' },
  primordiaux: { id: 'primordiaux', color: '#FF6B3D', colorDeep: '#6b1d06', glyph: 'flame' },
  chroniques: { id: 'chroniques', color: '#FF7EC2', colorDeep: '#6a1446', glyph: 'hourglass' },
};

export const RARITY_VISUALS: Record<HeroRarity, { color: string; pips: number }> = {
  common: { color: '#A8B0C2', pips: 1 },
  rare: { color: '#4FA3FF', pips: 2 },
  epic: { color: '#B46CFF', pips: 3 },
  legendary: { color: '#FFB547', pips: 4 },
  mythic: { color: '#FF5FA2', pips: 5 },
};

export const ROLE_GLYPH: Record<HeroRole, string> = {
  tank: 'shield',
  fighter: 'sword',
  assassin: 'dagger',
  mage: 'orb',
  support: 'cross',
  controller: 'chain',
};
