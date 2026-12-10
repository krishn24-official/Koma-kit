import { Pause, Play, Redo2, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useGraphStore } from '@/store/useGraphStore';
import {
  drawGraph,
  GRAPH_WIDTH,
  graphPictureUrls,
  loadGraphFonts,
  loadGraphPictures,
  SHAPE_HEIGHT,
  videoDuration,
  type GraphPictures,
} from '@/utils/graph';

/** Widest the preview gets. */
const MAX_PREVIEW_WIDTH = 760;

/** The chart maker's main area: the chart as it will be downloaded, and its video playing. */
export function GraphWorkspace() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useContainerSize(boxRef);
  // Bumped when fonts arrive, to draw again with them.
  const [fontsReady, setFontsReady] = useState(0);
  const [pictures, setPictures] = useState<GraphPictures>(() => new Map());
  // Only a change of the pictures themselves loads them again.
  // A map also waits for its country outlines.
  const pictureKey = graphPictureUrls(data, look).join('\n') + (look.type === 'map' ? '\nmap' : '');

  const duration = videoDuration(data, look);
  // Seconds into the video (null: the finished chart, as the picture shows).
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

  useEffect(() => {
    let alive = true;
    void loadGraphPictures(useGraphStore.getState().data, useGraphStore.getState().look).then(
      (p) => alive && setPictures(p),
    );
    return () => {
      alive = false;
    };
  }, [pictureKey]);

  // Any change shows the finished chart again (a half-grown one would be confusing to edit).
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    if (!playingRef.current) setSeconds(null);
  }, [data, look]);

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
    drawGraph(ctx, data, look, scale, seconds === null ? undefined : at, pictures);
  }, [data, look, width, height, fontsReady, seconds, at, pictures]);

  const canUndo = useGraphStore((s) => s.past.length > 0);
  const canRedo = useGraphStore((s) => s.future.length > 0);
  // Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y), except while typing, where the box's own undo works.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) useGraphStore.getState().undo();
      else if ((key === 'z' && e.shiftKey) || key === 'y') useGraphStore.getState().redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Played to the end (the finished chart before any playing offers Play, not Replay).
  const ended = seconds !== null && at >= duration;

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
      <div className="mx-auto mt-3 flex w-full max-w-xl shrink-0 items-center gap-2">
        <IconButton
          label="Undo"
          icon={<Undo2 />}
          disabled={!canUndo}
          onClick={() => useGraphStore.getState().undo()}
          className="disabled:opacity-30"
        />
        <IconButton
          label="Redo"
          icon={<Redo2 />}
          disabled={!canRedo}
          onClick={() => useGraphStore.getState().redo()}
          className="disabled:opacity-30"
        />
        <span className="h-5 w-px shrink-0 bg-neutral-800" aria-hidden />
        <IconButton
          label={playing ? 'Pause' : ended ? 'Play the video again' : 'Play the video'}
          icon={playing ? <Pause /> : ended ? <RotateCcw /> : <Play />}
          onClick={togglePlay}
        />
        <input
          type="range"
          aria-label="Time in the video"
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
    </div>
  );
}
