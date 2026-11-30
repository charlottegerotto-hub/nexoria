import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { audio, haptic, type Sfx } from '../../audio/audio';
import { FACTION_VISUALS, RARITY_VISUALS } from '../../game/data/factions';
import { ALL_UNITS, HEROES, SUMMONS } from '../../game/data/heroes';
import { COSMETICS, DEFAULT_FRAME } from '../../game/data/cosmetics';
import type { FactionId, HeroRarity, RewardDefinition } from '../../game/types';
import { formatNumber, t } from '../../i18n';
import { useGame } from '../../state/store';
import { HeroPortrait } from './HeroPortrait';
import { FactionGlyph, IconBack, IconClose, IconEssence, IconFragment, IconPortal, IconStar, RoleGlyph } from './Icons';

/** Debounced button: prevents accidental double activation and gives audio/haptic feedback. */
export function Button({
  variant = 'secondary',
  size,
  block,
  sound = 'click',
  onClick,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger';
  size?: 'sm';
  block?: boolean;
  sound?: Sfx | null;
}) {
  const last = useRef<{ at: number; label: string }>({ at: -Infinity, label: '' });
  return (
    <button
      type="button"
      className={`btn btn-${variant} ${size ?? ''} ${block ? 'block' : ''} ${className}`}
      onClick={(e) => {
        // Ignore an accidental double activation of the *same* action only.
        const now = performance.now();
        const label = e.currentTarget.textContent ?? '';
        if (now - last.current.at < 350 && label === last.current.label) return;
        last.current = { at: now, label };
        audio.unlock();
        if (sound) audio.play(sound);
        haptic(8);
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, onClick, children, className = '' }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  const last = useRef(-Infinity);
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      aria-label={label}
      title={label}
      onClick={() => {
        const now = performance.now();
        if (now - last.current < 300) return;
        last.current = now;
        audio.unlock();
        audio.play('click');
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export function ScreenHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const pop = useGame((s) => s.pop);
  return (
    <header className="screen-header">
      <IconButton
        label={t('common.back')}
        onClick={() => {
          audio.play('back');
          (onBack ?? pop)();
        }}
      >
        <IconBack />
      </IconButton>
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function Modal({ open, onClose, title, children, center }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; center?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal ${center ? 'center' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="spread" style={{ marginBottom: 12 }}>
            <h2>{title}</h2>
            <IconButton label={t('common.close')} onClick={onClose}>
              <IconClose />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  text,
  confirmLabel,
  onConfirm,
  onCancel,
  danger,
  children,
  confirmDisabled,
}: {
  open: boolean;
  text: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  children?: ReactNode;
  confirmDisabled?: boolean;
}) {
  return (
    <Modal open={open} onClose={onCancel} center>
      <div className="stack">
        <p>{text}</p>
        {children}
        <div className="row">
          <Button className="grow" onClick={onCancel} sound="back">
            {t('common.cancel')}
          </Button>
          <Button className="grow" variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={confirmDisabled}>
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function Progress({ value, max, gold, label }: { value: number; max: number; gold?: boolean; label?: string }) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`progress ${gold ? 'gold' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function RarityGems({ rarity }: { rarity: HeroRarity }) {
  const v = RARITY_VISUALS[rarity];
  return (
    <span className="rarity-gems" style={{ color: v.color }} title={t(`rarity.${rarity}`)}>
      {Array.from({ length: v.pips }, (_, i) => (
        <i key={i} />
      ))}
      <span className="sr-only">{t('a11y.rarity', { rarity: t(`rarity.${rarity}`) })}</span>
    </span>
  );
}

export function FactionChip({ faction }: { faction: FactionId }) {
  return (
    <span className="faction-chip" style={{ '--fc': FACTION_VISUALS[faction].color } as CSSProperties}>
      <FactionGlyph faction={faction} size={16} />
      {t(`faction.${faction}.name`)}
    </span>
  );
}

export function ResourcePills() {
  const res = useGame((s) => s.save.resources);
  return (
    <div className="resources">
      <span className="res-pill" aria-label={t('a11y.essence', { n: res.essence })} title={t('common.essence')}>
        <IconEssence />
        {formatNumber(res.essence)}
      </span>
      <span className="res-pill" aria-label={t('a11y.fragments', { n: res.fragments })} title={t('common.fragments')}>
        <IconFragment />
        {formatNumber(res.fragments)}
      </span>
    </div>
  );
}

export function Essence({ n }: { n: number }) {
  return (
    <span className="res-inline">
      <IconEssence size={16} />
      {formatNumber(n)}
    </span>
  );
}

export function Fragments({ n }: { n: number }) {
  return (
    <span className="res-inline">
      <IconFragment size={16} />
      {formatNumber(n)}
    </span>
  );
}

export function rewardLabel(r: RewardDefinition): string {
  switch (r.type) {
    case 'essence':
      return t('reward.essence', { n: r.amount });
    case 'fragments':
      return t('reward.fragments', { n: r.amount });
    case 'xp':
      return t('reward.xp', { n: r.amount });
    case 'hero':
      return t('reward.hero', { name: t(HEROES[r.heroId]?.nameKey ?? '') });
    case 'freeSummon':
      return t('reward.freeSummon', { count: r.amount });
    case 'title':
      return t('reward.title', { name: t(`title.${r.titleId}`) });
  }
}

export function RewardChips({ rewards }: { rewards: RewardDefinition[] }) {
  // Merge identical currencies for readability.
  const merged: RewardDefinition[] = [];
  for (const r of rewards) {
    const same = merged.find((m) => m.type === r.type && (r.type === 'essence' || r.type === 'fragments' || r.type === 'xp' || r.type === 'freeSummon'));
    if (same && 'amount' in same && 'amount' in r) (same as { amount: number }).amount += r.amount;
    else merged.push({ ...r });
  }
  return (
    <div className="reward-chips">
      {merged
        .filter((r) => !('amount' in r) || r.amount > 0)
        .map((r, i) => (
          <span key={i} className="reward-chip">
            {r.type === 'essence' && <IconEssence />}
            {r.type === 'fragments' && <IconFragment />}
            {r.type === 'xp' && <IconStar size={16} />}
            {r.type === 'freeSummon' && <IconPortal size={16} />}
            {rewardLabel(r)}
          </span>
        ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="toggle"
      onClick={() => {
        audio.unlock();
        audio.play('click');
        onChange(!checked);
      }}
    />
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => {
            audio.play('click');
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small portrait for any unit id (hero, boss or summon). */
export function UnitPortrait({ heroId, unknown, boss }: { heroId: string; unknown?: boolean; boss?: boolean }) {
  const def = HEROES[heroId] ?? null;
  if (def) return <HeroPortrait style={def.portrait} faction={def.faction} unknown={unknown} label={t('a11y.portrait', { name: t(def.nameKey) })} boss={boss} />;
  const summon = SUMMONS[heroId];
  if (summon) return <HeroPortrait style={summon.portrait} faction={summon.faction} label={t(summon.nameKey)} />;
  // Boss or other unit definitions
  return <BossPortrait heroId={heroId} />;
}

function BossPortrait({ heroId }: { heroId: string }) {
  const def = ALL_UNITS[heroId];
  if (!def) return null;
  return <HeroPortrait style={def.portrait} faction={def.faction} label={t('a11y.portrait', { name: t(def.nameKey) })} boss />;
}

export function HeroTile({
  heroId,
  owned = true,
  selected,
  dim,
  flag,
  onClick,
  onPointerDown,
  showName = true,
}: {
  heroId: string;
  owned?: boolean;
  selected?: boolean;
  dim?: boolean;
  flag?: string;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  showName?: boolean;
}) {
  const def = ALL_UNITS[heroId];
  if (!def) return null;
  const rc = RARITY_VISUALS[def.rarity].color;
  return (
    <button
      type="button"
      className={`hero-tile ${selected ? 'selected' : ''} ${dim ? 'dim' : ''}`}
      style={{ '--rc': owned ? rc : 'var(--line)' } as CSSProperties}
      onClick={() => {
        audio.unlock();
        audio.play('click');
        onClick?.();
      }}
      onPointerDown={onPointerDown}
      aria-pressed={selected}
      aria-label={`${t(def.nameKey)}, ${t(`rarity.${def.rarity}`)}, ${t(`faction.${def.faction}.name`)}, ${t(`role.${def.role}`)}${flag ? `, ${flag}` : ''}`}
      data-hero={heroId}
    >
      <div className="pic">
        <HeroPortrait style={def.portrait} faction={def.faction} unknown={!owned} />
        <span className="corner">
          <FactionGlyph faction={def.faction} size={14} />
        </span>
        <span className="corner right">
          <RoleGlyph role={def.role} size={13} />
        </span>
        {flag && <span className="flag">{flag}</span>}
      </div>
      {showName && (
        <div className="meta">
          <div className="name">{t(def.nameKey)}</div>
          <RarityGems rarity={def.rarity} />
        </div>
      )}
    </button>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="section-title">
      <span>{children}</span>
      {right}
    </div>
  );
}

/** Avatar ring style for an equipped cosmetic frame. */
export function frameStyle(frameId: string, size?: number): CSSProperties {
  const def = COSMETICS[frameId] ?? COSMETICS[DEFAULT_FRAME]!;
  const [a, b, c] = def.colors;
  return {
    ...(size ? { width: size, height: size } : {}),
    border: '3px solid transparent',
    background: `linear-gradient(var(--panel-2), var(--panel-2)) padding-box, ${def.animated ? `conic-gradient(${a}, ${b}, ${c}, ${a})` : `linear-gradient(135deg, ${a}, ${b}, ${c})`} border-box`,
    boxShadow: `0 0 14px ${b}66`,
  };
}
