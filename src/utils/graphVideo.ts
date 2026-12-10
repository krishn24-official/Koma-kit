/** The bar chart race as an MP4, loaded on demand. */
import {
  drawGraph,
  GRAPH_WIDTH,
  loadGraphFonts,
  raceDuration,
  raceStepAt,
  SHAPE_HEIGHT,
  type GraphData,
  type GraphLook,
} from './graph';

const FPS = 30;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Video size whose short side is `resolution` (1080: 1080 × 1080, 1080 × 1350, 1920 × 1080). */
export function raceVideoSize(look: GraphLook, resolution: number) {
  const base = SHAPE_HEIGHT[look.shape];
  let scale = resolution / Math.min(GRAPH_WIDTH, base);
  const height = even(base * scale);
  if (look.shape !== 'wide') return { scale, width: even(GRAPH_WIDTH * scale), height };
  // Exactly 16:9 (1920 × 1080): the layout is a hair shorter, so less than a pixel is cut.
  const width = even((height * 16) / 9);
  scale = width / GRAPH_WIDTH;
  return { scale, width, height };
}

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
};

/** Makes the race video. `onProgress` gets 0–1. */
export async function exportRace(
  data: GraphData,
  look: GraphLook,
  resolution: number,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH } =
    await import('mediabunny');
  await loadGraphFonts(look);

  // The largest size up to `resolution` this browser can encode.
  let size = raceVideoSize(look, resolution);
  for (let r = resolution; ; r = Math.round(r * 0.8)) {
    size = raceVideoSize(look, r);
    const { width, height } = size;
    if (await canEncodeVideo('avc', { width, height, bitrate: QUALITY_HIGH })) break;
    if (r <= 360) throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: FPS });

  try {
    await output.start();
    const frames = Math.ceil(raceDuration(data, look) * FPS);
    for (let f = 0; f < frames; f++) {
      throwIfAborted(signal);
      const seconds = f / FPS;
      drawGraph(ctx, data, look, size.scale, raceStepAt(seconds, data, look));
      await source.add(seconds, 1 / FPS);
      onProgress((f + 1) / frames);
    }
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    canvas.width = canvas.height = 0;
  }
}
