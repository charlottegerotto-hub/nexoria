/**
 * First-time user experience (~2–3 minutes):
 * intro → name → starter Échos → formation → first battle (orders) → welcome summon
 * (clearly labelled as predefined) → first synergy → daily challenge pointer.
 * Steps are persisted in save.tutorial.step so closing the app resumes where the player left.
 */
import { useState } from 'react';
import { audio } from '../../audio/audio';
import { recordEventDraft } from '../../game/analytics/analytics';
import { computeSynergies } from '../../game/combat/synergies';
import { applyRewardsDraft, clone } from '../../game/economy/economy';
import { refreshPeriodic } from '../../game/meta/objectives';
import { performTutorialSummon, TUTORIAL_HERO_ID } from '../../game/summon/summon';
import type { SaveData } from '../../game/save/schema';
import type { TeamSlotAssignment } from '../../game/types';
import { t } from '../../i18n';
import { useGame } from '../../state/store';
import { startBattle, tutorialConfig } from '../battleFlow';
import { Button, ConfirmModal, HeroTile } from '../components/common';
import { TeamEditor } from '../components/TeamEditor';
import { SynergyPanel } from '../components/team';

export const STARTER_HEROES = ['sol_aureon', 'pri_ignis', 'aby_nyx', 'chr_tic'];
const STARTER_SLOTS: TeamSlotAssignment[] = [
  { heroId: 'aby_nyx', slot: 3 },
  { heroId: 'pri_ignis', slot: 4 },
  { heroId: 'chr_tic', slot: 5 },
];

function grantStarterDraft(s: SaveData, now: number): void {
  if (s.claimedKeys['tutorial:starter']) return;
  s.claimedKeys['tutorial:starter'] = now;
  applyRewardsDraft(s, STARTER_HEROES.map((heroId) => ({ type: 'hero' as const, heroId })), now);
  const team = s.teams.find((x) => x.id === s.activeTeamId);
  if (team && team.slots.length === 0) team.slots = STARTER_SLOTS.map((x) => ({ ...x }));
}

function completeDraft(s: SaveData, skipped: boolean, now: number): SaveData {
  s.tutorial = { completed: true, skipped, step: 99 };
  recordEventDraft(s, skipped ? 'tutorial_skipped' : 'tutorial_completed');
  return refreshPeriodic(s, now);
}

/** Skip: same baseline as the guided path (starter team, welcome hero, first-battle reward). */
export function skipTutorial(save: SaveData, now = Date.now()): SaveData {
  let s = clone(save);
  grantStarterDraft(s, now);
  const summoned = performTutorialSummon(s, now);
  if (summoned.ok) s = summoned.save;
  if (!s.claimedKeys['tutorial:battle']) {
    s.claimedKeys['tutorial:battle'] = now;
    applyRewardsDraft(s, [{ type: 'essence', amount: 100 }, { type: 'xp', amount: 60 }], now);
  }
  const team = s.teams.find((x) => x.id === s.activeTeamId);
  if (team) {
    if (!team.slots.some((x) => x.heroId === 'sol_aureon')) team.slots.push({ heroId: 'sol_aureon', slot: 1 });
    if (!team.slots.some((x) => x.heroId === TUTORIAL_HERO_ID) && team.slots.length < 5) team.slots.push({ heroId: TUTORIAL_HERO_ID, slot: 0 });
  }
  return completeDraft(s, true, now);
}

function IntroArt() {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="ia" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff6d6" />
          <stop offset="0.35" stopColor="#f4c95d" stopOpacity="0.8" />
          <stop offset="1" stopColor="#8f7cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="80" fill="url(#ia)" opacity="0.6" />
      <g fill="none" stroke="#f4c95d" strokeWidth="1.2">
        <path d="M100 20l12 50 50 12-50 12-12 50-12-50-50-12 50-12z" fill="#f4c95d" fillOpacity="0.25" />
        <circle cx="100" cy="100" r="60" strokeDasharray="3 6" />
        <path d="M40 60l30 20M160 60l-30 20M60 160l20-30M140 160l-20-30" stroke="#5ee1ff" opacity="0.7" />
      </g>
    </svg>
  );
}

