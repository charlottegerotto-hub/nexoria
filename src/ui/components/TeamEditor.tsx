import { useCallback, useMemo, useState } from 'react';
import { HEROES } from '../../game/data/heroes';
import { autoFormation, roleCoverage } from '../../game/team';
import { FACTIONS, RARITIES, ROLES, TEAM_SIZE, rarityRank, type FactionId, type Slot, type TeamSlotAssignment } from '../../game/types';
import { t } from '../../i18n';
import { useGame } from '../../state/store';
import { useDragPlace } from '../hooks/useDragPlace';
import { Button, HeroTile, SectionTitle, UnitPortrait } from './common';
import { FactionGlyph, RoleGlyph } from './Icons';
import { FormationGrid, SynergyPanel } from './team';

export interface TeamEditorProps {
  slots: TeamSlotAssignment[];
  onChange: (slots: TeamSlotAssignment[]) => void;
  roster: string[];
  isRestricted?: (heroId: string) => boolean;
  hp?: Record<string, number>;
  /** Tutorial guidance: only this placement is allowed. */
  guided?: { heroId: string; slot: Slot | null };
  rosterTitle?: string;
  hideSynergies?: boolean;
}

export function placeHero(slots: TeamSlotAssignment[], heroId: string, slot: Slot): TeamSlotAssignment[] | 'full' {
  const existing = slots.find((s) => s.heroId === heroId);
  const occupant = slots.find((s) => s.slot === slot);
  if (existing) {
    if (existing.slot === slot) return slots;
    return slots.map((s) => {
      if (s.heroId === heroId) return { heroId, slot };
      if (occupant && s.heroId === occupant.heroId) return { heroId: occupant.heroId, slot: existing.slot };
      return s;
    });
  }
  if (occupant) return slots.map((s) => (s.slot === slot ? { heroId, slot } : s));
  if (slots.length >= TEAM_SIZE) return 'full';
  return [...slots, { heroId, slot }];
}

