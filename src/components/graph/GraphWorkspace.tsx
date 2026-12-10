import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useGraphStore } from '@/store/useGraphStore';
import {
  drawGraph,
  GRAPH_WIDTH,
  loadGraphFonts,
  raceDuration,
  raceStepAt,
  SHAPE_HEIGHT,
} from '@/utils/graph';

/** Widest the preview gets. */
const MAX_PREVIEW_WIDTH = 760;

/** The chart maker's main area: the chart as it will be downloaded (a race plays). */
export function GraphWorkspace() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useContainerSize(boxRef);
  // Bumped when fonts arrive, to draw again with them.
  const [fontsReady, setFontsReady] = useState(0);

  const race = look.type === 'race';
  const duration = raceDuration(data, look);
  // Race: seconds into the video (null: its end, as the still picture shows).
  const [seconds, setSeconds] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const at = Math.min(seconds ?? duration, duration);
  const startRef = useRef(0);

  const height = SHAPE_HEIGHT[look.shape];
  // Fits both the width and the height of the area.
  const width = Math.max(
    0,
    Math.min(
      MAX_PREVIEW_WIDTH,
      box.width,
      box.height > 0 ? (box.height * GRAPH_WIDTH) / height : Infinity,
    ),
  );

  useEffect(() => {
    let alive = true;
    void loadGraphFonts(look).then(() => alive && setFontsReady((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [look]);

  // Leaving the race stops it.
  useEffect(() => {
    if (!race) {
      setPlaying(false);
      setSeconds(null);
    }
  }, [race]);

  useEffect(() => {
    if (!playing) return;
    const from = performance.now() - startRef.current * 1000;
    let frame = 0;
    const tick = (now: number) => {
      const s = (now - from) / 1000;
      if (s >= duration) {
        setSeconds(duration);
        setPlaying(false);
        return;
      }
      setSeconds(s);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || width <= 0) return;
    const scale = (width / GRAPH_WIDTH) * Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(GRAPH_WIDTH * scale);
    const h = Math.round(height * scale);
    // Resizing clears and reallocates the canvas: only when the size changes, not every frame.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${(height * width) / GRAPH_WIDTH}px`;
    drawGraph(ctx, data, look, scale, race ? raceStepAt(at, data, look) : undefined);
  }, [data, look, width, height, fontsReady, race, at]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    startRef.current = at >= duration ? 0 : at;
    setSeconds(startRef.current);
    setPlaying(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-6">
      {/* The canvas sits on top, so its size never changes the measured area. */}
      <div ref={boxRef} className="relative min-h-0 min-w-0 flex-1">
        <div className="absolute inset-0 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`${look.title || 'Chart'}: ${data.rows
              .map((r) => `${r.label} ${r.values.join(', ')}`)
              .join('; ')}`}
            className="block rounded-lg shadow-2xl"
          />
        </div>
      </div>
      {race && (
        <div className="mx-auto mt-3 flex w-full max-w-xl shrink-0 items-center gap-2">
          <IconButton
            label={playing ? 'Pause' : at >= duration ? 'Play again' : 'Play'}
            icon={playing ? <Pause /> : at >= duration ? <RotateCcw /> : <Play />}
            onClick={togglePlay}
          />
          <input
            type="range"
            aria-label="Time in the race"
            min={0}
            max={duration}
            step={0.01}
            value={at}
            onChange={(e) => {
              setPlaying(false);
              setSeconds(Number(e.target.value));
            }}
            className="min-w-0 flex-1 accent-brand-500"
          />
          <span className="w-20 shrink-0 text-right text-xs text-neutral-400 tabular-nums">
            {at.toFixed(1)} / {duration.toFixed(1)} s
          </span>
        </div>
      )}
    </div>
  );
}
