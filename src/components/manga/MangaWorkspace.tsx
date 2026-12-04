import {
  BookOpen,
  EyeOff,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScanSearch,
  SquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useMangaStore, type MangaPage } from '@/store/useMangaStore';
import { cn } from '@/utils/cn';
import {
  buildShots,
  cameraAt,
  drawMangaFrame,
  mangaVideoSize,
  PagePictures,
  pagesAt,
  shotsDuration,
  videoPages,
  type PagePicture,
} from '@/utils/mangaVideo';
import type { PanelRect } from '@/utils/panelDetect';
import { formatTime } from '@/utils/timeline';

export const MANGA_ACCEPT = 'image/*,application/pdf,.pdf';

type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se';
const MIN_SIDE = 0.03;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A box moved or resized by `dx`, `dy` (fractions of the page). */
function adjust(rect: PanelRect, handle: Handle, dx: number, dy: number): PanelRect {
  if (handle === 'move') {
    return {
      ...rect,
      x: Math.min(1 - rect.w, Math.max(0, rect.x + dx)),
      y: Math.min(1 - rect.h, Math.max(0, rect.y + dy)),
    };
  }
  let x0 = rect.x;
  let y0 = rect.y;
  let x1 = rect.x + rect.w;
  let y1 = rect.y + rect.h;
  if (handle === 'nw' || handle === 'sw') x0 = Math.min(x1 - MIN_SIDE, clamp01(x0 + dx));
  else x1 = Math.max(x0 + MIN_SIDE, clamp01(x1 + dx));
  if (handle === 'nw' || handle === 'ne') y0 = Math.min(y1 - MIN_SIDE, clamp01(y0 + dy));
  else y1 = Math.max(y0 + MIN_SIDE, clamp01(y1 + dy));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The page with its panel boxes: drag a box to move it, a corner to resize, empty page to draw one. */
function PageEditor({ page, width, height }: { page: MangaPage; width: number; height: number }) {
  const selected = useMangaStore((s) => s.selected);
  const direction = useMangaStore((s) => s.direction);
  // The box being dragged (index -1: a new one being drawn).
  const [draft, setDraft] = useState<{ index: number; rect: PanelRect } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const start = (e: React.PointerEvent, index: number, handle: Handle) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const { setPanels, selectPanel } = useMangaStore.getState();
    const area = boxRef.current!.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const fx = (sx - area.left) / area.width;
    const fy = (sy - area.top) / area.height;
    const original = index >= 0 ? page.panels[index]! : null;
    if (index >= 0) selectPanel(index);
    let moved = false;
    let current: PanelRect | null = null;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / area.width;
      const dy = (ev.clientY - sy) / area.height;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true;
      if (original) {
        current = adjust(original, handle, dx, dy);
      } else {
        // Drawing a new box from where the finger went down.
        const x2 = clamp01(fx + dx);
        const y2 = clamp01(fy + dy);
        current = {
          x: Math.min(fx, x2),
          y: Math.min(fy, y2),
          w: Math.abs(x2 - fx),
          h: Math.abs(y2 - fy),
        };
      }
      setDraft({ index, rect: current });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDraft(null);
      if (!moved || !current) {
        if (index < 0) selectPanel(null); // a tap on the page
        return;
      }
      const rect: PanelRect = current;
      if (index < 0) {
        if (rect.w < MIN_SIDE || rect.h < MIN_SIDE) return;
        setPanels(page.id, [...page.panels, rect], rect);
      } else {
        setPanels(
          page.id,
          page.panels.map((p, i) => (i === index ? rect : p)),
          rect,
        );
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const shown = page.panels.map((p, i) => (draft?.index === i ? draft.rect : p));
  const handleSize = 22;

  return (
    <div
      ref={boxRef}
      className="relative shrink-0 touch-none select-none"
      style={{ width, height }}
      onPointerDown={(e) => start(e, -1, 'move')}
    >
      <img
        src={page.url}
        alt={page.name}
        draggable={false}
        className="pointer-events-none size-full bg-white shadow-xl"
      />
      {page.detecting && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <span className="flex items-center gap-2 rounded-full bg-neutral-900/90 px-3 py-1.5 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Finding panels…
          </span>
        </div>
      )}
      {!page.detecting &&
        shown.map((rect, i) => {
          const isSelected = selected === i;
          return (
            <div
              key={i}
              role="button"
              tabIndex={-1}
              aria-label={`Panel ${i + 1}`}
              aria-pressed={isSelected}
              onPointerDown={(e) => start(e, i, 'move')}
              className={cn(
                'absolute cursor-move border-2',
                isSelected
                  ? 'z-10 border-brand-400 bg-brand-400/15'
                  : 'border-sky-400/90 bg-sky-400/5 hover:bg-sky-400/15',
              )}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
              }}
            >
              <span
                className={cn(
                  'absolute top-1 flex size-6 items-center justify-center rounded-full text-xs font-bold text-white shadow',
                  direction === 'rtl' ? 'right-1' : 'left-1',
                  isSelected ? 'bg-brand-500' : 'bg-sky-500',
                )}
              >
                {i + 1}
              </span>
              {isSelected &&
                (['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                  <span
                    key={h}
                    aria-hidden
                    onPointerDown={(e) => start(e, i, h)}
                    className="absolute rounded-full border-2 border-white bg-brand-500 shadow"
                    style={{
                      width: handleSize,
                      height: handleSize,
                      left: h.endsWith('w') ? -handleSize / 2 : undefined,
                      right: h.endsWith('e') ? -handleSize / 2 : undefined,
                      top: h.startsWith('n') ? -handleSize / 2 : undefined,
                      bottom: h.startsWith('s') ? -handleSize / 2 : undefined,
                      cursor: h === 'nw' || h === 'se' ? 'nwse-resize' : 'nesw-resize',
                    }}
                  />
                ))}
            </div>
          );
        })}
      {draft?.index === -1 && (
        <div
          className="absolute border-2 border-dashed border-brand-400 bg-brand-400/15"
          style={{
            left: `${draft.rect.x * 100}%`,
            top: `${draft.rect.y * 100}%`,
            width: `${draft.rect.w * 100}%`,
            height: `${draft.rect.h * 100}%`,
          }}
        />
      )}
    </div>
  );
}

