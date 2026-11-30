import { useRef, useState, type CSSProperties } from 'react';
import { REWARDS } from '../../game/config/balance';
import { weekStart } from '../../game/core/time';
import { FACTION_VISUALS, RARITY_VISUALS } from '../../game/data/factions';
import { HERO_LIST, HEROES } from '../../game/data/heroes';
import { ACHIEVEMENT_LIST, claimAchievement, TITLE_IDS } from '../../game/meta/achievements';
import { currentSeason, upcomingCalendar } from '../../game/meta/events';
import { claimWeekly, weeklyMilestoneRewards } from '../../game/meta/objectives';
import { clone, factionMastery, xpToNext } from '../../game/economy/economy';
import { createNewSave } from '../../game/save/defaults';
import { exportSave, importSave, validateSave } from '../../game/save/validate';
import { FACTIONS } from '../../game/types';
import { formatDate, formatDuration, formatNumber, t } from '../../i18n';
import { useGame } from '../../state/store';
import { audio } from '../../audio/audio';
import { Button, ConfirmModal, FactionChip, frameStyle, Modal, Progress, RewardChips, ScreenHeader, SectionTitle, Segmented, Toggle, UnitPortrait } from '../components/common';
import { FactionGlyph, IconCalendar, IconDownload, IconGear, IconInfo, IconShare, IconSpark, IconTrophy, IconUpload } from '../components/Icons';
import { shareText } from '../share';
import { useNow } from '../hooks/useNow';
import { Essence, Fragments, ResourcePills } from '../components/common';
import { COSMETIC_LIST, isFree } from '../../game/data/cosmetics';
import { buyCosmetic, equipCosmetic, ownsCosmetic } from '../../game/economy/economy';
import { Portal } from './SummonScreen';

