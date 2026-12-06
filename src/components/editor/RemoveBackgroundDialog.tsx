import { Eraser, RotateCcw, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { cutoutModelMb, deleteCutoutModel } from '@/constants/cutoutModel';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { removeColors, type ColorPick } from '@/utils/removeColor';
import { useCutoutKind } from '@/hooks/useCutoutKind';
import { CutoutKindPicker } from './CutoutKindPicker';
import { putBack, usePictureTarget } from './pictureTarget';

/** Longest side worked on while previewing (fast on phones) and when applying. */
const PREVIEW_SIDE = 1024;
const FULL_SIDE = 4096;

const MODE_OPTIONS = [
  { value: 'connected', label: 'Tapped area' },
  { value: 'everywhere', label: 'Everywhere' },
] as const;

/** A picture as loaded, or the automatic cut-out of it. */
type Source = HTMLImageElement | HTMLCanvasElement;
const sizeOf = (source: Source) =>
  source instanceof HTMLImageElement
    ? { w: source.naturalWidth, h: source.naturalHeight }
    : { w: source.width, h: source.height };

/** The picture's pixels, at most `maxSide` on its longest side. */
function readPixels(image: Source, maxSide: number): ImageData {
  const { w, h } = sizeOf(image);
  const k = Math.min(1, maxSide / Math.max(w, h));
  const width = Math.max(1, Math.round(w * k));
  const height = Math.max(1, Math.round(h * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/**
 * Remove background from a picture on the canvas or in a box (shown whole, without crop
 * or effects):
 * - Auto: a cut-out model (anime or photo) keeps the subject (downloaded once, runs on the
 *   device).
 * - Taps: each tap makes that color transparent (several taps remove several areas or
 *   colors), also to clean up after Auto.
 * Apply replaces the picture with a transparent PNG (Undo brings the original back).
 */
export function RemoveBackgroundDialog() {
  const target = useUiStore((s) => s.bgRemove);
  const close = () => useUiStore.getState().setBgRemove(null);
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const preview = useRef<ImageData | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Taps, as fractions of the picture (so they work at any size). */
  const [picks, setPicks] = useState<ColorPick[]>([]);
  const [tolerance, setTolerance] = useState(30);
  const [mode, setMode] = useState<'connected' | 'everywhere'>('connected');
  const [applying, setApplying] = useState(false);
  /** The automatic cut-out (full size), which taps then work on; null = the original. */
  const [auto, setAuto] = useState<HTMLCanvasElement | null>(null);
  const [autoState, setAutoState] = useState<
    { step: 'download'; progress: number } | { step: 'run' } | null
  >(null);
  const { kind, setKind, saved: modelSaved, setSaved: setModelSaved, recheck } = useCutoutKind();
  const MODEL_MB = cutoutModelMb(kind);

  useEffect(() => {
    setImage(null);
    setPicks([]);
    setAuto(null);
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
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setBgRemove(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target]);

  // The preview works on the cut-out once there is one.
  useEffect(() => {
    if (image) preview.current = readPixels(auto ?? image, PREVIEW_SIDE);
  }, [image, auto]);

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
  }, [image, auto, picks, tolerance, mode]);

  if (!target || !picture || !src) return null;

  const onTap = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    setPicks((p) => [...p, { x, y }]);
  };

  const runAuto = async () => {
    if (!image) return;
    if (
      !modelSaved &&
      !window.confirm(
        `This downloads the ${kind === 'anime' ? 'anime' : 'photo'} cut-out model (${MODEL_MB} MB) once and keeps it on this device. Best on Wi-Fi. Continue?`,
      )
    ) {
      return;
    }
    setAutoState({ step: 'download', progress: 0 });
    try {
      // The runtime is loaded only now, the first time it's used.
      const { cutOut, keptShare } = await import('@/utils/autoCutout');
      let running = false;
      const result = await cutOut(kind, image, FULL_SIDE, (progress) => {
        if (progress >= 1 && !running) {
          running = true;
          setAutoState({ step: 'run' });
        } else if (!running) {
          setAutoState({ step: 'download', progress });
        }
      });
      await recheck();
      if (keptShare(result) < 0.005) {
        useUiStore
          .getState()
          .showToast(
            kind === 'anime'
              ? 'No character found. For photos, pick Photo'
              : 'Nothing found to keep in this picture',
            'error',
          );
        return;
      }
      setPicks([]);
      setAuto(result);
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? error.message
            : "Couldn't remove the background on this device",
          'error',
        );
    } finally {
      setAutoState(null);
    }
  };

  const deleteModel = async () => {
    await deleteCutoutModel(kind);
    const { unloadModel } = await import('@/utils/autoCutout');
    unloadModel(kind);
    setModelSaved(false);
    useUiStore.getState().showToast(`Freed ${MODEL_MB} MB`, 'info');
  };

  const apply = async () => {
    if (!image || (picks.length === 0 && !auto)) return;
    setApplying(true);
    try {
      const full = readPixels(auto ?? image, FULL_SIDE);
      const scaled = picks.map((p) => ({ x: p.x * full.width, y: p.y * full.height }));
      const result = removeColors(full, scaled, { tolerance, connected: mode === 'connected' });
      const canvas = document.createElement('canvas');
      canvas.width = result.width;
      canvas.height = result.height;
      canvas.getContext('2d')!.putImageData(result, 0, 0);
      const blob = await canvasToBlob(canvas, 'image/png');
      const base = (picture.file?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-cutout.png`, { type: 'image/png' });
      // Same shape, so the crop and zoom (fractions of the picture) still fit.
      putBack(target, picture, file, result.width, result.height);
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
          <div className="space-y-2 rounded-lg bg-neutral-800/60 p-3">
            <CutoutKindPicker value={kind} onChange={setKind} />
            <Button
              variant={auto ? 'secondary' : 'primary'}
              fullWidth
              icon={<Sparkles />}
              disabled={!image || autoState !== null}
              loading={autoState !== null}
              onClick={() => void runAuto()}
            >
              {autoState?.step === 'download'
                ? `Downloading model… ${Math.round(autoState.progress * 100)}%`
                : autoState?.step === 'run'
                  ? 'Cutting out…'
                  : auto
                    ? 'Cut out. Tap to run again'
                    : modelSaved !== false
                      ? `Auto: keep the ${kind === 'anime' ? 'character' : 'subject'}`
                      : `Auto: keep the ${kind === 'anime' ? 'character' : 'subject'} (${MODEL_MB} MB download)`}
            </Button>
            {autoState?.step === 'download' && (
              <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
                <div
                  className="h-full bg-brand-500 transition-[width]"
                  style={{ width: `${autoState.progress * 100}%` }}
                />
              </div>
            )}
            <p className="text-xs text-neutral-400">
              {autoState?.step === 'run'
                ? 'This can take a few seconds on a phone.'
                : 'Runs on this device; the picture is never uploaded.'}
            </p>
            {modelSaved && !autoState && (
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
          <button
            type="button"
            onClick={() => {
              close();
              useUiStore.getState().setBatchCutout(true);
            }}
            className="text-xs text-brand-400 hover:text-brand-300"
          >
            Several pictures? Remove all their backgrounds at once
          </button>
          <p className="text-sm text-neutral-300">
            {auto
              ? 'Tap anything left over to remove it too.'
              : 'Or tap the background on the picture. Tap more spots to remove more.'}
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
            <Button
              icon={<RotateCcw />}
              disabled={picks.length === 0 && !auto}
              onClick={() => {
                setPicks([]);
                setAuto(null);
              }}
            >
              Start over
            </Button>
          </div>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Eraser />}
            disabled={picks.length === 0 && !auto}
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
