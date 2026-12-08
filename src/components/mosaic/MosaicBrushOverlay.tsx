import { Check, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { useMosaicStore } from '@/store/useMosaicStore';
import type { Size } from '@/types';
import { useBarHeight } from './useBarHeight';
import { useTwoFingerView, type ViewControls } from './useTwoFingerView';
import { drawStroke, type BrushStroke, type MosaicGrid, type MosaicView } from '@/utils/mosaic';

type Point = [number, number];

/** The kept part's tint while brushing. */
const TINT = 'rgb(244 63 94)';
/** Brush width, as a share of the picture's longest side. */
const SIZE = { min: 0.005, max: 0.12, start: 0.03 } as const;
/** While painting, a new point every this many screen pixels. */
const STEP = 3;

const MODES = [
  { value: 'add', label: 'Add', hint: 'Keep more' },
  { value: 'erase', label: 'Erase', hint: 'Keep less' },
] as const;

/** The mask tinted (one color, its transparency kept), for showing on the preview. */
function tinted(mask: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = mask.width;
  canvas.height = mask.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = TINT;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Fixing the kept part (the found character or the drawn shapes) with a brush on the
 * mosaic preview: Add paints more of the picture in, Erase takes parts out. The kept
 * part is tinted meanwhile; each stroke rebuilds the mosaic and can be undone.
 */
export function MosaicBrushOverlay({
  view,
  grid,
  size,
  controls,
}: {
  view: MosaicView;
  grid: MosaicGrid;
  size: Size;
  controls: ViewControls;
}) {
  const fingers = useTwoFingerView(controls);
  const brushing = useMosaicStore((s) => s.brushing);
  const target = useMosaicStore((s) => s.target);
  const mask = useMosaicStore((s) => s.keptMask);
  const area = useMosaicStore((s) => s.settings.area);
  const mode = useMosaicStore((s) => s.settings.character);
  const fixes = useMosaicStore((s) => s.strokes[area].length);
  const [erase, setErase] = useState(false);
  const [brush, setBrush] = useState<number>(SIZE.start);
  const [stroke, setStroke] = useState<BrushStroke | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const pointer = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useBarHeight<HTMLDivElement>(brushing);
  const tintRef = useRef<{ mask: HTMLCanvasElement; tint: HTMLCanvasElement } | null>(null);

  // The whole picture's place on screen (the mosaic shows its cropped part).
  const crop = target?.crop;
  const mosaicW = grid.cols * view.tile;
  const mosaicH = grid.rows * view.tile;
  const pictureW = crop ? mosaicW / crop.w : mosaicW;
  const pictureH = crop ? mosaicH / crop.h : mosaicH;
  const pictureX = crop ? view.x - crop.x * pictureW : view.x;
  const pictureY = crop ? view.y - crop.y * pictureH : view.y;

  // Tint and the stroke being painted.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !brushing) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    // Only over the mosaic.
    ctx.beginPath();
    ctx.rect(view.x, view.y, mosaicW, mosaicH);
    ctx.clip();
    // The kept part and the stroke together, then shown see-through.
    const layer = document.createElement('canvas');
    layer.width = canvas.width;
    layer.height = canvas.height;
    const lctx = layer.getContext('2d')!;
    lctx.scale(dpr, dpr);
    if (mask) {
      if (tintRef.current?.mask !== mask) tintRef.current = { mask, tint: tinted(mask) };
      lctx.drawImage(tintRef.current.tint, pictureX, pictureY, pictureW, pictureH);
    }
    if (stroke) {
      lctx.translate(pictureX, pictureY);
      drawStroke(lctx, stroke, pictureW, pictureH, TINT);
    }
    ctx.globalAlpha = 0.45;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }, [
    brushing,
    mask,
    stroke,
    view,
    size,
    mosaicW,
    mosaicH,
    pictureX,
    pictureY,
    pictureW,
    pictureH,
  ]);

  if (!brushing || !target) return null;

  const local = (e: PointerEvent): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const toPicture = ([x, y]: Point): Point => [
    (x - pictureX) / pictureW,
    (y - pictureY) / pictureH,
  ];
  const diameter = brush * Math.max(pictureW, pictureH);
  const { undoStroke, setBrushing, addStroke } = useMosaicStore.getState();

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 size-full cursor-none touch-none"
        aria-label={erase ? 'Erase from the kept part' : 'Paint more into the kept part'}
        onWheel={fingers.wheel}
        onPointerDown={(e) => {
          if (fingers.down(e)) {
            // A second finger: moving the view, not painting.
            pointer.current = null;
            setStroke(null);
            setHover(null);
            return;
          }
          if (pointer.current !== null) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = local(e);
          setHover(p);
          setStroke({ erase, size: brush, points: [toPicture(p)] });
        }}
        onPointerMove={(e) => {
          if (fingers.move(e)) return;
          const p = local(e);
          setHover(p);
          if (e.pointerId !== pointer.current || !stroke) return;
          const last = stroke.points[stroke.points.length - 1]!;
          const dx = (p[0] - pictureX) / pictureW - last[0];
          const dy = (p[1] - pictureY) / pictureH - last[1];
          if (Math.hypot(dx * pictureW, dy * pictureH) < STEP) return;
          setStroke({ ...stroke, points: [...stroke.points, toPicture(p)] });
        }}
        onPointerUp={(e) => {
          if (fingers.up(e)) {
            setHover(null);
            return;
          }
          if (e.pointerId !== pointer.current) return;
          pointer.current = null;
          if (stroke) addStroke(stroke);
          setStroke(null);
          if (e.pointerType !== 'mouse') setHover(null);
        }}
        onPointerCancel={(e) => {
          fingers.up(e);
          pointer.current = null;
          setStroke(null);
          setHover(null);
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      />
      {hover && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.6)]"
          style={{
            width: diameter,
            height: diameter,
            left: hover[0] - diameter / 2,
            top: hover[1] - diameter / 2,
          }}
        />
      )}
      <div
        ref={barRef}
        className="absolute top-3 left-1/2 w-[min(94%,26rem)] -translate-x-1/2 space-y-2 rounded-xl bg-neutral-900/95 p-2 text-xs text-neutral-200 shadow-lg"
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SegmentedControl
              ariaLabel="Brush"
              options={MODES}
              value={erase ? 'erase' : 'add'}
              onChange={(v) => setErase(v === 'erase')}
            />
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={<Undo2 />}
            disabled={fixes === 0}
            onClick={undoStroke}
          >
            Undo
          </Button>
          <Button size="sm" variant="primary" icon={<Check />} onClick={() => setBrushing(false)}>
            Done
          </Button>
        </div>
        <div className="px-1">
          <Slider
            label="Brush size"
            min={SIZE.min}
            max={SIZE.max}
            step={0.005}
            value={brush}
            onChange={setBrush}
            formatValue={(v) => `${Math.round(v * 1000) / 10}%`}
          />
        </div>
        <p className="px-1 text-neutral-400">
          The tinted part {mode === 'only' ? 'is made of tiles' : 'stays clear'}. Paint over what it
          missed, or switch to Erase for what it took too much of. Two fingers (or the mouse wheel)
          move and zoom.
        </p>
      </div>
    </>
  );
}
