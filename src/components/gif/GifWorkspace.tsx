import { Clapperboard, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { useContainerSize } from '@/hooks/useContainerSize';
import { MAX_GIF_SECONDS, useGifStore, type GifSource } from '@/store/useGifStore';
import { cn } from '@/utils/cn';
import { drawGifCaption } from '@/utils/gifCaption';
import { formatTime } from '@/utils/timeline';

/** Video files, including episodes in MKV (they open where the browser can play them). */
export const GIF_VIDEO_ACCEPT = 'video/*,.mkv,.mov,.m4v';

/** Thumbnails in the filmstrip. */
const THUMBS = 8;

/** The moment's preview: the video with the caption over it, looping the moment. */
function Preview({
  source,
  videoRef,
  playing,
}: {
  source: GifSource;
  videoRef: React.RefObject<HTMLVideoElement>;
  playing: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useContainerSize(boxRef);
  const captionRef = useRef<HTMLCanvasElement>(null);
  const caption = useGifStore((s) => s.caption);
  const from = useGifStore((s) => s.from);
  const to = useGifStore((s) => s.to);

  // The video fitted into the area.
  const k = Math.min(box.width / source.width, box.height / source.height) || 0;
  const width = source.width * k;
  const height = source.height * k;

  useLayoutEffect(() => {
    const canvas = captionRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || width <= 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawGifCaption(ctx, caption, width, height);
  }, [caption, width, height]);

  // While playing, the moment loops.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!playing) {
      video.pause();
      return;
    }
    if (video.currentTime < from || video.currentTime >= to) video.currentTime = from;
    void video.play().catch(() => undefined);
    let frame = 0;
    const tick = () => {
      if (video.currentTime >= to || video.currentTime < from - 0.5) video.currentTime = from;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, from, to, videoRef]);

  return (
    <div ref={boxRef} className="relative min-h-0 flex-1">
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg bg-black"
        style={{ width, height }}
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
        <canvas
          ref={captionRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full"
        />
      </div>
    </div>
  );
}

/** Small pictures of the video between `start` and `end` seconds (null while loading). */
function useThumbnails(source: GifSource, start: number, end: number): string[] | null {
  const [thumbs, setThumbs] = useState<{ key: string; urls: string[] } | null>(null);
  const key = `${source.src}|${start.toFixed(2)}|${end.toFixed(2)}`;
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      const video = document.createElement('video');
      video.muted = true;
      video.preload = 'auto';
      video.src = source.src;
      try {
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve;
          video.onerror = reject;
        });
        const h = 56;
        const w = Math.round((h * source.width) / source.height);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        const urls: string[] = [];
        for (let i = 0; i < THUMBS && alive; i++) {
          video.currentTime = start + ((i + 0.5) / THUMBS) * (end - start);
          await new Promise((resolve) => (video.onseeked = resolve));
          ctx.drawImage(video, 0, 0, w, h);
          urls.push(canvas.toDataURL('image/jpeg', 0.6));
        }
        if (alive) setThumbs({ key, urls });
      } catch {
        // No thumbnails: the strip stays plain.
      } finally {
        video.removeAttribute('src');
        video.load();
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, source, start, end]);
  return thumbs && thumbs.key === key ? thumbs.urls : null;
}

/**
 * A zoomed filmstrip around the moment, with a handle at each end: drag them to pick
 * the exact start and end. The strip keeps still while a handle is dragged.
 */
