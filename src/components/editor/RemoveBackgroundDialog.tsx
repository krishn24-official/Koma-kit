import { Eraser, RotateCcw, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { removeColors, type ColorPick } from '@/utils/removeColor';

/** Longest side worked on while previewing (fast on phones) and when applying. */
const PREVIEW_SIDE = 1024;
const FULL_SIDE = 4096;

const MODE_OPTIONS = [
  { value: 'connected', label: 'Tapped area' },
  { value: 'everywhere', label: 'Everywhere' },
] as const;

/** The picture's pixels, at most `maxSide` on its longest side. */
function readPixels(image: HTMLImageElement, maxSide: number): ImageData {
  const k = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * k));
  const height = Math.max(1, Math.round(image.naturalHeight * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/**
 * Remove background from a picture on the canvas: tap a color on the picture (shown
 * whole, without crop or effects) to make it transparent. Several taps remove several
 * areas or colors. Apply replaces the picture with a transparent PNG (Undo brings the
 * original back).
 */
export function RemoveBackgroundDialog() {
  const id = useUiStore((s) => s.bgRemoveId);
  const close = () => useUiStore.getState().setBgRemoveId(null);
  const sticker = useEditorStore((s) =>
    s.elements.find((el) => el.id === id && el.type === 'sticker'),
  );
  const src = sticker?.type === 'sticker' ? sticker.src : null;

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const preview = useRef<ImageData | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Taps, as fractions of the picture (so they work at any size). */
  const [picks, setPicks] = useState<ColorPick[]>([]);
  const [tolerance, setTolerance] = useState(30);
  const [mode, setMode] = useState<'connected' | 'everywhere'>('connected');
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setImage(null);
    setPicks([]);
    if (!src) return;
    let cancelled = false;
    loadImage(src)
      .then((img) => {
        if (cancelled) return;
        preview.current = readPixels(img, PREVIEW_SIDE);
        setImage(img);
      })
      .catch(() => useUiStore.getState().showToast("Couldn't open the picture", 'error'));
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setBgRemoveId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]);

  // Redraw the preview whenever the taps or settings change.
  useEffect(() => {
    const data = preview.current;
    const canvas = canvasRef.current;
    if (!data || !canvas || !image) return;
    canvas.width = data.width;
    canvas.height = data.height;
    const scaled = picks.map((p) => ({ x: p.x * data.width, y: p.y * data.height }));
    const result = removeColors(data, scaled, { tolerance, connected: mode === 'connected' });
    canvas.getContext('2d')!.putImageData(result, 0, 0);
  }, [image, picks, tolerance, mode]);

  if (!id || !sticker || sticker.type !== 'sticker' || !src) return null;

  const onTap = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    setPicks((p) => [...p, { x, y }]);
  };

  const apply = async () => {
    if (!image || picks.length === 0) return;
    setApplying(true);
    try {
      const full = readPixels(image, FULL_SIDE);
      const scaled = picks.map((p) => ({ x: p.x * full.width, y: p.y * full.height }));
      const result = removeColors(full, scaled, { tolerance, connected: mode === 'connected' });
      const canvas = document.createElement('canvas');
      canvas.width = result.width;
      canvas.height = result.height;
      canvas.getContext('2d')!.putImageData(result, 0, 0);
      const blob = await canvasToBlob(canvas, 'image/png');
      const base = (sticker.file?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-cutout.png`, { type: 'image/png' });
      // Same shape, so the crop (fractions of the picture) still fits.
      useEditorStore.getState().updateElement(sticker.id, {
        src: URL.createObjectURL(file),
        file,
        naturalWidth: result.width,
        naturalHeight: result.height,
      });
      useUiStore.getState().showToast('Background removed', 'success');
      close();
    } catch {
      useUiStore.getState().showToast("Couldn't remove the background", 'error');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bg-remove-title"
        className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="bg-remove-title" className="font-semibold">
            Remove background
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">
            Tap the background on the picture. Tap more spots to remove more.
          </p>
          <div
            className="flex justify-center rounded-lg p-2"
            style={{
              // Checkerboard, so removed parts are easy to see.
              backgroundColor: '#e5e5e5',
              backgroundImage:
                'linear-gradient(45deg, #bdbdbd 25%, transparent 25%), linear-gradient(-45deg, #bdbdbd 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #bdbdbd 75%), linear-gradient(-45deg, transparent 75%, #bdbdbd 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
            }}
          >
            {image ? (
              <canvas
                ref={canvasRef}
                aria-label="Picture: tap a color to remove it"
                onPointerUp={onTap}
                className="max-h-[45dvh] max-w-full cursor-crosshair touch-none object-contain"
              />
            ) : (
              <p className="py-16 text-sm text-neutral-600">Opening the picture…</p>
            )}
          </div>
          <SegmentedControl
            ariaLabel="Remove"
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
          />
          <Slider
            label="Tolerance"
            min={0}
            max={100}
            value={tolerance}
            onChange={setTolerance}
            formatValue={(v) => String(Math.round(v))}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              icon={<Undo2 />}
              disabled={picks.length === 0}
              onClick={() => setPicks((p) => p.slice(0, -1))}
            >
              Undo tap
            </Button>
            <Button icon={<RotateCcw />} disabled={picks.length === 0} onClick={() => setPicks([])}>
              Start over
            </Button>
          </div>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Eraser />}
            disabled={picks.length === 0}
            loading={applying}
            onClick={() => void apply()}
          >
            Apply
          </Button>
        </div>
      </div>
    </div>
  );
}
