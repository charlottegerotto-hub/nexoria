import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { audio } from './audio/audio';
import { isUnlocked } from './game/meta/unlocks';
import { objectiveProgress } from './game/meta/objectives';
import { freeSummonsAvailable } from './game/summon/summon';
import { t } from './i18n';
import { useGame, type BeforeInstallPromptEvent, type ScreenEntry, type Tab } from './state/store';
import { Button } from './ui/components/common';
import { IconCards, IconHome, IconPortal, IconSwords, IconUser } from './ui/components/Icons';
import { BattleScreen } from './ui/screens/BattleScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { Onboarding } from './ui/screens/Onboarding';
import { RevealOverlay, SummonScreen } from './ui/screens/SummonScreen';

const ModeScreens = () => import('./ui/screens/ModeScreens');
const ProfileScreens = () => import('./ui/screens/ProfileScreens');
const CollectionScreens = () => import('./ui/screens/CollectionScreen');

const BattleHubScreen = lazy(() => ModeScreens().then((m) => ({ default: m.BattleHubScreen })));
const CampaignScreen = lazy(() => ModeScreens().then((m) => ({ default: m.CampaignScreen })));
const DailyScreen = lazy(() => ModeScreens().then((m) => ({ default: m.DailyScreen })));
const TowerScreen = lazy(() => ModeScreens().then((m) => ({ default: m.TowerScreen })));
const ArenaScreen = lazy(() => ModeScreens().then((m) => ({ default: m.ArenaScreen })));
const ExpeditionScreen = lazy(() => ModeScreens().then((m) => ({ default: m.ExpeditionScreen })));
const CollectionScreen = lazy(() => CollectionScreens().then((m) => ({ default: m.CollectionScreen })));
const HeroDetailScreen = lazy(() => CollectionScreens().then((m) => ({ default: m.HeroDetailScreen })));
const ProfileScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.ProfileScreen })));
const AchievementsScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.AchievementsScreen })));
const SettingsScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.SettingsScreen })));
const SaveScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.SaveScreen })));
const EventsScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.EventsScreen })));
const SummonHistoryScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.SummonHistoryScreen })));
const WeeklyScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.WeeklyScreen })));
const InstallScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.InstallScreen })));
const CosmeticsScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.CosmeticsScreen })));
const AboutScreen = lazy(() => ProfileScreens().then((m) => ({ default: m.AboutScreen })));
const PreBattleScreen = lazy(() => import('./ui/screens/PreBattleScreen').then((m) => ({ default: m.PreBattleScreen })));
const TeamScreen = lazy(() => import('./ui/screens/TeamScreen').then((m) => ({ default: m.TeamScreen })));

class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(err: unknown) {
    console.error(err);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="loading" style={{ padding: 24, textAlign: 'center' }}>
          <h2>{t('error.boundary')}</h2>
          <p className="dim small">{t('error.boundaryDesc')}</p>
          <Button variant="primary" onClick={() => location.reload()}>
            {t('error.reload')}
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function TabScreen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'home':
      return <HomeScreen />;
    case 'battle':
      return <BattleHubScreen />;
    case 'summon':
      return <SummonScreen />;
    case 'collection':
      return <CollectionScreen />;
    case 'profile':
      return <ProfileScreen />;
  }
}

function StackScreen({ entry, battleKey }: { entry: ScreenEntry; battleKey: number }) {
  switch (entry.name) {
    case 'campaign':
      return <CampaignScreen />;
    case 'daily':
      return <DailyScreen />;
    case 'tower':
      return <TowerScreen />;
    case 'arena':
      return <ArenaScreen />;
    case 'expedition':
      return <ExpeditionScreen />;
    case 'team':
      return <TeamScreen mode={entry.params?.mode === 'daily' ? 'daily' : 'active'} />;
    case 'prebattle':
      return <PreBattleScreen />;
    case 'battle':
      return <BattleScreen key={battleKey} />;
    case 'hero':
      return <HeroDetailScreen id={String(entry.params?.id ?? '')} />;
    case 'achievements':
      return <AchievementsScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'save':
      return <SaveScreen />;
    case 'events':
      return <EventsScreen />;
    case 'summonHistory':
      return <SummonHistoryScreen />;
    case 'weekly':
      return <WeeklyScreen />;
    case 'install':
      return <InstallScreen />;
    case 'about':
      return <AboutScreen />;
    case 'cosmetics':
      return <CosmeticsScreen />;
  }
}

