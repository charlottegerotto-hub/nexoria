import { useEffect, useState, type CSSProperties } from 'react';
import { audio, haptic } from '../../audio/audio';
import { DUPLICATE_FRAGMENTS, SUMMON } from '../../game/config/balance';
import { RARITY_VISUALS } from '../../game/data/factions';
import { COSMETICS, DEFAULT_PORTAL } from '../../game/data/cosmetics';
import { HERO_LIST, HEROES, heroesByRarity } from '../../game/data/heroes';
import { recordEventDraft } from '../../game/analytics/analytics';
import { unlockAchievementsDraft } from '../../game/meta/achievements';
import { freeSummonsAvailable, performSummons, setWish, type PullOutcome } from '../../game/summon/summon';
import { RARITIES, rarityRank, type HeroRarity } from '../../game/types';
import { formatNumber, formatPercent, t } from '../../i18n';
import { useGame } from '../../state/store';
import { Button, ConfirmModal, Essence, HeroTile, Modal, Progress, SectionTitle, UnitPortrait } from '../components/common';
import { IconHistory, IconInfo, IconPortal, IconForge } from '../components/Icons';
import { TopBar } from './HomeScreen';

export function Portal({ charging, themeId }: { charging: boolean; themeId: string }) {
  const [c1, c2, c3] = (COSMETICS[themeId] ?? COSMETICS[DEFAULT_PORTAL]!).colors;
  return (
    <svg viewBox="0 0 200 200" className={`portal ${charging ? 'charging' : ''}`} aria-hidden="true">
      <defs>
        <radialGradient id={`pcore-${themeId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff6d6" />
          <stop offset="0.3" stopColor={c1} stopOpacity="0.9" />
          <stop offset="0.65" stopColor={c3} stopOpacity="0.6" />
          <stop offset="1" stopColor="#0b0a1a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="core" cx="100" cy="100" r="70" fill={`url(#pcore-${themeId})`} />
      <g className="ring1" fill="none" stroke={c1} strokeWidth="1.5">
        <circle cx="100" cy="100" r="88" strokeDasharray="4 7" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M100 8l3 8h-6z" fill={c1} transform={`rotate(${i * 30} 100 100)`} />
        ))}
      </g>
      <g className="ring2" fill="none" stroke={c2} strokeWidth="1.2" opacity="0.8">
        <circle cx="100" cy="100" r="74" strokeDasharray="20 10 2 10" />
        <path d="M100 30l50 70-50 70-50-70z" />
      </g>
    </svg>
  );
}

