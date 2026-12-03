import type { AspectRatio } from '@/types';

/** H.264 needs even dimensions. */
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Longest side we ask the encoder for (very wide or tall canvases are scaled down to fit). */
const MAX_LONG_SIDE = 3840;

/**
 * Pixel size of an exported video. `resolution` is the "p" number (720, 1080) and sets the
 * SHORT side, like video sites count it: 1080p is 1920 × 1080 for 16:9 and 1080 × 1920 for 9:16.
 */
export function videoSize(
  resolution: number,
  aspectRatio: AspectRatio,
): { width: number; height: number } {
  const ratio = aspectRatio.width / aspectRatio.height;
  let width = ratio >= 1 ? resolution * ratio : resolution;
  let height = ratio >= 1 ? resolution : resolution / ratio;
  const over = Math.max(width, height) / MAX_LONG_SIDE;
  if (over > 1) {
    width /= over;
    height /= over;
  }
  return { width: even(width), height: even(height) };
}
