import { useState, type CSSProperties } from 'react';
import { REWARDS, ECONOMY } from '../../game/config/balance';
import { addDays, dayKey, parseDayKey } from '../../game/core/time';
import { ANOMALIES } from '../../game/data/anomalies';
import { ALL_UNITS, HEROES } from '../../game/data/heroes';
import { RULES } from '../../game/data/modifiers';
import { anomalyWeekend } from '../../game/meta/events';
import { finalizeExpeditionDraft } from '../../game/meta/outcome';
import { isUnlocked, FEATURE_REQUIREMENT, type Feature } from '../../game/meta/unlocks';
import { arenaRewardAvailable, localArenaSource } from '../../game/modes/arena';
import { CHAPTERS, STAGES_PER_CHAPTER, getStage, isStageCleared, isStageUnlocked, nextStage, stageId } from '../../game/modes/campaign';
import { generateDaily } from '../../game/modes/daily';
import {
  abandonRun,
  availableNodes,
  chooseAnomaly,
  createRun,
  enterNode,
  getNode,
  leavePending,
  merchantBuy,
  merchantHeal,
  mysteryChoice,
  restChoice,
  totalLayers,
  type ExpeditionLength,
  type ExpeditionNode,
  type ExpeditionRun,
  type NodeType,
} from '../../game/modes/expedition';
import { getTowerFloor } from '../../game/modes/tower';
import { autoFormation, activeTeam } from '../../game/team';
import { bumpStat, clone, emptySummary } from '../../game/economy/economy';
import { formatDate, formatNumber, t } from '../../i18n';
import { describeModifier } from '../../i18n/describe';
import { useGame } from '../../state/store';
import { arenaConfig, campaignConfig, dailyConfig, expeditionConfig, openPrebattle, towerConfig } from '../battleFlow';
import { Button, ConfirmModal, Modal, ResourcePills, RewardChips, ScreenHeader, SectionTitle, UnitPortrait } from '../components/common';
import {
  IconArena,
  IconCalendar,
  IconCampfire,
  IconChest,
  IconCrown,
  IconLock,
  IconMap,
  IconQuestion,
  IconShop,
  IconSkull,
  IconSpark,
  IconSwords,
  IconTower,
} from '../components/Icons';
import { FormationGrid } from '../components/team';
import { TopBar } from './HomeScreen';

// ───────────────────────── Hub ─────────────────────────

function lockText(f: Feature): string {
  const req = FEATURE_REQUIREMENT[f];
  if (req.stage) return t('mode.lockedAt', { stage: req.stage.replace('c', '') });
  return t('mode.lockedTutorial');
}

