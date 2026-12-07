import { useRef, type PointerEvent, type WheelEvent } from 'react';

export interface ViewControls {
  /** Moves the mosaic by (dx, dy) screen pixels. */
  pan: (dx: number, dy: number) => void;
  /** Zooms by `factor` keeping the screen point (x, y) in place. */
  zoom: (factor: number, x: number, y: number) => void;
}

type Point = [number, number];

/**
 * While drawing or brushing on the preview, one finger draws: two fingers move and
 * pinch-zoom the mosaic instead, and the mouse wheel zooms at the pointer. The handlers
 * return true when they handled the event (the drawing code then leaves it alone).
 */
export function useTwoFingerView({ pan, zoom }: ViewControls) {
  const pointers = useRef(new Map<number, Point>());
  const last = useRef<{ mid: Point; dist: number } | null>(null);

  const local = (e: PointerEvent): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const measure = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a || !b) return null;
    return {
      mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point,
      dist: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
    };
  };

  return {
    /** True when this is a second finger (the stroke so far should be dropped). */
    down: (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return false;
      pointers.current.set(e.pointerId, local(e));
      if (pointers.current.size < 2) return false;
      last.current = measure();
      return true;
    },
    move: (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return false;
      pointers.current.set(e.pointerId, local(e));
      if (pointers.current.size < 2 || !last.current) return false;
      const now = measure();
      if (!now) return true;
      pan(now.mid[0] - last.current.mid[0], now.mid[1] - last.current.mid[1]);
      zoom(now.dist / last.current.dist, now.mid[0], now.mid[1]);
      last.current = now;
      return true;
    },
    /** True while a two-finger move is going on (or just ended). */
    up: (e: PointerEvent) => {
      const moving = last.current !== null;
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) last.current = null;
      if (pointers.current.size === 0) return moving;
      return moving || pointers.current.size > 0;
    },
    wheel: (e: WheelEvent) => {
      const rect = e.currentTarget.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    },
  };
}
