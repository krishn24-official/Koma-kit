import {
  Aperture,
  Eraser,
  ImageUpscale,
  ScanFace,
  Wand2,
  ClipboardPaste,
  SlidersHorizontal,
  ArrowLeftRight,
  CalendarClock,
  Clapperboard,
  Check,
  Crop as CropIcon,
  Expand,
  ImageMinus,
  ImagePlus,
  ListVideo,
  LogIn,
  LogOut,
  MapPin,
  PenTool,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Scan,
  Scissors,
  Shrink,
  SquarePlus,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Move,
  ZoomIn,
  X,
  ZoomOut,
  Grip,
  PencilLine,
  PersonStanding,
  Blend,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { AddLogoButton } from './AddLogoButton';
import { AddTimedPictureButton } from './AddTimedPictureButton';
import { TrimEditor } from './TrimEditor';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { DEFAULT_TRANSFORM } from '@/constants/editor';
import { NO_ADJUST, createEffects } from '@/constants/elements';
import { useCrop } from '@/hooks/useCrop';
import { useFitToPictures } from '@/hooks/useFitToPictures';
import { undoLastDraw, useCanUndoDraw, useFrameDraw } from '@/hooks/useFrameDraw';
import { isPiece, useCutoutActions } from '@/hooks/useCutoutActions';
import { useMediaCrop } from '@/hooks/useMediaCrop';
import { useStickerCrop } from '@/hooks/useStickerCrop';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { canReadClipboard, usePaste, type PasteTarget } from '@/hooks/usePaste';
import {
  useActiveItem,
  useCurrentLayout,
  useDesignCellRects,
  useTimelineDuration,
} from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { useGifStore } from '@/store/useGifStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import type { CellMedia, ImageTransform, PixelRect } from '@/types';
import { centerOnFaces } from '@/store/faceActions';

/** Pastes a copied picture (shown only where the browser can read the clipboard). */
function PasteButton({
  target,
  label,
  withText = false,
}: {
  target: PasteTarget;
  label: string;
  withText?: boolean;
}) {
  const { pasteFromClipboard } = usePaste();
  if (!canReadClipboard()) return null;
  return withText ? (
    <Button size="sm" icon={<ClipboardPaste />} onClick={() => void pasteFromClipboard(target)}>
      {label}
    </Button>
  ) : (
    <IconButton
      label={label}
      icon={<ClipboardPaste />}
      onClick={() => void pasteFromClipboard(target)}
    />
  );
}

/**
 * Times the selected element from the playhead: "from" makes it appear here (and show
 * for 3 s if it had no timing), "until" makes it disappear here.
 */
function setElementTime(id: string, which: 'from' | 'until') {
  const store = useEditorStore.getState();
  const el = store.elements.find((e) => e.id === id);
  if (!el) return;
  const now = usePlaybackStore.getState().currentTime;
  const timing = el.timing ?? { ...DEFAULT_TIMING, from: 0, until: null };
  if (which === 'from') {
    const until =
      !el.timing || (timing.until !== null && timing.until <= now + 0.2) ? now + 3 : timing.until;
    store.updateElement(id, { timing: { ...timing, from: now, until } });
  } else {
    if (now <= timing.from + 0.2) {
      useUiStore.getState().showToast('Move the playhead after where it appears', 'info');
      return;
    }
    store.updateElement(id, { timing: { ...timing, until: now } });
  }
}

/** Zooms a logo/picture inside its frame (see zoomSticker). */
function zoomSelectedSticker(id: string, factor: number) {
  const store = useEditorStore.getState();
  const el = store.elements.find((e) => e.id === id);
  if (el?.type === 'sticker' && el.src) store.updateElement(id, zoomSticker(el, factor));
}
import {
  clampTransform,
  getFitTransform,
  getImageSize,
  getZoomBounds,
} from '@/utils/imageTransform';
import { hasBars } from '@/utils/detectBars';
import { clamp } from '@/utils/math';
import { zoomSticker } from '@/utils/stickerShape';
import { DEFAULT_TIMING } from '@/utils/elementTiming';
import { formatTime, getPlayLength, getPlayStart, getVideoLocalTime } from '@/utils/timeline';

const ZOOM_STEP = 1.1;

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-center text-xs text-neutral-400 sm:text-sm">{children}</p>;
}

interface MediaControlsProps {
  index: number;
  item: CellMedia;
  cellRect: PixelRect;
}

