/**
 * Procedural, original SVG portraits. Each hero's PortraitStyle (silhouette, hues, eyes,
 * ornament) combined with its faction colour gives a distinct, consistent look —
 * spectral silhouettes with glowing eyes, the visual signature of the « Échos ».
 */
import { memo, useId } from 'react';
import { FACTION_VISUALS } from '../../game/data/factions';
import type { FactionId, PortraitStyle } from '../../game/types';

interface Props {
  style: PortraitStyle;
  faction: FactionId;
  unknown?: boolean;
  label?: string;
  boss?: boolean;
}

function Ornament({ kind, color }: { kind: PortraitStyle['ornament']; color: string }) {
  const s = { stroke: color, strokeWidth: 1, fill: 'none', opacity: 0.45 };
  switch (kind) {
    case 'runes':
      return (
        <g {...s}>
          <circle cx="50" cy="44" r="36" />
          <circle cx="50" cy="44" r="30" strokeDasharray="2 5" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} d="M50 6v6" transform={`rotate(${a} 50 44)`} />
          ))}
        </g>
      );
    case 'gears':
      return (
        <g {...s}>
          <circle cx="18" cy="20" r="9" strokeDasharray="3 2" strokeWidth="3" />
          <circle cx="18" cy="20" r="4" />
          <circle cx="84" cy="30" r="12" strokeDasharray="4 3" strokeWidth="3" />
          <circle cx="84" cy="30" r="5" />
        </g>
      );
    case 'leaves':
      return (
        <g fill={color} opacity="0.3">
          <path d="M10 30c8-10 18-10 20-6-6 6-14 8-20 6z" />
          <path d="M90 22c-8-8-18-6-19-2 6 5 14 5 19 2z" />
          <path d="M84 58c-6-6-13-5-14-2 5 4 10 4 14 2z" />
          <path d="M14 62c6-7 14-6 15-3-5 4-11 5-15 3z" />
        </g>
      );
    case 'stars':
      return (
        <g fill={color} opacity="0.6">
          {[
            [16, 18, 2.2],
            [82, 14, 1.6],
            [88, 46, 2],
            [12, 50, 1.4],
            [70, 8, 1.2],
            [28, 6, 1],
          ].map(([x, y, r], i) => (
            <path key={i} d={`M${x} ${y! - r! * 2}L${x! + r! * 0.5} ${y! - r! * 0.5}L${x! + r! * 2} ${y}L${x! + r! * 0.5} ${y! + r! * 0.5}L${x} ${y! + r! * 2}L${x! - r! * 0.5} ${y! + r! * 0.5}L${x! - r! * 2} ${y}L${x! - r! * 0.5} ${y! - r! * 0.5}Z`} />
          ))}
        </g>
      );
    case 'flames':
      return (
        <g fill={color} opacity="0.35">
          <path d="M4 100c2-14 8-18 6-30 6 8 8 14 6 30z" />
          <path d="M96 100c-2-14-8-18-6-30-6 8-8 14-6 30z" />
          <path d="M20 100c1-9 5-12 4-20 4 6 5 10 4 20z" />
          <path d="M80 100c-1-9-5-12-4-20-4 6-5 10-4 20z" />
        </g>
      );
    case 'shards':
      return (
        <g fill={color} opacity="0.3">
          <path d="M10 20l8-12 3 14z" />
          <path d="M88 16l-6-10-4 13z" />
          <path d="M90 56l-10-6 2 12z" />
          <path d="M8 54l10-4-3 11z" />
        </g>
      );
    default:
      return null;
  }
}

function Headpiece({ shape, light, deep, accent }: { shape: PortraitStyle['shape']; light: string; deep: string; accent: string }) {
  switch (shape) {
    case 'helm':
      return (
        <g>
          <path d="M33 48c0-14 8-22 17-22s17 8 17 22l-4 3v-6c0-8-6-14-13-14s-13 6-13 14v6z" fill={light} />
          <path d="M50 14l4 12h-8z" fill={accent} />
          <path d="M34 50l-2 10 6-4zM66 50l2 10-6-4z" fill={deep} />
        </g>
      );
    case 'hood':
      return <path d="M28 70c-2-20 6-44 22-50 16 6 24 30 22 50-6-6-10-8-10-8 2-10-2-24-12-26-10 2-14 16-12 26 0 0-4 2-10 8z" fill={light} />;
    case 'crown':
      return (
        <g>
          <path d="M34 34l4-14 6 9 6-13 6 13 6-9 4 14z" fill={accent} />
          <path d="M34 34h32v4H34z" fill={light} />
        </g>
      );
    case 'mask':
      return (
        <g>
          <path d="M36 40c4-6 24-6 28 0l-2 14c-4 6-20 6-24 0z" fill={light} opacity="0.95" />
          <path d="M40 30c6-6 14-6 20 0" stroke={accent} strokeWidth="2" fill="none" />
        </g>
      );
    case 'horns':
      return (
        <g fill={light}>
          <path d="M37 34c-8-4-12-14-8-22 2 8 6 12 12 16z" />
          <path d="M63 34c8-4 12-14 8-22-2 8-6 12-12 16z" />
        </g>
      );
    case 'visor':
      return (
        <g>
          <rect x="33" y="28" width="34" height="32" rx="7" fill={light} />
          <rect x="36" y="40" width="28" height="7" rx="3" fill={deep} />
          <path d="M50 20v8" stroke={accent} strokeWidth="2.5" />
        </g>
      );
    case 'halo':
      return (
        <g>
          <ellipse cx="50" cy="22" rx="16" ry="4.5" fill="none" stroke={accent} strokeWidth="2.5" />
          <path d="M34 46c0-12 6-18 16-18s16 6 16 18c-4-6-10-9-16-9s-12 3-16 9z" fill={light} />
        </g>
      );
    case 'antlers':
      return (
        <g stroke={light} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M40 32c-4-6-6-12-4-20M37 22l-7-4M38 16l5-6" />
          <path d="M60 32c4-6 6-12 4-20M63 22l7-4M62 16l-5-6" />
        </g>
      );
    case 'crystal':
      return (
        <g>
          <path d="M50 12l8 16-8 6-8-6z" fill={accent} opacity="0.9" />
          <path d="M36 30l6 4-2 10-8-6zM64 30l-6 4 2 10 8-6z" fill={light} />
        </g>
      );
  }
}