function Filmstrip({ source, seek }: { source: GifSource; seek: (t: number) => void }) {
  const from = useGifStore((s) => s.from);
  const to = useGifStore((s) => s.to);
  const setRange = useGifStore((s) => s.setRange);
  const stripRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<'from' | 'to' | null>(null);

  // The time window the strip shows: the moment with some room on both sides.
  const windowFor = useCallback(
    (a: number, b: number) => {
      const pad = Math.max(1, (b - a) * 0.5);
      const start = Math.max(0, a - pad);
      const end = Math.min(source.duration, Math.max(b + pad, start + 2));
      return { start, end: Math.max(end, start + 0.5) };
    },
    [source.duration],
  );
  const [view, setView] = useState(() => windowFor(from, to));
  useEffect(() => {
    if (!dragging) setView(windowFor(from, to));
  }, [from, to, dragging, windowFor]);

  const thumbs = useThumbnails(source, view.start, view.end);
  const span = view.end - view.start;
  const pos = (t: number) => ((t - view.start) / span) * 100;

  const timeAt = (clientX: number) => {
    const rect = stripRef.current!.getBoundingClientRect();
    return view.start + ((clientX - rect.left) / rect.width) * span;
  };

  const onPointerDown = (which: 'from' | 'to') => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(which);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const t = timeAt(e.clientX);
    const { from: a, to: b } = useGifStore.getState();
    if (dragging === 'from') setRange(t, b, 'to');
    else setRange(a, t, 'from');
    const now = useGifStore.getState();
    seek(dragging === 'from' ? now.from : now.to);
  };
  const onPointerUp = () => setDragging(null);

  const handle = (which: 'from' | 'to') => {
    const t = which === 'from' ? from : to;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={which === 'from' ? 'Start of the GIF' : 'End of the GIF'}
        aria-valuemin={0}
        aria-valuemax={Math.round(source.duration * 10) / 10}
        aria-valuenow={Math.round(t * 10) / 10}
        aria-valuetext={formatTime(t)}
        onPointerDown={onPointerDown(which)}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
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
    <div>
      <div className="mb-1 flex justify-between text-[11px] text-neutral-500 tabular-nums">
        <span>{formatTime(view.start)}</span>
        <span>{formatTime(view.end)}</span>
      </div>
      <div ref={stripRef} className="relative h-14 overflow-visible rounded-md bg-neutral-800">
        <div className="absolute inset-0 flex overflow-hidden rounded-md">
          {thumbs?.map((url, i) => (
            <img
              key={i}
              src={url}
              alt=""
              draggable={false}
              className="h-full min-w-0 flex-1 object-cover"
            />
          ))}
        </div>
        {/* Outside the moment is dimmed. */}
        <div
          className="absolute inset-y-0 left-0 rounded-l-md bg-black/60"
          style={{ width: `${pos(from)}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-r-md bg-black/60"
          style={{ width: `${100 - pos(to)}%` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 border-y-2 border-brand-500"
          style={{ left: `${pos(from)}%`, width: `${pos(to) - pos(from)}%` }}
        />
        {handle('from')}
        {handle('to')}
      </div>
    </div>
  );
}

/** Before a video is chosen. */
function Empty() {
  const inputRef = useRef<HTMLInputElement>(null);
  const loading = useGifStore((s) => s.loading);
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
          <Clapperboard className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">Make a GIF</h2>
        <p className="mt-1 mb-4 text-sm text-neutral-400">
          Open a clip or an episode, pick the moment and add a caption. Nothing is uploaded.
        </p>
        <Button variant="primary" loading={loading} onClick={() => inputRef.current?.click()}>
          Choose a video
        </Button>
        <p className="mt-3 text-xs text-neutral-500">MP4 and WebM work best.</p>
        <HiddenFileInput
          ref={inputRef}
          accept={GIF_VIDEO_ACCEPT}
          onFiles={(files) => files[0] && void useGifStore.getState().setSource(files[0])}
        />
      </div>
    </div>
  );
}

/** The GIF maker's main area. */
export function GifWorkspace() {
  const source = useGifStore((s) => s.source);
  const from = useGifStore((s) => s.from);
  const to = useGifStore((s) => s.to);
  const setRange = useGifStore((s) => s.setRange);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  // Follow the video's position (for the scrub bar and the buttons).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const update = () => setTime(video.currentTime);
    video.addEventListener('timeupdate', update);
    video.addEventListener('seeked', update);
    return () => {
      video.removeEventListener('timeupdate', update);
      video.removeEventListener('seeked', update);
    };
  }, [source]);

  // A new video starts paused at its moment.
  useEffect(() => {
    setPlaying(false);
    const video = videoRef.current;
    if (video && source) video.currentTime = useGifStore.getState().from;
  }, [source]);

  // Space plays and pauses the moment.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key !== ' ' || target?.closest('input, textarea, button, [role="slider"]')) return;
      e.preventDefault();
      setPlaying((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const seek = useCallback((t: number) => {
    setPlaying(false);
    const video = videoRef.current;
    if (video) video.currentTime = t;
    setTime(t);
  }, []);

  if (!source) return <Empty />;
  const length = to - from;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-5">
      <Preview source={source} videoRef={videoRef} playing={playing} />

      <div className="mx-auto w-full max-w-3xl space-y-3">
        <div className="flex items-center gap-2">
          <IconButton
            label={playing ? 'Pause' : 'Play the moment'}
            icon={playing ? <Pause /> : <Play />}
            className="bg-brand-500 text-white hover:bg-brand-400"
            onClick={() => setPlaying((p) => !p)}
          />
          <span className="min-w-0 flex-1 text-sm text-neutral-300 tabular-nums">
            {formatTime(time)}{' '}
            <span className="text-neutral-500">
              · GIF {formatTime(length)}
              {length >= MAX_GIF_SECONDS - 0.05 ? ' (longest)' : ''}
            </span>
          </span>
          <Button size="sm" onClick={() => setRange(time, Math.max(to, time + 1), 'from')}>
            Start here
          </Button>
          <Button size="sm" onClick={() => setRange(Math.min(from, time - 1), time, 'to')}>
            End here
          </Button>
        </div>

        <Filmstrip source={source} seek={seek} />

        {/* The whole video: find the moment, then fine-tune with the handles above. */}
        <div className="relative pt-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-neutral-800">
            <div
              className="absolute inset-y-0 rounded-full bg-brand-500"
              style={{
                left: `${(from / source.duration) * 100}%`,
                width: `${Math.max(0.6, (length / source.duration) * 100)}%`,
              }}
            />
          </div>
          <input
            type="range"
            aria-label="Position in the video"
            min={0}
            max={source.duration}
            step={0.01}
            value={time}
            onChange={(e) => seek(Number(e.target.value))}
            className={cn(
              'relative block h-6 w-full cursor-pointer appearance-none bg-transparent',
              '[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow',
              '[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white',
            )}
          />
          <div className="flex justify-between text-[11px] text-neutral-500 tabular-nums">
            <span>0:00.0</span>
            <span>{formatTime(source.duration)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
