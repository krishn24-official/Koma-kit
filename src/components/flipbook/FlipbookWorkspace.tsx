import { BookOpenText, Film, ImagePlus, Pause, Play, Scissors, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { GIF_VIDEO_ACCEPT } from '@/utils/media';
import { useContainerSize } from '@/hooks/useContainerSize';
import {
  maxSeconds,
  PAGES_PER_SECOND,
  useFlipbookStore,
  type FlipVideo,
} from '@/store/useFlipbookStore';
import { formatBytes } from '@/utils/gifSize';
import { cn } from '@/utils/cn';
import {
  drawFlipFrame,
  flipDuration,
  flipLayout,
  flipStateAt,
  frameRatio,
  LEAD,
  pagesInFrame,
  PrintedPages,
} from '@/utils/flipbook';
import { renderSoundtrack, SoundPlayer } from '@/utils/flipbookSound';
import { formatTime } from '@/utils/timeline';

const PER_SECOND = [...PAGES_PER_SECOND]
  .reverse()
  .map((value) => ({ value, label: String(value) }));

const rangeClass = cn(
  'relative block h-6 w-full cursor-pointer appearance-none bg-transparent',
  '[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow',
  '[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white',
);

/** Buttons to start: a video, or pictures. */
export function FlipbookSources({ compact = false }: { compact?: boolean }) {
  const videoRef = useRef<HTMLInputElement>(null);
  const picturesRef = useRef<HTMLInputElement>(null);
  const loading = useFlipbookStore((s) => s.loading);
  const hasVideo = useFlipbookStore((s) => s.video !== null);
  return (
    <div className={cn('flex gap-2', compact ? 'flex-col' : 'flex-col sm:flex-row')}>
      <Button
        variant={compact ? 'secondary' : 'primary'}
        fullWidth={compact}
        icon={<Film />}
        loading={loading}
        onClick={() => videoRef.current?.click()}
      >
        {compact && hasVideo ? 'Open another video' : 'Choose a video'}
      </Button>
      <Button fullWidth={compact} icon={<ImagePlus />} onClick={() => picturesRef.current?.click()}>
        Add pictures
      </Button>
      <HiddenFileInput
        ref={videoRef}
        accept={GIF_VIDEO_ACCEPT}
        onFiles={(files) => files[0] && void useFlipbookStore.getState().setVideo(files[0])}
      />
      <HiddenFileInput
        ref={picturesRef}
        accept="image/*"
        multiple
        onFiles={(files) => void useFlipbookStore.getState().addPictures(files)}
      />
    </div>
  );
}

/** Before there is anything to flip. */
function Empty() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
          <BookOpenText className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">Make a flipbook</h2>
        <p className="mt-1 mb-4 text-sm text-neutral-400">
          Each picture goes on its own page, and the pages are flipped so they move. Use part of a
          video, or your own pictures or drawings in order. Nothing is uploaded.
        </p>
        <div className="flex justify-center">
          <FlipbookSources />
        </div>
      </div>
    </div>
  );
}

/**
 * The whole video as a bar, with the part in use highlighted and a handle at each end:
 * drag them (or use the arrow keys) to choose the part.
 */
function PartBar({ video, seek }: { video: FlipVideo; seek: (t: number) => void }) {
  const from = useFlipbookStore((s) => s.from);
  const to = useFlipbookStore((s) => s.to);
  const setRange = useFlipbookStore((s) => s.setRange);
  const barRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<'from' | 'to' | null>(null);
  const pos = (t: number) => (t / video.duration) * 100;

  const timeAt = (clientX: number) => {
    const rect = barRef.current!.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * video.duration;
  };
  const move = (e: React.PointerEvent) => {
    if (!dragging) return;
    const t = timeAt(e.clientX);
    const s = useFlipbookStore.getState();
    if (dragging === 'from') setRange(t, s.to, 'to');
    else setRange(s.from, t, 'from');
    const now = useFlipbookStore.getState();
    seek(dragging === 'from' ? now.from : now.to);
  };

  const handle = (which: 'from' | 'to') => {
    const t = which === 'from' ? from : to;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={which === 'from' ? 'Start of the part' : 'End of the part'}
        aria-valuemin={0}
        aria-valuemax={Math.round(video.duration * 10) / 10}
        aria-valuenow={Math.round(t * 10) / 10}
        aria-valuetext={formatTime(t)}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDragging(which);
        }}
        onPointerMove={move}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 1 : 0.1;
          const delta = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          if (!delta) return;
          e.preventDefault();
          if (which === 'from') setRange(from + delta, to, 'to');
          else setRange(from, to + delta, 'from');
        }}
        className="absolute top-0 bottom-0 z-10 flex w-8 -translate-x-1/2 touch-none items-center justify-center outline-none"
        style={{ left: `${pos(t)}%` }}
      >
        <span className="h-full w-2.5 rounded-sm bg-brand-500 shadow ring-brand-300 [div:focus-visible>&]:ring-2" />
      </div>
    );
  };

  return (
    <div ref={barRef} className="relative h-9 rounded-md bg-neutral-800">
      <div
        className="pointer-events-none absolute inset-y-0 rounded-sm border-y-2 border-brand-500 bg-brand-500/25"
        style={{ left: `${pos(from)}%`, width: `${pos(to) - pos(from)}%` }}
      />
      {handle('from')}
      {handle('to')}
    </div>
  );
}

