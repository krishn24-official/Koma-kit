import {
  Camera,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  GalleryHorizontal,
  LayoutGrid,
  Pause,
  Play,
  Share2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { GIF_VIDEO_ACCEPT } from '@/utils/media';
import { useContainerSize } from '@/hooks/useContainerSize';
import { canShareFiles } from '@/hooks/useExport';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useVideoThumbnails } from '@/hooks/useVideoThumbnails';
import { useCurrentLayout, useFilledCellCount } from '@/store/selectors';
import { carouselNote, makeFrameCarousel } from '@/store/frameCarousel';
import { useEditorStore } from '@/store/useEditorStore';
import { useFrameGrabStore, type GrabMode, type GrabSource } from '@/store/useFrameGrabStore';
import { useUiStore } from '@/store/useUiStore';
import type { SlideShape } from '@/types';
import type { CellMedia } from '@/types';
import { cn } from '@/utils/cn';
import { downloadBlob } from '@/utils/download';
import { MAX_SLIDES } from '@/utils/slideSplit';
import { formatTime } from '@/utils/timeline';
import { AllFrames } from './AllFrames';
import { FrameCarouselMaker } from './FrameCarouselMaker';

const MODES: ReadonlyArray<{ value: GrabMode; label: string }> = [
  { value: 'grab', label: 'One by one' },
  { value: 'all', label: 'Every frame' },
];

/** Seconds the jog strip shows. */
const JOG_SPAN = 8;
/** The jog strip's pictures cover this much, so they can slide while new ones load. */
const JOG_PICTURES_SPAN = 12;
const JOG_PICTURES = 12;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** 83.5 → "1-23-12" (minutes, seconds, hundredths) for file names. */
const timeForName = (t: number) => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t % 1) * 100);
  return `${m}-${String(s).padStart(2, '0')}-${String(cs).padStart(2, '0')}`;
};

/** Waits for a seek to finish, so the frame drawn is the one asked for. */
const settled = (video: HTMLVideoElement) =>
  video.seeking
    ? new Promise<void>((resolve) =>
        video.addEventListener('seeked', () => resolve(), { once: true }),
      )
    : Promise.resolve();

/** The frame the video shows now, at full size, as a JPEG file. */
async function captureFrame(video: HTMLVideoElement, baseName: string): Promise<File> {
  await settled(video);
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')!.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.95),
  );
  if (!blob) throw new Error("Couldn't grab that frame");
  return new File([blob], `${baseName}-${timeForName(video.currentTime)}.jpg`, {
    type: 'image/jpeg',
  });
}

/**
 * A strip of pictures around the current moment. Drag it sideways to move through the
 * video slowly, a frame at a time if needed (the long bar below is for big jumps).
 */
function JogStrip({
  source,
  time,
  seek,
}: {
  source: GrabSource;
  time: number;
  seek: (t: number) => void;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; time: number } | null>(null);
  // The pictures are made for a span around the moment, moved in 2-second steps.
  const center = Math.round(time / 2) * 2;
  const start = Math.max(0, center - JOG_PICTURES_SPAN / 2);
  const end = Math.min(source.duration, start + JOG_PICTURES_SPAN);
  const thumbs = useVideoThumbnails(source, start, end, JOG_PICTURES);
  const viewStart = time - JOG_SPAN / 2;
  const pos = (t: number) => ((t - viewStart) / JOG_SPAN) * 100;

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !stripRef.current) return;
    const width = stripRef.current.getBoundingClientRect().width;
    // Dragging left moves forward, like pulling film past the gate.
    seek(drag.current.time - ((e.clientX - drag.current.x) / width) * JOG_SPAN);
  };
  const stop = () => (drag.current = null);

  return (
    <div
      ref={stripRef}
      role="slider"
      tabIndex={0}
      aria-label="Fine position (drag sideways)"
      aria-valuemin={0}
      aria-valuemax={Math.round(source.duration)}
      aria-valuenow={Math.round(time * 10) / 10}
      aria-valuetext={formatTime(time)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, time };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      className="relative h-14 cursor-grab touch-none overflow-hidden rounded-md bg-neutral-800 outline-none select-none focus-visible:ring-2 focus-visible:ring-brand-400 active:cursor-grabbing"
    >
      {thumbs?.urls.map((url, i) => {
        const step = (thumbs.end - thumbs.start) / thumbs.urls.length;
        const t = thumbs.start + i * step;
        return (
          <img
            key={`${thumbs.start}-${i}`}
            src={url}
            alt=""
            draggable={false}
            className="absolute inset-y-0 h-full object-cover"
            style={{ left: `${pos(t)}%`, width: `${(step / JOG_SPAN) * 100 + 0.3}%` }}
          />
        );
      })}
      {/* Before the start and after the end of the video. */}
      <div
        className="absolute inset-y-0 left-0 bg-neutral-950"
        style={{ width: `${Math.max(0, pos(0))}%` }}
      />
      <div
        className="absolute inset-y-0 right-0 bg-neutral-950"
        style={{ width: `${Math.max(0, 100 - pos(source.duration))}%` }}
      />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-brand-500 shadow" />
    </div>
  );
}