export function RevealOverlay() {
  const reveal = useGame((s) => s.reveal);
  const setReveal = useGame((s) => s.setReveal);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  useEffect(() => setFlipped(new Set()), [reveal]);
  if (!reveal) return null;
  const single = reveal.length === 1;
  const flip = (i: number) => {
    if (flipped.has(i)) return;
    const o = reveal[i]!;
    const next = new Set(flipped);
    next.add(i);
    setFlipped(next);
    const sound = { common: 'revealCommon', rare: 'revealRare', epic: 'revealEpic', legendary: 'revealLegendary', mythic: 'revealMythic' } as const;
    audio.play(sound[o.rarity]);
    if (rarityRank(o.rarity) >= 3) haptic([30, 50, 60]);
  };
  const all = flipped.size === reveal.length;
  return (
    <div className="reveal" role="dialog" aria-modal="true" aria-label={t('summon.title')} data-testid="reveal">
      {reveal.some((r) => r.guarantee === 'tutorial') && <div className="coach small center">{t('summon.tutorialBanner')}</div>}
      <div className={`reveal-grid ${single ? 'single' : ''}`}>
        {reveal.map((o, i) => {
          const def = HEROES[o.heroId]!;
          const rc = RARITY_VISUALS[o.rarity].color;
          const isFlipped = flipped.has(i);
          return (
            <button
              key={i}
              type="button"
              className={`reveal-card ${isFlipped ? 'flipped' : ''} ${o.rarity}`}
              style={{ '--rc': rc } as CSSProperties}
              onClick={() => flip(i)}
              aria-label={isFlipped ? `${t(def.nameKey)}, ${t(`rarity.${o.rarity}`)}` : t('summon.reveal.tap')}
            >
              <span className="inner">
                <span className="face back">
                  <IconPortal />
                </span>
                <span className="face front">
                  <span className="pic">
                    <UnitPortrait heroId={o.heroId} />
                  </span>
                  {o.isNew ? (
                    <span className="tag new">{t('common.new')}</span>
                  ) : (
                    <span className="tag">{t('summon.duplicate', { n: o.fragments })}</span>
                  )}
                  <span className="info">
                    <span style={{ display: 'block', color: rc }}>{t(`rarity.${o.rarity}`)}</span>
                    {t(def.nameKey)}
                    {o.guarantee && (
                      <span className="tiny" style={{ display: 'block', color: 'var(--gold)' }}>
                        {t(`summon.tag.${o.guarantee}`)}
                      </span>
                    )}
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="center tiny dim" style={{ margin: '10px 0' }}>{all ? '' : t('summon.reveal.tap')}</p>
      {all ? (
        <Button variant="primary" block onClick={() => setReveal(null)} data-testid="reveal-done">
          {t('summon.reveal.done')}
        </Button>
      ) : (
        <Button
          block
          onClick={() => {
            const best = reveal.reduce((m, o) => Math.max(m, rarityRank(o.rarity)), 0);
            setFlipped(new Set(reveal.map((_, i) => i)));
            audio.play((['revealCommon', 'revealRare', 'revealEpic', 'revealLegendary', 'revealMythic'] as const)[best]!);
          }}
          data-testid="reveal-all"
        >
          {t('summon.reveal.all')}
        </Button>
      )}
    </div>
  );
}

export function SummonScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const setReveal = useGame((s) => s.setReveal);
  const push = useGame((s) => s.push);
  const commit = useGame((s) => s.commit);
  const [charging, setCharging] = useState(false);
  const [confirmTen, setConfirmTen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [wishOpen, setWishOpen] = useState(false);
  const free = freeSummonsAvailable(save);
  const owned = Object.keys(save.heroes).length;
  const total = HERO_LIST.filter((h) => h.obtainable).length;
  const wish = save.summon.wishHeroId ? HEROES[save.summon.wishHeroId] : undefined;

  const doSummon = (count: 1 | 10, payment: 'essence' | 'free') => {
    if (charging) return;
    const hadRare = Object.values(save.heroes).some((h) => rarityRank(HEROES[h.heroId]!.rarity) >= 1);
    const hadLegend = Object.values(save.heroes).some((h) => rarityRank(HEROES[h.heroId]!.rarity) >= 3);
    const res = tx((s) => performSummons(s, count, payment));
    if (!res.ok) return;
    // Analytics + achievements in a follow-up commit (same tick).
    const st = useGame.getState();
    const s = structuredClone(st.save);
    if ((save.stats.summons ?? 0) === 0) recordEventDraft(s, 'first_summon_completed');
    if (!hadRare && res.outcomes.some((o) => rarityRank(o.rarity) >= 1)) recordEventDraft(s, 'first_rare_obtained');
    if (!hadLegend && res.outcomes.some((o) => rarityRank(o.rarity) >= 3)) recordEventDraft(s, 'first_legendary_obtained');
    unlockAchievementsDraft(s, Date.now());
    commit(s, true);
    setCharging(true);
    audio.play('summonCharge');
    const reduce = document.documentElement.dataset.reducedMotion === 'true';
    setTimeout(
      () => {
        setCharging(false);
        setReveal(res.outcomes as PullOutcome[]);
      },
      reduce ? 50 : 1100,
    );
  };

  const pityRows: { key: 'epic' | 'legendary' | 'mythic'; limit: number }[] = [
    { key: 'epic', limit: SUMMON.pity.epic },
    { key: 'legendary', limit: SUMMON.pity.legendary },
    { key: 'mythic', limit: SUMMON.pity.mythic },
  ];

  return (
    <div className="screen" data-testid="summon">
      <TopBar />
      <div className="stack">
        <div className="spread">
          <div>
            <h1>{t('summon.title')}</h1>
            <p className="small dim">{t('summon.subtitle')}</p>
          </div>
          <div className="row">
            <button type="button" className="icon-btn" aria-label={t('summon.info')} onClick={() => setInfoOpen(true)}>
              <IconInfo />
            </button>
            <button type="button" className="icon-btn" aria-label={t('summon.history')} onClick={() => push({ name: 'summonHistory' })}>
              <IconHistory />
            </button>
          </div>
        </div>
        <div className="portal-wrap">
          <Portal charging={charging} themeId={save.profile.portalId} />
        </div>
        <p className="center small dim">{t('summon.collection', { owned, total })}</p>

        <div className="stack">
          {free > 0 && (
            <Button variant="accent" block onClick={() => doSummon(1, 'free')} disabled={charging} data-testid="summon-free">
              {t('summon.free')} · {t('summon.freeLeft', { count: free })}
            </Button>
          )}
          <div className="row">
            <Button className="grow" onClick={() => doSummon(1, 'essence')} disabled={charging || save.resources.essence < SUMMON.costSingle} data-testid="summon-one">
              <span>
                {t('summon.one')}
                <span className="cost" style={{ display: 'flex', justifyContent: 'center' }}>
                  <Essence n={SUMMON.costSingle} />
                </span>
              </span>
            </Button>
            <Button className="grow" variant="primary" onClick={() => setConfirmTen(true)} disabled={charging || save.resources.essence < SUMMON.costTen} data-testid="summon-ten">
              <span>
                {t('summon.ten')}
                <span className="cost" style={{ display: 'flex', justifyContent: 'center' }}>
                  <Essence n={SUMMON.costTen} />
                </span>
              </span>
            </Button>
          </div>
        </div>

        <div className="panel">
          <SectionTitle>{t('summon.guarantees')}</SectionTitle>
          <div className="list">
            {pityRows.map((r) => {
              const cur = save.summon.pity[r.key];
              const left = r.limit - cur;
              return (
                <div key={r.key}>
                  <div className="spread small">
                    <span>{t(`summon.guarantee.${r.key}`)}</span>
                    <span className="dim">{t('summon.guaranteeIn', { count: left })}</span>
                  </div>
                  <Progress value={cur} max={r.limit} gold />
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="spread">
            <SectionTitle>{t('summon.wish')}</SectionTitle>
            <Button size="sm" onClick={() => setWishOpen(true)}>
              {t('summon.wishChoose')}
            </Button>
          </div>
          {wish ? (
            <div className="row">
              <span className="avatar">
                <UnitPortrait heroId={wish.id} />
              </span>
              <div className="grow">
                <div className="bold small">{t(wish.nameKey)}</div>
                <div className="tiny dim">
                  {save.summon.wishMisses >= SUMMON.wishHardGuaranteeAfterMisses
                    ? t('summon.wishGuaranteed', { rarity: t(`rarity.${wish.rarity}`), name: t(wish.nameKey) })
                    : t(`rarity.${wish.rarity}`)}
                </div>
                {save.heroes[wish.id] && <div className="tiny faint">{t('summon.wishOwned')}</div>}
              </div>
            </div>
          ) : (
            <p className="small dim">{t('summon.wishNone')}</p>
          )}
          <p className="tiny dim" style={{ marginTop: 8 }}>{t('summon.wishDesc')}</p>
        </div>

        <button type="button" className="panel clickable row" onClick={() => useGame.getState().setTab('collection')}>
          <IconForge size={26} style={{ color: 'var(--accent-2)' }} />
          <span className="grow">
            <span className="bold" style={{ display: 'block' }}>{t('summon.forgeLink')}</span>
            <span className="tiny dim">{t('collection.forgeDesc')}</span>
          </span>
        </button>
      </div>

      <ConfirmModal
        open={confirmTen}
        text={t('summon.confirmTen', { n: formatNumber(SUMMON.costTen) })}
        onCancel={() => setConfirmTen(false)}
        onConfirm={() => {
          setConfirmTen(false);
          doSummon(10, 'essence');
        }}
      />

      <Modal open={infoOpen} onClose={() => setInfoOpen(false)} title={t('summon.rates')}>
        <div className="stack">
          <p className="small dim">{t('summon.ratesDesc')}</p>
          <table className="rate-table">
            <tbody>
              {RARITIES.map((r: HeroRarity) => (
                <tr key={r}>
                  <td style={{ color: RARITY_VISUALS[r].color, fontWeight: 700 }}>{t(`rarity.${r}`)}</td>
                  <td className="dim tiny">{t('summon.perHero', { pct: formatPercent(SUMMON.rates[r] / heroesByRarity(r).length, 2) })}</td>
                  <td>{formatPercent(SUMMON.rates[r], 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <SectionTitle>{t('summon.guarantees')}</SectionTitle>
          <p className="small">{t('summon.guaranteeRules')}</p>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {pityRows.map((r) => (
              <li key={r.key}>
                {t(`summon.guarantee.${r.key}`)} : {r.limit}
              </li>
            ))}
          </ul>
          <SectionTitle>{t('summon.duplicates')}</SectionTitle>
          <p className="small">{t('summon.duplicatesDesc')}</p>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {RARITIES.map((r) => (
              <li key={r}>{t('summon.dupRow', { rarity: t(`rarity.${r}`), n: DUPLICATE_FRAGMENTS[r] })}</li>
            ))}
          </ul>
        </div>
      </Modal>

      <Modal open={wishOpen} onClose={() => setWishOpen(false)} title={t('summon.wishChoose')}>
        <div className="stack">
          <p className="tiny dim">{t('summon.wishDesc')}</p>
          <div className="hero-grid">
            {HERO_LIST.filter((h) => h.obtainable && rarityRank(h.rarity) >= 2).map((h) => (
              <HeroTile
                key={h.id}
                heroId={h.id}
                owned={!!save.heroes[h.id]}
                selected={save.summon.wishHeroId === h.id}
                onClick={() => {
                  tx((s) => setWish(s, h.id));
                  setWishOpen(false);
                }}
              />
            ))}
          </div>
          {wish && (
            <Button
              variant="ghost"
              onClick={() => {
                tx((s) => setWish(s, null));
                setWishOpen(false);
              }}
            >
              {t('summon.wishClear')}
            </Button>
          )}
        </div>
      </Modal>
    </div>
  );
}
