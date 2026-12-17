import { Check, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { ObjectRemoveTarget } from '@/store/useUiStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { putBack, usePictureTarget } from './pictureTarget';

/** Longest side while previewing (quick on phones) and of the result. */
const PREVIEW_SIDE = 900;
const FULL_SIDE = 4096;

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

interface PictureLookDialogProps<T> {
  target: ObjectRemoveTarget | null;
  onClose: () => void;
  title: string;
  initial: T;
  /** Makes the new picture (sizes in it must be shares of w × h, so the preview matches). */
  render: (source: HTMLCanvasElement, w: number, h: number, settings: T) => HTMLCanvasElement;
  controls: (settings: T, set: (patch: Partial<T>) => void) => ReactNode;
  /** Added to the file name, e.g. "manga". */
  fileSuffix: string;
  doneMessage: string;
}

/**
 * A look that makes a new picture from a picture on the canvas or in a box (manga
 * screentone, line art): a live preview on a smaller copy, settings, and Apply, which
 * replaces the picture (Undo brings the original back). Runs on the device.
 */
export function PictureLookDialog<T extends object>({
  target,
  onClose,
  title,
  initial,
  render,
  controls,
  fileSuffix,
  doneMessage,
}: PictureLookDialogProps<T>) {
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [settings, setSettings] = useState<T>(initial);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement | null>(null);
  const set = (patch: Partial<T>) => setSettings((s) => ({ ...s, ...patch }));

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
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, saving, onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const from = small.current;
    if (!canvas || !image || !from) return;
    const frame = requestAnimationFrame(() => {
      const shown = render(from, from.width, from.height, settings);
      canvas.width = shown.width;
      canvas.height = shown.height;
      canvas.getContext('2d')!.drawImage(shown, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [image, settings, render]);

  if (!target || !picture || !src) return null;

  const apply = async () => {
    if (!image) return;
    setSaving(true);
    // Let the button show it's working before the (blocking) full-size run.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const full = scaled(image, FULL_SIDE);
      const result = render(full, full.width, full.height, settings);
      // PNG keeps transparency and suits drawings (flat areas, sharp lines).
      const blob = await canvasToBlob(result, 'image/png');
      const base = (picture.file?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-${fileSuffix}.png`, { type: 'image/png' });
      await putBack(target, picture, file, result.width, result.height);
      useUiStore.getState().showToast(doneMessage, 'success');
      onClose();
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
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          <IconButton label="Close" icon={<X />} disabled={saving} onClick={onClose} />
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
          {controls(settings, set)}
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

/** Two or more choices as big buttons (e.g. Dots / Lines). */
export function ChoiceButtons<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 3)}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-10 rounded-lg border text-sm transition-colors',
            value === o.id
              ? 'border-brand-500 bg-brand-500/15 text-white'
              : 'border-neutral-700 text-neutral-300',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