/** Videos already in the design, to grab frames from them in one tap. */
function DesignVideos() {
  const cells = useEditorStore((s) => s.cells);
  const videos: CellMedia[] = [];
  const seen = new Set<File>();
  for (const cell of Object.values(cells)) {
    for (const item of cell) {
      if (item.kind === 'video' && !seen.has(item.file)) {
        seen.add(item.file);
        videos.push(item);
      }
    }
  }
  if (videos.length === 0) return null;
  return (
    <div className="mt-5 space-y-2 text-left">
      <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
        Videos in your design
      </p>
      {videos.slice(0, 4).map((item) => (
        <Button
          key={item.id}
          fullWidth
          icon={<Film />}
          onClick={() => void useFrameGrabStore.getState().setSource(item.file)}
        >
          <span className="truncate">{item.fileName}</span>
        </Button>
      ))}
    </div>
  );
}

/** Before a video is chosen. */
function Empty({ onChoose }: { onChoose: () => void }) {
  const loading = useFrameGrabStore((s) => s.loading);
  const all = useFrameGrabStore((s) => s.mode === 'all');
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
          <Camera className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">{all ? 'Video to frames' : 'Grab frames'}</h2>
        <p className="mt-1 mb-4 text-sm text-neutral-400">
          {all
            ? 'Open a clip and see every frame of it as a picture. Pick the ones you want and only those are saved. Nothing is uploaded.'
            : 'Open a clip or an episode, find the exact frames you want and they go straight into your boxes. Nothing is uploaded.'}
        </p>
        <Button variant="primary" loading={loading} onClick={onChoose}>
          Choose a video
        </Button>
        <p className="mt-3 text-xs text-neutral-500">MP4 and WebM work best.</p>
        <DesignVideos />
      </div>
    </div>
  );
}

