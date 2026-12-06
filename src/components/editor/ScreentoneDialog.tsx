import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import {
  DEFAULT_SCREENTONE,
  screentone,
  type ScreentoneSettings,
  type ToneStyle,
} from '@/utils/screentone';
import { putBack, usePictureTarget } from './pictureTarget';

/** Longest side while previewing (quick on phones) and of the result. */
const PREVIEW_SIDE = 900;
const FULL_SIDE = 4096;

const STYLES: { id: ToneStyle; label: string }[] = [
  { id: 'dots', label: 'Dots' },
  { id: 'lines', label: 'Lines' },
];

const signed = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : String(n);
};

/** `image` drawn at most `maxSide` on its longest side. */
function scaled(image: HTMLImageElement, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * k));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Manga screentone for a picture on the canvas or in a box: black-and-white manga print
 * with dots or lines for the tones. The preview is the same steps on a smaller copy.
 * Apply replaces the picture (Undo brings the original back).
 */
export function ScreentoneDialog() {
  const target = useUiStore((s) => s.screentone);
  const close = () => useUiStore.getState().setScreentone(null);
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [settings, setSettings] = useState<ScreentoneSettings>(DEFAULT_SCREENTONE);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement | null>(null);
  const set = (patch: Partial<ScreentoneSettings>) => setSettings((s) => ({ ...s, ...patch }));

  useEffect(() => {
    setImage(null);
    small.current = null;
    if (!src) return;
    let cancelled = false;
    loadImage(src)
      .then((img) => {
        if (cancelled) return;
        small.current = scaled(img, PREVIEW_SIDE);
        setImage(img);
      })
      .catch(() => useUiStore.getState().showToast("Couldn't open the picture", 'error'));
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) useUiStore.getState().setScreentone(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, saving]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const from = small.current;
    if (!canvas || !image || !from) return;
    const frame = requestAnimationFrame(() => {
      const shown = screentone(from, from.width, from.height, settings);
      canvas.width = shown.width;
      canvas.height = shown.height;
      canvas.getContext('2d')!.drawImage(shown, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [image, settings]);

  if (!target || !picture || !src) return null;

  const apply = async () => {
    if (!image) return;
    setSaving(true);
    // Let the button show it's working before the (blocking) full-size run.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const full = scaled(image, FULL_SIDE);
      const result = screentone(full, full.width, full.height, settings);
      // Black and white compresses far better as PNG, and keeps transparency.
      const blob = await canvasToBlob(result, 'image/png');
      const base = (picture.file?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-manga.png`, { type: 'image/png' });
      putBack(target, picture, file, result.width, result.height);
      useUiStore.getState().showToast('Manga look applied', 'success');
      close();
    } catch {
      useUiStore.getState().showToast("Couldn't save the picture", 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !saving) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="screentone-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="screentone-title" className="font-semibold">
            Manga screentone
          </h2>
          <IconButton label="Close" icon={<X />} disabled={saving} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex justify-center rounded-lg bg-neutral-950 p-2">
            {image ? (
              <canvas
                ref={canvasRef}
                aria-label="Preview"
                className="max-h-[40dvh] max-w-full object-contain"
              />
            ) : (
              <p className="py-16 text-sm text-neutral-600">Opening the picture…</p>
            )}
          </div>

          <div role="radiogroup" aria-label="Tone" className="grid grid-cols-2 gap-2">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={settings.style === s.id}
                onClick={() => set({ style: s.id })}
                className={cn(
                  'h-10 rounded-lg border text-sm transition-colors',
                  settings.style === s.id
                    ? 'border-brand-500 bg-brand-500/15 text-white'
                    : 'border-neutral-700 text-neutral-300',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Slider
            label={settings.style === 'dots' ? 'Dot size' : 'Line spacing'}
            min={0.004}
            max={0.02}
            step={0.001}
            value={settings.size}
            onChange={(size) => set({ size })}
            formatValue={(v) => String(Math.round(v * 1000))}
          />
          <Slider
            label="Brightness"
            min={-0.5}
            max={0.5}
            step={0.05}
            value={settings.brightness}
            onChange={(brightness) => set({ brightness })}
            formatValue={signed}
          />
          <Slider
            label="Solid blacks"
            min={0}
            max={0.5}
            step={0.02}
            value={settings.blacks}
            onChange={(blacks) => set({ blacks })}
            formatValue={(v) => `${Math.round(v * 200)}%`}
          />
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Check />}
            disabled={!image}
            loading={saving}
            onClick={() => void apply()}
          >
            Apply
          </Button>
          <p className="text-xs text-neutral-500">Undo brings the original picture back.</p>
        </div>
      </div>
    </div>
  );
}