export function Onboarding() {
  const save = useGame((s) => s.save);
  const commit = useGame((s) => s.commit);
  const tx = useGame((s) => s.tx);
  const setReveal = useGame((s) => s.setReveal);
  const reveal = useGame((s) => s.reveal);
  const battle = useGame((s) => s.battle);
  const [intro, setIntro] = useState(save.tutorial.step === 0 ? 0 : 3);
  const [name, setName] = useState(save.profile.name);
  const [skipOpen, setSkipOpen] = useState(false);
  const step = save.tutorial.step;
  const team = save.teams.find((x) => x.id === save.activeTeamId) ?? save.teams[0]!;

  const setStep = (n: number, mutate?: (s: SaveData) => void) => {
    const s = clone(useGame.getState().save);
    s.tutorial.step = n;
    mutate?.(s);
    commit(s, true);
  };

  const doSkip = () => {
    commit(skipTutorial(useGame.getState().save), true);
    setSkipOpen(false);
  };

  // A battle (step 4) or reveal (step 5) is displayed by the App shell above this flow.
  if (battle || reveal) return null;

  if (step === 0 && intro < 3) {
    return (
      <div className="intro" data-testid="intro">
        <div className="logo" style={{ marginTop: 20 }}>
          NEXORIA
        </div>
        <div className="logo-sub">{t('app.subtitle')}</div>
        <div className="art">
          <IntroArt />
        </div>
        <p className="text" key={intro}>
          {t(`intro.${intro + 1}`)}
        </p>
        <div className="stack" style={{ marginTop: 16 }}>
          <Button
            variant="primary"
            block
            data-testid="intro-next"
            onClick={() => {
              audio.unlock();
              audio.startMusic();
              setIntro(intro + 1);
            }}
          >
            {t('intro.next')}
          </Button>
          <div className="row">
            <Button className="grow" variant="ghost" onClick={() => setIntro(3)} data-testid="intro-skip">
              {t('intro.skip')}
            </Button>
            <Button className="grow" variant="ghost" onClick={() => setSkipOpen(true)} data-testid="tutorial-skip">
              {t('tuto.skipAll')}
            </Button>
          </div>
        </div>
        <ConfirmModal open={skipOpen} text={t('tuto.skipConfirm')} onCancel={() => setSkipOpen(false)} onConfirm={doSkip} />
      </div>
    );
  }

  const shell = (children: React.ReactNode, stepNo: number) => (
    <div className="screen no-nav" data-testid={`tutorial-step-${stepNo}`} key={`step-${step}`}>
      <div className="spread" style={{ marginBottom: 12 }}>
        <span className="badge accent">{t('tuto.step', { n: stepNo, total: 6 })}</span>
        <Button size="sm" variant="ghost" onClick={() => setSkipOpen(true)}>
          {t('tuto.skipAll')}
        </Button>
      </div>
      {children}
      <ConfirmModal open={skipOpen} text={t('tuto.skipConfirm')} onCancel={() => setSkipOpen(false)} onConfirm={doSkip} />
    </div>
  );

  // Step 1 — name
  if (step <= 1) {
    return shell(
      <div className="stack">
        <h1>{t('tuto.name')}</h1>
        <input className="input" value={name} maxLength={20} placeholder={t('tuto.namePlaceholder')} onChange={(e) => setName(e.target.value)} aria-label={t('tuto.name')} data-testid="name-input" />
        <Button
          variant="primary"
          block
          data-testid="name-confirm"
          onClick={() =>
            setStep(2, (s) => {
              s.profile.name = name.trim().slice(0, 20);
              recordEventDraft(s, 'tutorial_started');
              grantStarterDraft(s, Date.now());
            })
          }
        >
          {t('tuto.nameConfirm')}
        </Button>
      </div>,
      1,
    );
  }

  // Step 2 — starter heroes
  if (step === 2) {
    return shell(
      <div className="stack">
        <h1>{t('tuto.starter')}</h1>
        <p className="small dim">{t('tuto.starterDesc')}</p>
        <div className="hero-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {STARTER_HEROES.map((id) => (
            <HeroTile key={id} heroId={id} />
          ))}
        </div>
        <Button variant="primary" block onClick={() => setStep(3)} data-testid="tuto-next">
          {t('common.continue')}
        </Button>
      </div>,
      2,
    );
  }

  // Step 3 — formation: place Auréon front centre
  if (step === 3) {
    const placed = team.slots.some((s) => s.heroId === 'sol_aureon' && s.slot < 3);
    return shell(
      <div className="stack">
        <h1>{t('tuto.formation')}</h1>
        <div className="coach small">{placed ? t('tuto.formationDone') : t('tuto.formationDesc')}</div>
        <TeamEditor
          slots={team.slots}
          onChange={(slots) => {
            const s = clone(useGame.getState().save);
            const tm = s.teams.find((x) => x.id === s.activeTeamId);
            if (tm) tm.slots = slots;
            commit(s);
          }}
          roster={STARTER_HEROES}
          guided={placed ? undefined : { heroId: 'sol_aureon', slot: 1 }}
          hideSynergies
        />
        <Button variant="primary" block disabled={!placed} onClick={() => setStep(4)} data-testid="tuto-next">
          {t('common.continue')}
        </Button>
      </div>,
      3,
    );
  }

  // Step 4 — first battle
  if (step === 4) {
    const won = !!save.claimedKeys['tutorial:battle'];
    if (won) {
      setTimeout(() => setStep(5), 0);
      return null;
    }
    return shell(
      <div className="stack">
        <h1>{t('tuto.battle')}</h1>
        <div className="coach small">{t('tuto.battleDesc')}</div>
        <Button
          variant="primary"
          block
          data-testid="tuto-battle"
          onClick={() => {
            const cur = useGame.getState().save;
            const tm = cur.teams.find((x) => x.id === cur.activeTeamId)!;
            startBattle(tutorialConfig(), tm.slots, ['shield', 'focus']);
          }}
        >
          {t('tuto.toBattle')}
        </Button>
      </div>,
      4,
    );
  }

  // Step 5 — welcome summon
  if (step === 5) {
    return shell(
      <div className="stack">
        <h1>{t('tuto.summon')}</h1>
        <div className="coach small">{t('tuto.summonDesc')}</div>
        <Button
          variant="primary"
          block
          data-testid="tuto-summon"
          onClick={() => {
            const r = tx((s) => performTutorialSummon(s));
            if (r.ok) {
              audio.play('summonCharge');
              setReveal(r.outcomes);
              setStep(6);
            } else if (r.reason === 'alreadyClaimed') {
              setStep(6);
            }
          }}
        >
          {t('tuto.summonButton')}
        </Button>
      </div>,
      5,
    );
  }

  // Step 6 — first synergy
  if (step === 6) {
    const ids = team.slots.map((s) => s.heroId);
    const solActive = computeSynergies(ids).some((s) => s.synergyId === 'f_solariens' && s.tierIndex >= 0);
    return shell(
      <div className="stack">
        <h1>{t('tuto.synergy')}</h1>
        <div className="coach small">{solActive ? t('tuto.synergyDone') : t('tuto.synergyDesc')}</div>
        <TeamEditor
          slots={team.slots}
          onChange={(slots) => {
            const s = clone(useGame.getState().save);
            const tm = s.teams.find((x) => x.id === s.activeTeamId);
            if (tm) tm.slots = slots;
            commit(s);
          }}
          roster={[...STARTER_HEROES, TUTORIAL_HERO_ID]}
          guided={solActive ? undefined : { heroId: TUTORIAL_HERO_ID, slot: null }}
          hideSynergies
        />
        <SynergyPanel heroIds={ids} showInactive={false} />
        <Button variant="primary" block disabled={!solActive} onClick={() => setStep(7)} data-testid="tuto-next">
          {t('common.continue')}
        </Button>
      </div>,
      6,
    );
  }

  // Step 7 — done
  return shell(
    <div className="stack">
      <div className="logo" style={{ fontSize: 30 }}>
        NEXORIA
      </div>
      <h1 className="center">{t('tuto.done')}</h1>
      <div className="coach small">{t('tuto.doneDesc')}</div>
      <Button
        variant="primary"
        block
        data-testid="tuto-finish"
        onClick={() => {
          audio.play('achievement');
          commit(completeDraft(clone(useGame.getState().save), false, Date.now()), true);
        }}
      >
        {t('tuto.finish')}
      </Button>
    </div>,
    6,
  );
}
