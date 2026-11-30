import type { CSSProperties } from 'react';
import { msUntilNextUtcDay, weekStart, dayKey } from '../../game/core/time';
import { FACTION_VISUALS } from '../../game/data/factions';
import { HERO_LIST } from '../../game/data/heroes';
import { RULES } from '../../game/data/modifiers';
import { REWARDS } from '../../game/config/balance';
import { anomalyWeekend, featuredFaction } from '../../game/meta/events';
import { claimObjective, claimObjectivesBonus, OBJECTIVES, objectiveProgress } from '../../game/meta/objectives';
import { isUnlocked } from '../../game/meta/unlocks';
import { CHAPTERS, nextStage } from '../../game/modes/campaign';
import { generateDaily } from '../../game/modes/daily';
import { freeSummonsAvailable } from '../../game/summon/summon';
import { formatDate, formatDuration, formatNumber, formatPercent, t } from '../../i18n';
import { useGame } from '../../state/store';
import { audio } from '../../audio/audio';
import { campaignConfig, openPrebattle } from '../battleFlow';
import { Button, frameStyle, Progress, ResourcePills, SectionTitle, UnitPortrait } from '../components/common';
import { FactionGlyph, IconCalendar, IconCheck, IconPortal, IconSpark } from '../components/Icons';
import { useNow } from '../hooks/useNow';

export function ProfileChip() {
  const profile = useGame((s) => s.save.profile);
  const setTab = useGame((s) => s.setTab);
  return (
    <button type="button" className="profile-chip" onClick={() => setTab('profile')} aria-label={t('nav.profile')}>
      <span className={`avatar ${profile.frameId === 'prisme' ? 'frame-animated' : ''}`} style={frameStyle(profile.frameId)}>
        {profile.avatarHeroId ? <UnitPortrait heroId={profile.avatarHeroId} /> : <UnitPortrait heroId="sol_aureon" />}
        <span className="level-ring">{profile.level}</span>
      </span>
      <span style={{ minWidth: 0 }}>
        <span className="bold" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 130 }}>
          {profile.name || t('tuto.namePlaceholder')}
        </span>
        <span className="tiny dim">{profile.titleId ? t(`title.${profile.titleId}`) : t('profile.level', { n: profile.level })}</span>
      </span>
    </button>
  );
}

export function TopBar() {
  return (
    <div className="topbar">
      <ProfileChip />
      <ResourcePills />
    </div>
  );
}

