import {
  Download,
  ImagePlus,
  ImageUpscale,
  MessageSquareText,
  MonitorSmartphone,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Crop,
  RotateCcwSquare,
  RotateCwSquare,
  FlipHorizontal2,
  Moon,
  SlidersHorizontal,
  Check,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { CropFrame } from '@/components/editor/CropFrame';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { BACKGROUND_SWATCHES } from '@/constants/editor';
import { t as tNow, useT } from '@/i18n';
import { customSize } from '@/constants/canvasSizes';
import { askModel } from '@/store/modelAsk';
import { openEditor, startNewDesign } from '@/store/navigation';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { Size } from '@/types';
import { canvasToBlob, downloadBlob } from '@/utils/download';
import { readMediaFile, revokeMedia } from '@/utils/media';
import {
  editPicture,
  FULL_CROP,
  isUnedited,
  NO_EDITS,
  turnBy,
  turnPicture,
  type CropShare,
  type PictureEdits,
} from '@/utils/pictureEdit';
import type { UpscaleProgress } from '@/utils/upscale';
import { canUpscale, upscaledSize } from '@/utils/upscaleSize';
import {
  clampSize,
  defaultPlacement,
  deviceScreenSize,
  deviceTaskbar,
  isPortraitScreen,
  LOCK_SCREEN,
  lockScreenInsets,
  drawWallpaper,
  SCREEN_PRESETS,
  WALLPAPER_DEFAULTS,
  placementZoom,
  resizePlacement,
  wallpaperFileName,
  zoomPlacement,
  type Handle,
  type Insets,
  type Placement,
  type WallpaperFit,
  type WallpaperOptions,
} from '@/utils/wallpaper';

/** Largest the preview is, in CSS pixels. */
const PREVIEW_MAX = { width: 520, height: 340 };

const ZOOM = { min: 0.2, max: 4 };

/** Handles around the picture, and where each sits (shares of the box). */
const HANDLES: ReadonlyArray<{ id: Handle; x: number; y: number; cursor: string }> = [
  { id: 'nw', x: 0, y: 0, cursor: 'nwse-resize' },
  { id: 'n', x: 0.5, y: 0, cursor: 'ns-resize' },
  { id: 'ne', x: 1, y: 0, cursor: 'nesw-resize' },
  { id: 'e', x: 1, y: 0.5, cursor: 'ew-resize' },
  { id: 'se', x: 1, y: 1, cursor: 'nwse-resize' },
  { id: 's', x: 0.5, y: 1, cursor: 'ns-resize' },
  { id: 'sw', x: 0, y: 1, cursor: 'nesw-resize' },
  { id: 'w', x: 0, y: 0.5, cursor: 'ew-resize' },
];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

interface Picture {
  file: File;
  bitmap: ImageBitmap;
}

/** The picture made larger and sharper by the upscaler, used in its place. */
interface Sharp {
  scale: number;
  canvas: HTMLCanvasElement;
}

/** Shown this much larger than its own pixels, a picture starts to look soft. */
const SOFT_STRETCH = 1.15;

/**
 * Wallpaper: the whole picture made to the exact size of a screen (this one, or a
 * common laptop, monitor, phone or tablet size), so none of it is cut off when it's
 * set as the background. Everything happens on the device.
 */
export function WallpaperDialog() {
  const t = useT();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [screenId, setScreenId] = useState('device');
  const [custom, setCustom] = useState({ width: '1920', height: '1080' });
  const [options, setOptions] = useState<WallpaperOptions>(WALLPAPER_DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [aboveTaskbar, setAboveTaskbar] = useState(true);
  const [lockGuides, setLockGuides] = useState(true);
  const [clearOfClock, setClearOfClock] = useState(true);
  const [sharp, setSharp] = useState<Sharp | null>(null);
  const [upScale, setUpScale] = useState<number | null>(null);
  const [upscaling, setUpscaling] = useState<UpscaleProgress | null>(null);
  const [edits, setEdits] = useState<PictureEdits>(NO_EDITS);
  /** The crop being chosen (crop mode), in shares of the turned picture. */
  const [cropDraft, setCropDraft] = useState<CropShare | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  /** The drag in progress: what is dragged, where it started. */
  const dragRef = useRef<{
    handle: Handle | 'move';
    pointerId: number;
    startX: number;
    startY: number;
    start: Placement;
  } | null>(null);

  const device = useMemo(() => deviceScreenSize(window.screen, window.devicePixelRatio || 1), []);

  const deviceBar = useMemo(() => deviceTaskbar(window.screen, window.devicePixelRatio || 1), []);
  /** Taskbar height in screen pixels, kept clear of the picture (only known for this screen). */
  const taskbar = screenId === 'device' && aboveTaskbar ? deviceBar : 0;

  const size: Size = useMemo(() => {
    if (screenId === 'device') return device;
    if (screenId === 'custom') {
      return clampSize({ width: Number(custom.width), height: Number(custom.height) });
    }
    const preset = SCREEN_PRESETS.find((p) => p.id === screenId);
    return preset ? { width: preset.width, height: preset.height } : device;
  }, [screenId, custom, device]);

  // Phones: the lock screen's clock and shortcuts. A whole picture is kept between them;
  // a filling one goes behind them (that's what filling means).
  const portrait = isPortraitScreen(size);
  const lockClear = portrait && clearOfClock && options.fit !== 'fill';
  const lock = lockScreenInsets(size);
  const insets: Insets = lockClear
    ? { top: lock.top, bottom: Math.max(lock.bottom, taskbar) }
    : { top: 0, bottom: taskbar };

  /** The picture before edits: the upscaled one once made, else the picture itself. */
  const unedited: CanvasImageSource | null = sharp?.canvas ?? picture?.bitmap ?? null;
  const uneditedSize = picture
    ? sharp
      ? { width: sharp.canvas.width, height: sharp.canvas.height }
      : { width: picture.bitmap.width, height: picture.bitmap.height }
    : null;
  // Color sliders redraw a large picture: done a moment after they move, not on every step.
  const appliedEdits = useDeferredValue(edits);
  const edited = useMemo(
    () =>
      unedited && uneditedSize && !isUnedited(appliedEdits)
        ? editPicture(unedited, uneditedSize, appliedEdits)
        : null,
    // uneditedSize follows unedited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unedited, appliedEdits],
  );
  /** What is drawn: the picture with its edits. */
  const source: CanvasImageSource | null = edited ?? unedited;
  const natural = edited ? { width: edited.width, height: edited.height } : uneditedSize;
  const base = natural ? defaultPlacement(natural, size, options.fit, insets) : null;
  const place = options.place ?? base;
  const zoom = place && base ? placementZoom(place, base) : 1;

  // A new screen shape or fit starts the picture where that fit puts it.
  // (and so does a new shape of picture, after cropping or turning it).
  const pictureShape = natural ? (natural.width / natural.height).toFixed(3) : '';
  const shape = `${size.width}x${size.height}x${insets.top}x${insets.bottom}x${pictureShape}`;
  useEffect(() => {
    setOptions((o) => (o.place ? { ...o, place: null } : o));
  }, [shape]);

  const setPlace = (next: Placement) => setOptions((o) => ({ ...o, place: next }));
  const zoomBy = (factor: number) => {
    if (!place || !base) return;
    const now = placementZoom(place, base);
    const target = Math.min(ZOOM.max, Math.max(ZOOM.min, now * factor));
    setPlace(zoomPlacement(place, target / now));
  };

  const startDrag = (handle: Handle | 'move') => (e: React.PointerEvent<HTMLElement>) => {
    if (!place) return;
    e.preventDefault();
    e.stopPropagation();
    overlayRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      start: place,
    };
  };

  const onDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = overlayRef.current?.getBoundingClientRect();
    if (!drag || drag.pointerId !== e.pointerId || !box) return;
    const dx = (e.clientX - drag.startX) / box.width;
    const dy = (e.clientY - drag.startY) / box.height;
    setPlace(
      drag.handle === 'move'
        ? { ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy }
        : resizePlacement(drag.start, drag.handle, dx, dy),
    );
  };

  // The wheel zooms the picture instead of scrolling the dialog (needs a non-passive listener).
  const zoomByRef = useRef(zoomBy);
  useEffect(() => {
    zoomByRef.current = zoomBy;
  });
  const hasPicture = !!picture;
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomByRef.current(e.deltaY < 0 ? 1.08 : 1 / 1.08);
    };
    overlay.addEventListener('wheel', onWheel, { passive: false });
    return () => overlay.removeEventListener('wheel', onWheel);
  }, [hasPicture]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const kindLabel = {
    laptop: t('Laptop'),
    monitor: t('Monitor'),
    phone: t('Phone'),
    tablet: t('Tablet'),
  } as const;

  const close = () => {
    picture?.bitmap.close();
    setPicture(null);
    setSharp(null);
    useUiStore.getState().setWallpaper(false);
  };

  // Preview, drawn the same way as the download, just smaller.
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !source || !natural) return;
    const k = Math.min(PREVIEW_MAX.width / size.width, PREVIEW_MAX.height / size.height);
    const preview = clampSize({ width: size.width * k, height: size.height * k });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(preview.width * dpr);
    canvas.height = Math.round(preview.height * dpr);
    canvas.style.width = `${preview.width}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawWallpaper(ctx, source, natural, { width: canvas.width, height: canvas.height }, options, {
      top: (insets.top * canvas.height) / size.height,
      bottom: (insets.bottom * canvas.height) / size.height,
    });
    // natural follows source; listing it would redraw on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, size, options, shape]);

  const choose = async ([file]: File[]) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      useUiStore.getState().showToast(tNow('Choose a picture, not a video'), 'error');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      picture?.bitmap.close();
      setPicture({ file, bitmap });
      setSharp(null);
      setUpScale(null);
      setEdits(NO_EDITS);
      setCropDraft(null);
      setOptions((o) => ({ ...o, place: null }));
    } catch {
      useUiStore.getState().showToast(tNow("Couldn't open this picture"), 'error');
    }
  };

  // A picture shared to the app (Share → Koma Kit in the gallery) starts it.
  const sharedFile = useUiStore((st) => st.wallpaperFile);
  useEffect(() => {
    if (!sharedFile) return;
    useUiStore.setState({ wallpaperFile: null });
    void choose([sharedFile]);
    // choose is recreated each render; only a new shared file matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFile]);

  /** The wallpaper at full size, as a PNG file. */
  const render = async (): Promise<File> => {
    if (!picture || !source || !natural) throw new Error('No picture');
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No canvas');
    drawWallpaper(ctx, source, natural, size, options, insets);
    const blob = await canvasToBlob(canvas, 'image/png');
    return new File([blob], wallpaperFileName(picture.file.name, size), { type: 'image/png' });
  };

  const save = async () => {
    setBusy(true);
    try {
      const file = await render();
      downloadBlob(file, file.name);
    } catch {
      useUiStore.getState().showToast(tNow("Couldn't make the wallpaper"), 'error');
    } finally {
      setBusy(false);
    }
  };

  /**
   * Opens the wallpaper in the editor as a new design of the screen's exact size (one
   * box filling it, no gaps), where text and speech bubbles can be added on top.
   */
  const editInEditor = async () => {
    setBusy(true);
    let media: Awaited<ReturnType<typeof readMediaFile>> | null = null;
    try {
      media = await readMediaFile(await render());
    } catch {
      useUiStore.getState().showToast(tNow("Couldn't make the wallpaper"), 'error');
      setBusy(false);
      return;
    }
    setBusy(false);
    let started = false;
    startNewDesign(() => {
      started = true;
      const store = useEditorStore.getState();
      store.setLayout('single');
      store.setCanvasSize(customSize(size.width, size.height));
      store.updateStyle({ gap: 0, padding: 0, radius: 0 });
      store.fillEmptyCells([media]);
      close();
      openEditor('elements');
    });
    // They chose to keep the design they were making.
    if (!started) revokeMedia(media);
  };

  // How much larger than its own pixels the picture is shown on the screen.
  const original = picture ? { w: picture.bitmap.width, h: picture.bitmap.height } : null;
  const stretch =
    place && natural
      ? Math.max((place.w * size.width) / natural.width, (place.h * size.height) / natural.height)
      : 1;
  const scaleOptions = original
    ? ([2, 4] as const)
        // 4× only when it's larger than 2× (big pictures reach the limit at 2×).
        .filter(
          (k) =>
            k === 2 ||
            upscaledSize(original.w, original.h, 4).w > upscaledSize(original.w, original.h, 2).w,
        )
        .map((k) => {
          const out = upscaledSize(original.w, original.h, k);
          return { value: k, label: `${k}×`, hint: `${out.w} × ${out.h}` };
        })
    : [];
  // Enough to cover the stretch: 4× only when 2× wouldn't be.
  const suggested = stretch > 2 && scaleOptions.some((o) => o.value === 4) ? 4 : 2;
  const chosenScale = upScale ?? suggested;
  const mayUpscale = !!original && canUpscale(original.w, original.h, 2);

  const upscale = async () => {
    if (!picture || !original) return;
    if (!(await askModel('upscale'))) return;
    setUpscaling({ step: 'download', progress: 0 });
    try {
      // The upscaler is loaded only now, the first time it's used.
      const { upscalePicture } = await import('@/utils/upscale');
      const canvas = await upscalePicture(
        picture.bitmap,
        original.w,
        original.h,
        chosenScale,
        setUpscaling,
      );
      setSharp({ scale: chosenScale, canvas });
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? tNow("Couldn't download the model. Check the connection and try again")
            : tNow("Couldn't upscale it on this device"),
          'error',
        );
    } finally {
      setUpscaling(null);
    }
  };

  const set = (patch: Partial<WallpaperOptions>) => setOptions((o) => ({ ...o, ...patch }));

  const fitHelp: Record<WallpaperFit, string> = {
    blur: t('The whole picture, over a blurred copy of itself.'),
    color: t('The whole picture, with a color around it.'),
    fill: t('Fills the screen; the edges of the picture are cut off. Zoom out to bring them back.'),
  };

  return (
    <ToolDialog
      id="wallpaper"
      title={t('Wallpaper')}
      icon={<MonitorSmartphone />}
      busy={busy || !!upscaling}
      keepOnOutsideTap={!!picture}
      onClose={close}
      footer={
        <>
          <Button
            fullWidth
            icon={<MessageSquareText />}
            disabled={!picture || busy || !!upscaling}
            onClick={() => void editInEditor()}
          >
            {t('Add text or speech bubbles')}
          </Button>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            disabled={!picture || busy || !!upscaling}
            onClick={() => void save()}
          >
            {t('Download {w} × {h}', { w: size.width, h: size.height })}
          </Button>
        </>
      }
    >
      {picture ? (
        <>
          {cropDraft && unedited && uneditedSize && (
            <CropEditor
              source={unedited}
              size={uneditedSize}
              edits={edits}
              crop={cropDraft}
              onChange={setCropDraft}
              onDone={() => {
                setEdits((e) => ({ ...e, crop: cropDraft }));
                setCropDraft(null);
              }}
              onCancel={() => setCropDraft(null)}
            />
          )}
          {/* Hidden, not removed, while cropping: it keeps its drawing and wheel zoom. */}
          <div className={cropDraft ? 'hidden' : 'space-y-4'}>
            <div className="flex justify-center overflow-hidden rounded-lg bg-neutral-950 p-4">
              <div className="relative max-w-full">
                <canvas
                  ref={previewRef}
                  className="block h-auto max-w-full rounded border border-neutral-800"
                  style={{ aspectRatio: `${size.width} / ${size.height}` }}
                  aria-label={t('Wallpaper preview')}
                />
                {place && (
                  <div
                    ref={overlayRef}
                    className="absolute inset-0 touch-none"
                    onPointerMove={onDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                  >
                    {portrait && lockGuides && <LockScreenGuides />}
                    {taskbar > 0 && (
                      // Where the taskbar will sit: what's under it won't be seen.
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center bg-neutral-900/75 text-[10px] font-medium text-neutral-300"
                        style={{ height: `${(taskbar / size.height) * 100}%` }}
                      >
                        {t('Taskbar')}
                      </div>
                    )}
                    <div
                      role="presentation"
                      className="absolute cursor-move outline outline-1 outline-brand-400/90"
                      style={{
                        left: `${place.x * 100}%`,
                        top: `${place.y * 100}%`,
                        width: `${place.w * 100}%`,
                        height: `${place.h * 100}%`,
                      }}
                      onPointerDown={startDrag('move')}
                    />
                    {HANDLES.map((h) => {
                      // Kept on the screen, so a zoomed-in picture can still be stretched.
                      const left = clamp01(place.x + place.w * h.x);
                      const top = clamp01(place.y + place.h * h.y);
                      return (
                        <span
                          key={h.id}
                          aria-hidden
                          className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-brand-400 bg-white shadow"
                          style={{ left: `${left * 100}%`, top: `${top * 100}%`, cursor: h.cursor }}
                          onPointerDown={startDrag(h.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <p className="text-xs text-neutral-400">
              {t(
                'Drag the picture to move it. Drag a side to stretch only that side, or a corner to resize.',
              )}
            </p>
            <div className="flex items-center gap-2">
              <IconButton
                label={t('Zoom out')}
                icon={<ZoomOut />}
                onClick={() => zoomBy(1 / 1.15)}
              />
              <Slider
                label={t('Zoom')}
                hideLabel
                min={ZOOM.min}
                max={ZOOM.max}
                step={0.01}
                value={Math.min(ZOOM.max, Math.max(ZOOM.min, zoom))}
                onChange={(v) => zoomBy(v / zoom)}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
              <IconButton label={t('Zoom in')} icon={<ZoomIn />} onClick={() => zoomBy(1.15)} />
              <IconButton
                label={t('Reset')}
                icon={<RotateCcw />}
                onClick={() => set({ place: null })}
              />
            </div>
          </div>
          <Button size="sm" icon={<RefreshCw />} onClick={() => inputRef.current?.click()}>
            {t('Change picture')}
          </Button>

          <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-neutral-200">
              <SlidersHorizontal className="size-4 text-brand-400" aria-hidden />
              {t('Edit picture')}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                icon={<Crop />}
                disabled={!!cropDraft}
                onClick={() => setCropDraft(edits.crop ?? FULL_CROP)}
              >
                {t('Crop')}
              </Button>
              <IconButton
                label={t('Turn left')}
                icon={<RotateCcwSquare />}
                // The crop was chosen on the picture as it was turned: it starts over.
                onClick={() => setEdits((e) => ({ ...e, turn: turnBy(e.turn, false), crop: null }))}
              />
              <IconButton
                label={t('Turn right')}
                icon={<RotateCwSquare />}
                onClick={() => setEdits((e) => ({ ...e, turn: turnBy(e.turn, true), crop: null }))}
              />
              <IconButton
                label={t('Flip')}
                icon={<FlipHorizontal2 />}
                onClick={() => setEdits((e) => ({ ...e, flip: !e.flip, crop: null }))}
              />
              <Button
                size="sm"
                variant={edits.invert ? 'primary' : undefined}
                icon={<Moon />}
                aria-pressed={edits.invert}
                onClick={() => setEdits((e) => ({ ...e, invert: !e.invert }))}
              >
                {t('Invert')}
              </Button>
              {!isUnedited(edits) && (
                <IconButton
                  label={t('Undo all edits')}
                  icon={<RotateCcw />}
                  onClick={() => {
                    setEdits(NO_EDITS);
                    setCropDraft(null);
                  }}
                />
              )}
            </div>
            <Slider
              label={t('Brightness')}
              min={0.4}
              max={1.6}
              step={0.02}
              value={edits.brightness}
              onChange={(brightness) => setEdits((e) => ({ ...e, brightness }))}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
            <Slider
              label={t('Contrast')}
              min={0.4}
              max={1.8}
              step={0.02}
              value={edits.contrast}
              onChange={(contrast) => setEdits((e) => ({ ...e, contrast }))}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
            <Slider
              label={t('Color')}
              min={0}
              max={2}
              step={0.05}
              value={edits.saturation}
              onChange={(saturation) => setEdits((e) => ({ ...e, saturation }))}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
          </div>

          <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-neutral-200">
              <ImageUpscale className="size-4 text-brand-400" aria-hidden />
              {t('Sharpness')}
            </p>
            <p className="text-xs text-neutral-400">
              {sharp
                ? t('Upscaled {n}× to {w} × {h}, so it stays sharp on the screen.', {
                    n: sharp.scale,
                    w: sharp.canvas.width,
                    h: sharp.canvas.height,
                  })
                : stretch > SOFT_STRETCH
                  ? t(
                      'The picture is {w} × {h} and is shown {n}× larger, so it may look soft. Upscale it to keep lines and text sharp.',
                      { w: original!.w, h: original!.h, n: stretch.toFixed(1) },
                    )
                  : t('The picture is {w} × {h}, sharp enough for this screen.', {
                      w: original!.w,
                      h: original!.h,
                    })}
            </p>
            {sharp ? (
              <Button size="sm" icon={<RotateCcw />} onClick={() => setSharp(null)}>
                {t('Use the original')}
              </Button>
            ) : mayUpscale ? (
              <>
                <SegmentedControl
                  ariaLabel={t('How much larger')}
                  options={scaleOptions}
                  value={chosenScale}
                  onChange={setUpScale}
                />
                {upscaling ? (
                  <div className="space-y-1" aria-live="polite">
                    <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
                      <div
                        className="h-full bg-brand-500 transition-[width]"
                        style={{ width: `${upscaling.progress * 100}%` }}
                      />
                    </div>
                    <p className="text-xs text-neutral-400">
                      {upscaling.step === 'download'
                        ? t('Downloading the model… {n}%', {
                            n: Math.round(upscaling.progress * 100),
                          })
                        : t('Upscaling… {n}%', { n: Math.round(upscaling.progress * 100) })}
                    </p>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant={stretch > SOFT_STRETCH ? 'primary' : undefined}
                    icon={<ImageUpscale />}
                    onClick={() => void upscale()}
                  >
                    {t('Upscale {n}×', { n: chosenScale })}
                  </Button>
                )}
              </>
            ) : null}
          </div>
        </>
      ) : (
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<ImagePlus />}
          onClick={() => inputRef.current?.click()}
        >
          {t('Choose picture')}
        </Button>
      )}
      <HiddenFileInput ref={inputRef} accept="image/*" onFiles={(f) => void choose(f)} />

      <div className="space-y-1.5">
        <label htmlFor="wallpaper-screen" className="text-sm text-neutral-300">
          {t('Screen')}
        </label>
        <select
          id="wallpaper-screen"
          value={screenId}
          onChange={(e) => setScreenId(e.target.value)}
          className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800/60 px-2 text-sm text-neutral-100 focus:border-brand-500 focus:outline-none"
        >
          <option value="device">
            {t('This screen ({w} × {h})', { w: device.width, h: device.height })}
          </option>
          {SCREEN_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {[kindLabel[p.kind], p.note, `${p.width} × ${p.height}`].filter(Boolean).join(' ')}
            </option>
          ))}
          <option value="custom">{t('Other size…')}</option>
        </select>
        {screenId === 'device' && deviceBar > 0 && (
          <Toggle
            label={t('Keep the picture above the taskbar')}
            checked={aboveTaskbar}
            onChange={setAboveTaskbar}
          />
        )}
        {portrait && (
          <>
            <Toggle
              label={t('Show the lock screen')}
              checked={lockGuides}
              onChange={setLockGuides}
            />
            {options.fit !== 'fill' && (
              <Toggle
                label={t('Keep the picture clear of the clock and shortcuts')}
                checked={clearOfClock}
                onChange={setClearOfClock}
              />
            )}
            {lockGuides && (
              <p className="text-xs text-neutral-400">
                {t(
                  'The clock and buttons on the preview show where your phone puts them. They are not in the download.',
                )}
              </p>
            )}
          </>
        )}
        {screenId === 'device' && (
          <p className="text-xs text-neutral-400">
            {t('Open this page on the laptop or phone you want the wallpaper for.')}
          </p>
        )}
      </div>

      {screenId === 'custom' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Width (px)')}>
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="numeric"
                min={1}
                value={custom.width}
                onChange={(e) => setCustom((c) => ({ ...c, width: e.target.value }))}
              />
            )}
          </Field>
          <Field label={t('Height (px)')}>
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="numeric"
                min={1}
                value={custom.height}
                onChange={(e) => setCustom((c) => ({ ...c, height: e.target.value }))}
              />
            )}
          </Field>
        </div>
      )}

      <div className="space-y-1.5">
        <SegmentedControl
          ariaLabel={t('How the picture fits')}
          options={[
            { value: 'blur' as const, label: t('Whole + blur') },
            { value: 'color' as const, label: t('Whole + color') },
            { value: 'fill' as const, label: t('Fill screen') },
          ]}
          value={options.fit}
          onChange={(fit) => set({ fit, place: null })}
        />
        <p className="text-xs text-neutral-400">{fitHelp[options.fit]}</p>
      </div>

      {options.fit === 'blur' && (
        <>
          <Slider
            label={t('Blur behind')}
            min={0}
            max={60}
            value={options.blur}
            onChange={(blur) => set({ blur })}
          />
          <Slider
            label={t('Darken behind')}
            min={0}
            max={0.8}
            step={0.05}
            value={options.dim}
            onChange={(dim) => set({ dim })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </>
      )}
      {options.fit !== 'blur' && (
        <ColorPicker
          label={t('Color around the picture')}
          value={options.color}
          swatches={BACKGROUND_SWATCHES}
          onChange={(color) => set({ color })}
        />
      )}

      <p className="text-center text-xs text-neutral-500">
        {t('Made on your device. Nothing is uploaded.')}
      </p>
    </ToolDialog>
  );
}

/**
 * A plain lock screen over the preview (status bar, big clock and date, shortcut buttons
 * and gesture bar), so it's clear what they will cover. Generic shapes, no brand; not
 * part of the download.
 */
function LockScreenGuides() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false });
  const date = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const pct = (share: number) => `${share * 100}%`;
  const shadow = { textShadow: '0 0 6px rgba(0,0,0,0.7)' };
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 text-white"
      style={{ containerType: 'size' }}
    >
      {/* Status bar */}
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between bg-black/35 px-[4cqw] text-[3cqw] font-medium"
        style={{ height: pct(LOCK_SCREEN.statusBar) }}
      >
        <span>{time}</span>
        <span className="flex items-center gap-[1cqw]">
          <span className="h-[2cqw] w-[2.5cqw] rounded-[0.5cqw] bg-white/90" />
          <span className="h-[2cqw] w-[4.5cqw] rounded-[0.5cqw] border border-white/90" />
        </span>
      </div>
      {/* Clock and date */}
      <div
        className="absolute inset-x-0 flex flex-col items-center justify-center bg-black/20 leading-none"
        style={{
          top: pct(LOCK_SCREEN.clockTop),
          height: pct(LOCK_SCREEN.clockBottom - LOCK_SCREEN.clockTop),
          ...shadow,
        }}
      >
        <span className="text-[20cqw] font-light tracking-tight">{time}</span>
        <span className="mt-[2cqw] text-[4cqw]">{date}</span>
      </div>
      {/* Shortcuts and gesture bar */}
      <div
        className="absolute inset-x-0 bottom-0 bg-black/20"
        style={{ height: pct(1 - LOCK_SCREEN.shortcutsTop) }}
      >
        <span className="absolute left-[8cqw] top-[22%] size-[11cqw] rounded-full bg-black/45 ring-1 ring-white/70" />
        <span className="absolute right-[8cqw] top-[22%] size-[11cqw] rounded-full bg-black/45 ring-1 ring-white/70" />
        <span className="absolute bottom-[10%] left-1/2 h-[1.2cqw] w-[30cqw] -translate-x-1/2 rounded-full bg-white/85" />
      </div>
    </div>
  );
}

/** Largest the crop view is, in CSS pixels. */
const CROP_VIEW_MAX = { width: 520, height: 360 };

/**
 * Crop mode: the whole picture (turned, flipped and colored as it will be) with a crop
 * frame over it. Done keeps the crop; Cancel leaves it as it was.
 */
function CropEditor({
  source,
  size,
  edits,
  crop,
  onChange,
  onDone,
  onCancel,
}: {
  source: CanvasImageSource;
  size: Size;
  edits: PictureEdits;
  crop: CropShare;
  onChange: (crop: CropShare) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const turned = useMemo(
    () => turnPicture(source, size, edits, edits),
    // Only what changes the picture shown; the crop itself doesn't.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      source,
      size.width,
      size.height,
      edits.turn,
      edits.flip,
      edits.brightness,
      edits.contrast,
      edits.saturation,
      edits.invert,
    ],
  );
  const k = Math.min(CROP_VIEW_MAX.width / turned.width, CROP_VIEW_MAX.height / turned.height, 1);
  const view = { width: Math.round(turned.width * k), height: Math.round(turned.height * k) };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(turned, 0, 0, canvas.width, canvas.height);
  }, [turned, view.width, view.height]);

  return (
    <div className="space-y-3">
      <div className="flex justify-center rounded-lg bg-neutral-950 p-4">
        <div className="relative" style={{ width: view.width, height: view.height }}>
          <canvas ref={canvasRef} className="block size-full" aria-label={t('Picture to crop')} />
          <CropFrame
            rect={crop}
            onChange={onChange}
            size={view}
            minSize={0.05}
            label={`${Math.round(crop.w * turned.width)} × ${Math.round(crop.h * turned.height)}`}
          />
        </div>
      </div>
      <p className="text-xs text-neutral-400">
        {t('Drag the edges or corners to crop, or drag the middle to move the crop.')}
      </p>
      <div className="flex gap-2">
        <Button size="sm" icon={<X />} onClick={onCancel}>
          {t('Cancel')}
        </Button>
        <Button size="sm" icon={<RotateCcw />} onClick={() => onChange(FULL_CROP)}>
          {t('Whole picture')}
        </Button>
        <Button size="sm" variant="primary" icon={<Check />} onClick={onDone}>
          {t('Done')}
        </Button>
      </div>
    </div>
  );
}