function Eyes({ kind, accent }: { kind: PortraitStyle['eyes']; accent: string }) {
  switch (kind) {
    case 'slit':
      return (
        <g stroke={accent} strokeWidth="2.4" strokeLinecap="round">
          <path d="M41 47l6 1.5M59 47l-6 1.5" />
        </g>
      );
    case 'round':
      return (
        <g fill={accent}>
          <circle cx="44" cy="47" r="2.6" />
          <circle cx="56" cy="47" r="2.6" />
        </g>
      );
    case 'glow':
      return (
        <g fill={accent}>
          <circle cx="44" cy="47" r="5" opacity="0.25" />
          <circle cx="56" cy="47" r="5" opacity="0.25" />
          <circle cx="44" cy="47" r="2.2" />
          <circle cx="56" cy="47" r="2.2" />
        </g>
      );
    case 'visor':
      return <rect x="38" y="42" width="24" height="3.5" rx="1.7" fill={accent} />;
    default:
      return null;
  }
}

function HeroPortraitImpl({ style, faction, unknown, label, boss }: Props) {
  const uid = useId().replace(/:/g, '');
  const fc = FACTION_VISUALS[faction];
  const light = unknown ? '#2a2550' : `hsl(${style.hue} 55% 46%)`;
  const deep = unknown ? '#1a1636' : `hsl(${style.hue} 45% 24%)`;
  const body = unknown ? '#221d44' : `hsl(${style.hue} 40% 28%)`;
  const face = unknown ? '#15122c' : `hsl(${style.hue} 25% 12%)`;
  const accent = unknown ? '#3a3470' : `hsl(${style.accent} 95% 66%)`;
  const visorEyes = style.shape === 'visor';
  return (
    <svg viewBox="0 0 100 100" className="portrait" role="img" aria-label={label} preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="38%" r="75%">
          <stop offset="0" stopColor={unknown ? '#2a2550' : fc.color} stopOpacity={unknown ? 1 : 0.55} />
          <stop offset="0.55" stopColor={unknown ? '#15122c' : fc.colorDeep} stopOpacity="0.9" />
          <stop offset="1" stopColor="#07061a" />
        </radialGradient>
        <radialGradient id={`aura${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={accent} stopOpacity="0.55" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`body${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={body} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#bg${uid})`} />
      {!unknown && <Ornament kind={style.ornament} color={accent} />}
      {!unknown && <circle cx="50" cy="46" r="30" fill={`url(#aura${uid})`} />}
      <path d="M8 100c2-20 18-30 42-30s40 10 42 30z" fill={`url(#body${uid})`} />
      <path d="M30 78c6 4 13 6 20 6s14-2 20-6" stroke={unknown ? '#2f2a5a' : accent} strokeWidth="1.6" fill="none" opacity="0.8" />
      <rect x="44" y="58" width="12" height="14" rx="4" fill={deep} />
      <ellipse cx="50" cy="46" rx="15" ry="17" fill={face} />
      <Headpiece shape={style.shape} light={light} deep={deep} accent={accent} />
      {!unknown && !visorEyes && <Eyes kind={style.eyes} accent={accent} />}
      {!unknown && visorEyes && <rect x="38" y="42" width="24" height="3.5" rx="1.7" fill={accent} />}
      {boss && !unknown && <rect x="2" y="2" width="96" height="96" rx="8" fill="none" stroke="#ff5d73" strokeWidth="2" opacity="0.6" />}
      {unknown && (
        <text x="50" y="54" textAnchor="middle" fontSize="22" fontWeight="800" fill="#6f68a8" fontFamily="Cinzel, serif">
          ?
        </text>
      )}
    </svg>
  );
}

export const HeroPortrait = memo(HeroPortraitImpl);
