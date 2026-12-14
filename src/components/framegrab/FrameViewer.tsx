import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { cn } from '@/utils/cn';
import { formatFrameTime } from '@/utils/timeline';

export interface ViewerFrame {
  time: number;
  /** The sheet's small picture, shown until the full-size one is ready. */
  url: string;
}

/** Full-size frames kept, so going back and forth doesn't read them again. */
const KEEP_FULL = 8;
/** Wait this long (ms) on a frame before reading it at full size (not while flicking past). */
const FULL_DELAY = 150;
/** A sideways swipe longer than this (px) goes to the next or previous frame. */
const SWIPE = 50;

/**
 * One frame over the whole screen, sharp: Previous / Next (buttons, arrow keys or a
 * swipe) and Pick to keep it. The full-size picture is read from the video when the
 * frame is shown; the sheet's small one stands in until then.
 */
export function FrameViewer({
  file,
  frames,
  index,
  picked,
  onIndex,
  onTogglePick,
  onClose,
}: {
  file: File;
  frames: ViewerFrame[];
  index: number;
  picked: ReadonlySet<number>;
  onIndex: (index: number) => void;
  onTogglePick: (index: number) => void;
  onClose: () => void;
}) {
  const frame = frames[index]!;
  const on = picked.has(frame.time);
  const [full, setFull] = useState<Map<number, string>>(() => new Map());
  const fullRef = useRef(full);
  fullRef.current = full;
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const go = (by: number) => {
    const next = Math.min(frames.length - 1, Math.max(0, index + by));
    if (next !== index) onIndex(next);
  };

  // The shown frame at full size, after a short wait.
  useEffect(() => {
    if (fullRef.current.has(frame.time)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void import('@/utils/frameSheet')
        .then(({ saveFrames }) =>
          saveFrames(
            file,
            [frame.time],
            'jpeg',
            'frame',
            (saved) => {
              if (controller.signal.aborted) return;
              setFull((now) => {
                const next = new Map(now);
                next.set(frame.time, URL.createObjectURL(saved));
                // The oldest go first.
                while (next.size > KEEP_FULL) {
                  const [oldest, url] = next.entries().next().value!;
                  URL.revokeObjectURL(url);
                  next.delete(oldest);
                }
                return next;
              });
            },
            controller.signal,
          ),
        )
        .catch(() => undefined); // The small picture stays.
    }, FULL_DELAY);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [file, frame.time]);

  useEffect(() => () => fullRef.current.forEach((url) => URL.revokeObjectURL(url)), []);

  // Keys: arrows move, Space or Enter picks, Escape closes only the viewer.
  const keys = useRef({ go, index, onTogglePick, onClose });
  keys.current = { go, index, onTogglePick, onClose };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      const actions: Record<string, () => void> = {
        ArrowLeft: () => k.go(-1),
        ArrowRight: () => k.go(1),
        ' ': () => k.onTogglePick(k.index),
        Enter: () => k.onTogglePick(k.index),
        Escape: () => k.onClose(),
      };
      const action = actions[e.key];
      if (!action) return;
      // Before the frame grabber's own keys (its Escape would close everything).
      e.preventDefault();
      e.stopPropagation();
      action();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Frame at ${formatFrameTime(frame.time)}`}
      className="fixed inset-0 z-40 flex flex-col bg-black"
    >
      <header className="flex shrink-0 items-center gap-2 px-3 py-2 sm:px-5">
        <IconButton label="Close" icon={<X />} onClick={onClose} />
        <p className="min-w-0 flex-1 text-sm text-neutral-300 tabular-nums">
          {formatFrameTime(frame.time)}
          <span className="text-neutral-500">
            {' '}
            · {index + 1} / {frames.length}
            {picked.size > 0 && ` · ${picked.size} picked`}
          </span>
        </p>
        <Button
          variant={on ? 'primary' : 'secondary'}
          icon={<Check />}
          onClick={() => onTogglePick(index)}
          aria-pressed={on}
        >
          {on ? 'Picked' : 'Pick'}
        </Button>
      </header>

      <div
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center select-none"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
            go(dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <img
          src={full.get(frame.time) ?? frame.url}
          alt=""
          draggable={false}
          className={cn(
            'max-h-full max-w-full object-contain',
            on && 'outline-4 -outline-offset-4 outline-brand-500',
          )}
        />
        <IconButton
          label="Previous frame"
          icon={<ChevronLeft />}
          disabled={index === 0}
          onClick={() => go(-1)}
          className="absolute top-1/2 left-2 -translate-y-1/2 bg-black/60 text-white hover:bg-black/80 disabled:opacity-30"
        />
        <IconButton
          label="Next frame"
          icon={<ChevronRight />}
          disabled={index === frames.length - 1}
          onClick={() => go(1)}
          className="absolute top-1/2 right-2 -translate-y-1/2 bg-black/60 text-white hover:bg-black/80 disabled:opacity-30"
        />
      </div>

      <footer className="flex shrink-0 items-center justify-center gap-3 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button icon={<ChevronLeft />} disabled={index === 0} onClick={() => go(-1)}>
          Previous
        </Button>
        <Button
          variant={on ? 'primary' : 'secondary'}
          icon={<Check />}
          onClick={() => onTogglePick(index)}
          aria-pressed={on}
          className="min-w-28"
        >
          {on ? 'Picked' : 'Pick'}
        </Button>
        <Button disabled={index === frames.length - 1} onClick={() => go(1)}>
          Next
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </footer>
    </div>
  );
}
