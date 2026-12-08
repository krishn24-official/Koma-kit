/**
 * Size estimate for a GIF of the design (loaded on demand): a few frames are drawn
 * exactly as the GIF export draws them, then encoded.
 */
import type { AspectRatio } from '@/types';
import { estimateGifBytes, type GifQuality } from './gifSize';
import { renderStill, type TemplateSnapshot } from './renderToCanvas';
import { videoSize } from './videoSize';

export async function estimateDesignGif(
  snapshot: TemplateSnapshot,
  range: { from: number; to: number },
  quality: GifQuality,
  aspectRatio: AspectRatio,
  signal?: AbortSignal,
): Promise<number> {
  const size = videoSize(quality.resolution, aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  try {
    return await estimateGifBytes(
      range.to - range.from,
      quality,
      size,
      async (time) => {
        const frame = await renderStill(
          snapshot,
          size.width / aspectRatio.width,
          range.from + time,
          true,
        );
        ctx.drawImage(frame, 0, 0, size.width, size.height);
        return ctx.getImageData(0, 0, size.width, size.height).data;
      },
      signal,
    );
  } finally {
    canvas.width = canvas.height = 0;
  }
}
