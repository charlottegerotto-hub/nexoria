/**
 * Sharing: Web Share API when available, clipboard fallback, and PNG card export
 * (drawn on a canvas, no external service).
 */
import { useGame } from '../state/store';
import { clone, bumpStat } from '../game/economy/economy';
import { recordEventDraft } from '../game/analytics/analytics';
import { unlockAchievementsDraft } from '../game/meta/achievements';
import { t } from '../i18n';

function markShared(kind: string): void {
  const st = useGame.getState();
  const s = clone(st.save);
  bumpStat(s, 'shares');
  recordEventDraft(s, 'share_triggered', { kind });
  unlockAchievementsDraft(s, Date.now());
  st.commit(s);
}

export async function shareText(text: string, kind: string): Promise<void> {
  const st = useGame.getState();
  try {
    if (navigator.share) {
      await navigator.share({ text });
      markShared(kind);
      return;
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    st.toast(t('share.copied'), 'success');
    markShared(kind);
  } catch {
    st.toast(t('share.unavailable'), 'error');
  }
}

export interface CardSpec {
  eyebrow: string;
  title: string;
  lines: string[];
  bars?: number[];
  accent?: string;
}

export function drawCard(spec: CardSpec): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1080;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 1080, 1080);
  bg.addColorStop(0, '#2a2257');
  bg.addColorStop(1, '#0b0a1a');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1080);
  const glow = g.createRadialGradient(820, 180, 20, 820, 180, 600);
  glow.addColorStop(0, 'rgba(244,201,93,0.35)');
  glow.addColorStop(1, 'rgba(244,201,93,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1080, 1080);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(255,255,255,${(i % 7) / 14})`;
    g.fillRect((i * 397) % 1080, (i * 613) % 1080, 2, 2);
  }
  g.strokeStyle = 'rgba(244,201,93,0.6)';
  g.lineWidth = 4;
  g.strokeRect(40, 40, 1000, 1000);
  g.textAlign = 'center';
  g.fillStyle = '#f4c95d';
  g.font = '700 64px Cinzel, Georgia, serif';
  g.fillText('NEXORIA', 540, 170);
  g.fillStyle = '#aaa3d4';
  g.font = '600 30px system-ui, sans-serif';
  g.fillText(spec.eyebrow, 540, 230);
  g.fillStyle = spec.accent ?? '#eeeaff';
  g.font = '800 88px system-ui, sans-serif';
  g.fillText(spec.title, 540, 420);
  g.fillStyle = '#eeeaff';
  g.font = '600 40px system-ui, sans-serif';
  spec.lines.forEach((l, i) => g.fillText(l, 540, 520 + i * 60));
  if (spec.bars?.length) {
    const w = 120;
    const gap = 24;
    const total = spec.bars.length * w + (spec.bars.length - 1) * gap;
    spec.bars.forEach((v, i) => {
      const x = 540 - total / 2 + i * (w + gap);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(x, 760, w, 120);
      g.fillStyle = v <= 0 ? '#3a3560' : v > 0.6 ? '#4ade80' : v > 0.25 ? '#ffb547' : '#ff5d73';
      const h = v <= 0 ? 120 : 120 * Math.max(0.1, v);
      g.fillRect(x, 760 + 120 - h, w, h);
    });
  }
  g.fillStyle = '#7b74a8';
  g.font = '500 28px system-ui, sans-serif';
  g.fillText(t('app.subtitle'), 540, 980);
  return c;
}

export async function shareCard(spec: CardSpec, fallbackText: string, kind: string): Promise<void> {
  const st = useGame.getState();
  const canvas = drawCard(spec);
  const blob: Blob | null = await new Promise((r) => canvas.toBlob((b) => r(b), 'image/png'));
  if (blob) {
    const file = new File([blob], 'nexoria.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], text: fallbackText });
        markShared(kind);
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
    }
    // Download fallback
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexoria.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    st.toast(t('share.imageSaved'), 'success');
    markShared(kind);
    return;
  }
  await shareText(fallbackText, kind);
}

export function hpEmoji(v: number): string {
  if (v <= 0) return '⬛';
  if (v > 0.6) return '🟩';
  if (v > 0.25) return '🟨';
  return '🟥';
}
