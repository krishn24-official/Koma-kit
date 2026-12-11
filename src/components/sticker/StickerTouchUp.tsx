import { Check, Eraser, Paintbrush, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { useT } from '@/i18n';

type Tool = 'erase' | 'restore';

const TOOLS: ReadonlyArray<{ value: Tool; label: string }> = [
  { value: 'erase', label: 'Erase' },
  { value: 'restore', label: 'Bring back' },
];

const MAX_UNDO = 8;

interface Props {
  /** The picture as it is now (see-through where the background was removed). */
  working: HTMLCanvasElement;
  /** The untouched picture, same size, where "Bring back" takes pixels from. */
  base: HTMLCanvasElement;
  onDone: (edited: HTMLCanvasElement) => void;
  onCancel: () => void;
}

/**
 * Fix a cut-out by finger: erase what the background remover kept, or bring back what
 * it took away. Works on a picture with its background too (erase it by hand).
 */
export function StickerTouchUp({ working, base, onDone, onCancel }: Props) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<Tool>('erase');
  /** Brush size, as a share of the shown picture's width. */
  const [size, setSize] = useState(0.06);
  const [undo, setUndo] = useState<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    canvas.width = working.width;
    canvas.height = working.height;
    canvas.getContext('2d')!.drawImage(working, 0, 0);
  }, [working]);

  const ctx = () => canvasRef.current!.getContext('2d', { willReadFrequently: true })!;

  const point = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const k = e.currentTarget.width / box.width;
    return { x: (e.clientX - box.left) * k, y: (e.clientY - box.top) * k };
  };

  /** Paints the brush along a line from `a` to `b`. */
  const paint = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ctx();
    const radius = (size * c.canvas.width) / 2;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (radius / 3)));
    c.save();
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps;
      const y = a.y + ((b.y - a.y) * i) / steps;
      c.moveTo(x + radius, y);
      c.arc(x, y, radius, 0, Math.PI * 2);
    }
    c.clip();
    if (tool === 'erase') c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    else c.drawImage(base, 0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = ctx();
    setUndo((u) => [
      ...u.slice(-(MAX_UNDO - 1)),
      c.getImageData(0, 0, c.canvas.width, c.canvas.height),
    ]);
    const p = point(e);
    last.current = p;
    paint(p, p);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = point(e);
    paint(last.current, p);
    last.current = p;
  };
  const onPointerUp = () => {
    last.current = null;
  };

  const stepBack = () => {
    const previous = undo.at(-1);
    if (!previous) return;
    ctx().putImageData(previous, 0, 0);
    setUndo((u) => u.slice(0, -1));
  };

  const done = () => {
    const out = document.createElement('canvas');
    out.width = working.width;
    out.height = working.height;
    out.getContext('2d')!.drawImage(canvasRef.current!, 0, 0);
    onDone(out);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-neutral-200">{t('Touch up')}</p>
        <div className="flex items-center gap-1">
          <IconButton
            label={t('Undo the last stroke')}
            icon={<Undo2 />}
            disabled={undo.length === 0}
            onClick={stepBack}
          />
          <IconButton label={t('Cancel the touch up')} icon={<X />} onClick={onCancel} />
        </div>
      </div>
      <div className="flex justify-center rounded-xl border border-neutral-800 bg-[repeating-conic-gradient(#3f3f46_0_25%,#27272a_0_50%)] bg-[length:24px_24px] p-2">
        <canvas
          ref={canvasRef}
          aria-label={
            tool === 'erase' ? t('Picture. Draw to erase') : t('Picture. Draw to bring back')
          }
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="block max-h-[45dvh] max-w-full cursor-crosshair touch-none"
        />
      </div>
      <SegmentedControl
        ariaLabel={t('Brush')}
        options={TOOLS.map((o) => ({ ...o, label: t(o.label) }))}
        value={tool}
        onChange={setTool}
      />
      <Slider
        label={t('Brush size')}
        value={size}
        min={0.01}
        max={0.2}
        step={0.005}
        formatValue={(v) => `${Math.round(v * 100)}%`}
        onChange={setSize}
      />
      <p className="flex items-center gap-1.5 text-xs text-neutral-500">
        {tool === 'erase' ? (
          <Eraser className="size-3.5" aria-hidden />
        ) : (
          <Paintbrush className="size-3.5" aria-hidden />
        )}
        {tool === 'erase'
          ? t('Draw over what should go.')
          : t('Draw over what the background remover took away.')}
      </p>
      <Button variant="primary" fullWidth icon={<Check />} onClick={done}>
        {t('Done')}
      </Button>
    </div>
  );
}