function PageStrip() {
  const pages = useMangaStore((s) => s.pages);
  const currentId = useMangaStore((s) => s.currentId);
  const reading = useMangaStore((s) => s.reading);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-neutral-800 bg-neutral-950 px-3 py-2">
      {pages.map((page, i) => (
        <button
          key={page.id}
          type="button"
          onClick={() => useMangaStore.getState().setCurrent(page.id)}
          aria-label={`Page ${i + 1}${page.include ? '' : ' (left out)'}`}
          aria-current={page.id === currentId}
          className={cn(
            'relative h-16 shrink-0 overflow-hidden rounded border-2 bg-white',
            page.id === currentId ? 'border-brand-400' : 'border-transparent',
          )}
          style={{ aspectRatio: `${page.width} / ${page.height}` }}
        >
          <img
            src={page.url}
            alt=""
            className={cn('size-full object-cover', !page.include && 'opacity-30')}
          />
          <span className="absolute bottom-0 left-0 rounded-tr bg-black/75 px-1 text-[10px] text-white tabular-nums">
            {i + 1}
          </span>
          {page.detecting ? (
            <Loader2 className="absolute top-1 right-1 size-3.5 animate-spin text-neutral-900" />
          ) : !page.include ? (
            <EyeOff className="absolute top-1 right-1 size-3.5 text-neutral-900" />
          ) : (
            <span className="absolute top-0 right-0 rounded-bl bg-sky-500 px-1 text-[10px] font-semibold text-white tabular-nums">
              {page.panels.length}
            </span>
          )}
        </button>
      ))}
      {reading && (
        <span className="flex shrink-0 items-center gap-1.5 px-2 text-xs text-neutral-400">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {reading.total ? `Reading PDF ${reading.done}/${reading.total}` : 'Opening PDF…'}
        </span>
      )}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label="Add pages"
        className="flex h-16 w-11 shrink-0 items-center justify-center rounded border-2 border-dashed border-neutral-700 text-neutral-400 hover:text-white"
      >
        <Plus className="size-5" />
      </button>
      <HiddenFileInput
        ref={inputRef}
        accept={MANGA_ACCEPT}
        multiple
        onFiles={(f) => void useMangaStore.getState().addFiles(f)}
      />
    </div>
  );
}

function EmptyState() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={cn(
        'm-4 flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-6 text-center',
        over ? 'border-brand-400 bg-brand-500/5' : 'border-neutral-800',
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void useMangaStore.getState().addFiles([...e.dataTransfer.files]);
      }}
    >
      <BookOpen className="size-10 text-brand-400" aria-hidden />
      <div className="max-w-sm space-y-1.5">
        <h2 className="text-lg font-semibold">Manga pages to video</h2>
        <p className="text-sm text-neutral-400">
          Add pages (pictures or a PDF). The panels are found for you; fix any box by dragging. Then
          make a video that moves panel by panel, or save each panel as a picture.
        </p>
      </div>
      <Button variant="primary" icon={<Plus />} onClick={() => inputRef.current?.click()}>
        Choose pages or a PDF
      </Button>
      <HiddenFileInput
        ref={inputRef}
        accept={MANGA_ACCEPT}
        multiple
        onFiles={(f) => void useMangaStore.getState().addFiles(f)}
      />
    </div>
  );
}

