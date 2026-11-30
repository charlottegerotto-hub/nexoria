/** Original inline SVG icon set (no external assets). */
import type { CSSProperties, ReactElement } from 'react';
import type { FactionId, HeroRole } from '../../game/types';
import { FACTION_VISUALS } from '../../game/data/factions';

type P = { size?: number; className?: string; style?: CSSProperties; title?: string };

function Svg({ size = 24, className, style, title, children }: P & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export const IconHome = (p: P) => (
  <Svg {...p}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
    <path d="M10 19.5v-5h4v5" />
  </Svg>
);
export const IconSwords = (p: P) => (
  <Svg {...p}>
    <path d="M4 4l9 9M4 4h4M4 4v4" />
    <path d="M20 4l-9 9M20 4h-4M20 4v4" />
    <path d="M7 15l2 2-3 3-2-2zM17 15l-2 2 3 3 2-2z" />
  </Svg>
);
export const IconPortal = (p: P) => (
  <Svg {...p}>
    <ellipse cx="12" cy="12" rx="8" ry="9" />
    <ellipse cx="12" cy="12" rx="4.5" ry="5.5" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
  </Svg>
);
export const IconCards = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="6" width="11" height="15" rx="2" />
    <path d="M8 3h11a2 2 0 0 1 2 2v13" />
  </Svg>
);
export const IconUser = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </Svg>
);
export const IconBack = (p: P) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const IconClose = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const IconGear = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Svg>
);
export const IconLock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const IconStar = (p: P) => (
  <Svg {...p}>
    <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
  </Svg>
);
export const IconCrown = (p: P) => (
  <Svg {...p}>
    <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconTrophy = (p: P) => (
  <Svg {...p}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 21h8M9 17h6v4H9z" />
  </Svg>
);
export const IconCalendar = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
);
export const IconShare = (p: P) => (
  <Svg {...p}>
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="6" r="2.5" />
    <circle cx="18" cy="18" r="2.5" />
    <path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
  </Svg>
);
export const IconInfo = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.5" />
  </Svg>
);
export const IconPlay = (p: P) => (
  <Svg {...p}>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
  </Svg>
);
export const IconSkip = (p: P) => (
  <Svg {...p}>
    <path d="M5 5v14l9-7zM15 5v14l0 0" />
    <path d="M18 5v14" />
  </Svg>
);
export const IconFlag = (p: P) => (
  <Svg {...p}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </Svg>
);
export const IconTower = (p: P) => (
  <Svg {...p}>
    <path d="M7 21V8l5-5 5 5v13zM7 21h10M10 21v-4h4v4M10 11h4M10 14h4" />
  </Svg>
);
export const IconMap = (p: P) => (
  <Svg {...p}>
    <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
    <path d="M9 4v14M15 6v14" />
  </Svg>
);
export const IconSun = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
  </Svg>
);
export const IconArena = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </Svg>
);
export const IconChest = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="9" width="17" height="11" rx="1.5" />
    <path d="M3.5 9a8.5 5 0 0 1 17 0M12 12v3M3.5 13h17" />
  </Svg>
);
export const IconShop = (p: P) => (
  <Svg {...p}>
    <path d="M4 9h16l-1.5 11h-13zM8 9V7a4 4 0 0 1 8 0v2" />
  </Svg>
);
export const IconCampfire = (p: P) => (
  <Svg {...p}>
    <path d="M12 3c2 3 4 4.5 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-2-1-4 0-7z" />
    <path d="M4 20l16-3M20 20L4 17" />
  </Svg>
);
export const IconQuestion = (p: P) => (
  <Svg {...p}>
    <path d="M9 9a3 3 0 1 1 4.5 2.6c-.9.5-1.5 1.2-1.5 2.4v.5M12 18v.5" />
  </Svg>
);
export const IconSkull = (p: P) => (
  <Svg {...p}>
    <path d="M5 11a7 7 0 0 1 14 0v3l-2 1v3h-2v-2h-2v2h-2v-2H9v2H7v-3l-2-1z" />
    <circle cx="9" cy="11" r="1.6" fill="currentColor" />
    <circle cx="15" cy="11" r="1.6" fill="currentColor" />
  </Svg>
);
export const IconSpark = (p: P) => (
  <Svg {...p}>
    <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" fill="currentColor" stroke="none" />
    <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconForge = (p: P) => (
  <Svg {...p}>
    <path d="M3 10h12l3-3h3v4l-4 3H8l-2 4h8M6 18h10" />
  </Svg>
);
export const IconHistory = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4" />
    <path d="M12 8v4l3 2" />
  </Svg>
);
export const IconDownload = (p: P) => (
  <Svg {...p}>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </Svg>
);
export const IconUpload = (p: P) => (
  <Svg {...p}>
    <path d="M12 20V9M7 14l5-5 5 5M5 4h14" />
  </Svg>
);
export const IconSpeed = (p: P) => (
  <Svg {...p}>
    <path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" />
  </Svg>
);

