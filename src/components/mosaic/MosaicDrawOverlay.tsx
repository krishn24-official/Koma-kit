import { Check, Undo2 } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { useMosaicStore } from '@/store/useMosaicStore';
import { simplifyOutline } from '@/utils/cutout';
import type { MosaicGrid, MosaicShape, MosaicView } from '@/utils/mosaic';
import { useBarHeight } from './useBarHeight';
import { useTwoFingerView, type ViewControls } from './useTwoFingerView';

type Point = [number, number];

/** While tracing, a new point every this many pixels. */
const STEP = 4;

/**
 * Drawing the kept part of the main picture on the mosaic preview: trace around it
 * with a finger or the mouse (lifting closes the shape); several shapes add up.
 * Shapes are kept as fractions of the whole main picture, so zoom and crop don't move them.
 */
export function MosaicDrawOverlay({
  view,
  grid,
  controls,
}: {
  view: MosaicView;
  grid: MosaicGrid;
  controls: ViewControls;
}) {
  const fingers = useTwoFingerView(controls);
  const drawing = useMosaicStore((s) => s.drawing);
  const shapes = useMosaicStore((s) => s.shapes);
  const target = useMosaicStore((s) => s.target);
  const mode = useMosaicStore((s) => s.settings.character);
  const [trace, setTrace] = useState<Point[] | null>(null);
  const pointer = useRef<number | null>(null);
  const barRef = useBarHeight<HTMLDivElement>(drawing);
  if (!drawing || !target) return null;
  const { crop } = target;
  const width = grid.cols * view.tile;
  const height = grid.rows * view.tile;

  /** Screen point (in this overlay) → fraction of the whole main picture, and back. */
  const toPicture = ([x, y]: Point): Point => [
    crop.x + ((x - view.x) / width) * crop.w,
    crop.y + ((y - view.y) / height) * crop.h,
  ];
  const toScreen = ([x, y]: Point): Point => [
    view.x + ((x - crop.x) / crop.w) * width,
    view.y + ((y - crop.y) / crop.h) * height,
  ];
  const local = (e: PointerEvent): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const finish = () => {
    pointer.current = null;
    if (trace && trace.length >= 3) {
      const xs = trace.map((p) => p[0]);
      const ys = trace.map((p) => p[1]);
      // A tap or a tiny scribble isn't a shape.
      if (Math.max(...xs) - Math.min(...xs) > 12 || Math.max(...ys) - Math.min(...ys) > 12) {
        const shape: MosaicShape = simplifyOutline(trace, 1.5).map(toPicture);
        useMosaicStore.getState().addShape(shape);
      }
    }
    setTrace(null);
  };
  const path = (points: Point[]) =>
    points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('') + 'Z';
  const { undoShape, setDrawing } = useMosaicStore.getState();

  return (
    <>
      <svg
        className="absolute inset-0 size-full cursor-crosshair touch-none"
        aria-label="Draw the part to keep"
        onWheel={fingers.wheel}
        onPointerDown={(e) => {
          if (fingers.down(e)) {
            // A second finger: moving the view, not drawing.
            pointer.current = null;
            setTrace(null);
            return;
          }
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          setTrace([local(e)]);
        }}
        onPointerMove={(e) => {
          if (fingers.move(e)) return;
          if (e.pointerId !== pointer.current || !trace) return;
          const p = local(e);
          const last = trace[trace.length - 1]!;
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= STEP) setTrace([...trace, p]);
        }}
        onPointerUp={(e) => {
          if (!fingers.up(e) && e.pointerId === pointer.current) finish();
        }}
        onPointerCancel={(e) => {
          fingers.up(e);
          pointer.current = null;
          setTrace(null);
        }}
      >
        {shapes.map((shape, i) => (
          <path
            key={i}
            d={path(shape.map(toScreen))}
            fill="rgb(244 63 94 / 0.22)"
            stroke="#fff"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        ))}
        {trace && trace.length > 1 && (
          <path
            d={path(trace)}
            fill="rgb(244 63 94 / 0.15)"
            stroke="rgb(244 63 94)"
            strokeWidth={2.5}
          />
        )}
      </svg>
      <div
        ref={barRef}
        className="absolute top-3 left-1/2 flex w-[min(92%,30rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-neutral-900/95 p-2 pl-3 text-xs text-neutral-200 shadow-lg"
      >
        <p className="min-w-0 flex-1">
          {mode === 'only'
            ? 'Trace around the part to make of tiles.'
            : 'Trace around the part to keep clear (no tiles).'}{' '}
          <span className="text-neutral-400">
            Lift to close it; draw more to add. Two fingers move and zoom.
          </span>
        </p>
        <Button
          size="sm"
          variant="ghost"
          icon={<Undo2 />}
          disabled={shapes.length === 0}
          onClick={undoShape}
        >
          Undo
        </Button>
        <Button size="sm" variant="primary" icon={<Check />} onClick={() => setDrawing(false)}>
          Done
        </Button>
      </div>
    </>
  );
}
