import { Check, ImageUpscale, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  UPSCALE_MODEL_BYTES,
  UPSCALE_MODEL_CACHE,
  isUpscaleModelSaved,
} from '@/constants/upscaleModel';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { canUpscale, upscaledSize } from '@/utils/upscaleSize';
import type { UpscaleProgress } from '@/utils/upscale';
import { putBack, usePictureTarget } from './pictureTarget';

const MODEL_MB = (UPSCALE_MODEL_BYTES / 1e6).toFixed(1);
/** Size of each half of the close-up, in screen pixels. */
const CLOSE_UP = 150;
/** How much of the picture's shorter side the close-up shows. */
const CLOSE_UP_SHARE = 0.22;

/**
 * Upscale: makes a picture on the canvas or in a box 2× or 4× larger with an AI model
 * made for anime and drawn pictures, so it stays sharp in a big design. Runs on the
 * device (the model is downloaded once). A close-up shows before and after side by
 * side; "Use this picture" replaces it (Undo brings the original back).
 */
export function UpscaleDialog() {
  const target = useUiStore((s) => s.upscale);
  const close = () => useUiStore.getState().setUpscale(null);
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState<2 | 4>(2);
  const [result, setResult] = useState<HTMLCanvasElement | null>(null);
  const [state, setState] = useState<UpscaleProgress | { step: 'save' } | null>(null);
  const [modelSaved, setModelSaved] = useState<boolean | null>(null);
  /** Center of the close-up, as fractions of the picture. */
  const [focus, setFocus] = useState({ x: 0.5, y: 0.4 });
  const previewRef = useRef<HTMLCanvasElement>(null);
  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);
  const busy = state !== null;

  useEffect(() => {
    setImage(null);
    setResult(null);
    if (!src) return;
    void isUpscaleModelSaved().then(setModelSaved);
    let cancelled = false;
    loadImage(src)
      .then((img) => {
        if (cancelled) return;
        setImage(img);
        setScale(2);
      })
      .catch(() => useUiStore.getState().showToast("Couldn't open the picture", 'error'));
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setUpscale(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, busy]);

  // The whole picture (the result once there is one), small.
  useEffect(() => {
    const canvas = previewRef.current;
    const shown = result ?? image;
    if (!canvas || !shown || !image) return;
    const k = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * k);
    canvas.height = Math.round(image.naturalHeight * k);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shown, 0, 0, canvas.width, canvas.height);
  }, [image, result]);

  // The close-up: the same spot before (just enlarged) and after.
  useEffect(() => {
    if (!image) return;
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const side = Math.max(8, Math.min(w, h) * CLOSE_UP_SHARE);
    const sx = Math.max(0, Math.min(w - side, focus.x * w - side / 2));
    const sy = Math.max(0, Math.min(h - side, focus.y * h - side / 2));
    const px = CLOSE_UP * Math.min(2, window.devicePixelRatio || 1);
    const draw = (canvas: HTMLCanvasElement | null, from: CanvasImageSource, k: number) => {
      if (!canvas) return;
      canvas.width = px;
      canvas.height = px;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, px, px);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(from, sx * k, sy * k, side * k, side * k, 0, 0, px, px);
    };
    draw(beforeRef.current, image, 1);
    draw(afterRef.current, result ?? image, result ? result.width / w : 1);
  }, [image, result, focus]);

  if (!target || !picture || !src) return null;

  const w = image?.naturalWidth ?? 0;
  const h = image?.naturalHeight ?? 0;
  const options = ([2, 4] as const)
    // 4× only when it's larger than 2× (big pictures reach the limit at 2×).
    .filter((s) => s === 2 || upscaledSize(w, h, 4).w > upscaledSize(w, h, 2).w)
    .map((s) => {
      const size = upscaledSize(w, h, s);
      const full = size.w === w * s;
      return { value: s, label: full ? `${s}×` : 'Max', hint: `${size.w} × ${size.h}` };
    });
  const possible = image !== null && canUpscale(w, h, scale);

  const run = async () => {
    if (!image || !possible) return;
    if (
      !modelSaved &&
      !window.confirm(
        `This downloads the upscaling model (${MODEL_MB} MB) once and keeps it on this device. Continue?`,
      )
    ) {
      return;
    }
    setState({ step: 'download', progress: 0 });
    try {
      // The runtime is loaded only now, the first time it's used.
      const { upscalePicture } = await import('@/utils/upscale');
      const out = await upscalePicture(image, w, h, scale, setState);
      setResult(out);
      setModelSaved(await isUpscaleModelSaved());
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? "Couldn't download the model. Check the connection and try again"
            : "Couldn't upscale it on this device",
          'error',
        );
    } finally {
      setState(null);
    }
  };

  const done = async () => {
    if (!result) return;
    setState({ step: 'save' });
    try {
      const original = picture.file;
      const jpeg = original?.type === 'image/jpeg';
      const blob = await canvasToBlob(result, jpeg ? 'image/jpeg' : 'image/png', 0.92);
      const base = (original?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-${scale}x.${jpeg ? 'jpg' : 'png'}`, {
        type: jpeg ? 'image/jpeg' : 'image/png',
      });
      putBack(target, picture, file, result.width, result.height);
      useUiStore.getState().showToast('Upscaled', 'success');
      close();
    } catch {
      useUiStore.getState().showToast("Couldn't save the picture", 'error');
    } finally {
      setState(null);
    }
  };

  const deleteModel = async () => {
    await caches.delete(UPSCALE_MODEL_CACHE);
    const { unloadUpscaleModel } = await import('@/utils/upscale');
    unloadUpscaleModel();
    setModelSaved(false);
    useUiStore.getState().showToast(`Freed ${MODEL_MB} MB`, 'info');
  };

  const onPreviewTap = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setFocus({
      x: Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)),
    });
  };

  const progress = state && state.step !== 'save' ? state.progress : state?.step === 'save' ? 1 : 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upscale-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="upscale-title" className="font-semibold">
            Upscale
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">
            Makes a small or blurry picture larger and sharper, so it looks clean in a big design.
            Made for anime and drawn pictures.
          </p>
          {image ? (
            <>
              <div className="flex justify-center rounded-lg bg-neutral-950 p-2">
                <canvas
                  ref={previewRef}
                  aria-label="Picture: tap a spot to see it close up"
                  onPointerUp={onPreviewTap}
                  className="max-h-[30dvh] max-w-full cursor-zoom-in object-contain"
                />
              </div>
              <div className="flex justify-center gap-2">
                {(
                  [
                    ['Before', beforeRef],
                    [result ? 'After' : 'After (not yet)', afterRef],
                  ] as const
                ).map(([label, ref]) => (
                  <figure key={label} className="space-y-1 text-center">
                    <canvas
                      ref={ref}
                      className="rounded-md bg-neutral-950"
                      style={{ width: CLOSE_UP, height: CLOSE_UP }}
                    />
                    <figcaption className="text-xs text-neutral-400">{label}</figcaption>
                  </figure>
                ))}
              </div>
              <p className="text-center text-xs text-neutral-500">
                Close-up. Tap the picture to look at another spot.
              </p>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-neutral-600">Opening the picture…</p>
          )}

          {image &&
            (canUpscale(w, h, 2) ? (
              <SegmentedControl
                ariaLabel="How much larger"
                options={options}
                value={scale}
                onChange={(s) => {
                  setScale(s);
                  setResult(null);
                }}
              />
            ) : (
              <p className="rounded-lg bg-neutral-800/60 p-3 text-sm text-neutral-300">
                This picture is already {w} × {h}, as large as it can go.
              </p>
            ))}

          {busy && state.step !== 'save' && (
            <div className="space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
                <div
                  className="h-full bg-brand-500 transition-[width]"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <p className="text-xs text-neutral-400">
                {state.step === 'download'
                  ? `Downloading the model… ${Math.round(progress * 100)}%`
                  : `Upscaling… ${Math.round(progress * 100)}%. Large pictures can take a minute on a phone.`}
              </p>
            </div>
          )}

          {result ? (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              icon={<Check />}
              loading={state?.step === 'save'}
              onClick={() => void done()}
            >
              Use this picture ({result.width} × {result.height})
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              fullWidth
              icon={<ImageUpscale />}
              disabled={!possible}
              loading={busy}
              onClick={() => void run()}
            >
              {modelSaved === false ? `Upscale (${MODEL_MB} MB download)` : 'Upscale'}
            </Button>
          )}
          <p className="text-xs text-neutral-500">
            Runs on this device; the picture is never uploaded.
          </p>
          {modelSaved && !busy && (
            <button
              type="button"
              onClick={() => void deleteModel()}
              className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete the downloaded model ({MODEL_MB} MB)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