export function HomeScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const push = useGame((s) => s.push);
  const setTab = useGame((s) => s.setTab);
  const toast = useGame((s) => s.toast);
  const now = useNow();
  const today = dayKey(now);
  const daily = generateDaily(today);
  const rec = save.daily.history[today];
  const next = nextStage(save);
  const free = freeSummonsAvailable(save, now);
  const faction = featuredFaction(now);
  const weekend = anomalyWeekend(now);
  const owned = Object.keys(save.heroes).length;
  const total = HERO_LIST.filter((h) => h.obtainable).length;
  const objectives = save.objectives.ids;
  const allClaimed = objectives.length > 0 && objectives.every((id) => save.objectives.claimed.includes(id));
  const weeklyMax = REWARDS.weekly.milestones[REWARDS.weekly.milestones.length - 1]!;
  const weeklyReady = REWARDS.weekly.milestones.some((m, i) => save.weekly.points >= m && !save.weekly.claimed.includes(i));
  const weekReset = weekStart(now).getTime() + 7 * 86_400_000 - now;

  return (
    <div className="screen" data-testid="home">
      <TopBar />
      <div className="stack">
        <section className="hero-banner" aria-labelledby="daily-title">
          <svg className="sigil" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="44" fill="none" stroke="#f4c95d" strokeWidth="1" strokeDasharray="3 4" />
            <circle cx="50" cy="50" r="30" fill="none" stroke="#f4c95d" strokeWidth="1.5" />
            <path d="M50 10l8 32 32 8-32 8-8 32-8-32-32-8 32-8z" fill="#f4c95d" opacity="0.5" />
          </svg>
          <div className="eyebrow">
            {t('daily.title')} · {formatDate(now, { day: 'numeric', month: 'long' })}
          </div>
          <h1 id="daily-title" style={{ marginTop: 6, fontSize: 22 }}>
            {daily.rules.slice(0, 2).map((r) => t(RULES[r]!.nameKey)).join(' · ')}
          </h1>
          <p className="small dim" style={{ marginTop: 4 }}>
            {t('daily.shared')}
          </p>
          <div className="row" style={{ marginTop: 10, gap: 4 }}>
            {daily.enemy.map((e) => (
              <span key={e.slot} className="avatar" style={{ width: 34, height: 34, borderColor: 'rgba(255,93,115,.7)', boxShadow: 'none' }}>
                <UnitPortrait heroId={e.heroId} boss={e.isBoss} />
              </span>
            ))}
          </div>
          <div className="spread" style={{ marginTop: 12 }}>
            <span className="tiny dim">
              {rec?.won
                ? t('home.daily.done', { score: formatNumber(rec.bestScore) })
                : rec
                  ? t('home.daily.tried', { score: formatNumber(rec.bestScore) })
                  : t('home.resetIn', { time: formatDuration(msUntilNextUtcDay(now)) })}
            </span>
            <Button variant="primary" size="sm" onClick={() => push({ name: 'daily' })} data-testid="home-daily">
              {t('home.daily.cta')}
            </Button>
          </div>
        </section>

        {free > 0 && isUnlocked(save, 'summon') && (
          <button type="button" className="panel clickable glow row" onClick={() => setTab('summon')} data-testid="home-free-summon">
            <IconPortal size={28} style={{ color: 'var(--gold)' }} />
            <span className="grow small bold">{t('home.freeSummon')}</span>
            <span className="badge gold">{t('summon.freeLeft', { count: free })}</span>
          </button>
        )}

        <div className="panel">
          <SectionTitle>{t('mode.campaign.name')}</SectionTitle>
          {next ? (
            <div className="spread">
              <div>
                <div className="bold">{t(CHAPTERS[next.chapter - 1]!.nameKey)}</div>
                <div className="small dim">{t('home.campaign.next', { stage: `${next.chapter}-${next.index}` })}</div>
              </div>
              <Button variant="accent" size="sm" onClick={() => openPrebattle(campaignConfig(save, next.chapter, next.index))} data-testid="home-campaign">
                {t('home.campaign.cta')}
              </Button>
            </div>
          ) : (
            <p className="small">{t('home.campaign.done')}</p>
          )}
        </div>

        {objectives.length > 0 && (
          <div className="panel">
            <SectionTitle>{t('home.objectives')}</SectionTitle>
            <div className="list">
              {objectives.map((id) => {
                const def = OBJECTIVES[id];
                if (!def) return null;
                const p = objectiveProgress(save, id);
                const claimed = save.objectives.claimed.includes(id);
                return (
                  <div key={id} className={`list-item ${claimed ? 'done' : ''}`}>
                    <span className={`check ${claimed || p.done ? 'on' : ''}`}>{(claimed || p.done) && <IconCheck />}</span>
                    <div className="grow">
                      <div className="small bold">{t(def.nameKey)}</div>
                      <Progress value={p.current} max={p.target} label={t(def.nameKey)} />
                    </div>
                    {claimed ? (
                      <span className="tiny dim">{t('common.claimed')}</span>
                    ) : (
                      <Button
                        size="sm"
                        variant={p.done ? 'primary' : 'ghost'}
                        disabled={!p.done}
                        sound="reward"
                        onClick={() => {
                          const r = tx((s) => claimObjective(s, id));
                          if (r.ok) toast(t('reward.essence', { n: REWARDS.objectives.perObjectiveEssence }), 'reward');
                        }}
                      >
                        {p.done ? t('common.claim') : `${p.current}/${p.target}`}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="spread" style={{ marginTop: 10 }}>
              <span className="tiny dim">{t('home.objectivesBonus', { n: REWARDS.objectives.allCompleteEssence })}</span>
              <Button
                size="sm"
                variant="primary"
                disabled={!allClaimed || save.objectives.bonusClaimed}
                sound="reward"
                onClick={() => {
                  const r = tx((s) => claimObjectivesBonus(s));
                  if (r.ok) audio.play('achievement');
                }}
              >
                {save.objectives.bonusClaimed ? t('common.claimed') : t('common.claim')}
              </Button>
            </div>
          </div>
        )}

        <button type="button" className="panel clickable" onClick={() => push({ name: 'weekly' })}>
          <div className="spread">
            <span className="bold">{t('home.weekly')}</span>
            <span className={`badge ${weeklyReady ? 'gold' : ''}`}>{t('weekly.points', { n: save.weekly.points })}</span>
          </div>
          <div style={{ marginTop: 8 }}>
            <Progress value={save.weekly.points} max={weeklyMax} gold />
          </div>
          <p className="tiny dim" style={{ marginTop: 6 }}>
            {t('weekly.resetIn', { time: formatDuration(weekReset) })}
          </p>
        </button>

        <button
          type="button"
          className="panel clickable"
          style={{ '--fc': FACTION_VISUALS[faction].color } as CSSProperties}
          onClick={() => push({ name: 'events' })}
        >
          <div className="row">
            <FactionGlyph faction={faction} size={30} />
            <div className="grow">
              <div className="bold">{t('home.featured', { faction: t(`faction.${faction}.name`) })}</div>
              <div className="tiny dim">{t('home.featuredDesc')}</div>
            </div>
            <IconCalendar size={20} />
          </div>
          {weekend && (
            <div className="row" style={{ marginTop: 10 }}>
              <IconSpark size={22} style={{ color: 'var(--accent-2)' }} />
              <div className="grow">
                <div className="bold small">{t('home.weekend')}</div>
                <div className="tiny dim">{t('home.weekendDesc')}</div>
              </div>
            </div>
          )}
        </button>

        <button type="button" className="panel clickable" onClick={() => setTab('collection')}>
          <div className="spread">
            <span className="bold">{t('home.collection', { owned, total })}</span>
            <span className="tiny dim">{formatPercent(owned / total)}</span>
          </div>
          <div style={{ marginTop: 8 }}>
            <Progress value={owned} max={total} />
          </div>
        </button>
      </div>
    </div>
  );
}
