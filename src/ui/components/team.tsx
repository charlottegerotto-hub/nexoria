import { useState, type CSSProperties, type ReactNode } from 'react';
import { computeSynergies } from '../../game/combat/synergies';
import type { CombatantSpec } from '../../game/combat/types';
import { FACTION_VISUALS, RARITY_VISUALS } from '../../game/data/factions';
import { ALL_UNITS } from '../../game/data/heroes';
import { SYNERGIES } from '../../game/data/synergies';
import { SLOTS, type FactionId, type Slot, type TraitId } from '../../game/types';
import { describeTier } from '../../i18n/describe';
import { t } from '../../i18n';
import { UnitPortrait } from './common';
import { FactionGlyph, IconCrown, IconSpark, IconStar, IconSun, RoleGlyph } from './Icons';

const TRAIT_COLOR: Record<TraitId, string> = {
  gardiens: '#9fb4ff',
  arcanistes: '#d9a8ff',
  invocateurs: '#7ef0b4',
  executeurs: '#ff8d9c',
  alchimistes: '#b6f26b',
  chronomanciens: '#ffb3e0',
  elementalistes: '#ffb36b',
};

export function TraitGlyph({ trait, size = 20 }: { trait: TraitId; size?: number }) {
  const c = TRAIT_COLOR[trait];
  switch (trait) {
    case 'gardiens':
      return <RoleGlyph role="tank" size={size} color={c} />;
    case 'arcanistes':
      return <IconStar size={size} style={{ color: c }} />;
    case 'invocateurs':
      return <IconSpark size={size} style={{ color: c }} />;
    case 'executeurs':
      return <RoleGlyph role="assassin" size={size} color={c} />;
    case 'alchimistes':
      return <RoleGlyph role="mage" size={size} color={c} />;
    case 'chronomanciens':
      return <FactionGlyph faction="chroniques" size={size} color={c} />;
    case 'elementalistes':
      return <IconSun size={size} style={{ color: c }} />;
  }
}

export function synergyColor(id: string): string {
  const syn = SYNERGIES[id];
  if (!syn) return '#fff';
  return syn.kind === 'faction' ? FACTION_VISUALS[syn.key as FactionId].color : TRAIT_COLOR[syn.key as TraitId];
}

export function SynergyIcon({ id }: { id: string }) {
  const syn = SYNERGIES[id];
  if (!syn) return null;
  return syn.kind === 'faction' ? <FactionGlyph faction={syn.key as FactionId} size={22} /> : <TraitGlyph trait={syn.key as TraitId} size={22} />;
}