function BottomNav() {
  const tab = useGame((s) => s.tab);
  const setTab = useGame((s) => s.setTab);
  const save = useGame((s) => s.save);
  const summonDot = isUnlocked(save, 'summon') && freeSummonsAvailable(save) > 0;
  const homeDot = save.objectives.ids.some((id) => !save.objectives.claimed.includes(id) && objectiveProgress(save, id).done);
  const items: { id: Tab; icon: ReactNode; dot?: boolean }[] = [
    { id: 'home', icon: <IconHome />, dot: homeDot },
    { id: 'battle', icon: <IconSwords /> },
    { id: 'summon', icon: <IconPortal />, dot: summonDot },
    { id: 'collection', icon: <IconCards /> },
    { id: 'profile', icon: <IconUser /> },
  ];
  return (
    <nav className="bottom-nav" aria-label={t('nav.main')}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="nav-item"
          aria-current={tab === it.id ? 'page' : undefined}
          onClick={() => {
            audio.unlock();
            audio.play('click');
            setTab(it.id);
          }}
          data-testid={`nav-${it.id}`}
        >
          {it.icon}
          <span>{t(`nav.${it.id}`)}</span>
          {it.dot && <span className="dot" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}

function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className={`toast ${x.kind}`} onClick={() => dismiss(x.id)}>
          {x.text}
        </div>
      ))}
    </div>
  );
}

function PwaBanner() {
  const pwa = useGame((s) => s.pwa);
  const setPwa = useGame((s) => s.setPwa);
  if (!pwa.needRefresh) return null;
  return (
    <div className="toasts" style={{ top: 'auto', bottom: 'calc(var(--nav-h) + 12px + var(--safe-b))' }}>
      <div className="toast success stack">
        <span>{t('pwa.update')}</span>
        <div className="row">
          <Button size="sm" variant="primary" onClick={() => pwa.update?.()}>
            {t('pwa.reload')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPwa({ needRefresh: false })}>
            {t('pwa.later')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function NoticeBanner() {
  const notice = useGame((s) => s.notice);
  const clear = useGame((s) => s.clearNotice);
  if (!notice) return null;
  const key = notice === 'recovered' ? 'save.recovered' : notice === 'corruptedFresh' ? 'save.corruptedFresh' : 'save.storageUnavailable';
  return (
    <div className="toasts">
      <div className="toast error" onClick={clear} role="alert">
        {t(key)}
      </div>
    </div>
  );
}

function IntroReplay({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  return (
    <div className="intro">
      <div className="logo" style={{ marginTop: 20 }}>
        NEXORIA
      </div>
      <div className="logo-sub">{t('app.subtitle')}</div>
      <div className="art" />
      <p className="text" key={i}>
        {t(`intro.${i + 1}`)}
      </p>
      <Button variant="primary" block onClick={() => (i >= 2 ? onDone() : setI(i + 1))}>
        {i >= 2 ? t('common.continue') : t('intro.next')}
      </Button>
    </div>
  );
}

export function App() {
  const ready = useGame((s) => s.ready);
  const init = useGame((s) => s.init);
  const tab = useGame((s) => s.tab);
  const stack = useGame((s) => s.stack);
  const tutorialDone = useGame((s) => s.save.tutorial.completed);
  const battle = useGame((s) => s.battle);
  const reveal = useGame((s) => s.reveal);
  const setInstallEvent = useGame((s) => s.setInstallEvent);
  const [introReplay, setIntroReplay] = useState(false);

  useEffect(() => {
    void init();
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onIntro = () => setIntroReplay(true);
    const unlock = () => audio.unlock();
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('nexoria:intro', onIntro);
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall);
      window.removeEventListener('nexoria:intro', onIntro);
    };
  }, [init, setInstallEvent]);

  useEffect(() => {
    if (ready && tutorialDone) audio.startMusic();
  }, [ready, tutorialDone]);

  if (!ready) {
    return (
      <div className="app">
        <div className="loading">
          <div className="logo">NEXORIA</div>
          <div className="spinner" aria-hidden="true" />
          <p className="dim small">{t('app.loading')}</p>
        </div>
      </div>
    );
  }

  const top = stack[stack.length - 1];
  const battleKey = battle?.id ?? 0;
  return (
    <div className="app">
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="loading">
              <div className="spinner" aria-hidden="true" />
            </div>
          }
        >
          {!tutorialDone ? (
            <>
              <Onboarding />
              {top && <StackScreen entry={top} battleKey={battleKey} />}
            </>
          ) : (
            <>
              <TabScreen tab={tab} />
              {top && <StackScreen entry={top} battleKey={battleKey} />}
              {!top && <BottomNav />}
            </>
          )}
        </Suspense>
        {reveal && <RevealOverlay />}
        {introReplay && <IntroReplay onDone={() => setIntroReplay(false)} />}
        <Toasts />
        <NoticeBanner />
        <PwaBanner />
      </ErrorBoundary>
    </div>
  );
}