/** Zoom, fit/fill, audio, replace, swap and remove for the item a cell is showing. */
function MediaControls({ index, item, cellRect }: MediaControlsProps) {
  const updateItemTransform = useEditorStore((s) => s.updateItemTransform);
  const removeItem = useEditorStore((s) => s.removeItem);
  const startSwap = useEditorStore((s) => s.startSwap);
  const setItemMuted = useEditorStore((s) => s.setItemMuted);
  const { replaceInCell } = useMediaUpload();
  const { start: startMediaCrop } = useMediaCrop();
  const { start: startDraw } = useFrameDraw();
  const inputRef = useRef<HTMLInputElement>(null);

  const mediaSize = getImageSize(item);
  const bounds = getZoomBounds(mediaSize, cellRect);
  const scale = clamp(item.transform.scale, bounds.min, bounds.max);
  const setTransform = (transform: ImageTransform) =>
    updateItemTransform(index, item.id, clampTransform(transform, mediaSize, cellRect));
  const zoomTo = (next: number) => setTransform({ ...item.transform, scale: next });

  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex flex-1 items-center gap-1">
        <IconButton
          label="Zoom out"
          icon={<ZoomOut />}
          disabled={scale <= bounds.min + 1e-3}
          onClick={() => zoomTo(scale / ZOOM_STEP)}
        />
        <Slider
          label="Zoom"
          hideLabel
          min={bounds.min}
          max={bounds.max}
          step={0.01}
          value={scale}
          onChange={zoomTo}
          formatValue={(v) => `${Math.round(v * 100)}%`}
        />
        <IconButton
          label="Zoom in"
          icon={<ZoomIn />}
          disabled={scale >= bounds.max - 1e-3}
          onClick={() => zoomTo(scale * ZOOM_STEP)}
        />
        <span className="w-11 shrink-0 text-right text-xs text-neutral-400 tabular-nums">
          {Math.round(scale * 100)}%
        </span>
      </div>

      <div className="flex items-center justify-center gap-1">
        {item.kind === 'video' && (
          <IconButton
            label={item.muted ? 'Turn sound on' : 'Mute this clip'}
            variant={item.muted ? 'ghost' : 'secondary'}
            icon={item.muted ? <VolumeX /> : <Volume2 />}
            onClick={() => setItemMuted(index, item.id, !item.muted)}
          />
        )}
        {item.kind === 'video' && (
          <IconButton
            label="Make a GIF from this clip"
            icon={<Clapperboard />}
            onClick={() => {
              const at = getVideoLocalTime(item, usePlaybackStore.getState().currentTime);
              void useGifStore.getState().open(item.file, at);
            }}
          />
        )}
        <IconButton
          label={item.kind === 'video' ? 'Crop this clip' : 'Crop this picture'}
          icon={<CropIcon />}
          onClick={() => startMediaCrop(index, item.id)}
        />
        <IconButton
          label="Fit whole picture"
          icon={<Shrink />}
          onClick={() => setTransform(getFitTransform(mediaSize, cellRect))}
        />
        <IconButton
          label="Fill cell"
          icon={<Expand />}
          onClick={() => setTransform(DEFAULT_TRANSFORM)}
        />
        <IconButton
          label="Colors & effects"
          icon={<SlidersHorizontal />}
          onClick={() => useUiStore.setState({ activePanel: 'style', mobilePanelOpen: true })}
        />
        <IconButton
          label="Replace"
          icon={<RefreshCw />}
          onClick={() => inputRef.current?.click()}
        />
        <PasteButton target={{ kind: 'cell', index }} label="Paste to replace" />
        {item.kind === 'image' && (
          <IconButton
            label="Remove background"
            icon={<Eraser />}
            onClick={() =>
              useUiStore.getState().setBgRemove({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Center on the face"
            icon={<ScanFace />}
            onClick={() => void centerOnFaces({ index, itemId: item.id })}
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Character in front of text"
            icon={<PersonStanding />}
            onClick={() =>
              useUiStore.getState().setCharFront({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Blur background"
            icon={<Aperture />}
            onClick={() =>
              useUiStore.getState().setBgBlur({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Manga filter"
            icon={<Grip />}
            onClick={() =>
              useUiStore.getState().setScreentone({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Poster looks"
            icon={<Blend />}
            onClick={() =>
              useUiStore.getState().setPosterLook({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Line art"
            icon={<PencilLine />}
            onClick={() =>
              useUiStore.getState().setLineArt({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Remove object (paint over it)"
            icon={<Wand2 />}
            onClick={() =>
              useUiStore.getState().setObjectRemove({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Upscale (larger and sharper)"
            icon={<ImageUpscale />}
            onClick={() =>
              useUiStore.getState().setUpscale({ kind: 'cell', index, itemId: item.id })
            }
          />
        )}
        {item.kind === 'image' && (
          <IconButton
            label="Cut out (draw around the part to keep)"
            icon={<PenTool />}
            onClick={() => startDraw({ kind: 'cell', index, itemId: item.id })}
          />
        )}
        <IconButton
          label="Swap with another cell"
          icon={<ArrowLeftRight />}
          onClick={() => startSwap(index)}
        />
        <IconButton
          label="Remove"
          variant="danger"
          icon={<Trash2 />}
          onClick={() => removeItem(index, item.id)}
        />
        <HiddenFileInput ref={inputRef} onFiles={(files) => replaceInCell(index, item.id, files)} />
      </div>
    </div>
  );
}

function EmptyCellControls({ index }: { index: number }) {
  const hasScheduled = useEditorStore((s) => (s.cells[index]?.length ?? 0) > 0);
  const { uploadToCell, addToCellAt } = useMediaUpload();
  const inputRef = useRef<HTMLInputElement>(null);

  // A cell with media scheduled later keeps it; the new file is added at the playhead.
  const handleFiles = (files: File[]) =>
    hasScheduled
      ? addToCellAt(index, usePlaybackStore.getState().currentTime, files)
      : uploadToCell(index, files);

  return (
    <div className="flex items-center justify-center gap-3">
      <span className="text-sm text-neutral-400">Cell {index + 1} is empty here</span>
      <Button
        variant="primary"
        size="sm"
        icon={<ImagePlus />}
        onClick={() => inputRef.current?.click()}
      >
        Add media
      </Button>
      {!hasScheduled && <PasteButton target={{ kind: 'cell', index }} label="Paste" withText />}
      <HiddenFileInput ref={inputRef} onFiles={handleFiles} />
    </div>
  );
}

/** Scheduling: add media at the playhead, or move the current item's start. */
function TimingControls({ index, item }: { index: number; item: CellMedia | null }) {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const setItemStart = useEditorStore((s) => s.setItemStart);
  const { addToCellAt } = useMediaUpload();
  const inputRef = useRef<HTMLInputElement>(null);
  const now = formatTime(currentTime);
  const startsNow = item ? Math.abs(item.start - currentTime) < 0.05 : false;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-800 pt-2">
      <Button
        size="sm"
        icon={<CalendarClock />}
        onClick={() => inputRef.current?.click()}
        title="The new image or video appears in this cell from this moment"
      >
        Show new at {now}
      </Button>
      <AddTimedPictureButton />
      {item && (
        <>
          <span className="text-xs text-neutral-400 tabular-nums">
            Current starts {formatTime(item.start)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={<MapPin />}
            disabled={startsNow}
            onClick={() => setItemStart(index, item.id, currentTime)}
          >
            Start at {now}
          </Button>
        </>
      )}
      <HiddenFileInput
        ref={inputRef}
        onFiles={(files) => addToCellAt(index, usePlaybackStore.getState().currentTime, files)}
      />
    </div>
  );
}

/** Cut a video at the playhead: drop everything after (end) or before (start) it. */
/**
 * A clip's play settings: Trim (opens the trim editor), Loop, and which part plays.
 */
function TrimControls({
  index,
  item,
  editing,
  setEditing,
}: {
  index: number;
  item: CellMedia;
  /** The trim editor is open (owned by CellControls, which hides other rows meanwhile). */
  editing: boolean;
  setEditing: (editing: boolean) => void;
}) {
  const tenth = (t: number) => formatTime(Math.round(t * 10) / 10 + 1e-6);
  const setItemTrim = useEditorStore((s) => s.setItemTrim);
  const setItemLoop = useEditorStore((s) => s.setItemLoop);
  const isTrimmed = item.trimStart > 0.01 || item.trimEnd < item.duration - 0.01;

  if (editing) return <TrimEditor index={index} item={item} onClose={() => setEditing(false)} />;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-800 pt-2">
      <Button size="sm" icon={<Scissors />} onClick={() => setEditing(true)}>
        Trim
      </Button>
      <Button
        size="sm"
        variant={item.loop ? 'primary' : 'ghost'}
        icon={<Repeat />}
        aria-pressed={Boolean(item.loop)}
        title="Repeat the clip until the next item in this box or the end of the video"
        onClick={() => setItemLoop(index, item.id, !item.loop)}
      >
        Loop
      </Button>
      <span className="text-xs text-neutral-400 tabular-nums">
        {isTrimmed
          ? `Plays ${tenth(item.trimStart)}–${tenth(item.trimEnd)} of ${tenth(item.duration)}`
          : `Plays the whole clip (${tenth(item.duration)})`}
        {item.loop ? ' · loops' : ''}
      </span>
      {isTrimmed && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Undo2 />}
          onClick={() => setItemTrim(index, item.id, { trimStart: 0, trimEnd: item.duration })}
        >
          Undo trim
        </Button>
      )}
    </div>
  );
}

/**
 * When a video starts playing. It stays on its first frame until then, e.g. to play
 * after the clip in another box ends.
 */
function DelayControls({ index, item }: { index: number; item: CellMedia }) {
  const cellCount = useCurrentLayout().cells.length;
  const cells = useEditorStore((s) => s.cells);
  const setItemDelay = useEditorStore((s) => s.setItemDelay);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const playStart = getPlayStart(item);

  // The latest moment a video in each other box finishes.
  const otherBoxes: Array<{ box: number; end: number }> = [];
  for (let i = 0; i < cellCount; i++) {
    if (i === index) continue;
    const ends = (cells[i] ?? [])
      .filter((other) => other.kind === 'video')
      .map((other) => getPlayStart(other) + getPlayLength(other));
    if (ends.length > 0) otherBoxes.push({ box: i, end: Math.max(...ends) });
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-800 pt-2">
      {otherBoxes.map(({ box, end }) => (
        <Button
          key={box}
          size="sm"
          icon={<ListVideo />}
          title={`Wait on the first frame, then play when box ${box + 1}'s video ends`}
          onClick={() => setItemDelay(index, item.id, end - item.start)}
        >
          Play after box {box + 1}
        </Button>
      ))}
      <Button
        size="sm"
        variant="ghost"
        icon={<Play />}
        disabled={currentTime <= item.start + 0.05}
        onClick={() => setItemDelay(index, item.id, currentTime - item.start)}
      >
        Play from {formatTime(currentTime)}
      </Button>
      {item.delay > 0 && (
        <>
          <span className="text-xs text-neutral-400 tabular-nums">
            Plays at {formatTime(playStart)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={<Undo2 />}
            onClick={() => setItemDelay(index, item.id, 0)}
          >
            Play right away
          </Button>
        </>
      )}
    </div>
  );
}

const CLIP_SPEEDS = [
  { speed: 0.5, label: 'Half' },
  { speed: 1, label: 'Normal' },
  { speed: 2, label: 'Double' },
] as const;

const LOOKS = [
  { label: 'Brighter', adjust: { brightness: 1.2, contrast: 1, saturation: 1 } },
  { label: 'Contrast', adjust: { brightness: 1, contrast: 1.3, saturation: 1 } },
  { label: 'Black & white', adjust: { brightness: 1, contrast: 1.25, saturation: 0 } },
] as const;

/** How long a clip takes to fade in over the one before it. */
const FADE_IN = 0.4;

/** Speed, split, freeze, fade and one-tap colour, for the clip in this box. */
function ClipEditRow({ index, item }: { index: number; item: CellMedia }) {
  const setItemSpeed = useEditorStore((s) => s.setItemSpeed);
  const setItemFadeIn = useEditorStore((s) => s.setItemFadeIn);
  const splitItem = useEditorStore((s) => s.splitItem);
  const freezeFrame = useEditorStore((s) => s.freezeFrame);
  const setBoxEffects = useEditorStore((s) => s.setBoxEffects);
  const adjust = useEditorStore((s) => s.boxEffects[index]?.adjust);
  const hasPrevious = useEditorStore(
    (s) => (s.cells[index]?.findIndex((it) => it.id === item.id) ?? -1) > 0,
  );
  const [freezing, setFreezing] = useState(false);
  const speed = item.speed && item.speed > 0 ? item.speed : 1;
  const full = { ...NO_ADJUST, ...adjust };

  const applyLook = (next: { brightness: number; contrast: number; saturation: number }) => {
    const current = useEditorStore.getState().boxEffects[index] ?? createEffects();
    const now = { ...NO_ADJUST, ...current.adjust };
    const on =
      Math.abs(now.brightness - next.brightness) < 1e-6 &&
      Math.abs(now.contrast - next.contrast) < 1e-6 &&
      Math.abs(now.saturation - next.saturation) < 1e-6;
    setBoxEffects(index, {
      ...current,
      adjust: on
        ? { ...NO_ADJUST, blur: now.blur, sharpen: now.sharpen }
        : { ...NO_ADJUST, ...next, blur: now.blur, sharpen: now.sharpen },
    });
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-800 pt-2">
      {CLIP_SPEEDS.map((option) => (
        <Button
          key={option.speed}
          size="sm"
          variant={Math.abs(speed - option.speed) < 0.01 ? 'primary' : 'ghost'}
          aria-pressed={Math.abs(speed - option.speed) < 0.01}
          onClick={() => setItemSpeed(index, item.id, option.speed)}
        >
          {option.label}
        </Button>
      ))}
      <Button
        size="sm"
        icon={<Scissors />}
        onClick={() => {
          usePlaybackStore.getState().pause();
          const ok = splitItem(index, item.id, usePlaybackStore.getState().currentTime);
          if (!ok) {
            useUiStore.getState().showToast('Move into the clip, away from its ends, then split', 'info');
          }
        }}
      >
        Split
      </Button>
      <Button
        size="sm"
        icon={<Aperture />}
        loading={freezing}
        onClick={() => {
          usePlaybackStore.getState().pause();
          setFreezing(true);
          void freezeFrame(index, item.id, usePlaybackStore.getState().currentTime)
            .then((ok) => {
              if (!ok) useUiStore.getState().showToast("Couldn't hold that frame", 'error');
            })
            .catch(() => useUiStore.getState().showToast("Couldn't hold that frame", 'error'))
            .finally(() => setFreezing(false));
        }}
      >
        Freeze
      </Button>
      <Button
        size="sm"
        variant={(item.fadeIn ?? 0) > 0 ? 'primary' : 'ghost'}
        aria-pressed={(item.fadeIn ?? 0) > 0}
        disabled={!hasPrevious && (item.fadeIn ?? 0) <= 0}
        title="Fade in over the clip before this one"
        onClick={() => setItemFadeIn(index, item.id, (item.fadeIn ?? 0) > 0 ? 0 : FADE_IN)}
      >
        Fade in
      </Button>
      {LOOKS.map((look) => {
        const on =
          Math.abs(full.brightness - look.adjust.brightness) < 1e-6 &&
          Math.abs(full.contrast - look.adjust.contrast) < 1e-6 &&
          Math.abs(full.saturation - look.adjust.saturation) < 1e-6;
        return (
          <Button
            key={look.label}
            size="sm"
            variant={on ? 'primary' : 'ghost'}
            aria-pressed={on}
            onClick={() => applyLook(look.adjust)}
          >
            {look.label}
          </Button>
        );
      })}
    </div>
  );
}

function CellControls({ index }: { index: number }) {
  const item = useActiveItem(index);
  const cellRect = useDesignCellRects()[index];
  const hasTimeline = useTimelineDuration() > 0;
  const [trimming, setTrimming] = useState(false);

  return (
    <div className="flex w-full max-w-3xl flex-col gap-2">
      {item && cellRect ? (
        <MediaControls index={index} item={item} cellRect={cellRect} />
      ) : (
        <EmptyCellControls index={index} />
      )}
      {item?.kind === 'video' && (
        <TrimControls index={index} item={item} editing={trimming} setEditing={setTrimming} />
      )}
      {/* While trimming, the other clip rows step aside (more room on phones). */}
      {item?.kind === 'video' && !trimming && <DelayControls index={index} item={item} />}
      {item?.kind === 'video' && !trimming && <ClipEditRow index={index} item={item} />}
      {hasTimeline && !trimming && <TimingControls index={index} item={item} />}
    </div>
  );
}

/** Context-aware controls shown under the canvas. */
export function CellToolbar() {
  const selection = useEditorStore((s) => s.selection);
  const swapSource = useEditorStore((s) => s.swapSource);
  const cancelSwap = useEditorStore((s) => s.cancelSwap);
  const removeElement = useEditorStore((s) => s.removeElement);
  const addLayer = useEditorStore((s) => s.addLayer);
  const fitToPictures = useFitToPictures();
  const isCropping = useUiStore((s) => s.cropRect !== null);
  // On phones the open settings panel has all of the idle bar's buttons: the canvas gets the room.
  const panelOpen = useUiStore((s) => s.mobilePanelOpen);
  let idle = false;
  const crop = useCrop();
  const stickerCrop = useStickerCrop();
  const mediaCrop = useMediaCrop();
  const mediaCropping = useUiStore((s) => s.mediaCrop !== null);
  const frameDraw = useUiStore((s) => s.frameDraw);
  const frameDrawing = useFrameDraw();
  const canRemoveBars = useUiStore((s) => Boolean(s.mediaCrop?.bars && hasBars(s.mediaCrop.bars)));
  const stickerCropping = useUiStore((s) => s.stickerCrop !== null);
  const stickerPan = useUiStore((s) => s.stickerPan);
  const selectedIsPicture = useEditorStore((s) => {
    const sel = s.selection;
    if (sel?.kind !== 'element') return false;
    const el = s.elements.find((e) => e.id === sel.id);
    return el?.type === 'sticker' && Boolean(el.src);
  });
  // A cut-out piece (for Remove original / Move to new box).
  const selectedPiece = useEditorStore((s) => {
    const sel = s.selection;
    if (sel?.kind !== 'element') return null;
    const el = s.elements.find((e) => e.id === sel.id);
    return el?.type === 'sticker' && isPiece(el) ? el : null;
  });
  const cutout = useCutoutActions();
  const canUndoDraw = useCanUndoDraw();
  const hasTimeline = useTimelineDuration() > 0;
  /** 'screen' for a clip on a screen in the picture, 'device' for one in a device frame, 'scene' for a scene's window. */
  const selectedScreen = useEditorStore((s) => {
    const sel = s.selection;
    const el = sel?.kind === 'element' ? s.elements.find((e) => e.id === sel.id) : undefined;
    if (el?.type !== 'screen' || el.reaction) return null;
    if (el.scene) return 'scene';
    return el.device && el.device !== 'none' ? 'device' : 'screen';
  });
  const selectedIsSticker = useEditorStore((s) => {
    const sel = s.selection;
    return (
      sel?.kind === 'element' && s.elements.some((e) => e.id === sel.id && e.type === 'sticker')
    );
  });

  let content: ReactNode;

  if (frameDraw) {
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Hint>
          {frameDraw.target
            ? 'Draw around the part to keep and lift your finger (or tap corners, then Done)'
            : 'Draw a shape and lift your finger: on a picture it takes that part out, on empty space it makes a frame'}
        </Hint>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            icon={<Undo2 />}
            disabled={frameDraw.history.length === 0}
            onClick={frameDrawing.undo}
          >
            Undo
          </Button>
          <Button size="sm" icon={<X />} onClick={frameDrawing.cancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Check />}
            disabled={frameDraw.points.length < 3}
            onClick={frameDrawing.finish}
          >
            Done
          </Button>
        </div>
      </div>
    );
  } else if (mediaCropping) {
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Hint>Drag the frame's edges or corners to cut the picture.</Hint>
        <div className="flex flex-wrap justify-center gap-2">
          {canRemoveBars && (
            <Button size="sm" icon={<Scan />} onClick={mediaCrop.removeBars}>
              Remove black bars
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={mediaCrop.reset}>
            Reset
          </Button>
          <Button size="sm" onClick={mediaCrop.cancel}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" icon={<Check />} onClick={mediaCrop.apply}>
            Apply crop
          </Button>
        </div>
      </div>
    );
  } else if (stickerCropping) {
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Hint>Drag the frame's edges or corners to cut the logo.</Hint>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={stickerCrop.reset}>
            Reset
          </Button>
          <Button size="sm" onClick={stickerCrop.cancel}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" icon={<Check />} onClick={stickerCrop.apply}>
            Apply crop
          </Button>
        </div>
      </div>
    );
  } else if (isCropping) {
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Hint>Drag the edges or corners. They snap to your pictures.</Hint>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={crop.reset}>
            Reset
          </Button>
          <Button size="sm" onClick={crop.cancel}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" icon={<Check />} onClick={crop.apply}>
            Apply crop
          </Button>
        </div>
      </div>
    );
  } else if (swapSource !== null) {
    content = (
      <div className="flex items-center gap-3">
        <Hint>Tap another cell to swap with cell {swapSource + 1}</Hint>
        <Button size="sm" onClick={cancelSwap}>
          Cancel
        </Button>
      </div>
    );
  } else if (selection?.kind === 'cell') {
    content = <CellControls key={selection.index} index={selection.index} />;
  } else if (selection?.kind === 'element' && stickerPan === selection.id) {
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Hint>Drag to move the picture inside its shape · pinch or zoom to resize it</Hint>
        <div className="flex items-center gap-2">
          <IconButton
            label="Zoom out"
            icon={<ZoomOut />}
            onClick={() => zoomSelectedSticker(selection.id, 1 / 1.15)}
          />
          <IconButton
            label="Zoom in"
            icon={<ZoomIn />}
            onClick={() => zoomSelectedSticker(selection.id, 1.15)}
          />
          <Button
            size="sm"
            variant="primary"
            icon={<Check />}
            onClick={() => useUiStore.getState().setStickerPan(null)}
          >
            Done
          </Button>
        </div>
      </div>
    );
  } else if (selection?.kind === 'element') {
    content = (
      <div className="flex items-center gap-3">
        <Hint>
          {selectedScreen === 'screen'
            ? "Drag each corner dot onto the screen's corner. Drag inside to move."
            : selectedScreen === 'device'
              ? 'Drag to move. Pinch to resize. Drag a corner dot to tilt it.'
              : selectedScreen === 'scene'
                ? 'Drag the 4 round dots onto the window or sky. Corner handles resize the scene.'
              : 'Drag to move. Drag a corner dot or pinch to resize.'}
        </Hint>
        {selectedIsSticker && (
          <PasteButton target={{ kind: 'sticker', id: selection.id }} label="Paste picture" />
        )}
        {selectedIsPicture && (
          <IconButton
            label="Cut out (draw around the part to keep)"
            icon={<PenTool />}
            onClick={() => frameDrawing.start({ kind: 'element', id: selection.id })}
          />
        )}
        <IconButton
          label="Appear here (from the playhead)"
          icon={<LogIn />}
          onClick={() => setElementTime(selection.id, 'from')}
        />
        <IconButton
          label="Disappear here (at the playhead)"
          icon={<LogOut />}
          onClick={() => setElementTime(selection.id, 'until')}
        />
        {canUndoDraw && <IconButton label="Undo cut" icon={<Undo2 />} onClick={undoLastDraw} />}
        {selectedPiece?.cutFrom && (
          <IconButton
            label="Remove original picture"
            icon={<ImageMinus />}
            onClick={() => cutout.removeOriginal(selectedPiece)}
          />
        )}
        {selectedPiece && (
          <IconButton
            label="Move to new box"
            icon={<SquarePlus />}
            onClick={() => void cutout.moveToNewBox(selectedPiece)}
          />
        )}
        {selectedIsPicture && (
          <>
            <IconButton
              label="Move the picture inside its shape"
              icon={<Move />}
              onClick={() => useUiStore.getState().setStickerPan(selection.id)}
            />
            <IconButton
              label="Zoom out"
              icon={<ZoomOut />}
              onClick={() => zoomSelectedSticker(selection.id, 1 / 1.15)}
            />
            <IconButton
              label="Zoom in"
              icon={<ZoomIn />}
              onClick={() => zoomSelectedSticker(selection.id, 1.15)}
            />
            <Button size="sm" icon={<CropIcon />} onClick={() => stickerCrop.start(selection.id)}>
              Crop
            </Button>
          </>
        )}
        <IconButton
          label="Delete"
          variant="danger"
          icon={<Trash2 />}
          onClick={() => removeElement(selection.id)}
        />
      </div>
    );
  } else {
    idle = true;
    content = (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <Hint>Tap a box to choose or paste a picture · Drag a line to resize</Hint>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" icon={<Plus />} onClick={addLayer}>
            Add layer
          </Button>
          <AddLogoButton />
          {hasTimeline && <AddTimedPictureButton />}
          <Button size="sm" icon={<CropIcon />} onClick={crop.start}>
            Crop
          </Button>
          <Button size="sm" icon={<Scan />} onClick={fitToPictures}>
            Fit to pictures
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex min-h-16 shrink-0 items-center justify-center border-t border-neutral-800 bg-neutral-900/60 px-3 py-2',
        idle && panelOpen && 'max-md:hidden',
      )}
    >
      {content}
    </div>
  );
}
