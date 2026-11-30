/**
 * Battle replay. The engine pre-computes the whole fight; this screen plays its events.
 * Tactical orders are inserted live: the battle is re-simulated with the order scheduled at
 * the next action — the prefix is identical (determinism), so playback simply continues.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { audio, haptic } from '../../audio/audio';
import { STATUS_RULES } from '../../game/combat/engine';
import type { BattleEvent, BattleResult, TacticalOrderUse, UnitSnapshot } from '../../game/combat/types';
import { FACTION_VISUALS } from '../../game/data/factions';
import { ALL_UNITS, SUMMONS } from '../../game/data/heroes';
import { ORDERS } from '../../game/data/orders';
import type { StatusId } from '../../game/types';
import { formatDate, formatNumber, t } from '../../i18n';
import { useGame } from '../../state/store';
import { finishBattle, simulateWithOrders, startBattle } from '../battleFlow';
import { Button, ConfirmModal, IconButton, RewardChips, SectionTitle, UnitPortrait } from '../components/common';
import { IconCrown, IconFlag, IconShare, IconSkip } from '../components/Icons';
import { hpEmoji, shareCard } from '../share';
import type { RewardDefinition } from '../../game/types';
import { ACHIEVEMENTS } from '../../game/meta/achievements';

interface UnitView {
  snap: UnitSnapshot;
  hp: number;
  shield: number;
  energy: number;
  alive: boolean;
  slot: number;
  statuses: Map<StatusId, number>;
}

function unitName(snap: UnitSnapshot): string {
  return t(snap.nameKey);
}

function reduceEvents(initial: UnitSnapshot[], events: BattleEvent[], upto: number): { units: Map<string, UnitView>; round: number } {
  const units = new Map<string, UnitView>();
  for (const u of initial) units.set(u.uid, { snap: u, hp: u.hp, shield: u.shield, energy: u.energy, alive: true, slot: u.slot, statuses: new Map() });
  let round = 1;
  for (let i = 0; i < upto && i < events.length; i++) {
    const e = events[i]!;
    switch (e.t) {
      case 'turn':
        round = Math.floor(e.time / 10) + 1;
        break;
      case 'damage': {
        const u = units.get(e.tgt);
        if (u) {
          u.hp = e.hp;
          u.shield = e.shield;
        }
        break;
      }
      case 'heal': {
        const u = units.get(e.tgt);
        if (u) u.hp = e.hp;
        break;
      }
      case 'shield': {
        const u = units.get(e.tgt);
        if (u) u.shield = e.shield;
        break;
      }
      case 'energy': {
        const u = units.get(e.uid);
        if (u) u.energy = e.energy;
        break;
      }
      case 'status': {
        const u = units.get(e.tgt);
        if (!u || e.resisted) break;
        if (e.on) u.statuses.set(e.status, e.stacks ?? 1);
        else u.statuses.delete(e.status);
        break;
      }
      case 'death': {
        const u = units.get(e.uid);
        if (u) {
          u.alive = false;
          u.hp = 0;
          u.shield = 0;
          u.statuses.clear();
        }
        break;
      }
      case 'revive': {
        const u = units.get(e.uid);
        if (u) {
          u.alive = true;
          u.hp = e.hp;
        }
        break;
      }
      case 'lethalSave': {
        const u = units.get(e.uid);
        if (u) u.hp = 1;
        break;
      }
      case 'summon':
        units.set(e.unit.uid, { snap: e.unit, hp: e.unit.hp, shield: 0, energy: 0, alive: true, slot: e.unit.slot, statuses: new Map() });
        break;
      case 'displace': {
        const u = units.get(e.uid);
        if (u) u.slot = e.to;
        if (e.other) {
          const o = units.get(e.other);
          if (o) o.slot = e.from;
        }
        break;
      }
      default:
        break;
    }
  }
  return { units, round };
}

function stepBoundaries(events: BattleEvent[]): number[] {
  const b: number[] = [];
  events.forEach((e, i) => {
    if (e.t === 'turn' || e.t === 'order' || e.t === 'end') b.push(i);
  });
  b.push(events.length);
  return b;
}

const STATUS_SHORT: Record<StatusId, string> = {
  poison: 'P', burn: 'B', bleed: 'S', stun: 'É', silence: '∅', taunt: '!', vulnerable: 'V', atkDown: 'A↓', defDown: 'D↓', spdDown: 'R',
  atkUp: 'A↑', defUp: 'D↑', spdUp: '»', critUp: 'C', regen: '+', immune: 'I', tenacity: 'T', mark: '◎', growth: 'G',
};

interface Floater {
  key: string;
  uid: string;
  text: string;
  kind: 'dmg' | 'crit' | 'heal' | 'shield' | 'info';
}

export function BattleScreen() {
  const battle = useGame((s) => s.battle);
  const setBattle = useGame((s) => s.setBattle);
  const pop = useGame((s) => s.pop);
  const popTo = useGame((s) => s.popTo);
  const stack = useGame((s) => s.stack);
  const defaultSpeed = useGame((s) => s.save.settings.battleSpeed);
  const reduced = useGame((s) => s.save.settings.reducedMotion);
  const [orders, setOrders] = useState<TacticalOrderUse[]>([]);
  const [cursor, setCursor] = useState(0);
  const [speed, setSpeed] = useState<1 | 2>(defaultSpeed);
  const [armed, setArmed] = useState<string | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);
  const finishedRef = useRef(false);

  const result: BattleResult | null = useMemo(() => (battle ? simulateWithOrders(battle.baseInput, orders) : null), [battle, orders]);
  const events = useMemo(() => result?.events ?? [], [result]);
  const bounds = useMemo(() => stepBoundaries(events), [events]);

  // Apply the pre-battle step (battle start passives) immediately.
  useEffect(() => {
    if (cursor === 0 && bounds.length > 0) setCursor(bounds[0] ?? 0);
  }, [bounds, cursor]);

  const prevBoundary = (() => {
    let p = 0;
    for (const b of bounds) {
      if (b < cursor) p = b;
      else break;
    }
    return p;
  })();
  const stepEvents = events.slice(prevBoundary, cursor);
  const done = cursor >= events.length && events.length > 0;
  const paused = !!armed || quitOpen;

  // Playback timer.
  useEffect(() => {
    if (!result || done || paused) return;
    const next = bounds.find((b) => b > cursor) ?? events.length;
    const hasActive = events.slice(cursor, next).some((e) => e.t === 'cast' && e.kind === 'active');
    const base = hasActive ? 820 : 560;
    const delay = reduced === 'on' ? base * 0.8 : base;
    const id = setTimeout(() => setCursor(next), delay / speed);
    return () => clearTimeout(id);
  }, [cursor, bounds, events, result, done, paused, speed, reduced]);

  // Sounds & haptics for each step.
  useEffect(() => {
    if (stepEvents.length === 0) return;
    const crit = stepEvents.some((e) => e.t === 'damage' && e.crit);
    const hit = stepEvents.some((e) => e.t === 'damage' && e.source === 'hit');
    const heal = stepEvents.some((e) => e.t === 'heal' && e.amount > 30);
    const shield = stepEvents.some((e) => e.t === 'shield');
    const death = stepEvents.find((e) => e.t === 'death');
    const order = stepEvents.some((e) => e.t === 'order');
    if (order) audio.play('order');
    else if (crit) {
      audio.play('crit');
      haptic(15);
    } else if (hit) audio.play('hit');
    if (heal) audio.play('heal');
    if (shield) audio.play('shield');
    if (death) {
      audio.play('death');
      if (death.t === 'death' && death.uid.startsWith('p')) haptic([20, 40, 20]);
    }
  }, [cursor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Finalise once.
  useEffect(() => {
    if (done && battle && !battle.applied && !finishedRef.current) {
      finishedRef.current = true;
      finishBattle(orders);
    }
  }, [done, battle, orders]);

  const view = useMemo(() => (result ? reduceEvents(result.initialUnits, events, cursor) : null), [result, events, cursor]);

  if (!battle || !result || !view) return null;

  const nextAction = events.slice(0, cursor).filter((e) => e.t === 'turn').length;
  const nextEvent = events[cursor];
  const ordersLocked = done || !nextEvent || nextEvent.t === 'end';
  const usedOrders = new Set(orders.map((o) => o.orderId));

  const applyOrder = (orderId: string, targetUid?: string) => {
    if (ordersLocked) return;
    const def = ORDERS[orderId as keyof typeof ORDERS];
    if (!def || usedOrders.has(def.id)) return;
    setOrders([...orders, { orderId: def.id, atAction: nextAction, targetUid }]);
    setArmed(null);
    haptic(20);
  };

  // Step decorations
  let actingUid: string | null = null;
  const targetUids = new Set<string>();
  const hitUids = new Set<string>();
  const healUids = new Set<string>();
  const floaters: Floater[] = [];
  let logLine = '';
  for (const e of stepEvents) {
    if (e.t === 'turn') actingUid = e.uid;
    if (e.t === 'cast') {
      e.targets.forEach((x) => targetUids.add(x));
      const actor = view.units.get(e.uid);
      if (actor) {
        if (e.kind === 'active') {
          const def = ALL_UNITS[actor.snap.heroId];
          logLine = t('log.active', { actor: unitName(actor.snap), ability: def ? t(def.activeAbility.nameKey) : '' });
        } else {
          const tg = view.units.get(e.targets[0] ?? '');
          logLine = t('log.basic', { actor: unitName(actor.snap), target: tg ? unitName(tg.snap) : '' });
        }
      }
    }
    if (e.t === 'skip') {
      const u = view.units.get(e.uid);
      if (u) logLine = t('log.skip', { name: unitName(u.snap) });
    }
    if (e.t === 'order') logLine = t('log.order', { order: t(ORDERS[e.orderId].nameKey) });
    if (e.t === 'summon') logLine = t('log.summon', { name: t(SUMMONS[e.unit.heroId]?.nameKey ?? e.unit.nameKey) });
    if (e.t === 'damage') {
      hitUids.add(e.tgt);
      floaters.push({ key: `${cursor}-${floaters.length}`, uid: e.tgt, text: `−${formatNumber(e.amount)}`, kind: e.crit ? 'crit' : 'dmg' });
    }
    if (e.t === 'heal' && e.amount > 0) {
      healUids.add(e.tgt);
      floaters.push({ key: `${cursor}-${floaters.length}`, uid: e.tgt, text: `+${formatNumber(e.amount)}`, kind: 'heal' });
    }
    if (e.t === 'shield') floaters.push({ key: `${cursor}-${floaters.length}`, uid: e.tgt, text: `⛨ ${formatNumber(e.amount)}`, kind: 'shield' });
    if (e.t === 'status' && e.on && !e.resisted && (e.status === 'stun' || e.status === 'silence' || e.status === 'taunt')) {
      floaters.push({ key: `${cursor}-${floaters.length}`, uid: e.tgt, text: t(`status.${e.status}`), kind: 'info' });
    }
    if (e.t === 'lethalSave') {
      const u = view.units.get(e.uid);
      if (u) logLine = t('log.lethal', { name: unitName(u.snap) });
    }
    if (e.t === 'death') {
      const u = view.units.get(e.uid);
      if (u) logLine = `${logLine} ${t('log.death', { name: unitName(u.snap) })}`.trim();
    }
  }
  if (!logLine && cursor <= (bounds[0] ?? 0)) logLine = t('log.start');

  const leave = () => {
    const mode = battle.config.context.mode;
    setBattle(null);
    if (mode === 'expedition') {
      popTo('expedition');
    } else if (stack.some((s) => s.name === 'prebattle')) {
      popTo('prebattle');
      pop();
    } else {
      pop();
    }
  };

  const renderSide = (side: 'player' | 'enemy') => {
    const list = [...view.units.values()].filter((u) => u.snap.side === side);
    const rows: (0 | 1)[] = side === 'enemy' ? [1, 0] : [0, 1];
    return (
      <div className="side" aria-label={side === 'enemy' ? t('battle.enemySide') : t('battle.playerSide')}>
        {rows.map((row) => (
          <div className="bf-row" key={row}>
            {[0, 1, 2].map((col) => {
              const slot = row * 3 + col;
              const occupants = list.filter((u) => u.slot === slot);
              const u = occupants.find((o) => o.alive) ?? occupants[occupants.length - 1];
              return (
                <div className="bf-cell" key={slot}>
                  {u && (
                    <UnitToken
                      u={u}
                      acting={actingUid === u.snap.uid}
                      hit={hitUids.has(u.snap.uid)}
                      healed={healUids.has(u.snap.uid)}
                      targetable={!!armed && side === 'enemy' && u.alive}
                      onClick={armed && side === 'enemy' && u.alive ? () => applyOrder(armed, u.snap.uid) : undefined}
                      floaters={floaters.filter((f) => f.uid === u.snap.uid)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="battle-screen" data-testid="battle-screen">
      <div className="battle-top">
        {battle.config.context.mode !== 'expedition' && battle.config.context.mode !== 'tutorial' && !done && (
          <IconButton label={t('battle.quit')} onClick={() => setQuitOpen(true)}>
            <IconFlag />
          </IconButton>
        )}
        <div className="battle-log" aria-live="polite">
          <span className="badge" style={{ marginRight: 6 }}>
            {t('battle.round', { n: view.round })}
          </span>
          {logLine}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('battle.speedLabel')}
          onClick={() => setSpeed(speed === 1 ? 2 : 1)}
          style={{ fontWeight: 800 }}
        >
          {t('battle.speed', { n: speed })}
        </button>
        {battle.config.allowSkip && !done && (
          <IconButton label={t('battle.skipLabel')} onClick={() => setCursor(events.length)}>
            <IconSkip />
          </IconButton>
        )}
      </div>

      <div className="battlefield">
        {renderSide('enemy')}
        <div className="vs">✦ ✦ ✦</div>
        {renderSide('player')}
      </div>

      {armed && (
        <div className="coach small center" style={{ marginBottom: 8 }}>
          {t('battle.chooseTarget')}{' '}
          <button type="button" className="chip-btn" onClick={() => setArmed(null)}>
            {t('battle.cancelTarget')}
          </button>
        </div>
      )}

      {battle.orderLoadout.length > 0 && (
        <div className="battle-controls" role="group" aria-label={t('battle.orders')}>
          {battle.orderLoadout.map((id) => {
            const def = ORDERS[id];
            const used = usedOrders.has(id);
            return (
              <button
                key={id}
                type="button"
                className={`order-btn ${armed === id ? 'armed' : ''}`}
                disabled={used || ordersLocked}
                data-testid={`order-${id}`}
                onClick={() => {
                  audio.unlock();
                  if (def.needsTarget) setArmed(armed === id ? null : id);
                  else applyOrder(id);
                }}
                title={t(def.descKey)}
              >
                <span className="ico" aria-hidden="true">
                  {def.icon}
                </span>
                <span>
                  {t(def.nameKey)}
                  <span className="tiny dim" style={{ display: 'block', fontWeight: 600 }}>
                    {used ? t('common.claimed') : t(def.descKey).slice(0, 38) + (t(def.descKey).length > 38 ? '…' : '')}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={quitOpen}
        text={t('battle.quitConfirm')}
        confirmLabel={t('battle.quit')}
        danger
        onCancel={() => setQuitOpen(false)}
        onConfirm={() => {
          setQuitOpen(false);
          leave();
        }}
      />

      {done && battle.applied && battle.summary && battle.result && (
        <ResultOverlay
          onContinue={leave}
          onRetry={
            battle.config.context.mode === 'tutorial' && battle.result.winner === 'player'
              ? undefined
              : battle.config.context.mode === 'expedition'
                ? undefined
                : () => {
                    const cfg = battle.config;
                    const slots = battle.slots;
                    const loadout = battle.orderLoadout;
                    useGame.getState().pop();
                    startBattle(cfg, slots, loadout);
                  }
          }
        />
      )}
    </div>
  );
}

function UnitToken({
  u,
  acting,
  hit,
  healed,
  targetable,
  onClick,
  floaters,
}: {
  u: UnitView;
  acting: boolean;
  hit: boolean;
  healed: boolean;
  targetable: boolean;
  onClick?: () => void;
  floaters: Floater[];
}) {
  const s = u.snap;
  const hpPct = Math.max(0, Math.min(1, u.hp / s.maxHp));
  const shieldPct = Math.max(0, Math.min(1, u.shield / s.maxHp));
  const statuses = [...u.statuses.entries()].filter(([id]) => id !== 'tenacity').slice(0, 5);
  return (
    <button
      type="button"
      className={`unit ${s.side} ${acting ? 'acting' : ''} ${hit ? 'hit' : ''} ${healed ? 'healed' : ''} ${!u.alive ? 'dead' : ''} ${s.isBoss ? 'boss' : ''} ${s.isSummon ? 'summon' : ''} ${targetable ? 'targetable' : ''}`}
      style={{ '--fc': FACTION_VISUALS[s.faction].color } as CSSProperties}
      onClick={onClick}
      disabled={!onClick}
      aria-label={`${t(s.nameKey)} — ${t('a11y.hp', { hp: Math.round(u.hp), max: s.maxHp })}`}
    >
      {s.isBoss && (
        <span className="crown">
          <IconCrown size={22} />
        </span>
      )}
      <span className="token">
        <UnitPortrait heroId={s.heroId} boss={s.isBoss} />
        {u.shield > 0 && u.alive && <span className="shield-ring" />}
      </span>
      <span className="bars">
        <span className="bar hp">
          <span style={{ width: `${hpPct * 100}%` }} />
          {shieldPct > 0 && <i style={{ width: `${Math.min(1, shieldPct) * 100}%`, opacity: 0.6 }} />}
        </span>
        {!s.isSummon && (
          <span className={`bar energy ${u.energy >= 100 ? 'full' : ''}`}>
            <span style={{ width: `${Math.min(100, u.energy)}%` }} />
          </span>
        )}
      </span>
      <span className="uname">{t(s.nameKey)}</span>
      <span className="statuses">
        {statuses.map(([id, stacks]) => (
          <span key={id} className={`status-icon ${STATUS_RULES[id].debuff ? 'debuff' : 'buff'}`} title={`${t(`status.${id}`)} — ${t(`status.${id}.desc`)}`}>
            {STATUS_SHORT[id]}
            {stacks > 1 ? <sup style={{ fontSize: 7 }}>{stacks}</sup> : null}
          </span>
        ))}
      </span>
      {floaters.map((f) => (
        <span key={f.key} className={`floater ${f.kind}`} aria-hidden="true">
          {f.text}
        </span>
      ))}
    </button>
  );
}

function summaryRewards(sum: NonNullable<ReturnType<typeof useGame.getState>['battle']>['summary']): RewardDefinition[] {
  if (!sum) return [];
  const r = sum.rewards;
  const out: RewardDefinition[] = [];
  if (r.essence) out.push({ type: 'essence', amount: r.essence });
  if (r.fragments) out.push({ type: 'fragments', amount: r.fragments });
  if (r.xp) out.push({ type: 'xp', amount: r.xp });
  if (r.freeSummons) out.push({ type: 'freeSummon', amount: r.freeSummons });
  for (const ti of r.titles) out.push({ type: 'title', titleId: ti });
  return out;
}

function ResultOverlay({ onContinue, onRetry }: { onContinue: () => void; onRetry?: () => void }) {
  const battle = useGame((s) => s.battle)!;
  const level = useGame((s) => s.save.profile.level);
  const result = battle.result!;
  const summary = battle.summary!;
  const winner = result.winner;
  const players = result.heroStatistics.filter((h) => h.side === 'player' && !h.isSummon);
  const maxDmg = Math.max(1, ...players.map((p) => p.damageDealt));
  const mvp = players.slice().sort((a, b) => b.damageDealt + b.healingDone + b.shieldingDone - (a.damageDealt + a.healingDone + a.shieldingDone))[0];
  const rewards = summaryRewards(summary);
  const ctx = battle.config.context;
  const tipIndex = (battle.id % 6) + 1;

  const share = () => {
    const bars = players.map((p) => (p.survived ? p.hpPct : 0));
    if (ctx.mode === 'daily' && summary.dailyScore) {
      const date = formatDate(new Date(`${ctx.dateKey}T00:00:00Z`), { day: 'numeric', month: 'long' });
      const text = [
        t('daily.shareLine1', { date }),
        t(summary.won ? 'daily.shareWin' : 'daily.shareLoss', { score: summary.dailyScore.score }),
        bars.map(hpEmoji).join(''),
        t('daily.shareLine3', { rounds: result.rounds, orders: result.ordersUsed }),
        t('daily.shareCta'),
      ].join('\n');
      void shareCard(
        {
          eyebrow: t('daily.shareLine1', { date }),
          title: `${formatNumber(summary.dailyScore.score)} pts`,
          lines: [t(summary.won ? 'result.victory' : 'result.defeat'), t('daily.shareLine3', { rounds: result.rounds, orders: result.ordersUsed })],
          bars,
          accent: summary.won ? '#f4c95d' : '#ff8d9c',
        },
        text,
        'daily',
      );
    } else {
      const mode = t(`mode.${ctx.mode === 'tutorial' ? 'campaign' : ctx.mode}.name`);
      const text = t('share.battleText', { mode, result: t(`result.${winner === 'player' ? 'victory' : winner === 'draw' ? 'draw' : 'defeat'}`), rounds: result.rounds });
      void shareCard({ eyebrow: mode, title: t(`result.${winner === 'player' ? 'victory' : 'defeat'}`), lines: [t('result.rounds', { count: result.rounds })], bars }, text, 'battle');
    }
  };

  return (
    <div className="result-overlay" role="dialog" aria-modal="true" aria-label={t(`result.${winner === 'player' ? 'victory' : winner === 'draw' ? 'draw' : 'defeat'}`)} data-testid="battle-result">
      <div className="stack" style={{ maxWidth: 460, margin: '0 auto' }}>
        <div className={`result-title ${winner === 'player' ? 'victory' : 'defeat'}`}>
          {t(`result.${winner === 'player' ? 'victory' : winner === 'draw' ? 'draw' : 'defeat'}`)}
        </div>
        <p className="center dim small">
          {t('result.rounds', { count: result.rounds })}
          {summary.firstClear ? ` · ${t('result.firstClear')}` : ''}
        </p>
        {winner === 'draw' && <p className="center small dim">{t('result.drawHint')}</p>}

        {summary.dailyScore && (
          <div className="panel glow">
            <div className="spread">
              <h2>{t('result.score', { score: formatNumber(summary.dailyScore.score) })}</h2>
              {summary.dailyScore.tier > 0 && <span className="badge gold">{t('result.tier', { n: summary.dailyScore.tier })}</span>}
            </div>
            <div className="list" style={{ marginTop: 8 }}>
              {summary.dailyScore.breakdown.map((b) => (
                <div key={b.key} className="spread small">
                  <span className="dim">{t(b.key)}</span>
                  <b>{formatNumber(b.value)}</b>
                </div>
              ))}
            </div>
          </div>
        )}

        {summary.ratingDelta !== undefined && (
          <p className="center small">{t('result.rating', { delta: `${summary.ratingDelta > 0 ? '+' : ''}${summary.ratingDelta}` })}</p>
        )}

        <div className="panel">
          <SectionTitle>{t('result.rewards')}</SectionTitle>
          {rewards.length ? <RewardChips rewards={rewards} /> : <p className="dim small">{ctx.mode === 'daily' && ctx.archive ? t('pre.noRewards') : t('result.noRewards')}</p>}
          {summary.rewards.levelsGained > 0 && <p className="small" style={{ marginTop: 8, color: 'var(--gold)' }}>{t('result.levelUp', { n: level })}</p>}
          {summary.newAchievements.map((id) => (
            <p key={id} className="small" style={{ marginTop: 6 }}>
              🏆 {t('result.achievement', { name: t(ACHIEVEMENTS[id]?.nameKey ?? '') })}
            </p>
          ))}
          {summary.loreKey && (
            <div className="coach small" style={{ marginTop: 10 }}>
              <b>{t('campaign.loreFound')}</b>
              <p style={{ marginTop: 4 }}>{t(summary.loreKey)}</p>
            </div>
          )}
        </div>

        <div className="panel">
          <SectionTitle>{t('result.stats')}</SectionTitle>
          <div className="list">
            {players.map((p) => (
              <div className="stat-bar" key={p.uid}>
                <span className="mini">
                  <UnitPortrait heroId={p.heroId} />
                </span>
                <div>
                  <div className="spread tiny">
                    <span className="bold">
                      {t(ALL_UNITS[p.heroId]?.nameKey ?? '')} {mvp?.uid === p.uid ? '★' : ''}
                    </span>
                    <span className="dim">
                      {p.healingDone > 0 ? `${t('result.healing')} ${formatNumber(p.healingDone)} · ` : ''}
                      {p.shieldingDone > 0 ? `${t('result.shielding')} ${formatNumber(p.shieldingDone)}` : ''}
                    </span>
                  </div>
                  <div className="progress" style={{ marginTop: 3 }}>
                    <span style={{ width: `${(p.damageDealt / maxDmg) * 100}%` }} />
                  </div>
                </div>
                <span className="tiny bold">{formatNumber(p.damageDealt)}</span>
              </div>
            ))}
          </div>
          {mvp && <p className="tiny dim" style={{ marginTop: 8 }}>★ {t('result.mvp')} : {t(ALL_UNITS[mvp.heroId]?.nameKey ?? '')}</p>}
        </div>

        {winner !== 'player' && (
          <div className="coach small">
            <b>{t('result.tip')} :</b> {t(`tip.${tipIndex}`)}
          </div>
        )}

        <div className="row">
          {onRetry && (
            <Button className="grow" onClick={onRetry}>
              {t('result.retry')}
            </Button>
          )}
          <Button className="grow" variant="primary" onClick={onContinue} data-testid="result-continue">
            {t('common.continue')}
          </Button>
        </div>
        {ctx.mode !== 'tutorial' && (
          <Button variant="ghost" onClick={share}>
            <IconShare size={18} /> {t('common.share')}
          </Button>
        )}
      </div>
    </div>
  );
}