export function BattleHubScreen() {
  const save = useGame((s) => s.save);
  const push = useGame((s) => s.push);
  const team = activeTeam(save);
  const modes: { id: string; feature: Feature; icon: React.ReactNode; color: string; screen: Parameters<typeof push>[0]['name'] }[] = [
    { id: 'campaign', feature: 'campaign', icon: <IconMap />, color: '#8f7cff', screen: 'campaign' },
    { id: 'daily', feature: 'daily', icon: <IconCalendar />, color: '#f4c95d', screen: 'daily' },
    { id: 'expedition', feature: 'expedition', icon: <IconSpark />, color: '#5ee1ff', screen: 'expedition' },
    { id: 'tower', feature: 'tower', icon: <IconTower />, color: '#ff7ec2', screen: 'tower' },
    { id: 'arena', feature: 'arena', icon: <IconArena />, color: '#ff6b3d', screen: 'arena' },
  ];
  return (
    <div className="screen" data-testid="hub">
      <TopBar />
      <div className="stack">
        <h1>{t('hub.title')}</h1>
        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('hub.team')}</SectionTitle>
            <Button size="sm" onClick={() => push({ name: 'team', params: { mode: 'active' } })}>
              {t('hub.editTeam')}
            </Button>
          </div>
          <FormationGrid units={team.slots.map((s) => ({ heroId: s.heroId, slot: s.slot }))} labels={false} onSlotClick={() => push({ name: 'team', params: { mode: 'active' } })} />
        </div>
        {modes.map((m) => {
          const unlocked = isUnlocked(save, m.feature);
          return (
            <button
              key={m.id}
              type="button"
              className={`panel clickable mode-card ${unlocked ? '' : 'locked'}`}
              style={{ '--mc': m.color } as CSSProperties}
              onClick={() => (unlocked ? push({ name: m.screen }) : useGame.getState().toast(lockText(m.feature), 'info'))}
              aria-disabled={!unlocked}
              data-testid={`mode-${m.id}`}
            >
              <span className="art">{unlocked ? m.icon : <IconLock />}</span>
              <span className="grow">
                <span className="bold" style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: 16 }}>
                  {t(`mode.${m.id}.name`)}
                </span>
                <span className="small dim">{unlocked ? t(`mode.${m.id}.desc`) : lockText(m.feature)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ───────────────────────── Campaign ─────────────────────────

export function CampaignScreen() {
  const save = useGame((s) => s.save);
  const next = nextStage(save);
  const [chapter, setChapter] = useState(next?.chapter ?? CHAPTERS.length);
  const ch = CHAPTERS[chapter - 1]!;
  const cleared = Array.from({ length: STAGES_PER_CHAPTER }, (_, i) => isStageCleared(save, stageId(chapter, i + 1))).filter(Boolean).length;
  return (
    <div className="screen overlay no-nav" data-testid="campaign">
      <ScreenHeader title={t('campaign.title')} right={<ResourcePills />} />
      <div className="stack">
        <div className="tabs">
          {CHAPTERS.map((c) => {
            const unlocked = isStageUnlocked(save, c.id, 1);
            return (
              <button key={c.id} type="button" className="chip-btn" aria-pressed={c.id === chapter} disabled={!unlocked} onClick={() => setChapter(c.id)}>
                {!unlocked && <IconLock size={14} />}
                {t('campaign.chapter', { n: c.id })}
              </button>
            );
          })}
        </div>
        <div className="panel">
          <h2>{t(ch.nameKey)}</h2>
          <p className="small dim" style={{ marginTop: 4 }}>
            {t(ch.descKey)}
          </p>
          <p className="tiny" style={{ marginTop: 8 }}>
            <b>{t('campaign.environment')} :</b> {t(`env.${ch.environment.id}`)}
          </p>
          <p className="tiny dim" style={{ marginTop: 4 }}>
            {t('campaign.progress', { done: cleared, total: STAGES_PER_CHAPTER })}
          </p>
        </div>
        <div className="stage-grid">
          {Array.from({ length: STAGES_PER_CHAPTER }, (_, i) => {
            const idx = i + 1;
            const id = stageId(chapter, idx);
            const unlocked = isStageUnlocked(save, chapter, idx);
            const done = isStageCleared(save, id);
            const current = next?.chapter === chapter && next.index === idx;
            const boss = idx === STAGES_PER_CHAPTER;
            return (
              <button
                key={id}
                type="button"
                className={`stage-node ${done ? 'cleared' : ''} ${current ? 'current' : ''} ${boss ? 'boss' : ''}`}
                disabled={!unlocked}
                onClick={() => openPrebattle(campaignConfig(save, chapter, idx))}
                aria-label={`${t('campaign.stage', { id: `${chapter}-${idx}` })}${boss ? ` — ${t('campaign.boss')}` : ''}${done ? ` — ${t('campaign.cleared')}` : ''}`}
                data-testid={`stage-${id}`}
              >
                {boss ? <IconCrown /> : null}
                <span>
                  {chapter}-{idx}
                </span>
                {done && <span className="tiny" style={{ color: 'var(--success)' }}>✓</span>}
                {!unlocked && <IconLock />}
              </button>
            );
          })}
        </div>
        <div className="panel">
          <SectionTitle>{t('pre.enemy')}</SectionTitle>
          <p className="tiny dim" style={{ marginBottom: 8 }}>
            {t('campaign.stage', { id: `${chapter}-${STAGES_PER_CHAPTER}` })} · {t(ALL_UNITS[ch.bossId]!.nameKey)}, {t(ALL_UNITS[ch.bossId]!.titleKey)}
          </p>
          <FormationGrid units={getStage(chapter, STAGES_PER_CHAPTER).enemy.map((e) => ({ heroId: e.heroId, slot: e.slot, boss: e.isBoss }))} enemy labels={false} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Daily challenge ─────────────────────────

export function DailyScreen() {
  const save = useGame((s) => s.save);
  const push = useGame((s) => s.push);
  const dailyTeam = useGame((s) => s.dailyTeam);
  const setDailyTeam = useGame((s) => s.setDailyTeam);
  const setPrebattle = useGame((s) => s.setPrebattle);
  const today = dayKey();
  const [date, setDate] = useState(today);
  const archive = date !== today;
  const ch = generateDaily(date);
  const rec = save.daily.history[date];
  const d = REWARDS.daily;

  const play = () => {
    const cfg = dailyConfig(date, archive);
    // Keep the daily team only if it is valid for this day's pool.
    const valid = dailyTeam.filter((s) => ch.heroPool.includes(s.heroId));
    if (valid.length === 0) setDailyTeam(autoFormation(ch.heroPool.slice(0, 5)));
    else if (valid.length !== dailyTeam.length) setDailyTeam(valid);
    setPrebattle(cfg);
    push({ name: 'prebattle' });
  };

  const victoryText =
    ch.victory.type === 'eliminate' ? t('pre.victory.eliminate') : ch.victory.type === 'boss' ? t('pre.victory.boss') : t('pre.victory.survive', { rounds: Math.round(ch.victory.time / 10) });
  const bonusText = t(`daily.bonus.${ch.bonus.id}`, { faction: ch.bonus.faction ? t(`faction.${ch.bonus.faction}.name`) : '' });

  return (
    <div className="screen overlay no-nav" data-testid="daily">
      <ScreenHeader title={t('daily.title')} />
      <div className="stack">
        <div className="hero-banner">
          <div className="eyebrow">{archive ? t('daily.archiveEntry', { date: formatDate(parseDayKey(date)) }) : formatDate(parseDayKey(date))}</div>
          <h2 style={{ marginTop: 6 }}>{victoryText}</h2>
          <p className="small dim" style={{ marginTop: 6 }}>
            {t('daily.shared')} {t('daily.unlimited')}
          </p>
          <div className="spread" style={{ marginTop: 12 }}>
            <span className="small">{rec ? t('daily.best', { score: formatNumber(rec.bestScore) }) : t('daily.noScore')}</span>
            {rec && <span className="tiny dim">{t('daily.attempts', { count: rec.attempts })}</span>}
          </div>
        </div>

        <div className="panel">
          <SectionTitle>{t('daily.rules')}</SectionTitle>
          <div className="list">
            {ch.rules.map((r) => (
              <div key={r} className="list-item">
                <IconSpark size={20} style={{ color: 'var(--gold)' }} />
                <div className="grow">
                  <div className="small bold">{t(RULES[r]!.nameKey)}</div>
                  <div className="tiny dim">{t(RULES[r]!.descKey)}</div>
                </div>
              </div>
            ))}
            <div className="list-item">
              <IconCrown size={20} style={{ color: 'var(--gold)' }} />
              <div className="grow">
                <div className="small bold">{t('daily.bonus')}</div>
                <div className="tiny dim">{bonusText}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('pre.enemy')}</SectionTitle>
            <span className="badge danger">{t('pre.enemyLevel', { n: ch.level })}</span>
          </div>
          <FormationGrid units={ch.enemy.map((e) => ({ heroId: e.heroId, slot: e.slot, boss: e.isBoss }))} enemy labels={false} />
        </div>

        <div className="panel">
          <SectionTitle>{t('daily.pool')}</SectionTitle>
          <p className="tiny dim" style={{ marginBottom: 8 }}>{t('daily.poolDesc', { level: 20 })}</p>
          <div className="row wrap" style={{ gap: 6 }}>
            {ch.heroPool.map((id) => (
              <span key={id} className="avatar" style={{ width: 40, height: 40 }} title={t(HEROES[id]!.nameKey)}>
                <UnitPortrait heroId={id} />
              </span>
            ))}
          </div>
        </div>

        {!archive && (
          <div className="panel">
            <SectionTitle>{t('daily.tiers')}</SectionTitle>
            <p className="small">{t('daily.completion', { essence: d.completionEssence, fragments: d.completionFragments })}</p>
            <div className="list" style={{ marginTop: 8 }}>
              {d.scoreTierThresholds.slice(1).map((th, i) => {
                const reached = !!save.claimedKeys[`daily:${date}:tier${i + 1}`];
                return (
                  <div key={th} className={`list-item ${reached ? 'done' : ''}`}>
                    <span className={`check ${reached ? 'on' : ''}`}>{reached ? '✓' : ''}</span>
                    <span className="grow small">{t('daily.tierRow', { score: formatNumber(th), essence: d.scoreTierEssence[i + 1] ?? 0 })}</span>
                    {reached && <span className="tiny dim">{t('daily.reached')}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <Button variant="primary" block onClick={play} data-testid="daily-play">
          {t('daily.play')}
        </Button>

        <div className="panel">
          <SectionTitle>{t('daily.archive')}</SectionTitle>
          <p className="tiny dim" style={{ marginBottom: 8 }}>{t('daily.archiveDesc')}</p>
          <div className="tabs">
            {Array.from({ length: 15 }, (_, i) => addDays(today, -i)).map((k) => (
              <button key={k} type="button" className="chip-btn" aria-pressed={k === date} onClick={() => setDate(k)}>
                {k === today ? t('daily.title') : formatDate(parseDayKey(k), { day: 'numeric', month: 'short' })}
                {save.daily.history[k]?.won ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Tower ─────────────────────────

export function TowerScreen() {
  const save = useGame((s) => s.save);
  const floorN = save.tower.highestFloor + 1;
  const floor = getTowerFloor(floorN);
  const cfg = towerConfig(save, floorN);
  const r = REWARDS.tower;
  return (
    <div className="screen overlay no-nav" data-testid="tower">
      <ScreenHeader title={t('tower.title')} right={<ResourcePills />} />
      <div className="stack">
        <p className="small dim">{t('tower.desc')}</p>
        <div className="hero-banner">
          <div className="eyebrow">{t('tower.next')}</div>
          <h1 style={{ marginTop: 4 }}>{t('tower.floor', { n: floorN })}</h1>
          {floor.isBossFloor && <span className="badge danger" style={{ marginTop: 6 }}>{t('tower.boss')}</span>}
          <p className="small" style={{ marginTop: 8 }}>
            <b>{t('tower.constraint')} :</b> {cfg.ruleTexts[0]}
          </p>
          <p className="tiny dim" style={{ marginTop: 6 }}>{t('tower.record', { n: save.tower.highestFloor })}</p>
        </div>
        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('pre.enemy')}</SectionTitle>
            <span className="badge danger">{t('pre.enemyLevel', { n: floor.level })}</span>
          </div>
          <FormationGrid units={floor.enemy.map((e) => ({ heroId: e.heroId, slot: e.slot, boss: e.isBoss }))} enemy labels={false} />
        </div>
        <div className="panel">
          <SectionTitle>{t('pre.rewards')}</SectionTitle>
          <RewardChips rewards={cfg.rewards[0]?.rewards ?? []} />
          <p className="tiny dim" style={{ marginTop: 8 }}>{t('tower.milestone', { essence: r.milestoneEssence, fragments: r.milestoneFragments })}</p>
        </div>
        <Button variant="primary" block onClick={() => openPrebattle(cfg)} data-testid="tower-climb">
          {t('tower.climb', { n: floorN })}
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────── Arena ─────────────────────────

export function ArenaScreen() {
  const save = useGame((s) => s.save);
  const today = dayKey();
  const opponents = localArenaSource.getOpponents(save, today);
  const used = save.arena.dayKey === today ? save.arena.rewardedToday : 0;
  return (
    <div className="screen overlay no-nav" data-testid="arena">
      <ScreenHeader title={t('arena.title')} right={<ResourcePills />} />
      <div className="stack">
        <div className="coach small">{t('arena.desc')}</div>
        <div className="panel">
          <div className="spread">
            <span className="bold">{t('arena.rating', { n: save.arena.rating })}</span>
            <span className="small dim">{t('arena.record', { wins: save.arena.wins, losses: save.arena.losses })}</span>
          </div>
          <p className="tiny dim" style={{ marginTop: 6 }}>
            {arenaRewardAvailable(save, today) ? t('arena.rewards', { used, max: ECONOMY.arenaRewardedWinsPerDay }) : t('arena.noMoreRewards')}
          </p>
        </div>
        {opponents.map((op) => (
          <div key={op.id} className="panel">
            <div className="spread">
              <div>
                <div className="row">
                  <span className="bold">{t('arena.opponent', { code: op.codename })}</span>
                  <span className="badge ai">{t('arena.aiTag')}</span>
                </div>
                <div className="tiny dim">
                  {t(`arena.difficulty.${op.difficulty}`)} · {t('common.level', { n: op.level })} · {t('arena.gain', { n: op.ratingGain, m: op.ratingLoss })}
                </div>
              </div>
              <Button size="sm" variant="accent" onClick={() => openPrebattle(arenaConfig(op))}>
                {t('arena.fight')}
              </Button>
            </div>
            <div className="row" style={{ marginTop: 8, gap: 4 }}>
              {op.enemy.map((e) => (
                <span key={e.slot} className="avatar" style={{ width: 32, height: 32, borderColor: 'var(--line-strong)', boxShadow: 'none' }}>
                  <UnitPortrait heroId={e.heroId} />
                </span>
              ))}
            </div>
          </div>
        ))}
        <p className="tiny dim">{t('arena.future')}</p>
      </div>
    </div>
  );
}

// ───────────────────────── Expedition ─────────────────────────

const NODE_ICON: Record<NodeType, React.ReactNode> = {
  battle: <IconSwords />,
  elite: <IconSkull />,
  boss: <IconCrown />,
  treasure: <IconChest />,
  merchant: <IconShop />,
  rest: <IconCampfire />,
  mystery: <IconQuestion />,
};

const TIER_COLOR = { common: '#8fa0c8', rare: '#4fa3ff', epic: '#b46cff' } as const;

function AnomalyCard({ id, onClick, extra }: { id: string; onClick?: () => void; extra?: React.ReactNode }) {
  const a = ANOMALIES[id];
  if (!a) return null;
  const body = (
    <>
      <span className="gem" style={{ '--ac': TIER_COLOR[a.tier] } as CSSProperties}>
        <IconSpark />
      </span>
      <span className="grow">
        <span className="row" style={{ gap: 6 }}>
          <span className="bold small">{t(a.nameKey)}</span>
          <span className="badge" style={{ color: TIER_COLOR[a.tier] }}>{t(`anomaly.tier.${a.tier}`)}</span>
        </span>
        <span className="tiny dim" style={{ display: 'block' }}>{t(a.descKey)}</span>
        <span className="tiny" style={{ display: 'block', marginTop: 2 }}>{describeModifier(a.modifier)}</span>
      </span>
      {extra}
    </>
  );
  return onClick ? (
    <button type="button" className="panel clickable anomaly-card" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="panel tight anomaly-card">{body}</div>
  );
}

export function ExpeditionScreen() {
  const save = useGame((s) => s.save);
  const commit = useGame((s) => s.commit);
  const toast = useGame((s) => s.toast);
  const [length, setLength] = useState<ExpeditionLength>('short');
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [ended, setEnded] = useState<ExpeditionRun | null>(null);
  const run = save.expedition.run;

  const setRun = (next: ExpeditionRun | null, opts: { anomalyPicked?: boolean } = {}) => {
    const s = clone(save);
    s.expedition.run = next;
    if (opts.anomalyPicked) bumpStat(s, 'anomaliesPicked');
    commit(s, true);
  };

  if (!run) {
    const team = activeTeam(save).slots.filter((x) => save.heroes[x.heroId]);
    return (
      <div className="screen overlay no-nav" data-testid="expedition">
        <ScreenHeader title={t('expedition.title')} right={<ResourcePills />} />
        <div className="stack">
          <p className="small dim">{t('expedition.desc')}</p>
          {anomalyWeekend() && <span className="badge accent">{t('expedition.bonus')}</span>}
          {ended && (
            <div className="panel glow">
              <h2>{ended.status === 'won' ? t('expedition.won') : t('expedition.lost')}</h2>
              <p className="small dim" style={{ marginTop: 4 }}>{t('expedition.cleared', { n: ended.nodesCleared })}</p>
            </div>
          )}
          {(['short', 'standard'] as ExpeditionLength[]).map((l) => (
            <button key={l} type="button" className="panel clickable" aria-pressed={length === l} onClick={() => setLength(l)} style={length === l ? { borderColor: 'var(--gold)' } : undefined}>
              <div className="spread">
                <span className="bold">{t(`expedition.${l}`)}</span>
                {length === l && <span className="badge gold">✓</span>}
              </div>
              <p className="small dim">{t(`expedition.${l}Desc`)}</p>
              <div style={{ marginTop: 6 }}>
                <RewardChips
                  rewards={[
                    { type: 'essence', amount: REWARDS.expedition.completionEssence[l] },
                    { type: 'fragments', amount: REWARDS.expedition.completionFragments[l] },
                  ]}
                />
              </div>
            </button>
          ))}
          <div className="panel">
            <SectionTitle>{t('hub.team')}</SectionTitle>
            <FormationGrid units={team.map((s) => ({ heroId: s.heroId, slot: s.slot }))} labels={false} />
            <p className="tiny dim" style={{ marginTop: 6 }}>{t('expedition.teamHint')}</p>
          </div>
          <p className="tiny dim">{t('expedition.best', { n: save.expedition.bestDepth })}</p>
          <Button
            variant="primary"
            block
            disabled={team.length === 0}
            data-testid="expedition-start"
            onClick={() => {
              if (team.length === 0) {
                toast(t('expedition.cantStart'), 'error');
                return;
              }
              setEnded(null);
              setRun(createRun(length, team, save.resonance.level, save.seed, Date.now(), anomalyWeekend()));
            }}
          >
            {t('expedition.start')}
          </Button>
        </div>
      </div>
    );
  }

  const avail = new Set(availableNodes(run).map((n) => n.id));
  const layers: ExpeditionNode[][] = [];
  for (const n of run.nodes) (layers[n.layer] ??= []).push(n);
  const p = run.pending;
  const depth = run.position ? (getNode(run, run.position)?.layer ?? 0) + 1 : 0;

  const enter = (id: string) => {
    const next = enterNode(run, id);
    if (!next) return;
    setRun(next);
    if (next.battleNode) {
      const cfg = expeditionConfig(next);
      if (cfg) openPrebattle(cfg);
    }
  };

  const finishAbandon = () => {
    const s = clone(save);
    const done = abandonRun(run);
    finalizeExpeditionDraft(s, done, Date.now(), emptySummary());
    commit(s, true);
    setEnded(done);
    setAbandonOpen(false);
  };

  // Lines between layers (computed in % coordinates).
  const colX = (col: number) => (col + 0.5) * (100 / 3);

  return (
    <div className="screen overlay no-nav" data-testid="expedition-run">
      <ScreenHeader title={t('expedition.title')} right={<span className="badge gold">{t('expedition.shards')} : {run.shards}</span>} />
      <div className="stack">
        <div className="spread">
          <span className="small">{t('expedition.depth', { n: depth, total: totalLayers(run) })}</span>
          {run.bonus && <span className="badge accent">{t('expedition.bonus')}</span>}
        </div>
        <p className="tiny dim">{t('expedition.resumeHint')}</p>

        {run.battleNode && (
          <div className="panel glow spread">
            <span className="bold">{t('expedition.inBattle')}</span>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const cfg = expeditionConfig(run);
                if (cfg) openPrebattle(cfg);
              }}
            >
              {t('expedition.fightNow')}
            </Button>
          </div>
        )}
        {!run.battleNode && !p && <p className="small center">{t('expedition.chooseNext')}</p>}

        <div className="panel" style={{ position: 'relative' }}>
          <div className="exp-map">
            {layers.map((layer, li) => (
              <div key={li} className="exp-layer" style={{ position: 'relative' }}>
                {li < layers.length - 1 && (
                  <svg className="exp-lines" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ top: '-100%', height: '100%' }} aria-hidden="true">
                    {layer.flatMap((n) =>
                      n.next.map((to) => {
                        const target = getNode(run, to)!;
                        const active = run.visited.includes(n.id) && (run.visited.includes(to) || avail.has(to));
                        return (
                          <line
                            key={`${n.id}-${to}`}
                            x1={colX(n.col)}
                            y1={100}
                            x2={colX(target.col)}
                            y2={0}
                            stroke={active ? '#f4c95d' : 'rgba(255,255,255,.15)'}
                            strokeWidth={active ? 1.2 : 0.8}
                            vectorEffect="non-scaling-stroke"
                          />
                        );
                      }),
                    )}
                  </svg>
                )}
                {[0, 1, 2].map((col) => {
                  const n = layer.find((x) => x.col === col);
                  if (!n) return <span key={col} />;
                  const visited = run.visited.includes(n.id);
                  const isAvail = avail.has(n.id);
                  return (
                    <button
                      key={col}
                      type="button"
                      className={`exp-node ${isAvail ? 'available' : ''} ${visited ? 'visited' : ''} ${run.position === n.id ? 'current' : ''} ${n.type === 'boss' ? 'boss' : ''}`}
                      disabled={!isAvail}
                      onClick={() => enter(n.id)}
                      aria-label={t(`expedition.node.${n.type}`)}
                      title={t(`expedition.node.${n.type}`)}
                      data-testid={isAvail ? 'exp-node-available' : undefined}
                    >
                      {NODE_ICON[n.type]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <SectionTitle>{t('hub.team')}</SectionTitle>
          <FormationGrid units={run.team.map((m) => ({ heroId: m.heroId, slot: m.slot, hpPct: m.hpPct }))} labels={false} />
        </div>

        <div className="panel">
          <SectionTitle>{t('expedition.anomalies')}</SectionTitle>
          {run.anomalies.length === 0 ? <p className="small dim">{t('expedition.noAnomalies')}</p> : <div className="list">{run.anomalies.map((a) => <AnomalyCard key={a} id={a} />)}</div>}
          <p className="tiny dim" style={{ marginTop: 8 }}>{t('expedition.shardsDesc')}</p>
        </div>

        <Button variant="danger" onClick={() => setAbandonOpen(true)}>
          {t('expedition.abandon')}
        </Button>
      </div>

      <ConfirmModal open={abandonOpen} text={t('expedition.abandonConfirm')} danger onCancel={() => setAbandonOpen(false)} onConfirm={finishAbandon} confirmLabel={t('expedition.abandon')} />

      <Modal open={p?.kind === 'anomaly'} onClose={() => undefined} title={t('expedition.chooseAnomaly')}>
        {p?.kind === 'anomaly' && (
          <div className="stack" data-testid="anomaly-choice">
            {p.options.map((id) => (
              <AnomalyCard key={id} id={id} onClick={() => setRun(chooseAnomaly(run, id), { anomalyPicked: true })} />
            ))}
            <Button variant="ghost" onClick={() => setRun(chooseAnomaly(run, null))}>
              {t('expedition.skipAnomaly')}
            </Button>
          </div>
        )}
      </Modal>

      <Modal open={p?.kind === 'merchant'} onClose={() => setRun(leavePending(run))} title={t('expedition.merchant')}>
        {p?.kind === 'merchant' && (
          <div className="stack">
            <p className="small dim">{t('expedition.merchantDesc')}</p>
            {p.offers.map((o) => (
              <AnomalyCard
                key={o.anomalyId}
                id={o.anomalyId}
                extra={
                  <Button size="sm" variant="primary" disabled={o.sold || run.shards < o.cost} onClick={() => { const r = merchantBuy(run, o.anomalyId); if (r) setRun(r, { anomalyPicked: true }); }}>
                    {o.sold ? t('expedition.sold') : t('expedition.buy', { cost: o.cost })}
                  </Button>
                }
              />
            ))}
            <Button disabled={p.healBought || run.shards < p.healCost} onClick={() => { const r = merchantHeal(run); if (r) setRun(r); }}>
              {t('expedition.heal', { cost: p.healCost })}
            </Button>
            <Button variant="ghost" onClick={() => setRun(leavePending(run))}>
              {t('expedition.leave')}
            </Button>
          </div>
        )}
      </Modal>

      <Modal open={p?.kind === 'rest'} onClose={() => undefined} title={t('expedition.rest')}>
        {p?.kind === 'rest' && (
          <div className="stack">
            <p className="small dim">{t('expedition.restDesc')}</p>
            <Button variant="primary" onClick={() => setRun(restChoice(run, 'heal'))}>
              {t('expedition.restHeal')}
            </Button>
            <Button onClick={() => setRun(restChoice(run, 'meditate'))}>{t('expedition.restMeditate')}</Button>
          </div>
        )}
      </Modal>

      <Modal open={p?.kind === 'mystery'} onClose={() => undefined} title={p?.kind === 'mystery' ? t(`mystery.${p.eventId}.title`) : ''}>
        {p?.kind === 'mystery' && (
          <div className="stack">
            <p className="small">{t(`mystery.${p.eventId}.text`)}</p>
            <Button variant="primary" onClick={() => setRun(mysteryChoice(run, 0))}>
              {t(`mystery.${p.eventId}.a`)}
            </Button>
            <Button onClick={() => setRun(mysteryChoice(run, 1))}>{t(`mystery.${p.eventId}.b`)}</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
