import { Download, IdCard, ImagePlus, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { t as tNow, useT } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';
import {
  FORM_PRESETS,
  START_FRAMING,
  drawFormPicture,
  makeFormJpg,
  moveRoom,
  openFormPicture,
  pixelSize,
  type FormKind,
  type FormResult,
  type FormSource,
  type FormSpec,
  type Framing,
  type SizeUnit,
} from '@/utils/formPhoto';

const KINDS: ReadonlyArray<{ value: FormKind; label: string; hint: string }> = [
  { value: 'photo', label: 'Photo', hint: '3.6 × 5 cm' },
  { value: 'signature', label: 'Signature', hint: '7.5 × 2.5 cm' },
  { value: 'custom', label: 'Other size', hint: 'cm or pixels' },
];

const UNITS: ReadonlyArray<{ value: SizeUnit; label: string }> = [
  { value: 'cm', label: 'cm' },
  { value: 'px', label: 'pixels' },
];

const DPIS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 100, label: '100' },
  { value: 150, label: '150' },
  { value: 200, label: '200' },
  { value: 300, label: '300' },
];

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
const cm = (v: number) => `${Number(v.toFixed(2))} cm`;

/** A number box that allows decimals and an empty moment while typing. */
function NumberBox({
  label,
  value,
  onChange,
  step = 0.1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <Field label={label}>
      {(id) => (
        <TextInput
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step={step}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n > 0) onChange(n);
          }}
          onBlur={() => setText(String(value))}
        />
      )}
    </Field>
  );
}

/**
 * Photo & signature for forms: an exact size in centimetres (or pixels) and a file size
 * in a range, e.g. a 3.6 × 5 cm photo of 10–15 KB for a job or exam application.
 */
