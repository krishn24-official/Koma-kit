import { Check, CircleSlash, Eraser, Square, SquareCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { cutoutModelMb } from '@/constants/cutoutModel';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { useCutoutKind } from '@/hooks/useCutoutKind';
import { CutoutKindPicker } from './CutoutKindPicker';
import { listDesignPictures, putBackMany, type DesignPicture } from './pictureTarget';

/** Longest side of each result (same as the single-picture tool). */
const FULL_SIDE = 4096;

/** What happened to one picture. */
type Outcome =
  | { status: 'done'; file: File; w: number; h: number; preview: string }
  | { status: 'nothing' }
  | { status: 'failed' };

const CHECKERBOARD = {
  backgroundColor: '#e5e5e5',
  backgroundImage:
    'linear-gradient(45deg, #bdbdbd 25%, transparent 25%), linear-gradient(-45deg, #bdbdbd 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #bdbdbd 75%), linear-gradient(-45deg, transparent 75%, #bdbdbd 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
};

const keyOf = (p: DesignPicture) =>
  p.target.kind === 'element' ? p.target.id : `${p.target.index}:${p.target.itemId}`;

/**
 * Remove background from several pictures at once: every still picture in the design
 * (boxes and pictures on the canvas) is listed, ticked by default. One run goes
 * through the ticked ones with the chosen model (anime or photo), one after another,
 * showing each result; Stop keeps what's done. Apply puts all results in the design as
 * one undo step. Pictures where nothing was found are left as they are.
 */
export function BatchBackgroundDialog() {
  const open = useUiStore((s) => s.batchCutout);
  const close = () => useUiStore.getState().setBatchCutout(false);
  const { kind, setKind, saved: modelSaved, recheck } = useCutoutKind();
  const modelMb = cutoutModelMb(kind);

  const [pictures, setPictures] = useState<DesignPicture[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [run, setRun] = useState<
    { step: 'download'; progress: number } | { step: 'run'; done: number; total: number } | null
  >(null);
  const [applying, setApplying] = useState(false);
  const stop = useRef(false);
  /** Result previews (object URLs), let go when the dialog closes. */
  const previews = useRef<string[]>([]);
  const busy = run !== null || applying;

  useEffect(() => {
    if (!open) return;
    const list = listDesignPictures();
    setPictures(list);
    setPicked(new Set(list.map(keyOf)));
    setOutcomes({});
    return () => {
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current = [];
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setBatchCutout(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!open) return null;

  /** Picked pictures with a result, ready to apply. */
  const done = pictures.filter(
    (p) => picked.has(keyOf(p)) && outcomes[keyOf(p)]?.status === 'done',
  ).length;
  const toRun = pictures.filter((p) => picked.has(keyOf(p)) && !outcomes[keyOf(p)]);

  const toggle = (key: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const start = async () => {
    if (toRun.length === 0) return;
    if (
      !modelSaved &&
      !window.confirm(
        `This downloads the ${kind === 'anime' ? 'anime' : 'photo'} cut-out model (${modelMb} MB) once and keeps it on this device. Best on Wi-Fi. Continue?`,
      )
    ) {
      return;
    }
    stop.current = false;
    setRun({ step: 'download', progress: 0 });
    try {
      // The runtime is loaded only now, the first time it's used.
      const { cutOut, keptShare, loadModel } = await import('@/utils/autoCutout');
      await loadModel(kind, (progress) => setRun({ step: 'download', progress }));
      await recheck();
      for (let i = 0; i < toRun.length; i++) {
        if (stop.current) break;
        setRun({ step: 'run', done: i, total: toRun.length });
        const p = toRun[i]!;
        let outcome: Outcome;
        try {
          const image = await loadImage(p.src);
          const result = await cutOut(kind, image, FULL_SIDE, () => undefined);
          if (keptShare(result) < 0.005) {
            outcome = { status: 'nothing' };
          } else {
            const blob = await canvasToBlob(result, 'image/png');
            const base = (p.fileName ?? 'picture').replace(/\.[^.]+$/, '');
            const file = new File([blob], `${base}-cutout.png`, { type: 'image/png' });
            outcome = {
              status: 'done',
              file,
              w: result.width,
              h: result.height,
              preview: URL.createObjectURL(blob),
            };
            previews.current.push(outcome.preview);
          }
        } catch (error) {
          console.error(error);
          outcome = { status: 'failed' };
        }
        setOutcomes((o) => ({ ...o, [keyOf(p)]: outcome }));
      }
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? error.message
            : "Couldn't start background removal on this device",
          'error',
        );
    } finally {
      setRun(null);
    }
  };

  const apply = () => {
    const edits = pictures.flatMap((p) => {
      const o = outcomes[keyOf(p)];
      return o?.status === 'done' && picked.has(keyOf(p))
        ? [{ target: p.target, file: o.file, w: o.w, h: o.h }]
        : [];
    });
    if (edits.length === 0) return;
    setApplying(true);
    putBackMany(edits);
    setApplying(false);
    useUiStore
      .getState()
      .showToast(
        `Background removed from ${edits.length} ${edits.length === 1 ? 'picture' : 'pictures'}`,
        'success',
      );
    close();
  };

  const allPicked = pictures.length > 0 && picked.size === pictures.length;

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
        aria-labelledby="batch-bg-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="batch-bg-title" className="font-semibold">
            Remove backgrounds
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {pictures.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-400">
              There are no pictures in the design yet.
            </p>
          ) : (
            <>
              <CutoutKindPicker
                value={kind}
                onChange={(k) => {
                  if (busy) return;
                  setKind(k);
                }}
              />
              <div className="flex items-center justify-between">
                <p className="text-sm text-neutral-300">
                  {picked.size} of {pictures.length} picked
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={allPicked ? <Square /> : <SquareCheck />}
                  disabled={busy}
                  onClick={() => setPicked(allPicked ? new Set() : new Set(pictures.map(keyOf)))}
                >
                  {allPicked ? 'Pick none' : 'Pick all'}
                </Button>
              </div>
              <ul className="grid grid-cols-3 gap-2">
                {pictures.map((p) => {
                  const key = keyOf(p);
                  const on = picked.has(key);
                  const o = outcomes[key];
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${p.label}${on ? ', picked' : ''}`}
                        disabled={busy}
                        onClick={() => toggle(key)}
                        className={cn(
                          'relative block aspect-square w-full overflow-hidden rounded-lg border-2 transition-colors',
                          on ? 'border-brand-500' : 'border-transparent opacity-50',
                        )}
                        style={CHECKERBOARD}
                      >
                        <img
                          src={o?.status === 'done' ? o.preview : p.src}
                          alt=""
                          className="size-full object-contain"
                        />
                        <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                          {p.label}
                        </span>
                        {on && (
                          <SquareCheck
                            className="absolute top-1 right-1 size-5 rounded bg-brand-500 text-white"
                            aria-hidden
                          />
                        )}
                        {o && o.status !== 'done' && (
                          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/75 py-1 text-[10px] text-neutral-200">
                            <CircleSlash className="size-3" aria-hidden />
                            {o.status === 'nothing' ? 'Nothing found' : "Couldn't"}
                          </span>
                        )}
                        {o?.status === 'done' && (
                          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-emerald-700/85 py-1 text-[10px] text-white">
                            <Check className="size-3" aria-hidden />
                            Done
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {run && (
                <div className="space-y-1">
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
                    <div
                      className="h-full bg-brand-500 transition-[width]"
                      style={{
                        width: `${(run.step === 'download' ? run.progress : run.done / run.total) * 100}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-neutral-400">
                    {run.step === 'download'
                      ? `Downloading the model… ${Math.round(run.progress * 100)}%`
                      : `Picture ${run.done + 1} of ${run.total}…`}
                  </p>
                </div>
              )}

              {run ? (
                <Button fullWidth onClick={() => (stop.current = true)}>
                  Stop (keep what's done)
                </Button>
              ) : (
                toRun.length > 0 && (
                  <Button
                    variant={done > 0 ? 'secondary' : 'primary'}
                    size={done > 0 ? 'md' : 'lg'}
                    fullWidth
                    icon={<Eraser />}
                    onClick={() => void start()}
                  >
                    {`Remove backgrounds (${toRun.length})`}
                    {modelSaved === false ? ` · ${modelMb} MB download` : ''}
                  </Button>
                )
              )}
              {done > 0 && !run && (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Check />}
                  loading={applying}
                  onClick={apply}
                >
                  Apply to {done} {done === 1 ? 'picture' : 'pictures'}
                </Button>
              )}
              <p className="text-xs text-neutral-500">
                Runs on this device; the pictures are never uploaded. Undo puts all of them back in
                one step.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