/** Picking the part of the video to cut into pages. */
function VideoPart({ video }: { video: FlipVideo }) {
  const from = useFlipbookStore((s) => s.from);
  const to = useFlipbookStore((s) => s.to);
  const perSecond = useFlipbookStore((s) => s.options.perSecond);
  const cutting = useFlipbookStore((s) => s.cutting);
  const hasPages = useFlipbookStore((s) => s.pages.length > 0);
  const setRange = useFlipbookStore((s) => s.setRange);
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useContainerSize(boxRef);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const update = () => setTime(el.currentTime);
    el.addEventListener('timeupdate', update);
    el.addEventListener('seeked', update);
    return () => {
      el.removeEventListener('timeupdate', update);
      el.removeEventListener('seeked', update);
    };
  }, [video]);

  // While playing, the chosen part loops.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (!playing) {
      el.pause();
      return;
    }
    if (el.currentTime < from || el.currentTime >= to) el.currentTime = from;
    void el.play().catch(() => undefined);
    let frame = 0;
    const tick = () => {
      if (el.currentTime >= to || el.currentTime < from - 0.5) el.currentTime = from;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, from, to]);

  const seek = (t: number) => {
    setPlaying(false);
    if (videoRef.current) videoRef.current.currentTime = t;
    setTime(t);
  };

  const k = Math.min(box.width / video.width, box.height / video.height) || 0;
  const pages = Math.max(1, Math.floor((to - from) * perSecond + 1e-6));
  const longest = maxSeconds(perSecond);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-5">
      <div ref={boxRef} className="relative min-h-0 flex-1">
        <video
          ref={videoRef}
          src={video.src}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-black"
          style={{ width: video.width * k, height: video.height * k }}
        />
      </div>
      <div className="mx-auto w-full max-w-3xl space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <IconButton
            label={playing ? 'Pause' : 'Play the part'}
            icon={playing ? <Pause /> : <Play />}
            className="bg-brand-500 text-white hover:bg-brand-400"
            onClick={() => setPlaying((p) => !p)}
          />
          <span className="min-w-0 flex-1 text-sm whitespace-nowrap text-neutral-300 tabular-nums">
            {formatTime(time)}{' '}
            <span className="text-neutral-500">
              · {formatTime(to - from)}
              {to - from >= longest - 0.05 ? ' (longest)' : ''}
            </span>
          </span>
          {/* On phones the buttons get a row of their own. */}
          <div className="flex gap-2 max-sm:w-full">
            <Button
              size="sm"
              className="max-sm:flex-1"
              onClick={() => setRange(0, video.duration, 'from')}
            >
              Whole video
            </Button>
            <Button
              size="sm"
              className="max-sm:flex-1"
              onClick={() => setRange(time, Math.max(to, time + 1), 'from')}
            >
              Start here
            </Button>
            <Button
              size="sm"
              className="max-sm:flex-1"
              onClick={() => setRange(Math.min(from, time - 1), time, 'to')}
            >
              End here
            </Button>
          </div>
        </div>
        <PartBar video={video} seek={seek} />
        <div className="relative">
          <input
            type="range"
            aria-label="Position in the video"
            min={0}
            max={video.duration}
            step={0.01}
            value={time}
            onChange={(e) => seek(Number(e.target.value))}
            className={rangeClass}
          />
          <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 tabular-nums">
            <span>
              Using {formatTime(from)} to {formatTime(to)}
            </span>
            <span>
              {formatTime(video.duration)} · {formatBytes(video.file.size)}
            </span>
          </div>
          {video.duration > longest + 0.05 && (
            <p className="mt-1 text-xs text-amber-300/90">
              At {perSecond} pages a second, up to {formatTime(longest)} fits in one book. Choose
              fewer pages a second to use more of the clip.
            </p>
          )}
        </div>
        {cutting ? (
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full bg-brand-500 transition-[width]"
                style={{ width: `${(cutting.done / cutting.total) * 100}%` }}
              />
            </div>
            <span className="text-sm text-neutral-300 tabular-nums">
              {cutting.done} / {cutting.total}
            </span>
            <IconButton label="Stop" icon={<X />} onClick={cutting.cancel} />
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="primary"
              fullWidth
              icon={<Scissors />}
              onClick={() => {
                setPlaying(false);
                void useFlipbookStore.getState().cutVideo();
              }}
            >
              {hasPages ? `Add ${pages} more pages` : `Make ${pages} pages`}
            </Button>
            {hasPages && (
              <Button onClick={() => useFlipbookStore.getState().setView('book')}>
                Back to the book
              </Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-sm text-neutral-300">Pages per second of video</span>
          <SegmentedControl
            ariaLabel="Pages per second of video"
            options={PER_SECOND}
            value={perSecond}
            onChange={(perSecond) => {
              useFlipbookStore.getState().updateOptions({ perSecond });
              // Keep the part within the most pages.
              const s = useFlipbookStore.getState();
              s.setRange(s.from, s.to, 'from');
            }}
          />
        </div>
        <p className="text-xs text-neutral-500">
          More pages make smoother motion. How fast the book flips is set in Flip, any time.
        </p>
      </div>
    </div>
  );
}

/** The book, flipping, as it will look in the video. */
/**
 * The book's soundtrack, mixed again shortly after the sound, its settings or the
 * pages change.
 */
function useSoundtrack(pages: number, speed: number): AudioBuffer | null {
  const sound = useFlipbookStore((s) => s.sound);
  const rustle = useFlipbookStore((s) => s.options.rustle);
  const rustleVolume = useFlipbookStore((s) => s.options.rustleVolume);
  const [soundtrack, setSoundtrack] = useState<AudioBuffer | null>(null);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      renderSoundtrack(pages, speed, sound, { on: rustle, volume: rustleVolume })
        .then((mixed) => !stale && setSoundtrack(mixed))
        .catch((error: unknown) => console.error(error));
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [pages, speed, sound, rustle, rustleVolume]);
  return soundtrack;
}

function BookPreview() {
  const pages = useFlipbookStore((s) => s.pages);
  const options = useFlipbookStore((s) => s.options);
  const soundtrack = useSoundtrack(pages.length, options.speed);
  const [player] = useState(() => new SoundPlayer());
  useEffect(() => () => player.close(), [player]);
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useContainerSize(boxRef);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const timeRef = useRef(0);
  const duration = flipDuration(pages.length, options.speed);
  const pictureRatio = pages[0] ? pages[0].width / pages[0].height : 1;
  const ratio = frameRatio(options.shape, pictureRatio);
  const width = Math.max(0, Math.min(box.width, box.height * ratio));
  const height = width / ratio;

  // The loop reads these each frame, so changing speed or desk doesn't restart it.
  const live = useRef({ options, playing, duration, soundtrack });
  live.current = { options, playing, duration, soundtrack };

  // A new speed keeps the book on the same page.
  const lastSpeed = useRef(options.speed);
  useEffect(() => {
    const before = lastSpeed.current;
    lastSpeed.current = options.speed;
    if (before === options.speed) return;
    if (timeRef.current > LEAD) {
      timeRef.current = LEAD + ((timeRef.current - LEAD) * before) / options.speed;
      setTime(timeRef.current);
    }
  }, [options.speed]);

  // Draws (and, while playing, plays) the book. Pages are printed as they are needed, and
  // printed again only when their look (paper, numbers) or size changes.
  const { paper, numbers } = options;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || pages.length === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d')!;
    const layout = flipLayout(canvas.width, canvas.height, pictureRatio);
    const printed = new PrintedPages(
      pages,
      layout,
      { ...live.current.options, paper, numbers },
      14,
    );
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const { options: look, playing: on, duration: length, soundtrack: mix } = live.current;
      if (on) {
        timeRef.current += (now - last) / 1000;
        if (timeRef.current > length) timeRef.current = 0;
        setTime(timeRef.current);
      }
      last = now;
      const t = Math.min(timeRef.current, length);
      player.setBuffer(mix);
      player.sync(on, t);
      // Get the pages just ahead ready too, so they are there when needed.
      pagesInFrame(flipStateAt(pages.length, look.speed, t + 0.3)).forEach((i) => printed.peek(i));
      drawFlipFrame(ctx, layout, pages.length, t, look, (i) => printed.peek(i));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      printed.close();
      player.stop();
    };
  }, [pages, width, height, pictureRatio, paper, numbers, player]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-5">
      <div ref={boxRef} className="relative min-h-0 flex-1">
        <canvas
          ref={canvasRef}
          aria-label={`Flipbook of ${pages.length} pages`}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg"
          style={{ width, height }}
        />
      </div>
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
        <IconButton
          label={playing ? 'Pause' : 'Play'}
          icon={playing ? <Pause /> : <Play />}
          className="bg-brand-500 text-white hover:bg-brand-400"
          onClick={() => setPlaying((p) => !p)}
        />
        <input
          type="range"
          aria-label="Position in the flipbook"
          min={0}
          max={duration}
          step={0.01}
          value={Math.min(time, duration)}
          onChange={(e) => {
            setPlaying(false);
            timeRef.current = Number(e.target.value);
            setTime(timeRef.current);
          }}
          className={rangeClass}
        />
        <span className="shrink-0 text-sm text-neutral-400 tabular-nums">
          {formatTime(duration)}
        </span>
      </div>
    </div>
  );
}

/** The flipbook maker's main area. */
export function FlipbookWorkspace() {
  const video = useFlipbookStore((s) => s.video);
  const view = useFlipbookStore((s) => s.view);
  const hasPages = useFlipbookStore((s) => s.pages.length > 0);
  if (video && (view === 'video' || !hasPages)) return <VideoPart video={video} />;
  if (!hasPages) return <Empty />;
  return <BookPreview />;
}