/** The grabbed frames, with what to do with them. */
function Tray({ seek }: { seek: (t: number) => void }) {
  const frames = useFrameGrabStore((s) => s.frames);
  const removeFrame = useFrameGrabStore((s) => s.removeFrame);
  const cellCount = useCurrentLayout().cells.length;
  const filled = useFilledCellCount();
  const empty = Math.max(0, cellCount - filled);
  const { uploadMany } = useMediaUpload();
  const [canShare] = useState(canShareFiles);
  const [adding, setAdding] = useState(false);

  const [making, setMaking] = useState(false);
  const source = useFrameGrabStore((s) => s.source);
  const frameSize = source
    ? { width: source.width, height: source.height }
    : { width: 16, height: 9 };

  /** One carousel from Make carousels goes into the design (its frames leave the tray). */
  const editCarousel = async (files: File[], shape: SlideShape) => {
    const store = useFrameGrabStore.getState();
    const { showToast } = useUiStore.getState();
    setAdding(true);
    try {
      const made = await makeFrameCarousel(files, frameSize, shape);
      if (!made) {
        showToast("Couldn't open those frames", 'error');
        return;
      }
      setMaking(false);
      const used = new Set(files.slice(0, made.used));
      store.frames.filter((frame) => used.has(frame.file)).forEach((f) => store.removeFrame(f.id));
      showToast(carouselNote(made), 'success');
      if (useFrameGrabStore.getState().frames.length === 0) store.hide();
    } finally {
      setAdding(false);
    }
  };

  const addToDesign = async () => {
    const { takeFrames, hide } = useFrameGrabStore.getState();
    const { showToast } = useUiStore.getState();
    setAdding(true);
    try {
      const count = Math.min(empty, frames.length);
      const taken = takeFrames(count);
      await uploadMany(taken.map((f) => f.file));
      const left = frames.length - count;
      if (left > 0) {
        showToast(
          `Added ${plural(count, 'frame')}. ${left} left: free up boxes or save them`,
          'info',
        );
      } else {
        showToast(`Added ${plural(count, 'frame')} to your design`, 'success');
        hide();
      }
    } finally {
      setAdding(false);
    }
  };

  const save = async (share: boolean) => {
    const files = frames.map((f) => f.file);
    if (share) {
      try {
        await navigator.share({ files });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          useUiStore.getState().showToast("Couldn't open sharing. Save them instead", 'error');
        }
      }
      return;
    }
    if (files.length === 1) downloadBlob(files[0]!, files[0]!.name);
    // Several at once get blocked by browsers: each gets its own Save button.
    else useUiStore.getState().setReadyToShare(files);
  };

  return (
    <div className="shrink-0 space-y-2 border-t border-neutral-800 bg-neutral-900 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
      {making && frames.length >= 2 && (
        <FrameCarouselMaker
          files={frames.map((frame) => frame.file)}
          frame={frameSize}
          baseName={(source?.name ?? 'frame').replace(/\.[^.]+$/, '').slice(0, 40) || 'frame'}
          onEdit={(files, shape) => void editCarousel(files, shape)}
          onClose={() => setMaking(false)}
        />
      )}
      {frames.length === 0 ? (
        <p className="py-3 text-center text-sm text-neutral-500">
          Grabbed frames show up here.{' '}
          {empty > 0 && `Your design has ${plural(empty, 'empty box', 'empty boxes')}.`}
        </p>
      ) : (
        <>
          <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Grabbed frames">
            {frames.map((frame, i) => (
              <li key={frame.id} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => seek(frame.time)}
                  className={cn(
                    'block overflow-hidden rounded-md border-2',
                    i < empty ? 'border-brand-500' : 'border-neutral-700',
                  )}
                  title={`Go to ${formatTime(frame.time)}`}
                >
                  <img
                    src={frame.url}
                    alt={`Frame at ${formatTime(frame.time)}`}
                    className="h-16 w-auto"
                  />
                  <span className="absolute bottom-0.5 left-1 rounded bg-black/70 px-1 text-[10px] text-white tabular-nums">
                    {formatTime(frame.time)}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove frame at ${formatTime(frame.time)}`}
                  onClick={() => removeFrame(frame.id)}
                  className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-neutral-950 text-neutral-300 ring-1 ring-neutral-700 hover:text-white"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              icon={<LayoutGrid />}
              loading={adding}
              disabled={empty === 0}
              onClick={() => void addToDesign()}
              className="flex-1"
            >
              {empty === 0
                ? 'No empty boxes'
                : `Add ${plural(Math.min(empty, frames.length), 'frame')} to design`}
            </Button>
            {canShare && (
              <IconButton label="Share frames" icon={<Share2 />} onClick={() => void save(true)} />
            )}
            <IconButton label="Save frames" icon={<Download />} onClick={() => void save(false)} />
            <Button
              icon={<GalleryHorizontal />}
              loading={adding}
              disabled={frames.length < 2}
              onClick={() => setMaking(true)}
              className="basis-full"
            >
              {frames.length < 2
                ? 'Grab one more frame for a carousel'
                : frames.length > MAX_SLIDES
                  ? `Make ${Math.ceil(frames.length / MAX_SLIDES)} carousels`
                  : `Make a carousel of ${frames.length}`}
            </Button>
          </div>
          {frames.length > empty && empty > 0 && (
            <p className="text-xs text-neutral-500">
              Only {plural(empty, 'box', 'boxes')} empty: the frames with a pink edge go in.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** The video, fitted into the space left, with a flash when a frame is grabbed. */
function VideoBox({
  source,
  videoRef,
  flash,
}: {
  source: GrabSource;
  videoRef: React.RefObject<HTMLVideoElement>;
  flash: number;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useContainerSize(boxRef);
  const k = Math.min(box.width / source.width, box.height / source.height) || 0;
  return (
    <div ref={boxRef} className="relative m-3 min-h-0 flex-1 sm:m-5">
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg bg-black"
        style={{ width: source.width * k, height: source.height * k }}
      >
        <video
          ref={videoRef}
          src={source.src}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          className="block size-full"
        />
        {flash > 0 && (
          <div
            key={flash}
            className="pointer-events-none absolute inset-0 animate-[grab-flash_350ms_ease-out_forwards] bg-white"
          />
        )}
      </div>
    </div>
  );
}

/** Full screen over the editor: find exact frames in a video and grab them. */
export function FrameGrabber() {
  const open = useFrameGrabStore((s) => s.open);
  if (!open) return null;
  return <FrameGrabberScreen />;
}

function FrameGrabberScreen() {
  const source = useFrameGrabStore((s) => s.source);
  const fps = useFrameGrabStore((s) => s.fps);
  const count = useFrameGrabStore((s) => s.frames.length);
  const mode = useFrameGrabStore((s) => s.mode);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [flash, setFlash] = useState(0);

  // A new video starts paused where it was asked to.
  useEffect(() => {
    setPlaying(false);
    const video = videoRef.current;
    if (!video || !source) return;
    const at = useFrameGrabStore.getState().startAt;
    video.currentTime = at;
    setTime(at);
  }, [source]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const update = () => setTime(video.currentTime);
    const ended = () => setPlaying(false);
    video.addEventListener('timeupdate', update);
    video.addEventListener('seeked', update);
    video.addEventListener('ended', ended);
    return () => {
      video.removeEventListener('timeupdate', update);
      video.removeEventListener('seeked', update);
      video.removeEventListener('ended', ended);
    };
    // The video is made again when coming back from "Every frame".
  }, [source, mode]);

  // Back from "Every frame": the new video picks up where the old one was.
  const timeRef = useRef(time);
  timeRef.current = time;
  useEffect(() => {
    if (mode === 'grab' && videoRef.current) videoRef.current.currentTime = timeRef.current;
  }, [mode]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }, [playing]);

  const seek = useCallback(
    (t: number) => {
      const video = videoRef.current;
      if (!video || !source) return;
      setPlaying(false);
      const next = Math.min(Math.max(0, t), Math.max(0, source.duration - 0.001));
      video.currentTime = next;
      setTime(next);
    },
    [source],
  );
  // One frame: aim for the middle of the next frame so rounding never lands on the same one.
  const stepFrames = useCallback(
    (n: number) => {
      const video = videoRef.current;
      if (!video) return;
      const frame = Math.floor(video.currentTime * fps + 0.5);
      seek((frame + n + 0.01) / fps);
    },
    [fps, seek],
  );

  const grab = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !source || grabbing) return;
    setPlaying(false);
    video.pause();
    setGrabbing(true);
    try {
      const base = source.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'frame';
      const file = await captureFrame(video, base);
      useFrameGrabStore.getState().addFrame(file, video.currentTime);
      setFlash((n) => n + 1);
    } catch (error) {
      useUiStore
        .getState()
        .showToast(error instanceof Error ? error.message : "Couldn't grab that frame", 'error');
    } finally {
      setGrabbing(false);
    }
  }, [source, grabbing]);

  // Keys: Space plays, , and . step a frame, arrows jump a second, G grabs, Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea')) return;
      if (e.key === 'Escape') {
        if (!useUiStore.getState().downloadDialogOpen) useFrameGrabStore.getState().hide();
        return;
      }
      if (!source || mode !== 'grab') return;
      const actions: Record<string, () => void> = {
        ' ': () => setPlaying((p) => !p),
        ',': () => stepFrames(-1),
        '.': () => stepFrames(1),
        ArrowLeft: () => seek((videoRef.current?.currentTime ?? 0) - (e.shiftKey ? 10 : 1)),
        ArrowRight: () => seek((videoRef.current?.currentTime ?? 0) + (e.shiftKey ? 10 : 1)),
        g: () => void grab(),
      };
      const action = actions[e.key];
      if (!action || (e.key === ' ' && target?.closest('button'))) return;
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [source, mode, seek, stepFrames, grab]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Grab frames"
      className="fixed inset-0 z-30 flex flex-col bg-neutral-950"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-neutral-800 px-3 py-2 sm:px-5">
        <IconButton
          label="Close"
          icon={<X />}
          onClick={() => useFrameGrabStore.getState().hide()}
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{mode === 'all' ? 'Video to frames' : 'Grab frames'}</h2>
          {source && (
            <p className="truncate text-xs text-neutral-500" title={source.name}>
              {source.name} · {formatTime(source.duration)}
            </p>
          )}
        </div>
        {source && (
          <Button size="sm" icon={<Film />} onClick={() => inputRef.current?.click()}>
            <span className="hidden sm:inline">Another video</span>
            <span className="sm:hidden">Video</span>
          </Button>
        )}
        <HiddenFileInput
          ref={inputRef}
          accept={GIF_VIDEO_ACCEPT}
          onFiles={(files) => files[0] && void useFrameGrabStore.getState().setSource(files[0])}
        />
      </header>

      {source && (
        <div className="mx-auto w-full max-w-sm px-3 pt-3">
          <SegmentedControl
            ariaLabel="How to take frames"
            options={MODES}
            value={mode}
            onChange={(next) => {
              setPlaying(false);
              useFrameGrabStore.getState().setMode(next);
            }}
          />
        </div>
      )}

      {!source ? (
        <Empty onChoose={() => inputRef.current?.click()} />
      ) : mode === 'all' ? (
        <AllFrames key={source.src} source={source} startAt={time} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <VideoBox source={source} videoRef={videoRef} flash={flash} />

          <div className="mx-auto w-full max-w-3xl shrink-0 space-y-3 px-3 pb-3 sm:px-5">
            <div className="flex items-center justify-between gap-1">
              <span className="w-20 text-sm text-neutral-300 tabular-nums sm:w-24">
                {formatTime(time)}
              </span>
              <div className="flex items-center gap-1">
                <IconButton
                  label="Back 1 second"
                  icon={<ChevronFirst />}
                  onClick={() => seek(time - 1)}
                />
                <IconButton
                  label="Previous frame"
                  icon={<ChevronLeft />}
                  onClick={() => stepFrames(-1)}
                />
                <IconButton
                  label={playing ? 'Pause' : 'Play'}
                  icon={playing ? <Pause /> : <Play />}
                  onClick={() => setPlaying((p) => !p)}
                />
                <IconButton
                  label="Next frame"
                  icon={<ChevronRight />}
                  onClick={() => stepFrames(1)}
                />
                <IconButton
                  label="Forward 1 second"
                  icon={<ChevronLast />}
                  onClick={() => seek(time + 1)}
                />
              </div>
              <span className="w-20 text-right text-xs text-neutral-500 tabular-nums sm:w-24">
                {Math.round(fps * 100) / 100} fps
              </span>
            </div>

            <JogStrip source={source} time={time} seek={seek} />

            <input
              type="range"
              aria-label="Position in the video"
              min={0}
              max={source.duration}
              step={0.01}
              value={time}
              onChange={(e) => seek(Number(e.target.value))}
              className="block h-6 w-full cursor-pointer accent-brand-500"
            />

            <Button
              variant="primary"
              size="lg"
              fullWidth
              icon={<Camera />}
              loading={grabbing}
              onClick={() => void grab()}
            >
              Grab this frame{count > 0 ? ` (${count})` : ''}
            </Button>
          </div>
          <Tray seek={seek} />
        </div>
      )}
    </div>
  );
}
