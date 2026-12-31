/**
 * "Every frame": a clip shown as small pictures, one per frame (or a few a second), to
 * pick from. Only the picked ones are then read again at full size and saved. Small
 * pictures for the sheet keep a long part within a phone's memory. Loaded on demand.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, Input, type InputVideoTrack } from 'mediabunny';

/** Most pictures on one sheet. */
export const MAX_SHEET_FRAMES = 1500;
/** Longest side of a sheet picture. */
const THUMB_SIDE = 240;
/**
 * Asked-for times are nudged this much later, so a frame asked for at its own timestamp
 * is never mistaken for the one before it by rounding.
 */
const NUDGE = 1e-4;

export interface SheetFrame {
  /** Seconds into the video: the frame's own timestamp. */
  time: number;
  blob: Blob;
}

export type FrameFormat = 'jpeg' | 'png';

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
};

async function save(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  format: FrameFormat,
  quality: number,
): Promise<Blob> {
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Couldn't save a frame"))),
      type,
      quality,
    ),
  );
}

async function openTrack(file: File): Promise<{ input: Input; track: InputVideoTrack }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    input.dispose();
    throw new Error("This browser can't read that video's picture. Try the latest Chrome");
  }
  return { input, track };
}

/**
 * Small pictures of the frames from `from` to `to` seconds: every frame, or (with
 * `perSecond`) that many a second. `onFrames` gets them in batches as they are made,
 * so the sheet fills while it works. At most MAX_SHEET_FRAMES.
 */
export async function makeSheet(
  file: File,
  from: number,
  to: number,
  perSecond: number | null,
  onFrames: (frames: SheetFrame[], done: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const { input, track } = await openTrack(file);
  try {
    const w = track.displayWidth;
    const h = track.displayHeight;
    const k = Math.min(1, THUMB_SIDE / Math.max(w, h));
    const sink = new CanvasSink(track, {
      width: Math.max(2, Math.round(w * k)),
      height: Math.max(2, Math.round(h * k)),
      fit: 'fill',
      poolSize: 2,
    });
    const first = await track.getFirstTimestamp();
    const frames =
      perSecond === null
        ? sink.canvases(from, to)
        : sink.canvasesAtTimestamps(
            Array.from(
              { length: Math.max(1, Math.floor((to - from) * perSecond + 1e-6)) },
              (_, i) => Math.max(first, from + i / perSecond) + NUDGE,
            ),
          );
    let batch: SheetFrame[] = [];
    let done = 0;
    let last = -Infinity;
    try {
      for await (const frame of frames) {
        throwIfAborted(signal);
        // Two asked-for times can fall on the same frame (more a second than the clip has).
        if (!frame || frame.timestamp <= last) continue;
        last = frame.timestamp;
        batch.push({ time: frame.timestamp, blob: await save(frame.canvas, 'jpeg', 0.8) });
        done++;
        if (batch.length >= 12) {
          onFrames(batch, done);
          batch = [];
        }
        if (done >= MAX_SHEET_FRAMES) break;
      }
    } finally {
      await frames.return(undefined).catch(() => undefined);
    }
    if (batch.length > 0) onFrames(batch, done);
  } finally {
    input.dispose();
  }
}

/**
 * The frames at `times` (seconds, as the sheet gave them) at full size, in time order.
 * `onSaved` gets each file as it is made.
 */
export async function saveFrames(
  file: File,
  times: number[],
  format: FrameFormat,
  baseName: string,
  onSaved: (file: File, done: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const { input, track } = await openTrack(file);
  try {
    const sink = new CanvasSink(track, { poolSize: 1 });
    const sorted = [...times].sort((a, b) => a - b);
    const frames = sink.canvasesAtTimestamps(sorted.map((t) => t + NUDGE));
    const extension = format === 'png' ? 'png' : 'jpg';
    let done = 0;
    try {
      for await (const frame of frames) {
        throwIfAborted(signal);
        const time = sorted[done]!;
        done++;
        if (!frame) continue;
        const blob = await save(frame.canvas, format, 0.95);
        const name = `${baseName}-${timeForName(time)}.${extension}`;
        onSaved(new File([blob], name, { type: blob.type }), done);
      }
    } finally {
      await frames.return(undefined).catch(() => undefined);
    }
  } finally {
    input.dispose();
  }
}

/** 83.5 → "01-23-500" (minutes, seconds, thousandths): names sort in time order. */
export function timeForName(t: number): string {
  const ms = Math.round(Math.max(0, t) * 1000);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(m).padStart(2, '0')}-${String(s).padStart(2, '0')}-${String(ms % 1000).padStart(3, '0')}`;
}
