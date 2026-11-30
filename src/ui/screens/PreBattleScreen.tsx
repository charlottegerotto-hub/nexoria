import { useMemo, useState } from 'react';
import { ALL_UNITS, HEROES } from '../../game/data/heroes';
import { MAX_ORDERS_PER_BATTLE, ORDER_LIST } from '../../game/data/orders';
import { validateTeam } from '../../game/team';
import type { TacticalOrderId } from '../../game/types';
import { t } from '../../i18n';
import { clone } from '../../game/economy/economy';
import { useGame } from '../../state/store';
import { startBattle, teamForConfig } from '../battleFlow';
import { Button, RewardChips, ScreenHeader, SectionTitle } from '../components/common';
import { FormationGrid, SynergyPanel, specsToGrid } from '../components/team';

export function PreBattleScreen() {
  const cfg = useGame((s) => s.prebattle);
  const save = useGame((s) => s.save);
  const dailyTeam = useGame((s) => s.dailyTeam);
  const push = useGame((s) => s.push);
  const commit = useGame((s) => s.commit);
  const [loadout, setLoadout] = useState<TacticalOrderId[]>(save.orderLoadout);

  const slots = useMemo(() => (cfg ? teamForConfig(save, cfg) : []), [cfg, save, dailyTeam]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cfg) return null;

  const owned = (id: string) => (cfg.teamMode === 'daily' ? (cfg.heroPool ?? []).includes(id) : !!save.heroes[id]);
  const restriction = cfg.bannedRole ? (id: string) => HEROES[id]?.role !== cfg.bannedRole : undefined;
  const issue = validateTeam(slots, owned, restriction);
  const enemyBoss = cfg.enemy.find((e) => e.isBoss);

  const toggleOrder = (id: TacticalOrderId) => {
    let next: TacticalOrderId[];
    if (loadout.includes(id)) next = loadout.filter((o) => o !== id);
    else if (loadout.length < MAX_ORDERS_PER_BATTLE) next = [...loadout, id];
    else next = [...loadout.slice(1), id];
    setLoadout(next);
    const s = clone(save);
    s.orderLoadout = next;
    commit(s);
  };

  return (
    <div className="screen overlay no-nav" data-testid="prebattle">
      <ScreenHeader title={cfg.title} />
      <div className="stack">
        {cfg.subtitle && <p className="dim small">{cfg.subtitle}</p>}
        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('pre.enemy')}</SectionTitle>
            <span className="badge danger">{t('pre.enemyLevel', { n: cfg.enemyLevel })}</span>
          </div>
          {cfg.aiOpponent && <span className="badge ai" style={{ marginBottom: 8 }}>{t('pre.aiOpponent')}</span>}
          <FormationGrid units={specsToGrid(cfg.enemy)} enemy labels={false} />
          <p className="tiny dim" style={{ marginTop: 6 }}>
            {cfg.enemy.map((e) => t(ALL_UNITS[e.heroId]?.nameKey ?? '')).join(' · ')}
          </p>
          {enemyBoss && <p className="tiny" style={{ color: 'var(--gold)', marginTop: 4 }}>♛ {t(ALL_UNITS[enemyBoss.heroId]?.descriptionKey ?? '')}</p>}
        </div>

        {cfg.ruleTexts.length > 0 && (
          <div className="panel">
            <SectionTitle>{t('pre.rules')}</SectionTitle>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              {cfg.ruleTexts.map((r, i) => (
                <li key={i} style={{ marginBottom: 4 }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('pre.yourTeam')}</SectionTitle>
            <span className="badge accent">
              {cfg.levelOverride ? t('pre.yourLevel', { n: cfg.levelOverride }) : t('pre.yourLevel', { n: save.resonance.level })}
            </span>
          </div>
          <FormationGrid
            units={slots.map((s) => ({ heroId: s.heroId, slot: s.slot, hpPct: cfg.hpOverrides?.[s.heroId] }))}
            labels={false}
            onSlotClick={cfg.teamMode === 'expedition' ? undefined : () => push({ name: 'team', params: { mode: cfg.teamMode } })}
          />
          {cfg.teamMode !== 'expedition' ? (
            <Button block style={{ marginTop: 10 }} onClick={() => push({ name: 'team', params: { mode: cfg.teamMode } })} data-testid="edit-team">
              {t('common.edit')}
            </Button>
          ) : (
            <p className="tiny dim" style={{ marginTop: 6 }}>{t('team.locked')}</p>
          )}
          <div style={{ marginTop: 10 }}>
            <SynergyPanel heroIds={slots.map((s) => s.heroId)} showInactive={false} compact />
          </div>
        </div>

        <div className="panel">
          <SectionTitle>{t('pre.orders')}</SectionTitle>
          {cfg.ordersAllowed ? (
            <>
              <p className="tiny dim" style={{ marginBottom: 8 }}>{t('pre.ordersHint', { count: MAX_ORDERS_PER_BATTLE })}</p>
              <div className="list">
                {ORDER_LIST.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`list-item ${loadout.includes(o.id) ? 'done' : ''}`}
                    aria-pressed={loadout.includes(o.id)}
                    onClick={() => toggleOrder(o.id)}
                    style={{ textAlign: 'left', color: 'inherit', width: '100%' }}
                  >
                    <span className={`check ${loadout.includes(o.id) ? 'on' : ''}`} aria-hidden="true">
                      {loadout.includes(o.id) ? '✓' : ''}
                    </span>
                    <span style={{ fontSize: 18 }} aria-hidden="true">
                      {o.icon}
                    </span>
                    <span className="grow">
                      <span className="bold small" style={{ display: 'block' }}>
                        {t(o.nameKey)}
                      </span>
                      <span className="tiny dim">{t(o.descKey)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="small dim">{t('pre.ordersDisabled')}</p>
          )}
        </div>

        {cfg.rewards.length > 0 ? (
          <div className="panel">
            <SectionTitle>{t('pre.rewards')}</SectionTitle>
            {cfg.rewards.map((r) => (
              <div key={r.labelKey} className="stack" style={{ gap: 6 }}>
                <span className="tiny dim">{t(r.labelKey)}</span>
                <RewardChips rewards={r.rewards} />
              </div>
            ))}
          </div>
        ) : cfg.context.mode === 'daily' && cfg.context.archive ? (
          <p className="small dim center">{t('pre.noRewards')}</p>
        ) : null}

        {issue && <p className="small" style={{ color: 'var(--danger)' }}>{t(`pre.issue.${issue}`)}</p>}
        <Button variant="primary" block disabled={!!issue} onClick={() => startBattle(cfg, slots, cfg.ordersAllowed ? loadout : [])} data-testid="start-battle">
          {t('pre.start')}
        </Button>
      </div>
    </div>
  );
}
