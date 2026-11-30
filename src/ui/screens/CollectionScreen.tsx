import { useState, type CSSProperties } from 'react';
import { audio } from '../../audio/audio';
import { CRAFT_COST, resonanceCost } from '../../game/config/balance';
import { previewStats } from '../../game/combat/engine';
import { FACTION_VISUALS, RARITY_VISUALS } from '../../game/data/factions';
import { HERO_LIST, HEROES } from '../../game/data/heroes';
import { claimCollectionMilestone, collectionMilestones } from '../../game/meta/achievements';
import { masteryRank, nextMasteryThreshold, resonanceCap, upgradeResonance, clone } from '../../game/economy/economy';
import { craftHero, heroBaseProbability, setWish } from '../../game/summon/summon';
import { activeTeam } from '../../game/team';
import { FACTIONS, rarityRank, type FactionId } from '../../game/types';
import { basicTargetFor } from '../../game/data/heroes';
import { formatDate, formatNumber, formatPercent, t } from '../../i18n';
import { describeEffects, describePassive } from '../../i18n/describe';
import { useGame } from '../../state/store';
import { placeHero } from '../components/TeamEditor';
import { Button, ConfirmModal, FactionChip, Fragments, HeroTile, Progress, RarityGems, RewardChips, ScreenHeader, SectionTitle, UnitPortrait } from '../components/common';
import { FactionGlyph, RoleGlyph } from '../components/Icons';
import { TraitGlyph } from '../components/team';
import { TopBar } from './HomeScreen';

