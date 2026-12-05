import { Brush, Check, RotateCcw, Trash2, Undo2, Wand2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import {
  INPAINT_MODEL_BYTES,
  INPAINT_MODEL_CACHE,
  isInpaintModelSaved,
} from '@/constants/inpaintModel';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore, type ObjectRemoveTarget } from '@/store/useUiStore';
import type { CellMedia, StickerElement } from '@/types';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';

/** Longest side of the picture that's kept (bigger pictures are scaled down to this). */
const FULL_SIDE = 4096;
/** Longest side the model works at (it fills at 512 inside, so more only costs time). */
const WORK_SIDE = 1600;
/** Longest side of the picture on screen. */
const SHOW_SIDE = 1024;
const MODEL_MB = Math.round(INPAINT_MODEL_BYTES / 1e6);

/** A painted stroke: points as fractions of the picture, width as a share of its longest side. */
interface Stroke {
  points: Array<[number, number]>;
  size: number;
}

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

/** `source` scaled so its longest side is at most `maxSide`. */
function scaled(source: CanvasImageSource & { width: number; height: number }, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = makeCanvas(source.width * k, source.height * k);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Draws the strokes on `ctx` (w × h). `grow` widens them a little, so the fill also
 * covers the soft edge of what was painted over.
 */
function drawStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  w: number,
  h: number,
  color: string,
  grow = 0,
) {
  const side = Math.max(w, h);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    const width = stroke.size * side * (1 + grow) + (grow > 0 ? 2 : 0);
    const [first, ...rest] = stroke.points;
    if (!first) continue;
    if (rest.length === 0) {
      ctx.beginPath();
      ctx.arc(first[0] * w, first[1] * h, width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(first[0] * w, first[1] * h);
    for (const [x, y] of rest) ctx.lineTo(x * w, y * h);
    ctx.stroke();
  }
}

/** The picture the dialog works on: its source and how to put the cleaned one back. */
function usePictureTarget(target: ObjectRemoveTarget | null) {
  return useEditorStore((s) => {
    if (!target) return null;
    if (target.kind === 'element') {
      const el = s.elements.find((e) => e.id === target.id);
      return el?.type === 'sticker' && el.src ? el : null;
    }
    const item = s.cells[target.index]?.find((i) => i.id === target.itemId);
    return item?.kind === 'image' ? item : null;
  });
}

function putBack(
  target: ObjectRemoveTarget,
  picture: StickerElement | CellMedia,
  file: File,
  w: number,
  h: number,
) {
  const src = URL.createObjectURL(file);
  const store = useEditorStore.getState();
  // Same shape as before, so crops and zoom (fractions of the picture) still fit.
  if (target.kind === 'element') {
    store.updateElement(target.id, { src, file, naturalWidth: w, naturalHeight: h });
  } else if ('kind' in picture && picture.kind === 'image') {
    store.replaceItem(target.index, target.itemId, {
      ...picture,
      src,
      file,
      fileName: file.name,
      naturalWidth: w,
      naturalHeight: h,
    });
  }
}

/**
 * Remove object: paint over something (text, a logo, a person) and the AI fills it
 * with matching background. Runs on the device (MI-GAN, downloaded once). Several rounds
 * are possible; Done puts the cleaned picture in the design (Undo brings it back).
 */
export function RemoveObjectDialog() {
  const target = useUiStore((s) => s.objectRemove);
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;
  const close = () => useUiStore.getState().setObjectRemove(null);

  /** The picture with the removals so far (at most FULL_SIDE). */
  const [full, setFull] = useState<HTMLCanvasElement | null>(null);
  /** Earlier versions, for Undo removal. */
  const [history, setHistory] = useState<HTMLCanvasElement[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [brush, setBrush] = useState(0.04);
  const [state, setState] = useState<
    { step: 'download'; progress: number } | { step: 'run' } | { step: 'save' } | null
  >(null);
  const [modelSaved, setModelSaved] = useState<boolean | null>(null);
  const pictureRef = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Stroke | null>(null);

  useEffect(() => {
    setFull(null);
    setHistory([]);
    setStrokes([]);
    if (!src) return;
    void isInpaintModelSaved().then(setModelSaved);
    let cancelled = false;
    loadImage(src)
      .then((img) => {
        if (cancelled) return;
        const k = Math.min(1, FULL_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = makeCanvas(img.naturalWidth * k, img.naturalHeight * k);
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setFull(canvas);
      })
      .catch(() => useUiStore.getState().showToast("Couldn't open the picture", 'error'));
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setObjectRemove(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target]);

  // The picture on screen.
  useEffect(() => {
    const canvas = pictureRef.current;
    if (!canvas || !full) return;
    const shown = scaled(full, SHOW_SIDE);
    canvas.width = shown.width;
    canvas.height = shown.height;
    canvas.getContext('2d')!.drawImage(shown, 0, 0);
  }, [full]);

  // The painted strokes, over it.
  useEffect(() => {
    const canvas = paintRef.current;
    const shown = pictureRef.current;
    if (!canvas || !shown || !full) return;
    canvas.width = shown.width;
    canvas.height = shown.height;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStrokes(ctx, strokes, canvas.width, canvas.height, 'rgba(239, 68, 68, 0.55)');
  }, [strokes, full]);

  if (!target || !picture || !src) return null;

  const busy = state !== null;

  const point = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)),
      Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)),
    ];
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = { points: [point(e)], size: brush };
    setStrokes((s) => [...s, drawing.current!]);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const stroke = drawing.current;
    if (!stroke) return;
    const next = { ...stroke, points: [...stroke.points, point(e)] };
    drawing.current = next;
    setStrokes((s) => [...s.slice(0, -1), next]);
  };
  const onUp = () => {
    drawing.current = null;
  };

  const remove = async () => {
    if (!full || strokes.length === 0) return;
    setState(modelSaved ? { step: 'run' } : { step: 'download', progress: 0 });
    try {
      const { fillPainted } = await import('@/utils/inpaint');
      // The model's copy: smaller, with the strokes as its mask.
      const work = scaled(full, WORK_SIDE);
      const mask = makeCanvas(work.width, work.height);
      drawStrokes(mask.getContext('2d')!, strokes, mask.width, mask.height, '#fff', 0.15);
      let running = Boolean(modelSaved);
      const filled = await fillPainted(work, mask, (progress) => {
        if (running) return;
        if (progress >= 1) {
          running = true;
          setState({ step: 'run' });
        } else {
          setState({ step: 'download', progress });
        }
      });

      // Only the painted part changes: the rest keeps its full sharpness.
      const fullMask = makeCanvas(full.width, full.height);
      const mctx = fullMask.getContext('2d')!;
      drawStrokes(mctx, strokes, full.width, full.height, '#fff', 0.15);
      const patch = makeCanvas(full.width, full.height);
      const pctx = patch.getContext('2d')!;
      pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(filled, 0, 0, full.width, full.height);
      pctx.globalCompositeOperation = 'destination-in';
      // A soft edge, so the fill blends in.
      pctx.filter = `blur(${Math.max(1, Math.max(full.width, full.height) / 800)}px)`;
      pctx.drawImage(fullMask, 0, 0);
      pctx.filter = 'none';

      const next = makeCanvas(full.width, full.height);
      const nctx = next.getContext('2d', { willReadFrequently: true })!;
      nctx.drawImage(full, 0, 0);
      // source-atop keeps the picture's own transparency.
      nctx.globalCompositeOperation = 'source-atop';
      nctx.drawImage(patch, 0, 0);

      setHistory((h) => [...h, full]);
      setFull(next);
      setStrokes([]);
      setModelSaved(await isInpaintModelSaved());
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? "Couldn't download the model. Check the connection and try again"
            : "Couldn't remove it on this device",
          'error',
        );
    } finally {
      setState(null);
    }
  };

  const done = async () => {
    if (!full || history.length === 0) return;
    setState({ step: 'save' });
    try {
      const original = picture.file;
      const jpeg = original?.type === 'image/jpeg';
      const blob = await canvasToBlob(full, jpeg ? 'image/jpeg' : 'image/png', 0.92);
      const base = (original?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-cleaned.${jpeg ? 'jpg' : 'png'}`, {
        type: jpeg ? 'image/jpeg' : 'image/png',
      });
      putBack(target, picture, file, full.width, full.height);
      useUiStore.getState().showToast('Removed', 'success');
      close();
    } catch {
      useUiStore.getState().showToast("Couldn't save the picture", 'error');
    } finally {
      setState(null);
    }
  };

  const deleteModel = async () => {
    await caches.delete(INPAINT_MODEL_CACHE);
    const { unloadInpaintModel } = await import('@/utils/inpaint');
    unloadInpaintModel();
    setModelSaved(false);
    useUiStore.getState().showToast(`Freed ${MODEL_MB} MB`, 'info');
  };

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
        aria-labelledby="object-remove-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="object-remove-title" className="font-semibold">
            Remove object
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">
            Paint over what to remove: text, a logo, a person. Small things work best; big areas can
            come out smeared.
          </p>
          <div className="relative flex justify-center rounded-lg bg-neutral-950 p-2">
            {full ? (
              <div className="relative">
                <canvas
                  ref={pictureRef}
                  className="block max-h-[48dvh] max-w-full object-contain"
                />
                <canvas
                  ref={paintRef}
                  aria-label="Picture: paint over what to remove"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
                />
                {state?.step === 'run' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm font-medium text-white">
                    Removing…
                  </div>
                )}
              </div>
            ) : (
              <p className="py-16 text-sm text-neutral-600">Opening the picture…</p>
            )}
          </div>
          <Slider
            label="Brush size"
            min={0.01}
            max={0.15}
            step={0.005}
            value={brush}
            onChange={setBrush}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              icon={<Undo2 />}
              disabled={busy || strokes.length === 0}
              onClick={() => setStrokes((s) => s.slice(0, -1))}
            >
              Undo stroke
            </Button>
            <Button
              icon={<RotateCcw />}
              disabled={busy || history.length === 0}
              onClick={() => {
                setFull(history[history.length - 1] ?? null);
                setHistory((h) => h.slice(0, -1));
                setStrokes([]);
              }}
            >
              Undo removal
            </Button>
          </div>
          <Button
            variant={history.length > 0 && strokes.length === 0 ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
            icon={<Wand2 />}
            disabled={!full || strokes.length === 0 || busy}
            loading={state?.step === 'download' || state?.step === 'run'}
            onClick={() => void remove()}
          >
            {state?.step === 'download'
              ? `Downloading model… ${Math.round(state.progress * 100)}%`
              : state?.step === 'run'
                ? 'Removing…'
                : modelSaved === false
                  ? `Remove (${MODEL_MB} MB download, first time)`
                  : 'Remove'}
          </Button>
          {state?.step === 'download' && (
            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
              <div
                className="h-full bg-brand-500 transition-[width]"
                style={{ width: `${state.progress * 100}%` }}
              />
            </div>
          )}
          {history.length > 0 && (
            <Button
              variant={strokes.length === 0 ? 'primary' : 'secondary'}
              size="lg"
              fullWidth
              icon={<Check />}
              disabled={busy}
              loading={state?.step === 'save'}
              onClick={() => void done()}
            >
              Done: use this picture
            </Button>
          )}
          <p className="flex items-start gap-1.5 text-xs text-neutral-500">
            <Brush className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Runs on this device; the picture is never uploaded. Paint again for leftovers.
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