export function TeamEditor({ slots, onChange, roster, isRestricted, hp, guided, rosterTitle, hideSynergies }: TeamEditorProps) {
  const toast = useGame((s) => s.toast);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<FactionId | 'all'>('all');
  const inTeam = useMemo(() => new Set(slots.map((s) => s.heroId)), [slots]);

  const apply = useCallback(
    (heroId: string, slot: Slot) => {
      if (guided && (guided.heroId !== heroId || (guided.slot !== null && guided.slot !== slot))) return;
      if (isRestricted?.(heroId)) {
        toast(t('pre.issue.restricted'), 'error');
        return;
      }
      if (hp && (hp[heroId] ?? 1) <= 0) return;
      const next = placeHero(slots, heroId, slot);
      if (next === 'full') {
        toast(t('team.full'), 'error');
        return;
      }
      onChange(next);
      setSelected(null);
    },
    [slots, onChange, guided, isRestricted, toast, hp],
  );

  const onDrop = useCallback(
    (heroId: string, slot: number | null) => {
      if (slot === null) {
        if (inTeam.has(heroId) && !guided) onChange(slots.filter((s) => s.heroId !== heroId));
        return;
      }
      apply(heroId, slot as Slot);
    },
    [apply, inTeam, slots, onChange, guided],
  );

  const { drag, onPointerDown, shouldIgnoreClick } = useDragPlace(onDrop);

  const sortedRoster = useMemo(
    () =>
      roster
        .filter((id) => HEROES[id])
        .filter((id) => filter === 'all' || HEROES[id]!.faction === filter)
        .sort((a, b) => {
          const da = HEROES[a]!;
          const db = HEROES[b]!;
          return FACTIONS.indexOf(da.faction) - FACTIONS.indexOf(db.faction) || rarityRank(db.rarity) - rarityRank(da.rarity) || a.localeCompare(b);
        }),
    [roster, filter],
  );

  const targets = useMemo(() => {
    if (guided?.slot !== undefined && guided.slot !== null && selected === guided.heroId) return new Set<number>([guided.slot]);
    if (!selected) return undefined;
    return new Set<number>([0, 1, 2, 3, 4, 5]);
  }, [selected, guided]);

  const coverage = roleCoverage(slots);
  const missing = (['tank', 'support'] as const).filter((r) => coverage[r] === 0 && !(r === 'tank' && coverage.fighter > 0));
  const selectedDef = selected ? HEROES[selected] : undefined;
  const factionsInRoster = FACTIONS.filter((f) => roster.some((id) => HEROES[id]?.faction === f));

  return (
    <div className="stack">
      <div className="panel tight">
        <FormationGrid
          units={slots.map((s) => ({ heroId: s.heroId, slot: s.slot, hpPct: hp?.[s.heroId] }))}
          onSlotClick={(slot) => {
            if (shouldIgnoreClick()) return;
            if (selected) {
              apply(selected, slot);
              return;
            }
            const occ = slots.find((s) => s.slot === slot);
            if (occ && !guided) setSelected(occ.heroId);
          }}
          targets={targets}
          dropHover={drag?.overSlot ?? null}
          onUnitPointerDown={guided ? undefined : onPointerDown}
        />
        <div className="spread" style={{ marginTop: 8 }}>
          <span className="small dim">{t('team.count', { count: slots.length })}</span>
          {!guided && (
            <div className="row">
              <Button size="sm" variant="ghost" onClick={() => onChange(autoFormation(slots.map((s) => s.heroId)))} disabled={slots.length === 0}>
                {t('team.auto')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onChange([])} disabled={slots.length === 0}>
                {t('team.clear')}
              </Button>
            </div>
          )}
        </div>
        <p className="tiny faint" style={{ marginTop: 4 }} aria-live="polite">
          {selectedDef ? t('team.placing', { name: t(selectedDef.nameKey) }) : t('team.selectHint')}
        </p>
        {selected && inTeam.has(selected) && !guided && (
          <div className="row" style={{ marginTop: 6 }}>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                onChange(slots.filter((s) => s.heroId !== selected));
                setSelected(null);
              }}
            >
              {t('common.remove')} {selectedDef ? t(selectedDef.nameKey) : ''}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
              {t('common.cancel')}
            </Button>
          </div>
        )}
      </div>

      {!hideSynergies && (
        <>
          <SectionTitle>{t('team.synergies')}</SectionTitle>
          <SynergyPanel heroIds={slots.map((s) => s.heroId)} compact />
          <div className="panel tight">
            <div className="row wrap" style={{ gap: 10 }}>
              <span className="small dim">{t('team.roles')} :</span>
              {ROLES.map((r) => (
                <span key={r} className="badge" style={{ opacity: coverage[r] ? 1 : 0.35 }} title={t(`role.${r}`)}>
                  <RoleGlyph role={r} size={13} /> {coverage[r]}
                </span>
              ))}
            </div>
            <p className="tiny dim" style={{ marginTop: 6 }}>
              {missing.length ? t('team.missing', { roles: missing.map((r) => t(`role.${r}`)).join(', ') }) : t('team.balanced')}
            </p>
          </div>
        </>
      )}

      <SectionTitle>{rosterTitle ?? t('team.roster')}</SectionTitle>
      {factionsInRoster.length > 1 && !guided && (
        <div className="tabs" role="group" aria-label={t('team.filterFaction')}>
          <button type="button" className="chip-btn" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            {t('common.all')}
          </button>
          {factionsInRoster.map((f) => (
            <button key={f} type="button" className="chip-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              <FactionGlyph faction={f} size={16} />
              {t(`faction.${f}.name`)}
            </button>
          ))}
        </div>
      )}
      <div className="hero-grid">
        {sortedRoster.map((id) => {
          const restricted = isRestricted?.(id) ?? false;
          const fallen = hp ? (hp[id] ?? 1) <= 0 : false;
          return (
            <HeroTile
              key={id}
              heroId={id}
              selected={selected === id}
              dim={restricted || fallen || (!!guided && guided.heroId !== id)}
              flag={restricted ? t('team.restricted') : fallen ? t('team.fallen') : inTeam.has(id) ? t('team.inTeam') : undefined}
              onClick={() => {
                if (shouldIgnoreClick()) return;
                if (guided && guided.heroId !== id) return;
                setSelected(selected === id ? null : id);
              }}
              onPointerDown={guided || restricted ? undefined : (e) => onPointerDown(id, e)}
            />
          );
        })}
      </div>
      {drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <UnitPortrait heroId={drag.heroId} />
        </div>
      )}
    </div>
  );
}

export const ALL_RARITIES = RARITIES;
