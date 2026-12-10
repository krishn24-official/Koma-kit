import { useEffect, useRef, useState } from 'react';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useGraphStore } from '@/store/useGraphStore';
import { drawGraph, GRAPH_WIDTH, loadGraphFonts, SHAPE_HEIGHT } from '@/utils/graph';

/** Widest the preview gets. */
const MAX_PREVIEW_WIDTH = 760;

/** The chart maker's main area: the chart as it will be downloaded. */
export function GraphWorkspace() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useContainerSize(boxRef);
  // Bumped when fonts arrive, to draw again with them.
  const [fontsReady, setFontsReady] = useState(0);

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
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || width <= 0) return;
    const scale = (width / GRAPH_WIDTH) * Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(GRAPH_WIDTH * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${(height * width) / GRAPH_WIDTH}px`;
    drawGraph(ctx, data, look, scale);
  }, [data, look, width, height, fontsReady]);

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
    </div>
  );
}
