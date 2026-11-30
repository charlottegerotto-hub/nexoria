/**
 * Pointer-based drag & drop for the formation grid (touch + mouse), with tap fallback.
 * A drag starts after a small movement threshold so that taps stay taps.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface DragState {
  heroId: string;
  x: number;
  y: number;
  overSlot: number | null;
}

const THRESHOLD = 8;

export function useDragPlace(onDrop: (heroId: string, slot: number | null) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const start = useRef<{ heroId: string; x: number; y: number; id: number } | null>(null);
  const dragging = useRef(false);
  const suppressClick = useRef(false);

  const slotAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-slot]') as HTMLElement | null;
    if (!el) return null;
    const v = Number(el.dataset.slot);
    return Number.isFinite(v) ? v : null;
  };

  const onPointerDown = useCallback((heroId: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    start.current = { heroId, x: e.clientX, y: e.clientY, id: e.pointerId };
    dragging.current = false;
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      if (!dragging.current) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < THRESHOLD) return;
        dragging.current = true;
      }
      e.preventDefault();
      setDrag({ heroId: s.heroId, x: e.clientX, y: e.clientY, overSlot: slotAt(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      start.current = null;
      if (dragging.current) {
        dragging.current = false;
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 50);
        onDrop(s.heroId, slotAt(e.clientX, e.clientY));
        setDrag(null);
      }
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [onDrop]);

  /** Returns true if the click right after a drag should be ignored. */
  const shouldIgnoreClick = useCallback(() => suppressClick.current, []);

  return { drag, onPointerDown, shouldIgnoreClick };
}