/** Plays the video as it will be made. */
function MangaPreview() {
  const pages = useMangaStore((s) => s.pages);
  const options = useMangaStore((s) => s.options);
  const included = useMemo(() => videoPages(pages), [pages]);
  const shots = useMemo(() => buildShots(included, options), [included, options]);
  const duration = shotsDuration(shots);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const area = useContainerSize(areaRef);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const playingRef = useRef(true);
  const timeRef = useRef(0);
  playingRef.current = playing;

  const size = mangaVideoSize(options.shape, 720);
  const scale = Math.min(area.width / size.width, area.height / size.height) || 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || shots.length === 0) return;
    const ctx = canvas.getContext('2d')!;
    const pictures = new PagePictures(included, 4, 1600);
    let last = performance.now();
    let shownAt = 0;
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const state = cameraAt(shots, timeRef.current);
      const ready = new Map<number, PagePicture>();
      let missing = false;
      for (const p of pagesAt(state)) {
        const picture = pictures.peek(p);
        if (picture) ready.set(p, picture);
        else missing = true;
      }
      // Start loading the next page ahead of time.
      pagesAt(cameraAt(shots, timeRef.current + 1.5)).forEach((p) => pictures.peek(p));
      if (!missing) {
        drawMangaFrame(ctx, canvas.width, canvas.height, state, ready, options.dim);
        if (playingRef.current) {
          timeRef.current += dt;
          if (timeRef.current >= duration) timeRef.current = 0;
        }
      }
      if (now - shownAt > 200) {
        shownAt = now;
        setTime(timeRef.current);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      pictures.close();
    };
  }, [shots, included, duration, options.dim]);

  const close = () => useMangaStore.getState().setPreviewing(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video preview"
      className="fixed inset-0 z-40 flex flex-col bg-black/95"
    >
      <div className="flex shrink-0 items-center justify-between px-3 py-2">
        <span className="text-sm text-neutral-300 tabular-nums">
          {formatTime(time)} / {formatTime(duration)}
        </span>
        <IconButton label="Close preview" icon={<X />} onClick={close} />
      </div>
      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center p-2">
        <canvas
          ref={canvasRef}
          width={size.width}
          height={size.height}
          className="rounded-lg"
          style={{ width: size.width * scale, height: size.height * scale }}
        />
      </div>
      <div className="flex shrink-0 items-center justify-center gap-3 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <IconButton
          label="From the start"
          icon={<RotateCcw />}
          onClick={() => {
            timeRef.current = 0;
            setTime(0);
          }}
        />
        <Button
          variant="primary"
          icon={playing ? <Pause /> : <Play />}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? 'Pause' : 'Play'}
        </Button>
      </div>
    </div>
  );
}

/** The page, as big as the room allows. */
function PageArea({ page }: { page: MangaPage }) {
  const areaRef = useRef<HTMLDivElement>(null);
  const area = useContainerSize(areaRef);
  const room = { width: Math.max(0, area.width - 24), height: Math.max(0, area.height - 24) };
  const k = Math.min(room.width / page.width, room.height / page.height) || 0;
  return (
    <div
      ref={areaRef}
      className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3"
    >
      {k > 0 && <PageEditor page={page} width={page.width * k} height={page.height * k} />}
    </div>
  );
}

/** The manga tool's main area. */
export function MangaWorkspace() {
  const pages = useMangaStore((s) => s.pages);
  const currentId = useMangaStore((s) => s.currentId);
  const selected = useMangaStore((s) => s.selected);
  const previewing = useMangaStore((s) => s.previewing);
  const page = pages.find((p) => p.id === currentId) ?? pages[0];
  const index = page ? pages.indexOf(page) : -1;

  // Delete / Backspace removes the picked box; Escape lets go of it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable="true"]')) return;
      const s = useMangaStore.getState();
      if (s.previewing) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selected !== null) {
        e.preventDefault();
        s.removeSelectedPanel();
      } else if (e.key === 'Escape') s.selectPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!page) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <EmptyState />
      </div>
    );
  }

  const store = useMangaStore.getState();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-neutral-800 px-2 py-1.5 sm:px-3">
        <span className="mr-auto truncate text-sm text-neutral-300">
          Page {index + 1} of {pages.length} · {page.panels.length}{' '}
          {page.panels.length === 1 ? 'panel' : 'panels'}
          {!page.include && ' · left out'}
        </span>
        {selected !== null ? (
          <Button size="sm" variant="danger" icon={<Trash2 />} onClick={store.removeSelectedPanel}>
            Delete box
          </Button>
        ) : (
          <>
            <IconButton
              label="Find panels again"
              icon={<ScanSearch />}
              disabled={page.detecting}
              onClick={() => void store.detect('current')}
            />
            <IconButton label="Add a box" icon={<SquarePlus />} onClick={store.addPanel} />
          </>
        )}
        <Button
          size="sm"
          variant="primary"
          icon={<Play />}
          onClick={() => store.setPreviewing(true)}
        >
          Preview
        </Button>
      </div>
      <PageArea page={page} />
      <PageStrip />
      {previewing && <MangaPreview />}
    </div>
  );
}