/** Essence: a glowing violet-gold crystal. */
export function IconEssence({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="ess-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2c2" />
          <stop offset="0.5" stopColor="#f4c95d" />
          <stop offset="1" stopColor="#8f5bff" />
        </linearGradient>
      </defs>
      <path d="M12 2l6 7-6 13L6 9z" fill="url(#ess-g)" stroke="#fff8e0" strokeWidth="0.8" />
      <path d="M6 9h12M12 2v20" stroke="rgba(255,255,255,.55)" strokeWidth="0.7" />
    </svg>
  );
}

/** Fragments d'Écho: three cyan shards. */
export function IconFragment({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M5 14l3-9 3 8-3 6z" fill="#5ee1ff" opacity="0.9" />
      <path d="M11 13l4-10 3 11-4 7z" fill="#a9f1ff" />
      <path d="M16 15l3-4 2 5-3 4z" fill="#5ee1ff" opacity="0.75" />
    </svg>
  );
}

export function FactionGlyph({ faction, size = 20, color }: { faction: FactionId; size?: number; color?: string }) {
  const c = color ?? FACTION_VISUALS[faction].color;
  const glyph = FACTION_VISUALS[faction].glyph;
  const common = { fill: 'none', stroke: c, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  let body: ReactElement;
  switch (glyph) {
    case 'sun':
      body = (
        <g {...common}>
          <circle cx="12" cy="12" r="4.2" fill={c} fillOpacity="0.25" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
        </g>
      );
      break;
    case 'eye':
      body = (
        <g {...common}>
          <path d="M2.5 12c3-5 6-7 9.5-7s6.5 2 9.5 7c-3 5-6 7-9.5 7s-6.5-2-9.5-7z" />
          <path d="M12 8.5c1.5 1 1.5 6 0 7-1.5-1-1.5-6 0-7z" fill={c} />
        </g>
      );
      break;
    case 'leaf':
      body = (
        <g {...common}>
          <path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z" fill={c} fillOpacity="0.2" />
          <path d="M5 19l9-9" />
        </g>
      );
      break;
    case 'gear':
      body = (
        <g {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3l1.4 2.6 2.9-.8.3 3 2.8 1.1-1.5 2.6 1.5 2.6-2.8 1.1-.3 3-2.9-.8L12 21l-1.4-2.6-2.9.8-.3-3-2.8-1.1L6.1 12 4.6 9.4l2.8-1.1.3-3 2.9.8z" />
        </g>
      );
      break;
    case 'flame':
      body = (
        <g {...common}>
          <path d="M12 2.5c3 4 6 6.5 6 11a6 6 0 0 1-12 0c0-3 1.5-4.5 3-6 0 2.5 1 4 3 4.5 0-3.5-1.5-6 0-9.5z" fill={c} fillOpacity="0.25" />
        </g>
      );
      break;
    case 'hourglass':
      body = (
        <g {...common}>
          <path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" />
          <path d="M9.5 18.5h5l-2.5-2.5z" fill={c} />
        </g>
      );
      break;
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="glyph">
      {body}
    </svg>
  );
}

export function RoleGlyph({ role, size = 18, color = 'currentColor' }: { role: HeroRole; size?: number; color?: string }) {
  const s = { fill: 'none', stroke: color, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  let body: ReactElement;
  switch (role) {
    case 'tank':
      body = <path {...s} d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />;
      break;
    case 'fighter':
      body = <path {...s} d="M5 19l9-9M14 4h6v6l-9 9-3-3zM4 16l4 4" />;
      break;
    case 'assassin':
      body = <path {...s} d="M4 20l6-6M10 14l9-11-2 9-7 2zM7 13l4 4" />;
      break;
    case 'mage':
      body = (
        <g {...s}>
          <circle cx="12" cy="11" r="5" />
          <path d="M12 3v2M12 17v4M8 21h8" />
        </g>
      );
      break;
    case 'support':
      body = <path {...s} d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />;
      break;
    case 'controller':
      body = (
        <g {...s}>
          <rect x="3" y="9" width="8" height="6" rx="3" />
          <rect x="13" y="9" width="8" height="6" rx="3" />
          <path d="M9 12h6" />
        </g>
      );
      break;
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="glyph">
      {body}
    </svg>
  );
}
