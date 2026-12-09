import { BookOpenText, Film, ImagePlus, Pause, Play, Scissors, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { GIF_VIDEO_ACCEPT } from '@/components/gif/GifWorkspace';
import { useContainerSize } from '@/hooks/useContainerSize';
import { maxSeconds, useFlipbookStore, type FlipVideo } from '@/store/useFlipbookStore';
import { cn } from '@/utils/cn';
import {
  drawFlipFrame,
  flipDuration,
  flipLayout,
  flipStateAt,
  frameRatio,
  pagesInFrame,
  PrintedPages,
} from '@/utils/flipbook';
import { formatTime } from '@/utils/timeline';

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

/** Picking the part of the video to cut into pages. */
function VideoPart({ video }: { video: FlipVideo }) {
  const from = useFlipbookStore((s) => s.from);
  const to = useFlipbookStore((s) => s.to);
  const speed = useFlipbookStore((s) => s.options.speed);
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
  const pages = Math.max(1, Math.floor((to - from) * speed + 1e-6));
  const longest = maxSeconds(speed);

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
        <div className="flex items-center gap-2">
          <IconButton
            label={playing ? 'Pause' : 'Play the part'}
            icon={playing ? <Pause /> : <Play />}
            className="bg-brand-500 text-white hover:bg-brand-400"
            onClick={() => setPlaying((p) => !p)}
          />
          <span className="min-w-0 flex-1 text-sm text-neutral-300 tabular-nums">
            {formatTime(time)}{' '}
            <span className="text-neutral-500">
              · {formatTime(to - from)}
              {to - from >= longest - 0.05 ? ' (longest)' : ''}
            </span>
          </span>
          <Button size="sm" onClick={() => setRange(time, Math.max(to, time + 1), 'from')}>
            Start here
          </Button>
          <Button size="sm" onClick={() => setRange(Math.min(from, time - 1), time, 'to')}>
            End here
          </Button>
        </div>
        <div className="relative pt-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-neutral-800">
            <div
              className="absolute inset-y-0 rounded-full bg-brand-500"
              style={{
                left: `${(from / video.duration) * 100}%`,
                width: `${Math.max(0.6, ((to - from) / video.duration) * 100)}%`,
              }}
            />
          </div>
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
          <div className="flex justify-between text-[11px] text-neutral-500 tabular-nums">
            <span>
              {formatTime(from)} to {formatTime(to)}
            </span>
            <span>{formatTime(video.duration)}</span>
          </div>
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
        <p className="text-xs text-neutral-500">
          {speed} pages for every second of video (change it in Flip, as Speed).
        </p>
      </div>
    </div>
  );
}

/** The book, flipping, as it will look in the video. */
function BookPreview() {
  const pages = useFlipbookStore((s) => s.pages);
  const options = useFlipbookStore((s) => s.options);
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

  // Draws (and, while playing, plays) the book. Pages are printed as they are needed.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || pages.length === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d')!;
    const layout = flipLayout(canvas.width, canvas.height, pictureRatio);
    const printed = new PrintedPages(pages, layout, options, 14);
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      if (playing) {
        timeRef.current += (now - last) / 1000;
        // Loops, with the end held a moment.
        if (timeRef.current > duration) timeRef.current = 0;
        setTime(timeRef.current);
      }
      last = now;
      const t = timeRef.current;
      // Get the pages just ahead ready too, so they are there when needed.
      pagesInFrame(flipStateAt(pages.length, options.speed, t + 0.3)).forEach((i) =>
        printed.peek(i),
      );
      drawFlipFrame(ctx, layout, pages.length, t, options, (i) => printed.peek(i));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      printed.close();
    };
  }, [pages, options, width, height, pictureRatio, playing, duration]);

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
