import { Check, Download, GalleryHorizontal, Grid3x3, LayoutGrid, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TimeInput } from '@/components/ui/TimeInput';
import { canShareFiles } from '@/hooks/useExport';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { carouselNote, makeFrameCarousel } from '@/store/frameCarousel';
import { openEditor } from '@/store/navigation';
import { useCurrentLayout, useFilledCellCount } from '@/store/selectors';
import { useFrameGrabStore, type GrabSource } from '@/store/useFrameGrabStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { downloadBlob } from '@/utils/download';
import type { FrameFormat } from '@/utils/frameSheet';
import { MAX_SLIDES } from '@/utils/slideSplit';
import { formatFrameTime, formatTime } from '@/utils/timeline';
import type { SlideShape } from '@/types';
import { FrameCarouselMaker } from './FrameCarouselMaker';
import { FrameViewer } from './FrameViewer';

/** Same as MAX_SHEET_FRAMES in frameSheet (that file loads only when needed). */
const MAX_SHEET_FRAMES = 1500;
/** Frames Make carousels takes at once: 10 carousels of 20. */
const MAX_CAROUSEL_FRAMES = 200;
/** Length of the part offered first, in seconds. */
const FIRST_PART = 5;

type Rate = 'all' | 12 | 6 | 2 | 1;
const RATES: ReadonlyArray<{ value: Rate; label: string }> = [
  { value: 'all', label: 'Every frame' },
  { value: 12, label: '12/s' },
  { value: 6, label: '6/s' },
  { value: 2, label: '2/s' },
  { value: 1, label: '1/s' },
];
const FORMATS: ReadonlyArray<{ value: FrameFormat; label: string }> = [
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Frame {
  time: number;
  url: string;
}

interface Work {
  label: string;
  done: number;
  total: number;
  cancel: () => void;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/**
 * Every frame of a part of the clip, as small pictures: tap the ones to keep, then save
 * only those (at full size), share them, put them in the design's empty boxes, or make
 * them into carousels (up to 20 a carousel, as many carousels as it takes).
 */
export function AllFrames({ source, startAt }: { source: GrabSource; startAt: number }) {
  const fps = useFrameGrabStore((s) => s.fps);
  const [from, setFrom] = useState(() => Math.min(startAt, Math.max(0, source.duration - 0.1)));
  const [to, setTo] = useState(() => Math.min(source.duration, startAt + FIRST_PART));
  const [rate, setRate] = useState<Rate>('all');
  const [format, setFormat] = useState<FrameFormat>('jpeg');
  const [frames, setFrames] = useState<Frame[]>([]);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [work, setWork] = useState<Work | null>(null);
  /** The frame open full screen (its place in the sheet), or null. */
  const [viewing, setViewing] = useState<number | null>(null);
  const lastTapped = useRef<number | null>(null);
  const cellCount = useCurrentLayout().cells.length;
  const empty = Math.max(0, cellCount - useFilledCellCount());
  const { uploadMany } = useMediaUpload();
  const [canShare] = useState(canShareFiles);
  const showToast = useUiStore((s) => s.showToast);

  // The sheet's pictures are freed when it's remade or closed.
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const workRef = useRef(work);
  workRef.current = work;
  useEffect(
    () => () => {
      workRef.current?.cancel();
      framesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    },
    [],
  );

  const perSecond = rate === 'all' ? null : rate;
  const estimate = Math.max(1, Math.round((to - from) * (perSecond ?? fps)));
  const tooMany = estimate > MAX_SHEET_FRAMES;
  const baseName = source.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'frame';

  const setPart = (a: number, b: number) => {
    const start = Math.min(Math.max(0, a), Math.max(0, source.duration - 0.05));
    setFrom(start);
    setTo(Math.min(source.duration, Math.max(b, start + 0.05)));
  };

  const make = async () => {
    const controller = new AbortController();
    framesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    setFrames([]);
    setSelected(new Set());
    setViewing(null);
    lastTapped.current = null;
    const total = Math.min(estimate, MAX_SHEET_FRAMES);
    setWork({ label: 'Making frames', done: 0, total, cancel: () => controller.abort() });
    try {
      const { makeSheet } = await import('@/utils/frameSheet');
      await makeSheet(
        source.file,
        from,
        to,
        perSecond,
        (batch, done) => {
          const added = batch.map((f) => ({ time: f.time, url: URL.createObjectURL(f.blob) }));
          setFrames((list) => [...list, ...added]);
          setWork((w) => w && { ...w, done, total: Math.max(w.total, done) });
        },
        controller.signal,
      );
    } catch (error) {
      if (!isAbort(error)) {
        showToast(error instanceof Error ? error.message : "Couldn't read the video", 'error');
      }
    } finally {
      setWork(null);
    }
  };

  const toggle = (index: number, range: boolean) => {
    setSelected((now) => {
      const next = new Set(now);
      const time = frames[index]!.time;
      const on = !now.has(time);
      // Shift-click picks (or drops) everything since the last one tapped.
      const anchor = range ? lastTapped.current : null;
      const [a, b] = anchor === null ? [index, index] : [anchor, index].sort((x, y) => x - y);
      for (let i = a!; i <= b!; i++) {
        if (on) next.add(frames[i]!.time);
        else next.delete(frames[i]!.time);
      }
      return next;
    });
    lastTapped.current = index;
  };

  /** Reads the picked frames at full size. */
  const readPicked = async (limit = Infinity): Promise<File[] | null> => {
    const times = [...selected].sort((a, b) => a - b).slice(0, limit);
    const controller = new AbortController();
    const files: File[] = [];
    setWork({
      label: 'Saving frames',
      done: 0,
      total: times.length,
      cancel: () => controller.abort(),
    });
    try {
      const { saveFrames } = await import('@/utils/frameSheet');
      await saveFrames(
        source.file,
        times,
        format,
        baseName,
        (file, done) => {
          files.push(file);
          setWork((w) => w && { ...w, done });
        },
        controller.signal,
      );
      return files;
    } catch (error) {
      if (!isAbort(error)) {
        showToast(error instanceof Error ? error.message : "Couldn't save the frames", 'error');
      }
      return null;
    } finally {
      setWork(null);
    }
  };

  const download = async () => {
    const files = await readPicked();
    if (!files || files.length === 0) return;
    if (files.length === 1) {
      downloadBlob(files[0]!, files[0]!.name);
      return;
    }
    const { makeZipBlob } = await import('@/utils/zipWrite');
    const zip = await makeZipBlob(files.map((f) => ({ name: f.name, blob: f })));
    downloadBlob(zip, `${baseName}-frames.zip`);
    showToast(`${plural(files.length, 'frame')} saved in one ZIP file`, 'success');
  };

  const share = async () => {
    const files = await readPicked();
    if (!files || files.length === 0) return;
    try {
      await navigator.share({ files });
    } catch (error) {
      if (!isAbort(error)) showToast("Couldn't open sharing. Download them instead", 'error');
    }
  };

  /** The picked frames at full size, for Make carousels (null while it's closed). */
  const [carouselFiles, setCarouselFiles] = useState<File[] | null>(null);

  const openCarousels = async () => {
    if (work) return;
    const files = await readPicked(MAX_CAROUSEL_FRAMES);
    if (!files || files.length < 2) {
      if (files) showToast("Couldn't open those frames", 'error');
      return;
    }
    if (count > MAX_CAROUSEL_FRAMES) {
      showToast(`The first ${MAX_CAROUSEL_FRAMES} picked frames are used`, 'info');
    }
    setCarouselFiles(files);
  };

  const editCarousel = async (files: File[], shape: SlideShape) => {
    const made = await makeFrameCarousel(
      files,
      { width: source.width, height: source.height },
      shape,
    );
    if (!made) {
      showToast("Couldn't open those frames", 'error');
      return;
    }
    setCarouselFiles(null);
    openEditor();
    showToast(carouselNote(made), 'success');
    useFrameGrabStore.getState().hide();
  };

  const addToDesign = async () => {
    const files = await readPicked(empty);
    if (!files || files.length === 0) return;
    await uploadMany(files);
    openEditor();
    showToast(`Added ${plural(files.length, 'frame')} to your design`, 'success');
    useFrameGrabStore.getState().hide();
  };

  const count = selected.size;
  const ratio = source.width / Math.max(1, source.height);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {carouselFiles && (
        <FrameCarouselMaker
          files={carouselFiles}
          frame={{ width: source.width, height: source.height }}
          baseName={baseName}
          onEdit={(files, shape) => void editCarousel(files, shape)}
          onClose={() => setCarouselFiles(null)}
        />
      )}
      {viewing !== null && frames[viewing] && (
        <FrameViewer
          file={source.file}
          frames={frames}
          index={viewing}
          picked={selected}
          onIndex={setViewing}
          onTogglePick={(i) => toggle(i, false)}
          onClose={() => setViewing(null)}
        />
      )}
      <div className="mx-auto w-full max-w-5xl space-y-3 border-b border-neutral-800 px-3 py-3 sm:px-5">
        <div className="flex flex-wrap items-end gap-3">
          <TimeInput label="From" value={from} onChange={(v) => setPart(v ?? 0, to)} />
          <TimeInput label="To" value={to} onChange={(v) => setPart(from, v ?? source.duration)} />
          <Button size="sm" variant="ghost" onClick={() => setPart(0, source.duration)}>
            Whole clip
          </Button>
        </div>
        <SegmentedControl
          ariaLabel="Frames to show"
          options={RATES}
          value={rate}
          onChange={setRate}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            icon={<Grid3x3 />}
            disabled={work !== null}
            onClick={() => void make()}
            className="flex-1"
          >
            {frames.length > 0 ? 'Make again' : 'Show frames'} (about{' '}
            {Math.min(estimate, MAX_SHEET_FRAMES)})
          </Button>
        </div>
        {tooMany && (
          <p className="text-xs text-amber-300/90">
            That part has about {estimate} frames: the first {MAX_SHEET_FRAMES} are shown. Choose a
            shorter part or fewer frames a second for the rest.
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5">
        {frames.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-500">
            {work
              ? 'Making frames…'
              : `Choose a part of ${source.name} (${formatTime(source.duration)}) and tap Show frames. Tap a frame to see it full screen, and its circle to pick it: only the picked ones are saved.`}
          </p>
        ) : (
          <ul
            className="mx-auto grid max-w-5xl grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-7"
            aria-label="Frames"
          >
            {frames.map((frame, i) => {
              const on = selected.has(frame.time);
              return (
                <li key={frame.time} className="relative">
                  <button
                    type="button"
                    aria-label={`Open the frame at ${formatFrameTime(frame.time)} full screen`}
                    onClick={(e) => (e.shiftKey ? toggle(i, true) : setViewing(i))}
                    className={cn(
                      'relative block w-full overflow-hidden rounded-md border-2 bg-black',
                      on ? 'border-brand-500' : 'border-transparent',
                    )}
                    style={{ aspectRatio: ratio, contentVisibility: 'auto' }}
                  >
                    <img
                      src={frame.url}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className={cn('size-full object-cover', on && 'opacity-80')}
                    />
                    <span className="absolute bottom-0.5 left-1 rounded bg-black/70 px-1 text-[10px] text-white tabular-nums">
                      {formatFrameTime(frame.time)}
                    </span>
                  </button>
                  {/* A big enough spot to tap on a phone, with the tick in its corner. */}
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${on ? 'Unpick' : 'Pick'} the frame at ${formatFrameTime(frame.time)}`}
                    onClick={(e) => toggle(i, e.shiftKey)}
                    className="absolute top-0 right-0 flex size-10 items-start justify-end p-1"
                  >
                    <span
                      className={cn(
                        'flex size-6 items-center justify-center rounded-full border-2 shadow',
                        on
                          ? 'border-brand-500 bg-brand-500 text-white'
                          : 'border-white/90 bg-black/40 text-transparent',
                      )}
                    >
                      <Check className="size-3.5" aria-hidden />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t border-neutral-800 bg-neutral-900 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
        {work ? (
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <span className="text-sm text-neutral-300">{work.label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full bg-brand-500 transition-[width]"
                style={{ width: `${(work.done / Math.max(1, work.total)) * 100}%` }}
              />
            </div>
            <span className="text-sm text-neutral-300 tabular-nums">
              {work.done} / {work.total}
            </span>
            <IconButton label="Stop" icon={<X />} onClick={work.cancel} />
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 text-sm text-neutral-300">
                {count === 0
                  ? 'Tap a frame to see it big, or its circle to pick it'
                  : `${plural(count, 'frame')} picked`}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={frames.length === 0}
                onClick={() => setSelected(new Set(frames.map((f) => f.time)))}
              >
                All
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={count === 0}
                onClick={() => setSelected(new Set())}
              >
                None
              </Button>
              <div className="w-28">
                <SegmentedControl
                  ariaLabel="Picture type"
                  options={FORMATS}
                  value={format}
                  onChange={setFormat}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                icon={<Download />}
                disabled={count === 0}
                onClick={() => void download()}
                className="flex-1"
              >
                {count > 1 ? `Download ${count} frames (ZIP)` : 'Download frame'}
              </Button>
              {canShare && (
                <IconButton
                  label="Share frames"
                  icon={<Share2 />}
                  disabled={count === 0}
                  onClick={() => void share()}
                />
              )}
              <IconButton
                label={
                  empty === 0
                    ? 'No empty boxes in your design'
                    : `Put ${plural(Math.min(empty, Math.max(1, count)), 'frame')} in your design`
                }
                icon={<LayoutGrid />}
                disabled={count === 0 || empty === 0}
                onClick={() => void addToDesign()}
              />
              <Button
                icon={<GalleryHorizontal />}
                disabled={count < 2}
                onClick={() => void openCarousels()}
                className="basis-full"
              >
                {count < 2
                  ? 'Pick 2 or more to make carousels'
                  : count > MAX_SLIDES
                    ? `Make ${Math.ceil(Math.min(count, MAX_CAROUSEL_FRAMES) / MAX_SLIDES)} carousels`
                    : `Make a carousel of ${count}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
