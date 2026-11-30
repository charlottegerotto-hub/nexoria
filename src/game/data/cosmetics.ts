/**
 * Purely cosmetic unlocks — the long-term Essence sink once the collection is complete.
 * They never affect combat. Prices live here and are listed in BALANCING.md.
 */
export type CosmeticKind = 'frame' | 'portal';

export interface CosmeticDefinition {
  id: string;
  kind: CosmeticKind;
  nameKey: string;
  price: { essence?: number; fragments?: number };
  /** Colours used by the UI (frame ring gradient or portal palette). */
  colors: [string, string, string];
  animated?: boolean;
}

function c(id: string, kind: CosmeticKind, price: CosmeticDefinition['price'], colors: [string, string, string], animated = false): CosmeticDefinition {
  return { id, kind, nameKey: `cosmetic.${id}`, price, colors, animated };
}

export const COSMETIC_LIST: CosmeticDefinition[] = [
  c('default', 'frame', {}, ['#f4c95d', '#f4c95d', '#b8862a']),
  c('aurore', 'frame', { essence: 1500 }, ['#fff2c2', '#f4c95d', '#ff9f43']),
  c('neant', 'frame', { essence: 1500 }, ['#d9a8ff', '#a970ff', '#3a1670']),
  c('sylve', 'frame', { essence: 1500 }, ['#c8f7d8', '#5bd18b', '#14502e']),
  c('forge', 'frame', { essence: 1500 }, ['#c9f4ff', '#43c6e0', '#0f4656']),
  c('braise', 'frame', { essence: 1500 }, ['#ffd0b5', '#ff6b3d', '#6b1d06']),
  c('sablier', 'frame', { essence: 1500 }, ['#ffd6ee', '#ff7ec2', '#6a1446']),
  c('eclat', 'frame', { fragments: 300 }, ['#e6fbff', '#5ee1ff', '#a9f1ff']),
  c('prisme', 'frame', { essence: 6000 }, ['#ff5fa2', '#5ee1ff', '#f4c95d'], true),
  c('portal_classique', 'portal', {}, ['#f4c95d', '#5ee1ff', '#8f7cff']),
  c('portal_abysse', 'portal', { essence: 3000 }, ['#a970ff', '#43e0c0', '#3a1670']),
  c('portal_solaire', 'portal', { essence: 3000 }, ['#fff6d6', '#ffb547', '#ff6b3d']),
];

export const COSMETICS: Record<string, CosmeticDefinition> = Object.fromEntries(COSMETIC_LIST.map((x) => [x.id, x]));

export const DEFAULT_FRAME = 'default';
export const DEFAULT_PORTAL = 'portal_classique';

export function isFree(def: CosmeticDefinition): boolean {
  return !def.price.essence && !def.price.fragments;
}