export function FormPhotoDialog() {
  const open = useUiStore((s) => s.formPhoto);
  const t = useT();
  const [kind, setKind] = useState<FormKind>('photo');
  const [spec, setSpec] = useState<FormSpec>(FORM_PRESETS.photo);
  const [source, setSource] = useState<FormSource | null>(null);
  const [fileName, setFileName] = useState('');
  const [framing, setFraming] = useState<Framing>(START_FRAMING);
  const [clean, setClean] = useState(true);
  const [result, setResult] = useState<FormResult | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; start: Framing } | null>(null);
  const lastFile = useRef<File | null>(null);

  const close = () => useUiStore.getState().setFormPhoto(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setFormPhoto(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const size = pixelSize(spec);

  // The preview: the framed picture, drawn small.
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !source) return;
    const fit = Math.min(1, 640 / Math.max(size.width, size.height));
    const w = Math.max(1, Math.round(size.width * fit));
    const h = Math.max(1, Math.round(size.height * fit));
    const drawn = drawFormPicture(source, kind, framing, w, h, clean);
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(drawn, 0, 0);
  }, [source, kind, framing, clean, size.width, size.height]);

  // The JPG: made again shortly after any change.
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setWorking(true);
      makeFormJpg((w, h) => drawFormPicture(source, kind, framing, w, h, clean), spec)
        .then((made) => {
          if (cancelled) return;
          setResult(made);
          setProblem('');
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setResult(null);
          setProblem(error instanceof Error ? error.message : tNow("Couldn't make the JPG"));
        })
        .finally(() => {
          if (!cancelled) setWorking(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, kind, framing, clean, spec]);

  if (!open) return null;

  const pickKind = (next: FormKind) => {
    setKind(next);
    if (next !== 'custom') setSpec(FORM_PRESETS[next]);
    setFraming(START_FRAMING);
    // A signature is framed around its ink: open the picture again for the new kind.
    if (source && (next === 'signature') !== (kind === 'signature') && lastFile.current) {
      void load(lastFile.current, next);
    }
  };

  const load = async (file: File, as: FormKind = kind) => {
    try {
      const opened = await openFormPicture(file, as);
      if (source?.image instanceof ImageBitmap) source.image.close();
      lastFile.current = file;
      setSource(opened);
      setFileName(file.name);
      setFraming(START_FRAMING);
    } catch {
      useUiStore
        .getState()
        .showToast(tNow("Couldn't open that picture. Try a JPG or PNG"), 'error');
    }
  };

  const change = (patch: Partial<FormSpec>) => {
    // Stays a photo or a signature (framing, clean paper, file name) with the new numbers.
    setSpec((s) => ({ ...s, ...patch }));
  };

  const clampMove = (next: Framing): Framing => {
    if (!source) return next;
    const room = moveRoom(source, kind, size, next.zoom);
    return {
      zoom: next.zoom,
      x: Math.max(-room.x, Math.min(room.x, next.x)),
      y: Math.max(-room.y, Math.min(room.y, next.y)),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: framing };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    const box = e.currentTarget.getBoundingClientRect();
    setFraming(
      clampMove({
        zoom: d.start.zoom,
        x: d.start.x + (e.clientX - d.x) / box.width,
        y: d.start.y + (e.clientY - d.y) / box.height,
      }),
    );
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const save = () => {
    if (!result) return;
    const name = kind === 'signature' ? 'signature' : kind === 'photo' ? 'photo' : 'picture';
    downloadBlob(result.blob, `${name}.jpg`);
  };

  const sizeOk =
    result && result.blob.size >= spec.minKb * 1024 && result.blob.size <= spec.maxKb * 1024;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="form-photo-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="form-photo-title" className="flex items-center gap-2 font-semibold">
            <IdCard className="size-5 text-brand-400" aria-hidden />
            {t('Photo & signature for forms')}
          </h2>
          <IconButton label={t('Close')} icon={<X />} onClick={close} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <SegmentedControl
            ariaLabel={t('What it is')}
            options={KINDS.map((o) => ({ ...o, label: t(o.label) }))}
            value={kind}
            onChange={pickKind}
          />

          {source ? (
            <div className="space-y-3">
              <div className="flex justify-center rounded-lg bg-neutral-950 p-3">
                <canvas
                  ref={previewRef}
                  aria-label={t('Preview. Drag to move the picture')}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="max-h-64 max-w-full cursor-grab touch-none rounded shadow-lg active:cursor-grabbing"
                  style={{ aspectRatio: `${size.width} / ${size.height}` }}
                />
              </div>
              <p className="text-center text-xs text-neutral-500">Drag the picture to move it.</p>
              <div className="flex items-end gap-2">
                <Slider
                  label={t('Zoom')}
                  value={framing.zoom}
                  min={kind === 'signature' ? 0.5 : 1}
                  max={4}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(zoom) => setFraming((f) => clampMove({ ...f, zoom }))}
                />
                <IconButton
                  label={t('Reset framing')}
                  icon={<RotateCcw />}
                  onClick={() => setFraming(START_FRAMING)}
                />
              </div>
              {kind === 'signature' && (
                <Toggle
                  label={t('Clean the paper (white background, darker ink)')}
                  checked={clean}
                  onChange={setClean}
                />
              )}
              <Button
                fullWidth
                size="sm"
                icon={<ImagePlus />}
                onClick={() => inputRef.current?.click()}
              >
                {t('Use another picture')}
              </Button>
              <p className="truncate text-center text-xs text-neutral-500">{fileName}</p>
            </div>
          ) : (
            <Button
              fullWidth
              size="lg"
              icon={<ImagePlus />}
              onClick={() => inputRef.current?.click()}
            >
              {kind === 'signature' ? t('Choose the signature picture') : t('Choose a photo')}
            </Button>
          )}
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            onFiles={(files) => {
              if (files[0]) void load(files[0]);
            }}
          />

          <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-neutral-200">Size</span>
              <div className="w-40">
                <SegmentedControl
                  ariaLabel={t('Size in')}
                  options={UNITS.map((o) => ({ ...o, label: t(o.label) }))}
                  value={spec.unit}
                  onChange={(unit) => {
                    if (unit === spec.unit) return;
                    // Keep the same size, in the other unit.
                    change(
                      unit === 'px'
                        ? { unit, width: size.width, height: size.height }
                        : {
                            unit,
                            width: Number(((size.width / spec.dpi) * 2.54).toFixed(2)),
                            height: Number(((size.height / spec.dpi) * 2.54).toFixed(2)),
                          },
                    );
                  }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberBox
                label={t('Width ({unit})', { unit: t(spec.unit === 'px' ? 'pixels' : spec.unit) })}
                value={spec.width}
                step={spec.unit === 'px' ? 1 : 0.1}
                onChange={(width) => change({ width })}
              />
              <NumberBox
                label={t('Height ({unit})', { unit: t(spec.unit === 'px' ? 'pixels' : spec.unit) })}
                value={spec.height}
                step={spec.unit === 'px' ? 1 : 0.1}
                onChange={(height) => change({ height })}
              />
            </div>
            {spec.unit === 'cm' && (
              <div>
                <p className="mb-1.5 text-sm text-neutral-300">
                  Sharpness (DPI): {size.width} × {size.height} pixels
                </p>
                <SegmentedControl
                  ariaLabel={t('Sharpness in DPI')}
                  options={DPIS}
                  value={spec.dpi}
                  onChange={(dpi) => change({ dpi })}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <NumberBox
                label={t('Smallest file (KB)')}
                value={spec.minKb}
                step={1}
                onChange={(minKb) => change({ minKb })}
              />
              <NumberBox
                label={t('Largest file (KB)')}
                value={spec.maxKb}
                step={1}
                onChange={(maxKb) => change({ maxKb })}
              />
            </div>
          </div>
        </div>

        <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {source && (
            <p className="text-center text-sm" aria-live="polite">
              {problem ? (
                <span className="text-red-400">{t(problem)}</span>
              ) : result ? (
                <>
                  <span
                    className={
                      sizeOk ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-400'
                    }
                  >
                    {kb(result.blob.size)}
                  </span>
                  <span className="text-neutral-400">
                    {' '}
                    · JPG · {result.width} × {result.height} px · {cm(result.widthCm)} ×{' '}
                    {cm(result.heightCm)}
                  </span>
                  {result.shrunk && (
                    <span className="block text-xs text-amber-400">
                      {t('Fewer pixels than asked, to stay under {kb} KB.', { kb: spec.maxKb })}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-neutral-400">{t('Making the JPG…')}</span>
              )}
            </p>
          )}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            disabled={!result || working}
            loading={working && !!source}
            onClick={save}
          >
            {t('Download JPG')}
          </Button>
        </div>
      </div>
    </div>
  );
}
