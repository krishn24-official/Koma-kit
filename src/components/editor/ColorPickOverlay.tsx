import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { getTemplateSnapshot } from '@/store/selectors';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import type { Size } from '@/types';
import { clamp } from '@/utils/math';
import { renderStill } from '@/utils/renderToCanvas';

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Loupe diameter in CSS pixels. */
const LOUPE = 64;

/**
 * Eyedropper over the canvas: the design is drawn once (exactly as it downloads, at the
 * current time), then touching or hovering shows the color under the finger in a loupe,
 * and lifting the finger (or clicking) picks it. Works on phones, where browsers have no
 * built-in eyedropper.
 */
export function ColorPickOverlay({ unit, canvasSize }: { unit: number; canvasSize: Size }) {
  const pick = useUiStore((s) => s.colorPick);
  const endColorPick = useUiStore((s) => s.endColorPick);
  const rendered = useRef<CanvasRenderingContext2D | null>(null);
  const [ready, setReady] = useState(false);
  const [probe, setProbe] = useState<{ x: number; y: number; color: string } | null>(null);
  const active = pick !== null;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setReady(false);
    setProbe(null);
    const scale = unit * Math.min(2, window.devicePixelRatio || 1);
    renderStill(
      getTemplateSnapshot(),
      scale,
      usePlaybackStore.getState().currentTime,
      usePlaybackStore.getState().currentTime > 0,
    )
      .then((canvas) => {
        if (cancelled) return;
        rendered.current = canvas.getContext('2d', { willReadFrequently: true });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          useUiStore.getState().showToast("Couldn't read the design's colors", 'error');
          useUiStore.getState().endColorPick(null);
        }
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().endColorPick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [active, unit]);

  if (!pick) return null;

  const sample = (e: PointerEvent<HTMLDivElement>) => {
    const ctx = rendered.current;
    if (!ctx) return null;
    const box = e.currentTarget.getBoundingClientRect();
    const x = clamp(e.clientX - box.left, 0, box.width - 1);
    const y = clamp(e.clientY - box.top, 0, box.height - 1);
    const px = Math.floor((x / box.width) * ctx.canvas.width);
    const py = Math.floor((y / box.height) * ctx.canvas.height);
    const [r = 0, g = 0, b = 0] = ctx.getImageData(px, py, 1, 1).data;
    const next = { x, y, color: toHex(r, g, b) };
    setProbe(next);
    return next;
  };

  return (
    <div className="absolute inset-0 z-30" style={canvasSize}>
      <div
        className="absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          sample(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons > 0) sample(e);
        }}
        onPointerUp={(e) => {
          const picked = sample(e);
          if (picked) endColorPick(picked.color);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setProbe(null);
        }}
      />
      {probe && (
        // Above the finger, so it isn't hidden under it.
        <div
          className="pointer-events-none absolute rounded-full border-4 border-white shadow-lg ring-1 ring-black/40"
          style={{
            width: LOUPE,
            height: LOUPE,
            left: probe.x - LOUPE / 2,
            top: probe.y - LOUPE - 28,
            background: probe.color,
          }}
        >
          <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 rounded bg-black/80 px-1.5 font-mono text-[11px] text-white uppercase">
            {probe.color}
          </span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-neutral-900/95 py-1 pr-1 pl-4 text-sm text-neutral-200 shadow-lg ring-1 ring-white/10">
          {ready ? `Tap the design to pick ${pick.label.toLowerCase()}` : 'Getting colors…'}
          <Button size="sm" variant="ghost" onClick={() => endColorPick(null)}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