export function CollectionScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const push = useGame((s) => s.push);
  const toast = useGame((s) => s.toast);
  const [tab, setTab] = useState<'heroes' | 'forge' | 'factions'>('heroes');
  const [filter, setFilter] = useState<FactionId | 'all'>('all');
  const [craftId, setCraftId] = useState<string | null>(null);
  const heroes = HERO_LIST.filter((h) => h.obtainable);
  const owned = Object.keys(save.heroes).length;
  const cap = resonanceCap(save);
  const cost = resonanceCost(save.resonance.level);
  const atCap = save.resonance.level >= cap;
  const list = heroes
    .filter((h) => filter === 'all' || h.faction === filter)
    .sort((a, b) => Number(!!save.heroes[b.id]) - Number(!!save.heroes[a.id]) || FACTIONS.indexOf(a.faction) - FACTIONS.indexOf(b.faction) || rarityRank(b.rarity) - rarityRank(a.rarity));

  return (
    <div className="screen" data-testid="collection">
      <TopBar />
      <div className="stack">
        <div className="spread">
          <h1>{t('collection.title')}</h1>
          <span className="badge">{t('collection.progress', { owned, total: heroes.length })}</span>
        </div>

        <div className="panel glow">
          <div className="spread">
            <div>
              <div className="bold">{t('collection.resonanceLevel', { n: save.resonance.level })}</div>
              <div className="tiny dim">{t('collection.resonanceDesc')}</div>
            </div>
          </div>
          <Button
            variant="primary"
            block
            style={{ marginTop: 10 }}
            disabled={atCap || save.resources.essence < cost}
            sound="reward"
            data-testid="resonance-up"
            onClick={() => {
              const r = tx((s) => upgradeResonance(s));
              if (r.ok) toast(t('collection.resonanceUpDone', { n: r.save.resonance.level }), 'success');
            }}
          >
            {atCap ? t('collection.resonanceCap', { cap }) : t('collection.resonanceUp', { cost: formatNumber(cost) })}
          </Button>
        </div>

        <div className="tabs" role="tablist">
          {(['heroes', 'forge', 'factions'] as const).map((x) => (
            <button key={x} type="button" role="tab" aria-selected={tab === x} className="chip-btn" aria-pressed={tab === x} onClick={() => setTab(x)}>
              {t(`collection.tab${x === 'heroes' ? 'Heroes' : x === 'forge' ? 'Forge' : 'Factions'}`)}
            </button>
          ))}
        </div>

        {tab !== 'factions' && (
          <div className="tabs">
            <button type="button" className="chip-btn" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              {t('common.all')}
            </button>
            {FACTIONS.map((f) => (
              <button key={f} type="button" className="chip-btn" aria-pressed={filter === f} onClick={() => setFilter(f)} aria-label={t(`faction.${f}.name`)}>
                <FactionGlyph faction={f} size={16} />
              </button>
            ))}
          </div>
        )}

        {tab === 'heroes' && (
          <>
            <div className="hero-grid">
              {list.map((h) => (
                <HeroTile key={h.id} heroId={h.id} owned={!!save.heroes[h.id]} onClick={() => push({ name: 'hero', params: { id: h.id } })} />
              ))}
            </div>
            <SectionTitle>{t('collection.milestones')}</SectionTitle>
            <div className="list">
              {collectionMilestones().map((m, i) => {
                const claimed = !!save.claimedKeys[`collection:${i}`];
                const reached = owned >= m.count;
                return (
                  <div key={i} className={`list-item ${claimed ? 'done' : ''}`}>
                    <span className="bold small" style={{ minWidth: 70 }}>
                      {t('collection.milestone', { count: m.count })}
                    </span>
                    <span className="grow">
                      <RewardChips rewards={m.rewards} />
                    </span>
                    <Button size="sm" variant={reached && !claimed ? 'primary' : 'ghost'} disabled={!reached || claimed} sound="reward" onClick={() => tx((s) => claimCollectionMilestone(s, i))}>
                      {claimed ? t('common.claimed') : t('common.claim')}
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'forge' && (
          <>
            <div className="coach small">{t('collection.forgeDesc')}</div>
            <div className="list">
              {list
                .filter((h) => !save.heroes[h.id])
                .map((h) => (
                  <div key={h.id} className="list-item">
                    <span className="avatar" style={{ borderColor: RARITY_VISUALS[h.rarity].color, boxShadow: 'none' }}>
                      <UnitPortrait heroId={h.id} />
                    </span>
                    <span className="grow">
                      <span className="bold small" style={{ display: 'block' }}>{t(h.nameKey)}</span>
                      <RarityGems rarity={h.rarity} />
                    </span>
                    <Button size="sm" variant="accent" disabled={save.resources.fragments < CRAFT_COST[h.rarity]} onClick={() => setCraftId(h.id)}>
                      <Fragments n={CRAFT_COST[h.rarity]} />
                    </Button>
                  </div>
                ))}
              {list.every((h) => save.heroes[h.id]) && <p className="small dim center">✓</p>}
            </div>
          </>
        )}

        {tab === 'factions' && (
          <div className="list">
            {FACTIONS.map((f) => {
              const fh = heroes.filter((h) => h.faction === f);
              const have = fh.filter((h) => save.heroes[h.id]).length;
              return (
                <div key={f} className="panel" style={{ borderColor: `${FACTION_VISUALS[f].color}55` }}>
                  <div className="spread">
                    <FactionChip faction={f} />
                    <span className="small">{t('collection.factionProgress', { owned: have, total: fh.length })}</span>
                  </div>
                  <p className="small" style={{ marginTop: 8 }}>
                    <i>« {t(`faction.${f}.motto`)} »</i> {t(`faction.${f}.desc`)}
                  </p>
                  <p className="tiny" style={{ marginTop: 6 }}>
                    <b>{t('hero.strengths')} :</b> {t(`faction.${f}.strengths`)}
                  </p>
                  <p className="tiny">
                    <b>{t('hero.weaknesses')} :</b> {t(`faction.${f}.weaknesses`)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={!!craftId}
        text={craftId ? t('collection.craftConfirm', { name: t(HEROES[craftId]!.nameKey), cost: CRAFT_COST[HEROES[craftId]!.rarity] }) : ''}
        onCancel={() => setCraftId(null)}
        onConfirm={() => {
          if (!craftId) return;
          const r = tx((s) => craftHero(s, craftId));
          if (r.ok) {
            audio.play('revealEpic');
            toast(t('collection.crafted', { name: t(HEROES[craftId]!.nameKey) }), 'success');
          }
          setCraftId(null);
        }}
      />
    </div>
  );
}

export function HeroDetailScreen({ id }: { id: string }) {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const commit = useGame((s) => s.commit);
  const toast = useGame((s) => s.toast);
  const def = HEROES[id];
  const [craftOpen, setCraftOpen] = useState(false);
  if (!def) return null;
  const owned = save.heroes[id];
  const xp = owned?.masteryXp ?? 0;
  const rank = masteryRank(xp);
  const next = nextMasteryThreshold(xp);
  const st = previewStats(id, save.resonance.level, rank);
  const team = activeTeam(save);
  const inTeam = team.slots.some((s) => s.heroId === id);
  const rc = RARITY_VISUALS[def.rarity].color;

  const addToTeam = () => {
    const free = ([1, 0, 2, 4, 3, 5] as const).filter((sl) => !team.slots.some((s) => s.slot === sl));
    const front = def.role === 'tank' || def.role === 'fighter';
    const ordered = front ? free : [...free.filter((s) => s >= 3), ...free.filter((s) => s < 3)];
    const slot = ordered[0];
    if (slot === undefined) {
      toast(t('hero.teamFull'), 'error');
      return;
    }
    const placed = placeHero(team.slots, id, slot);
    if (placed === 'full') {
      toast(t('hero.teamFull'), 'error');
      return;
    }
    const s = clone(save);
    const tm = s.teams.find((x) => x.id === s.activeTeamId);
    if (tm) tm.slots = placed;
    commit(s);
    toast(t('hero.added', { name: t(def.nameKey) }), 'success');
  };

  return (
    <div className="screen overlay no-nav" data-testid="hero-detail">
      <ScreenHeader title={t(def.nameKey)} />
      <div className="stack">
        <div className="hero-hero" style={{ '--rc': rc } as CSSProperties}>
          <div className="pic">
            <UnitPortrait heroId={id} unknown={!owned} />
          </div>
          <div className="caption">
            <div className="row" style={{ gap: 8 }}>
              <RarityGems rarity={def.rarity} />
              <span className="tiny bold" style={{ color: rc }}>{t(`rarity.${def.rarity}`)}</span>
            </div>
            <h1 style={{ marginTop: 4 }}>{t(def.nameKey)}</h1>
            <div className="small dim">{t(def.titleKey)}</div>
          </div>
        </div>
        <p className="small">{t(def.descriptionKey)}</p>

        <div className="row wrap">
          <FactionChip faction={def.faction} />
          <span className="badge">
            <RoleGlyph role={def.role} size={13} /> {t(`role.${def.role}`)}
          </span>
          {def.traits.map((tr) => (
            <span key={tr} className="badge">
              <TraitGlyph trait={tr} size={13} /> {t(`trait.${tr}.name`)}
            </span>
          ))}
        </div>
        <p className="tiny dim">{t(`role.${def.role}.desc`)}</p>

        <div className="panel">
          <SectionTitle>{t('hero.stats', { n: save.resonance.level })}</SectionTitle>
          <div className="stat-grid">
            <div><span className="dim">{t('stat.health')}</span><b>{formatNumber(st.maxHp)}</b></div>
            <div><span className="dim">{t('stat.attack')}</span><b>{formatNumber(st.atk)}</b></div>
            <div><span className="dim">{t('stat.defense')}</span><b>{formatNumber(st.def)}</b></div>
            <div><span className="dim">{t('stat.speed')}</span><b>{formatNumber(st.spd)}</b></div>
            <div><span className="dim">{t('stat.crit')}</span><b>{formatPercent(st.crit)}</b></div>
            <div><span className="dim">{t('stat.critDmg')}</span><b>{formatPercent(st.critDmg)}</b></div>
            <div><span className="dim">{t('stat.resistance')}</span><b>{formatNumber(st.res)}</b></div>
            <div><span className="dim">{t('stat.energyGen')}</span><b>{formatNumber(25 + st.energyGen)}</b></div>
          </div>
        </div>

        <div className="panel stack">
          <div className="ability">
            <span className="kind passive">◈</span>
            <div className="grow">
              <div className="tiny dim">{t('hero.passive')}</div>
              <div className="bold">{t(def.passiveAbility.nameKey)}</div>
              <p className="small" style={{ marginTop: 4 }}>{describePassive(def.passiveAbility)}</p>
              <p className="flavor">{t(def.passiveAbility.flavorKey)}</p>
            </div>
          </div>
          <div className="divider" />
          <div className="ability">
            <span className="kind">✦</span>
            <div className="grow">
              <div className="tiny dim">{t('hero.active')}</div>
              <div className="bold">{t(def.activeAbility.nameKey)}</div>
              <p className="small" style={{ marginTop: 4 }}>{describeEffects(def.activeAbility.effects)}</p>
              <p className="tiny dim">{t('hero.activeHint')}</p>
              <p className="flavor">{t(def.activeAbility.flavorKey)}</p>
            </div>
          </div>
          <div className="divider" />
          <div className="ability">
            <span className="kind passive">⚔</span>
            <div className="grow">
              <div className="tiny dim">{t('hero.basic')}</div>
              <p className="small">{t('hero.basicDesc', { target: t(`desc.target.${basicTargetFor(def.role, def.basicTarget)}.dat`) })}</p>
            </div>
          </div>
        </div>

        {owned ? (
          <div className="panel">
            <SectionTitle right={<span className="badge accent">{t('hero.masteryRank', { n: rank })}</span>}>{t('hero.mastery')}</SectionTitle>
            <Progress value={xp} max={next ?? xp} />
            <p className="tiny dim" style={{ marginTop: 6 }}>
              {next ? t('hero.masteryXp', { xp, next }) : t('hero.masteryMax')} · {t('hero.masteryDesc')}
            </p>
            <p className="tiny faint" style={{ marginTop: 6 }}>
              {t('hero.copies', { count: owned.copies })} · {formatDate(owned.obtainedAt)}
            </p>
            <div className="row" style={{ marginTop: 10 }}>
              <Button className="grow" size="sm" variant={inTeam ? 'ghost' : 'accent'} disabled={inTeam} onClick={addToTeam}>
                {inTeam ? t('hero.inTeam') : t('hero.addToTeam')}
              </Button>
              <Button
                className="grow"
                size="sm"
                disabled={save.profile.avatarHeroId === id}
                onClick={() => {
                  const s = clone(save);
                  s.profile.avatarHeroId = id;
                  commit(s);
                  toast(t('hero.avatarSet'), 'success');
                }}
              >
                {save.profile.avatarHeroId === id ? t('hero.isAvatar') : t('hero.setAvatar')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="panel">
            <SectionTitle>{t('hero.howToGet')}</SectionTitle>
            <p className="small">{t('hero.chancePerPull', { pct: formatPercent(heroBaseProbability(id), 2) })}</p>
            <p className="small">{t('hero.orCraft', { cost: CRAFT_COST[def.rarity] })}</p>
            <div className="row" style={{ marginTop: 10 }}>
              <Button className="grow" size="sm" variant="accent" disabled={save.resources.fragments < CRAFT_COST[def.rarity]} onClick={() => setCraftOpen(true)}>
                {t('collection.craft', { cost: CRAFT_COST[def.rarity] })}
              </Button>
              {rarityRank(def.rarity) >= 2 && (
                <Button
                  className="grow"
                  size="sm"
                  disabled={save.summon.wishHeroId === id}
                  onClick={() => {
                    const r = tx((s) => setWish(s, id));
                    if (r.ok) toast(t('hero.wishSet', { name: t(def.nameKey) }), 'success');
                  }}
                >
                  {save.summon.wishHeroId === id ? t('hero.isWish') : t('hero.makeWish')}
                </Button>
              )}
            </div>
            <p className="tiny dim" style={{ marginTop: 8 }}>
              {t('common.fragments')} : <Fragments n={save.resources.fragments} />
            </p>
          </div>
        )}

        <div className="panel">
          <SectionTitle>{t('hero.lore')}</SectionTitle>
          <p className="small">{owned ? t(def.loreKey) : '…'}</p>
        </div>
      </div>

      <ConfirmModal
        open={craftOpen}
        text={t('collection.craftConfirm', { name: t(def.nameKey), cost: CRAFT_COST[def.rarity] })}
        onCancel={() => setCraftOpen(false)}
        onConfirm={() => {
          const r = tx((s) => craftHero(s, id));
          if (r.ok) {
            audio.play('revealEpic');
            toast(t('collection.crafted', { name: t(def.nameKey) }), 'success');
          }
          setCraftOpen(false);
        }}
      />
    </div>
  );
}
