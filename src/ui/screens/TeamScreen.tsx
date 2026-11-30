import { useEffect, useRef, useState } from 'react';
import { HEROES } from '../../game/data/heroes';
import { bumpStat, clone } from '../../game/economy/economy';
import { decodeTeam, encodeTeam } from '../../game/team';
import type { TeamSlotAssignment } from '../../game/types';
import { t } from '../../i18n';
import { useGame } from '../../state/store';
import { Button, Modal, ScreenHeader } from '../components/common';
import { TeamEditor } from '../components/TeamEditor';
import { shareText } from '../share';
import { recordEventDraft } from '../../game/analytics/analytics';

export function teamName(name: string, index: number): string {
  return name || t('team.defaultName', { n: index + 1 });
}

export function TeamScreen({ mode }: { mode: 'active' | 'daily' }) {
  const save = useGame((s) => s.save);
  const commit = useGame((s) => s.commit);
  const pop = useGame((s) => s.pop);
  const toast = useGame((s) => s.toast);
  const prebattle = useGame((s) => s.prebattle);
  const dailyTeam = useGame((s) => s.dailyTeam);
  const setDailyTeam = useGame((s) => s.setDailyTeam);
  const changed = useRef(false);
  const [importOpen, setImportOpen] = useState(false);
  const [code, setCode] = useState('');
  const [renameOpen, setRenameOpen] = useState(false);
  const [name, setName] = useState('');

  const team = save.teams.find((x) => x.id === save.activeTeamId) ?? save.teams[0]!;
  const slots = mode === 'daily' ? dailyTeam : team.slots;
  const roster = mode === 'daily' ? (prebattle?.heroPool ?? []) : Object.keys(save.heroes);
  const bannedRole = prebattle?.bannedRole;

  const setSlots = (next: TeamSlotAssignment[]) => {
    changed.current = true;
    if (mode === 'daily') {
      setDailyTeam(next);
      return;
    }
    const s = clone(save);
    const tm = s.teams.find((x) => x.id === s.activeTeamId);
    if (tm) tm.slots = next;
    commit(s);
  };

  // Count a team edit once per visit (for daily objectives / analytics).
  useEffect(
    () => () => {
      if (!changed.current) return;
      const st = useGame.getState();
      const s = clone(st.save);
      bumpStat(s, 'teamEdits');
      recordEventDraft(s, 'team_changed');
      st.commit(s);
    },
    [],
  );

  const ensureTeams = () => {
    const s = clone(save);
    while (s.teams.length < 3) s.teams.push({ id: `team-${s.teams.length + 1}`, name: '', slots: [] });
    return s;
  };

  return (
    <div className="screen overlay no-nav" data-testid="team-screen">
      <ScreenHeader
        title={mode === 'daily' ? t('daily.pool') : t('team.title')}
        right={
          <Button size="sm" variant="primary" onClick={pop} data-testid="team-done">
            {t('team.done')}
          </Button>
        }
      />
      {mode === 'active' && (
        <div className="stack" style={{ marginBottom: 12 }}>
          <div className="tabs" role="tablist">
            {ensureTeams().teams.map((tm, idx) => (
              <button
                key={tm.id}
                type="button"
                role="tab"
                className="chip-btn"
                aria-pressed={tm.id === save.activeTeamId}
                aria-selected={tm.id === save.activeTeamId}
                onClick={() => {
                  const s = ensureTeams();
                  s.activeTeamId = tm.id;
                  commit(s);
                }}
              >
                {teamName(tm.name, idx)}
              </button>
            ))}
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setName(teamName(team.name, save.teams.indexOf(team)));
                setRenameOpen(true);
              }}
            >
              ✎ {t('team.rename')}
            </button>
          </div>
          <div className="row">
            <Button size="sm" className="grow" disabled={slots.length === 0} onClick={() => void shareText(t('share.teamText', { code: encodeTeam(slots) }), 'team')}>
              {t('team.copyCode')}
            </Button>
            <Button size="sm" className="grow" onClick={() => setImportOpen(true)}>
              {t('team.import')}
            </Button>
          </div>
        </div>
      )}
      {mode === 'daily' && <p className="small dim" style={{ marginBottom: 10 }}>{t('daily.poolDesc', { level: 20 })}</p>}
      <TeamEditor
        slots={slots}
        onChange={setSlots}
        roster={roster}
        isRestricted={bannedRole ? (id) => HEROES[id]?.role === bannedRole : undefined}
        rosterTitle={mode === 'daily' ? t('team.poolRoster') : undefined}
      />

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title={t('team.import')}>
        <div className="stack">
          <input className="input" value={code} placeholder={t('team.importPlaceholder')} onChange={(e) => setCode(e.target.value)} aria-label={t('team.code')} />
          <Button
            variant="primary"
            onClick={() => {
              const decoded = decodeTeam(code);
              if (!decoded) {
                toast(t('team.importInvalid'), 'error');
                return;
              }
              const ownedOnly = decoded.filter((d) => save.heroes[d.heroId]);
              if (ownedOnly.length < decoded.length) toast(t('team.importMissing'), 'info');
              else toast(t('team.imported'), 'success');
              setSlots(ownedOnly);
              setImportOpen(false);
              setCode('');
            }}
          >
            {t('team.import')}
          </Button>
        </div>
      </Modal>

      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title={t('team.rename')}>
        <div className="stack">
          <input className="input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} aria-label={t('team.renamePrompt')} />
          <Button
            variant="primary"
            onClick={() => {
              const s = ensureTeams();
              const tm = s.teams.find((x) => x.id === s.activeTeamId);
              if (tm && name.trim()) tm.name = name.trim().slice(0, 24);
              commit(s);
              setRenameOpen(false);
            }}
          >
            {t('common.save')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