export function SynergyPanel({ heroIds, showInactive = true, compact }: { heroIds: string[]; showInactive?: boolean; compact?: boolean }) {
  const list = computeSynergies(heroIds).filter((s) => showInactive || s.tierIndex >= 0);
  const [open, setOpen] = useState<string | null>(null);
  if (list.length === 0) return <p className="dim small">{t('team.noSynergy')}</p>;
  if (!list.some((s) => s.tierIndex >= 0) && !showInactive) return <p className="dim small">{t('team.noSynergy')}</p>;
  return (
    <div className="list" aria-live="polite">
      {list.map((s) => {
        const def = SYNERGIES[s.synergyId]!;
        const on = s.tierIndex >= 0;
        const shownTier = def.tiers[Math.max(0, s.tierIndex)]!;
        const expanded = open === s.synergyId || (!compact && on);
        return (
          <button
            type="button"
            key={s.synergyId}
            className={`synergy ${on ? 'on' : ''}`}
            style={{ '--sc': synergyColor(s.synergyId), textAlign: 'left', width: '100%', color: 'inherit' } as CSSProperties}
            onClick={() => setOpen(open === s.synergyId ? null : s.synergyId)}
            aria-expanded={expanded}
          >
            <span className="icon">
              <SynergyIcon id={s.synergyId} />
            </span>
            <span className="grow stack" style={{ gap: 4 }}>
              <span className="spread">
                <span className="bold">{t(def.nameKey)}</span>
                <span className="tier-pips">
                  {def.tiers.map((tier, i) => (
                    <span key={i} className={i <= s.tierIndex ? 'on' : ''} aria-label={t('synergy.tierLabel', { count: tier.count })}>
                      {tier.count}
                    </span>
                  ))}
                </span>
              </span>
              <span className="tiny dim">
                {on ? t('synergy.active') : t('synergy.inactive')} · {s.count}/{s.nextCount ?? def.tiers[def.tiers.length - 1]!.count}
                {s.nextCount ? ` · ${t('synergy.next', { count: s.nextCount })}` : ` · ${t('synergy.max')}`}
              </span>
              {expanded && (
                <span className="small" style={{ display: 'block' }}>
                  {(on ? describeTier(shownTier) : describeTier(def.tiers[0]!)).map((line, i) => (
                    <span key={i} style={{ display: 'block' }}>
                      {line}
                    </span>
                  ))}
                  {on && s.tierIndex < def.tiers.length - 1 && (
                    <span className="faint" style={{ display: 'block', marginTop: 4 }}>
                      {t('synergy.tierLabel', { count: def.tiers[s.tierIndex + 1]!.count })} : {describeTier(def.tiers[s.tierIndex + 1]!).join(' ')}
                    </span>
                  )}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface GridUnit {
  heroId: string;
  slot: number;
  hpPct?: number;
  boss?: boolean;
}

export function specsToGrid(specs: CombatantSpec[]): GridUnit[] {
  return specs.map((s) => ({ heroId: s.heroId, slot: s.slot, boss: s.isBoss }));
}

/** 2×3 formation grid. `enemy` mirrors rows so that front lines face each other. */
export function FormationGrid({
  units,
  onSlotClick,
  targets,
  selectedSlot,
  dropHover,
  enemy,
  labels = true,
  onUnitPointerDown,
  renderExtra,
}: {
  units: GridUnit[];
  onSlotClick?: (slot: Slot) => void;
  targets?: Set<number>;
  selectedSlot?: number | null;
  dropHover?: number | null;
  enemy?: boolean;
  labels?: boolean;
  onUnitPointerDown?: (heroId: string, e: React.PointerEvent) => void;
  renderExtra?: (slot: number) => ReactNode;
}) {
  const rows: (0 | 1)[] = enemy ? [1, 0] : [0, 1];
  const bySlot = new Map(units.map((u) => [u.slot, u]));
  return (
    <div className="formation">
      {rows.map((row) => (
        <div key={row}>
          {labels && (
            <div className="formation-row-label">
              <span>{row === 0 ? t('team.front') : t('team.back')}</span>
              {!enemy && <span>{row === 0 ? t('team.frontHint') : t('team.backHint')}</span>}
            </div>
          )}
          <div className="formation-row">
            {SLOTS.filter((s) => (s < 3 ? 0 : 1) === row).map((slot) => {
              const u = bySlot.get(slot);
              const def = u ? ALL_UNITS[u.heroId] : undefined;
              const rowName = row === 0 ? t('team.front') : t('team.back');
              const label = def
                ? t('a11y.slotWith', { name: t(def.nameKey), row: rowName, col: (slot % 3) + 1 })
                : t('a11y.slot', { row: rowName, col: (slot % 3) + 1 });
              const fallen = u?.hpPct !== undefined && u.hpPct <= 0;
              return (
                <button
                  key={slot}
                  type="button"
                  data-slot={slot}
                  aria-label={label}
                  disabled={!onSlotClick}
                  className={`slot ${row === 0 ? 'front' : ''} ${u ? 'filled' : ''} ${targets?.has(slot) ? 'target' : ''} ${dropHover === slot ? 'drop-hover' : ''} ${fallen ? 'fallen' : ''}`}
                  style={{ '--rc': def ? RARITY_VISUALS[def.rarity].color : undefined, opacity: !onSlotClick && !u ? 0.5 : 1, ...(selectedSlot === slot ? { boxShadow: '0 0 0 2px var(--gold)' } : {}) } as CSSProperties}
                  onClick={() => onSlotClick?.(slot)}
                  onPointerDown={u && onUnitPointerDown ? (e) => onUnitPointerDown(u.heroId, e) : undefined}
                >
                  {u && def ? (
                    <>
                      <span className="pic">
                        <UnitPortrait heroId={u.heroId} boss={u.boss} />
                      </span>
                      {u.boss && (
                        <span style={{ position: 'absolute', top: 4, right: 4, width: 18, height: 18, color: 'var(--gold)' }}>
                          <IconCrown size={18} />
                        </span>
                      )}
                      {u.hpPct !== undefined && (
                        <span className="hp-mini">
                          <span style={{ width: `${Math.max(0, u.hpPct) * 100}%` }} />
                        </span>
                      )}
                      <span className="slot-name">{fallen ? t('team.fallen') : t(def.nameKey)}</span>
                    </>
                  ) : (
                    <span>{t('team.empty')}</span>
                  )}
                  {renderExtra?.(slot)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