export function ProfileScreen() {
  const save = useGame((s) => s.save);
  const push = useGame((s) => s.push);
  const commit = useGame((s) => s.commit);
  const [nameOpen, setNameOpen] = useState(false);
  const [name, setName] = useState(save.profile.name);
  const [titleOpen, setTitleOpen] = useState(false);
  const p = save.profile;
  const owned = Object.keys(save.heroes).length;
  const total = HERO_LIST.filter((h) => h.obtainable).length;
  const bestDaily = Math.max(0, ...Object.values(save.daily.history).map((d) => d.bestScore));
  const achDone = ACHIEVEMENT_LIST.filter((a) => save.achievements[a.id]).length;
  const achClaimable = ACHIEVEMENT_LIST.some((a) => save.achievements[a.id] && !save.achievements[a.id]!.claimed);
  const records: [string, number][] = [
    ['record.battlesWon', save.stats.battlesWon ?? 0],
    ['record.dailyCompleted', save.stats.dailyCompleted ?? 0],
    ['record.bestDaily', bestDaily],
    ['record.towerFloor', save.tower.highestFloor],
    ['record.expeditions', save.stats.expeditionsCompleted ?? 0],
    ['record.summons', save.stats.summons ?? 0],
    ['record.arenaRating', save.arena.rating],
    ['record.daysPlayed', save.analytics.daysPlayed.length],
  ];

  return (
    <div className="screen" data-testid="profile">
      <div className="spread" style={{ marginBottom: 12 }}>
        <h1>{t('profile.heading')}</h1>
        <ResourcePills />
      </div>
      <div className="stack">
        <div className="panel glow row">
          <span className={`avatar ${p.frameId === 'prisme' ? 'frame-animated' : ''}`} style={frameStyle(p.frameId, 64)}>
            <UnitPortrait heroId={p.avatarHeroId ?? 'sol_aureon'} />
          </span>
          <div className="grow">
            <button type="button" className="bold" style={{ background: 'none', border: 0, padding: 0, fontSize: 18, fontFamily: 'var(--font-display)' }} onClick={() => setNameOpen(true)}>
              {p.name || t('tuto.namePlaceholder')} ✎
            </button>
            <div>
              <button type="button" className="chip-btn" style={{ minHeight: 30, marginTop: 4 }} onClick={() => setTitleOpen(true)}>
                {p.titleId ? t(`title.${p.titleId}`) : t('title.none')}
              </button>
            </div>
            <div className="tiny dim" style={{ marginTop: 6 }}>
              {t('profile.level', { n: p.level })} · {t('profile.xp', { xp: p.xp, next: xpToNext(p.level) })}
            </div>
            <Progress value={p.xp} max={xpToNext(p.level)} gold />
          </div>
        </div>

        <div className="row wrap">
          <Button className="grow" onClick={() => push({ name: 'achievements' })}>
            <IconTrophy size={18} /> {t('profile.achievements')} ({achDone}){achClaimable ? ' •' : ''}
          </Button>
          <Button className="grow" onClick={() => push({ name: 'events' })}>
            <IconCalendar size={18} /> {t('home.calendar')}
          </Button>
        </div>
        <Button onClick={() => push({ name: 'cosmetics' })} data-testid="open-cosmetics">
          <IconSpark size={18} /> {t('cosmetics.title')}
        </Button>

        <div className="panel">
          <SectionTitle>{t('profile.records')}</SectionTitle>
          <div className="stat-grid">
            {records.map(([k, v]) => (
              <div key={k}>
                <span className="dim small">{t(k)}</span>
                <b>{formatNumber(v)}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <SectionTitle>{t('profile.factionMastery')}</SectionTitle>
          <p className="tiny dim" style={{ marginBottom: 8 }}>{t('profile.factionMasteryDesc')}</p>
          <div className="list">
            {FACTIONS.map((f) => {
              const v = factionMastery(save, f);
              return (
                <div key={f} className="spread">
                  <FactionChip faction={f} />
                  <div style={{ width: '45%' }}>
                    <Progress value={v} max={20} />
                  </div>
                  <span className="tiny bold">{v}/20</span>
                </div>
              );
            })}
          </div>
        </div>

        <Button onClick={() => void shareText(t('share.collectionText', { owned, total, level: p.level }), 'collection')}>
          <IconShare size={18} /> {t('profile.shareCollection')}
        </Button>

        <div className="list">
          <Button onClick={() => push({ name: 'settings' })}>
            <IconGear size={18} /> {t('profile.settings')}
          </Button>
          <Button onClick={() => push({ name: 'save' })}>
            <IconDownload size={18} /> {t('profile.save')}
          </Button>
          <Button onClick={() => push({ name: 'install' })}>
            <IconUpload size={18} /> {t('profile.install')}
          </Button>
          <Button onClick={() => push({ name: 'about' })}>
            <IconInfo size={18} /> {t('profile.about')}
          </Button>
        </div>
      </div>

      <Modal open={nameOpen} onClose={() => setNameOpen(false)} title={t('profile.name')}>
        <div className="stack">
          <input className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-label={t('profile.namePrompt')} placeholder={t('tuto.namePlaceholder')} />
          <Button
            variant="primary"
            onClick={() => {
              const s = clone(save);
              s.profile.name = name.trim().slice(0, 20);
              commit(s);
              setNameOpen(false);
            }}
          >
            {t('common.save')}
          </Button>
        </div>
      </Modal>

      <Modal open={titleOpen} onClose={() => setTitleOpen(false)} title={t('profile.titleLabel')}>
        <div className="list">
          {[null, ...TITLE_IDS].map((id) => {
            const unlocked = id === null || save.cosmetics.titles.includes(id);
            return (
              <button
                key={id ?? 'none'}
                type="button"
                className={`list-item ${p.titleId === id ? 'done' : ''}`}
                disabled={!unlocked}
                style={{ opacity: unlocked ? 1 : 0.4, width: '100%', color: 'inherit', textAlign: 'left' }}
                onClick={() => {
                  const s = clone(save);
                  s.profile.titleId = id;
                  commit(s);
                  setTitleOpen(false);
                }}
              >
                {id ? t(`title.${id}`) : t('title.none')}
                {!unlocked && ' 🔒'}
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}

export function AchievementsScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const done = ACHIEVEMENT_LIST.filter((a) => save.achievements[a.id]).length;
  const sorted = ACHIEVEMENT_LIST.slice().sort((a, b) => {
    const sa = save.achievements[a.id];
    const sb = save.achievements[b.id];
    const ra = sa && !sa.claimed ? 0 : sa ? 2 : 1;
    const rb = sb && !sb.claimed ? 0 : sb ? 2 : 1;
    return ra - rb;
  });
  return (
    <div className="screen overlay no-nav" data-testid="achievements">
      <ScreenHeader title={t('achievements.title')} />
      <p className="small dim" style={{ marginBottom: 10 }}>{t('achievements.progress', { done, total: ACHIEVEMENT_LIST.length })}</p>
      <div className="list">
        {sorted.map((a) => {
          const st = save.achievements[a.id];
          const [cur, target] = a.progress(save);
          const hidden = a.hidden && !st;
          return (
            <div key={a.id} className={`list-item ${st ? 'done' : ''}`} style={{ alignItems: 'flex-start' }}>
              <IconTrophy size={22} style={{ color: st ? 'var(--gold)' : 'var(--text-faint)', flex: 'none', marginTop: 2 }} />
              <div className="grow">
                <div className="bold small">{hidden ? t('achievements.hidden') : t(a.nameKey)}</div>
                {!hidden && <div className="tiny dim">{t(a.descKey)}</div>}
                {!st && !hidden && (
                  <div style={{ marginTop: 6 }}>
                    <Progress value={cur} max={target} />
                    <span className="tiny faint">
                      {cur}/{target}
                    </span>
                  </div>
                )}
                {!hidden && (
                  <div style={{ marginTop: 6 }}>
                    <RewardChips rewards={a.rewards} />
                  </div>
                )}
              </div>
              {st && (
                <Button size="sm" variant={st.claimed ? 'ghost' : 'primary'} disabled={st.claimed} sound="reward" onClick={() => tx((s) => claimAchievement(s, a.id))}>
                  {st.claimed ? t('common.claimed') : t('common.claim')}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WeeklyScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const now = useNow();
  const w = REWARDS.weekly;
  const reset = weekStart(now).getTime() + 7 * 86_400_000 - now;
  return (
    <div className="screen overlay no-nav" data-testid="weekly">
      <ScreenHeader title={t('weekly.title')} />
      <div className="stack">
        <p className="small dim">{t('weekly.desc')}</p>
        <div className="panel glow">
          <div className="spread">
            <span className="bold">{t('weekly.points', { n: save.weekly.points })}</span>
            <span className="tiny dim">{t('weekly.resetIn', { time: formatDuration(reset) })}</span>
          </div>
          <div style={{ marginTop: 8 }}>
            <Progress value={save.weekly.points} max={w.milestones[w.milestones.length - 1]!} gold />
          </div>
        </div>
        <div className="list">
          {w.milestones.map((m, i) => {
            const claimed = save.weekly.claimed.includes(i);
            const reached = save.weekly.points >= m;
            return (
              <div key={m} className={`list-item ${claimed ? 'done' : ''}`}>
                <span className="bold small" style={{ minWidth: 56 }}>{t('common.points', { n: m })}</span>
                <span className="grow">
                  <RewardChips rewards={weeklyMilestoneRewards(i)} />
                </span>
                <Button size="sm" variant={reached && !claimed ? 'primary' : 'ghost'} disabled={!reached || claimed} sound="reward" onClick={() => tx((s) => claimWeekly(s, i))}>
                  {claimed ? t('common.claimed') : t('common.claim')}
                </Button>
              </div>
            );
          })}
        </div>
        <p className="tiny dim">{t('weekly.final')}</p>
      </div>
    </div>
  );
}

export function EventsScreen() {
  const now = useNow();
  const season = currentSeason(now);
  return (
    <div className="screen overlay no-nav" data-testid="events">
      <ScreenHeader title={t('events.title')} />
      <div className="stack">
        <p className="small dim">{t('events.desc')}</p>
        {season && (
          <div className="panel glow">
            <div className="bold">{t(season.nameKey)}</div>
            <div className="tiny dim">{t('events.seasonUntil', { date: formatDate(new Date(`${season.end}T00:00:00Z`)) })}</div>
          </div>
        )}
        <div className="list">
          {upcomingCalendar(6, now).map((e) => (
            <div key={e.weekStart.toISOString()} className={`list-item ${e.current ? 'done' : ''}`} style={{ '--fc': FACTION_VISUALS[e.faction].color } as CSSProperties}>
              <FactionGlyph faction={e.faction} size={28} />
              <div className="grow">
                <div className="small bold">{t('events.featured', { faction: t(`faction.${e.faction}.name`) })}</div>
                <div className="tiny dim">{t('events.week', { date: formatDate(e.weekStart, { day: 'numeric', month: 'long' }) })}</div>
              </div>
              {e.current && <span className="badge gold">{t('events.current')}</span>}
            </div>
          ))}
        </div>
        <div className="panel small">{t('events.weekend')}</div>
        <p className="tiny dim">{t('home.featuredDesc')}</p>
      </div>
    </div>
  );
}

export function SummonHistoryScreen() {
  const save = useGame((s) => s.save);
  const hist = save.summon.history.slice().reverse();
  return (
    <div className="screen overlay no-nav" data-testid="summon-history">
      <ScreenHeader title={t('summon.history')} />
      <p className="small dim" style={{ marginBottom: 10 }}>{t('summon.historyCount', { count: save.summon.totalPulls })}</p>
      {hist.length === 0 ? (
        <p className="dim">{t('summon.historyEmpty')}</p>
      ) : (
        <div className="list">
          {hist.map((h, i) => {
            const def = HEROES[h.heroId];
            if (!def) return null;
            return (
              <div key={i} className="list-item">
                <span className="avatar" style={{ width: 36, height: 36, borderColor: RARITY_VISUALS[h.rarity].color, boxShadow: 'none' }}>
                  <UnitPortrait heroId={h.heroId} />
                </span>
                <div className="grow">
                  <div className="small bold">{t(def.nameKey)}</div>
                  <div className="tiny" style={{ color: RARITY_VISUALS[h.rarity].color }}>
                    {t(`rarity.${h.rarity}`)}
                    {h.guarantee ? ` · ${t(`summon.tag.${h.guarantee}`)}` : ''}
                    {h.duplicate ? ` · ${t('summon.duplicate', { n: h.fragments })}` : ''}
                  </div>
                </div>
                <span className="tiny faint">{formatDate(h.at, { day: 'numeric', month: 'short' })}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SettingsScreen() {
  const save = useGame((s) => s.save);
  const commit = useGame((s) => s.commit);
  const st = save.settings;
  const set = (patch: Partial<typeof st>) => {
    const s = clone(save);
    s.settings = { ...s.settings, ...patch };
    commit(s);
  };
  const setConsent = (v: boolean) => {
    const s = clone(save);
    s.analytics.consent = v;
    if (!v) s.analytics.events = [];
    commit(s);
  };
  const replayIntro = () => {
    const s = clone(save);
    s.tutorial = { ...s.tutorial, step: 0 };
    s.claimedKeys['intro:replay'] = Date.now();
    commit(s);
    useGame.getState().resetStack();
    window.dispatchEvent(new CustomEvent('nexoria:intro'));
  };
  return (
    <div className="screen overlay no-nav" data-testid="settings">
      <ScreenHeader title={t('settings.title')} />
      <div className="stack">
        <div className="panel stack">
          <SectionTitle>{t('settings.audio')}</SectionTitle>
          <label className="field">
            <span className="small">{t('settings.music')}</span>
            <input type="range" min={0} max={1} step={0.05} value={st.musicVolume} onChange={(e) => set({ musicVolume: Number(e.target.value) })} />
          </label>
          <label className="field">
            <span className="small">{t('settings.sfx')}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={st.sfxVolume}
              onChange={(e) => set({ sfxVolume: Number(e.target.value) })}
              onPointerUp={() => audio.play('reward')}
            />
          </label>
          <div className="spread">
            <span className="small">{t('settings.mute')}</span>
            <Toggle checked={st.muted} onChange={(v) => set({ muted: v })} label={t('settings.mute')} />
          </div>
          <div className="spread">
            <span className="small">{t('settings.vibration')}</span>
            <Toggle checked={st.vibration} onChange={(v) => set({ vibration: v })} label={t('settings.vibration')} />
          </div>
        </div>
        <div className="panel stack">
          <SectionTitle>{t('settings.display')}</SectionTitle>
          <div className="spread">
            <span className="small">{t('settings.reducedMotion')}</span>
            <Segmented
              label={t('settings.reducedMotion')}
              value={st.reducedMotion}
              onChange={(v) => set({ reducedMotion: v })}
              options={[
                { value: 'system', label: t('settings.rm.system') },
                { value: 'on', label: t('settings.rm.on') },
                { value: 'off', label: t('settings.rm.off') },
              ]}
            />
          </div>
          <div className="spread">
            <div>
              <div className="small">{t('settings.lowFx')}</div>
              <div className="tiny dim">{t('settings.lowFxDesc')}</div>
            </div>
            <Toggle checked={st.lowFx} onChange={(v) => set({ lowFx: v })} label={t('settings.lowFx')} />
          </div>
          <div className="spread">
            <span className="small">{t('settings.battleSpeed')}</span>
            <Segmented label={t('settings.battleSpeed')} value={st.battleSpeed} onChange={(v) => set({ battleSpeed: v })} options={[{ value: 1, label: '×1' }, { value: 2, label: '×2' }]} />
          </div>
          <div className="spread">
            <span className="small">{t('settings.language')}</span>
            <span className="badge">{t('settings.languageValue')}</span>
          </div>
        </div>
        <div className="panel stack">
          <div className="spread">
            <div>
              <div className="small">{t('settings.analytics')}</div>
              <div className="tiny dim">{t('settings.analyticsDesc')}</div>
            </div>
            <Toggle checked={save.analytics.consent} onChange={setConsent} label={t('settings.analytics')} />
          </div>
        </div>
        <Button onClick={replayIntro}>{t('settings.replayIntro')}</Button>
      </div>
    </div>
  );
}

export function SaveScreen() {
  const save = useGame((s) => s.save);
  const toast = useGame((s) => s.toast);
  const replaceSave = useGame((s) => s.replaceSave);
  const writeBackup = useGame((s) => s.writeBackup);
  const readBackup = useGame((s) => s.readBackup);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof importSave> | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [word, setWord] = useState('');

  const doExport = () => {
    const blob = new Blob([exportSave(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexoria-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(t('save.exported'), 'success');
  };

  return (
    <div className="screen overlay no-nav" data-testid="save-screen">
      <ScreenHeader title={t('save.title')} />
      <div className="stack">
        <div className="coach small">{t('save.localWarning')}</div>
        <p className="tiny dim">{t('save.lastSaved')}</p>
        <Button variant="primary" onClick={doExport} data-testid="export-save">
          <IconDownload size={18} /> {t('save.export')}
        </Button>
        <Button onClick={() => fileRef.current?.click()} data-testid="import-save">
          <IconUpload size={18} /> {t('save.import')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="import-file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const text = await f.text();
              setPending(importSave(text));
            } catch {
              toast(t('save.importError'), 'error');
            }
          }}
        />
        <Button onClick={() => setRestoreOpen(true)}>{t('save.restoreBackup')}</Button>
        <Button variant="danger" onClick={() => setResetOpen(true)}>
          {t('save.reset')}
        </Button>
        <p className="tiny faint">{t('save.security')}</p>
      </div>

      <ConfirmModal
        open={!!pending}
        text={t('save.importConfirm')}
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return;
          await writeBackup();
          await replaceSave(pending);
          setPending(null);
          toast(t('save.imported'), 'success');
        }}
      />
      <ConfirmModal
        open={restoreOpen}
        text={t('save.restoreConfirm')}
        onCancel={() => setRestoreOpen(false)}
        onConfirm={async () => {
          setRestoreOpen(false);
          const raw = await readBackup();
          if (!raw) {
            toast(t('save.noBackup'), 'error');
            return;
          }
          try {
            const restored = validateSave(raw);
            await replaceSave(restored);
            toast(t('save.restored'), 'success');
          } catch {
            toast(t('save.noBackup'), 'error');
          }
        }}
      />
      <ConfirmModal
        open={resetOpen}
        text={t('save.resetConfirm')}
        danger
        confirmDisabled={word.trim().toUpperCase() !== t('save.resetWord')}
        onCancel={() => {
          setResetOpen(false);
          setWord('');
        }}
        onConfirm={async () => {
          await writeBackup();
          setResetOpen(false);
          setWord('');
          await replaceSave(createNewSave());
        }}
      >
        <label className="field">
          <span className="small">{t('save.resetType', { word: t('save.resetWord') })}</span>
          <input className="input" value={word} onChange={(e) => setWord(e.target.value)} aria-label={t('save.resetType', { word: t('save.resetWord') })} />
        </label>
      </ConfirmModal>
    </div>
  );
}

export function InstallScreen() {
  const installEvent = useGame((s) => s.installEvent);
  const setInstallEvent = useGame((s) => s.setInstallEvent);
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone);
  return (
    <div className="screen overlay no-nav" data-testid="install">
      <ScreenHeader title={t('install.title')} />
      <div className="stack">
        <p className="small">{t('install.desc')}</p>
        {standalone ? (
          <div className="panel glow small">{t('install.installed')}</div>
        ) : installEvent ? (
          <Button
            variant="primary"
            onClick={async () => {
              await installEvent.prompt();
              setInstallEvent(null);
            }}
          >
            {t('install.button')}
          </Button>
        ) : null}
        <div className="panel small stack">
          <p>{t('install.ios')}</p>
          <p>{t('install.android')}</p>
          <p>{t('install.desktop')}</p>
        </div>
      </div>
    </div>
  );
}

export function AboutScreen() {
  return (
    <div className="screen overlay no-nav" data-testid="about">
      <ScreenHeader title={t('profile.about')} />
      <div className="stack">
        <div className="logo">NEXORIA</div>
        <div className="logo-sub">{t('app.subtitle')}</div>
        <p className="small">{t('about.text')}</p>
        <p className="small">{t('about.ai')}</p>
        <p className="tiny dim">{t('about.credits')}</p>
        <p className="tiny faint">{t('about.version', { v: __APP_VERSION__ })}</p>
      </div>
    </div>
  );
}

export function CosmeticsScreen() {
  const save = useGame((s) => s.save);
  const tx = useGame((s) => s.tx);
  const toast = useGame((s) => s.toast);
  const [pending, setPending] = useState<string | null>(null);
  const render = (kind: 'frame' | 'portal') =>
    COSMETIC_LIST.filter((c) => c.kind === kind).map((c) => {
      const owned = ownsCosmetic(save, c.id);
      const equipped = kind === 'frame' ? save.profile.frameId === c.id : save.profile.portalId === c.id;
      const affordable = (c.price.essence ?? 0) <= save.resources.essence && (c.price.fragments ?? 0) <= save.resources.fragments;
      return (
        <div key={c.id} className={`list-item ${equipped ? 'done' : ''}`}>
          {kind === 'frame' ? (
            <span className={`avatar ${c.animated ? 'frame-animated' : ''}`} style={frameStyle(c.id, 46)}>
              <UnitPortrait heroId={save.profile.avatarHeroId ?? 'sol_aureon'} />
            </span>
          ) : (
            <span style={{ width: 46, height: 46, flex: 'none' }}>
              <Portal charging={false} themeId={c.id} />
            </span>
          )}
          <div className="grow">
            <div className="small bold">{t(c.nameKey)}</div>
            <div className="tiny dim">
              {isFree(c) ? t('cosmetics.free') : owned ? t('cosmetics.owned') : c.price.essence ? <Essence n={c.price.essence} /> : <Fragments n={c.price.fragments ?? 0} />}
            </div>
          </div>
          {owned ? (
            <Button size="sm" variant={equipped ? 'ghost' : 'accent'} disabled={equipped} onClick={() => tx((s) => equipCosmetic(s, c.id))}>
              {equipped ? t('cosmetics.equipped') : t('cosmetics.equip')}
            </Button>
          ) : (
            <Button size="sm" variant="primary" disabled={!affordable} onClick={() => setPending(c.id)}>
              {t('cosmetics.buy')}
            </Button>
          )}
        </div>
      );
    });
  const pendingDef = pending ? COSMETIC_LIST.find((c) => c.id === pending) : undefined;
  return (
    <div className="screen overlay no-nav" data-testid="cosmetics">
      <ScreenHeader title={t('cosmetics.title')} />
      <div className="stack">
        <ResourcePills />
        <p className="small dim">{t('cosmetics.desc')}</p>
        <SectionTitle>{t('cosmetics.frames')}</SectionTitle>
        <div className="list">{render('frame')}</div>
        <SectionTitle>{t('cosmetics.portals')}</SectionTitle>
        <div className="list">{render('portal')}</div>
      </div>
      <ConfirmModal
        open={!!pendingDef}
        text={
          pendingDef
            ? t('cosmetics.confirm', {
                name: t(pendingDef.nameKey),
                price: pendingDef.price.essence ? t('reward.essence', { n: pendingDef.price.essence }).replace('+', '') : t('reward.fragments', { n: pendingDef.price.fragments ?? 0 }).replace('+', ''),
              })
            : ''
        }
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (!pendingDef) return;
          const r = tx((s) => buyCosmetic(s, pendingDef.id));
          if (r.ok) {
            const eq = equipCosmetic(r.save, pendingDef.id);
            if (eq.ok) useGame.getState().commit(eq.save, true);
            toast(t('cosmetics.bought', { name: t(pendingDef.nameKey) }), 'success');
          }
          setPending(null);
        }}
      />
    </div>
  );
}
