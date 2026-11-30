/** Progressive feature unlocking — avoids overwhelming new players. */
import type { SaveData } from '../save/schema';

export type Feature = 'summon' | 'daily' | 'campaign' | 'expedition' | 'tower' | 'arena' | 'forge' | 'objectives';

export const FEATURE_REQUIREMENT: Record<Feature, { stage?: string; tutorial?: boolean }> = {
  campaign: {},
  summon: { tutorial: true },
  daily: { tutorial: true },
  objectives: { tutorial: true },
  forge: { tutorial: true },
  expedition: { stage: 'c1-3' },
  tower: { stage: 'c1-5' },
  arena: { stage: 'c1-8' },
};

export function isUnlocked(save: SaveData, feature: Feature): boolean {
  const req = FEATURE_REQUIREMENT[feature];
  if (req.tutorial && !save.tutorial.completed) return false;
  if (req.stage && !save.campaign.cleared[req.stage]) return false;
  return true;
}
