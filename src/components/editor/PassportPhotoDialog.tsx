import { Download, ImagePlus, Printer, RotateCcw, ScanFace, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { cutoutModelMb, isCutoutModelSaved } from '@/constants/cutoutModel';
import { FACE_MODEL_MB, isFaceModelSaved } from '@/constants/faceModel';
import { useT } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { canvasToBlob, downloadBlob } from '@/utils/download';
import {
  START_FRAMING,
  drawFormPicture,
  makeFormJpg,
  withDpi,
  type FormSource,
  type Framing,
} from '@/utils/formPhoto';
import { loadImage } from '@/utils/media';
import {
  PASSPORT_BACKGROUNDS,
  PASSPORT_DPI,
  PASSPORT_SIZES,
  SHEET_PAPERS,
  drawSheet,
  framingForFace,
  headTop,
  mmToPx,
  sheetGrid,
  type PassportSize,
  type SheetPaper,
} from '@/utils/passportPhoto';

const PAPERS: ReadonlyArray<{ value: SheetPaper; label: string }> = [
  { value: '4x6', label: SHEET_PAPERS['4x6'].label },
  { value: 'a4', label: SHEET_PAPERS.a4.label },
];

/** Passport and visa photos: country size, head placed right, plain background, print sheet. */
export function PassportPhotoDialog() {
  const open = useUiStore((s) => s.passportPhoto);
  const t = useT();
  const [size, setSize] = useState<PassportSize>(PASSPORT_SIZES[0]!);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null);
  const [background, setBackground] = useState<string>(PASSPORT_BACKGROUNDS[0].value);
  const [framing, setFraming] = useState<Framing>(START_FRAMING);
  const [guide, setGuide] = useState(true);
  const [limit, setLimit] = useState(false);
  const [minKb, setMinKb] = useState(20);
  const [maxKb, setMaxKb] = useState(50);
  const [paper, setPaper] = useState<SheetPaper>('4x6');
  const [busy, setBusy] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; start: Framing } | null>(null);

  const close = () => {
    if (busy) return;
    useUiStore.getState().setPassportPhoto(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setPassportPhoto(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy]);

  const frame = { width: mmToPx(size.widthMm), height: mmToPx(size.heightMm) };
  const source: FormSource | null = picture
    ? {
        image: cutout ?? picture,
        area: {
          x: 0,
          y: 0,
          w: (cutout ?? picture).width,
          h: (cutout ?? picture).height,
        },
      }
    : null;

  const draw = (width: number, height: number) =>
    drawFormPicture(source!, 'photo', framing, width, height, false, background);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !source) return;
    const k = Math.min(1, 560 / Math.max(frame.width, frame.height));
    const w = Math.round(frame.width * k);
    const h = Math.round(frame.height * k);
    const drawn = draw(w, h);
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(drawn, 0, 0);
  });

  if (!open) return null;

  const { showToast } = useUiStore.getState();

  const placeFace = async (image: HTMLImageElement, forSize = size) => {
    setBusy(t('Finding your face…'));
    try {
      const { findFaces } = await import('@/utils/faceDetect');
      const faces = await findFaces(image, image.naturalWidth, image.naturalHeight, (f) =>
        setBusy(t('Getting the face finder ready… {n}%', { n: Math.round(f * 100) })),
      );
      const face = faces[0];
      if (!face) {
        showToast(t("Couldn't find a face. Drag and zoom to place it"), 'info');
        return;
      }
      const target = { width: mmToPx(forSize.widthMm), height: mmToPx(forSize.heightMm) };
      setFraming(
        framingForFace(
          face,
          { width: image.naturalWidth, height: image.naturalHeight },
          forSize,
          target,
        ),
      );
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't place the face. Drag and zoom to place it"), 'error');
    } finally {
      setBusy('');
    }
  };

  const load = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      // A loaded picture keeps its pixels, so its link is let go at once (no leak per picture).
      const image = await loadImage(url).finally(() => URL.revokeObjectURL(url));
      setPicture(image);
      setCutout(null);
      setFraming(START_FRAMING);
      // Placed by itself when the face finder is already on this device.
      if (await isFaceModelSaved()) void placeFace(image);
    } catch {
      showToast(t("Couldn't open that picture. Try a JPG or PNG"), 'error');
    }
  };

  const plainBackground = async () => {
    if (!picture) return;
    if (
      !(await isCutoutModelSaved('general')) &&
      !window.confirm(
        t(
          "Making the background plain needs a {mb} MB model. It's downloaded once and kept on this device. Download it now?",
          { mb: cutoutModelMb('general') },
        ),
      )
    ) {
      return;
    }
    setBusy(t('Removing the background…'));
    try {
      const { cutOut } = await import('@/utils/autoCutout');
      const result = await cutOut('general', picture, 2400, (f) =>
        setBusy(t('Downloading the background remover… {n}%', { n: Math.round(f * 100) })),
      );
      setCutout(result);
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't remove the background"), 'error');
    } finally {
      setBusy('');
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: framing };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    const box = e.currentTarget.getBoundingClientRect();
    setFraming({
      zoom: d.start.zoom,
      x: d.start.x + (e.clientX - d.x) / box.width,
      y: d.start.y + (e.clientY - d.y) / box.height,
    });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const downloadPhoto = async () => {
    if (!source) return;
    setBusy(t('Making the photo…'));
    try {
      const result = await makeFormJpg(draw, {
        width: frame.width,
        height: frame.height,
        unit: 'px',
        dpi: PASSPORT_DPI,
        minKb: limit ? Math.min(minKb, maxKb) : 0,
        maxKb: limit ? Math.max(maxKb, 1) : 100_000,
      });
      downloadBlob(result.blob, 'passport-photo.jpg');
      showToast(
        t('Photo downloaded: {size}, {kb} KB', {
          size: size.label,
          kb: (result.blob.size / 1024).toFixed(0),
        }),
        'success',
      );
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't make the photo"), 'error');
    } finally {
      setBusy('');
    }
  };

  const downloadSheet = async () => {
    if (!source) return;
    setBusy(t('Making the print sheet…'));
    try {
      const photo = draw(frame.width, frame.height);
      const sheet = drawSheet(photo, size, paper);
      const blob = await canvasToBlob(sheet, 'image/jpeg', 0.95);
      const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), PASSPORT_DPI, PASSPORT_DPI);
      downloadBlob(new Blob([bytes], { type: 'image/jpeg' }), `passport-photos-${paper}.jpg`);
      showToast(t('Print sheet downloaded. Print it at 100% (actual size)'), 'success');
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't make the print sheet"), 'error');
    } finally {
      setBusy('');
    }
  };

  const grid = sheetGrid(size, paper);
  const top = headTop(size);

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
        aria-labelledby="passport-photo-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="passport-photo-title" className="flex items-center gap-2 font-semibold">
            <UserRound className="size-5 text-brand-400" aria-hidden />
            {t('Passport photo')}
          </h2>
          <IconButton label={t('Close')} icon={<X />} onClick={close} disabled={!!busy} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <div role="radiogroup" aria-label={t('Photo size')} className="grid grid-cols-2 gap-2">
            {PASSPORT_SIZES.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={option.id === size.id}
                onClick={() => {
                  setSize(option);
                  if (picture && option.id !== size.id) void placeFaceIfReady(option);
                }}
                className={cn(
                  'rounded-lg border px-3 py-2 text-left transition-colors',
                  option.id === size.id
                    ? 'border-brand-500 bg-brand-500/10'
                    : 'border-neutral-800 hover:bg-neutral-800',
                )}
              >
                <span className="block text-sm font-semibold text-neutral-100">{option.label}</span>
                <span className="block text-xs text-neutral-400">{t(option.hint)}</span>
              </button>
            ))}
          </div>

          {picture ? (
            <div className="space-y-3">
              <div className="flex justify-center rounded-lg bg-neutral-950 p-3">
                <div className="relative">
                  <canvas
                    ref={previewRef}
                    aria-label={t('Preview. Drag to move the photo')}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    className="block max-h-72 max-w-full cursor-grab touch-none rounded shadow-lg active:cursor-grabbing"
                    style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
                  />
                  {guide && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 size-full"
                      aria-hidden
                    >
                      {/* Top of the head and the chin go on these lines. */}
                      <line
                        x1="0"
                        x2="100"
                        y1={top * 100}
                        y2={top * 100}
                        stroke="#22c55e"
                        strokeWidth="0.6"
                        strokeDasharray="3 2"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="0"
                        x2="100"
                        y1={(top + size.head) * 100}
                        y2={(top + size.head) * 100}
                        stroke="#22c55e"
                        strokeWidth="0.6"
                        strokeDasharray="3 2"
                        vectorEffect="non-scaling-stroke"
                      />
                      <ellipse
                        cx="50"
                        cy={(top + size.head / 2) * 100}
                        rx={((size.head * 0.36 * size.heightMm) / size.widthMm) * 100}
                        ry={(size.head / 2) * 100}
                        fill="none"
                        stroke="#22c55e"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  )}
                </div>
              </div>
              <p className="text-center text-xs text-neutral-500">
                {t('Drag to move. Top of the head and the chin go on the green lines.')}
              </p>
              <div className="flex items-end gap-2">
                <Slider
                  label={t('Zoom')}
                  value={framing.zoom}
                  min={0.5}
                  max={4}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(zoom) => setFraming((f) => ({ ...f, zoom }))}
                />
                <IconButton
                  label={t('Reset framing')}
                  icon={<RotateCcw />}
                  onClick={() => setFraming(START_FRAMING)}
                />
              </div>
              <Toggle label={t('Show the head guide')} checked={guide} onChange={setGuide} />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  icon={<ScanFace />}
                  disabled={!!busy}
                  onClick={() => void placeFace(picture)}
                  title={t('Uses a {mb} MB face finder, downloaded once', { mb: FACE_MODEL_MB })}
                >
                  {t('Place my face')}
                </Button>
                <Button
                  size="sm"
                  icon={<ImagePlus />}
                  disabled={!!busy}
                  onClick={() => inputRef.current?.click()}
                >
                  {t('Another photo')}
                </Button>
              </div>

              <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
                <p className="text-sm font-medium text-neutral-200">{t('Background')}</p>
                {cutout ? (
                  <div className="flex flex-wrap gap-2">
                    {PASSPORT_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.value}
                        type="button"
                        aria-pressed={background === bg.value}
                        onClick={() => setBackground(bg.value)}
                        className={cn(
                          'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm',
                          background === bg.value
                            ? 'border-brand-500 text-neutral-100'
                            : 'border-neutral-700 text-neutral-300',
                        )}
                      >
                        <span
                          className="size-4 rounded-full border border-neutral-500"
                          style={{ background: bg.value }}
                          aria-hidden
                        />
                        {t(bg.label)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCutout(null)}
                      className="rounded-full border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300"
                    >
                      {t('Original')}
                    </button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    fullWidth
                    disabled={!!busy}
                    onClick={() => void plainBackground()}
                  >
                    {t('Make the background plain white or blue')}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Button
                fullWidth
                size="lg"
                icon={<ImagePlus />}
                onClick={() => inputRef.current?.click()}
              >
                {t('Choose a photo')}
              </Button>
              <p className="text-center text-xs text-neutral-500">
                {t('Face the camera, in even light, with nothing covering your face.')}
              </p>
            </div>
          )}
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            onFiles={(files) => {
              if (files[0]) void load(files[0]);
            }}
          />

          {picture && (
            <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
              <Toggle label={t('Limit the file size (KB)')} checked={limit} onChange={setLimit} />
              {limit && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Smallest (KB)')}>
                    {(id) => (
                      <TextInput
                        id={id}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={minKb}
                        onChange={(e) => setMinKb(Math.max(0, Number(e.target.value) || 0))}
                      />
                    )}
                  </Field>
                  <Field label={t('Largest (KB)')}>
                    {(id) => (
                      <TextInput
                        id={id}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={maxKb}
                        onChange={(e) => setMaxKb(Math.max(1, Number(e.target.value) || 1))}
                      />
                    )}
                  </Field>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {busy && (
            <p className="text-center text-sm text-neutral-400" aria-live="polite">
              {busy}
            </p>
          )}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            disabled={!picture || !!busy}
            onClick={() => void downloadPhoto()}
          >
            {t('Download photo ({size})', { size: size.label })}
          </Button>
          {picture && (
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <SegmentedControl
                  ariaLabel={t('Print sheet paper')}
                  options={PAPERS.map((o) => ({ ...o, label: t(o.label) }))}
                  value={paper}
                  onChange={setPaper}
                />
              </div>
              <Button icon={<Printer />} disabled={!!busy} onClick={() => void downloadSheet()}>
                {t('{n} copies', { n: grid.columns * grid.rows })}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  /** After a size change, places the face again if the face finder is on this device. */
  async function placeFaceIfReady(next: PassportSize) {
    if (picture && (await isFaceModelSaved())) await placeFace(picture, next);
  }
}
