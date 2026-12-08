/**
 * Sizes for Upscale, kept apart from utils/upscale.ts so the dialog can show them
 * without loading the AI runtime.
 */

/** Longest side of an upscaled picture (same limit as the other picture tools). */
export const MAX_UPSCALE_SIDE = 4096;
/** Longest side the model works on: its 4× result is then at most MAX_UPSCALE_SIDE. */
export const MAX_UPSCALE_INPUT_SIDE = MAX_UPSCALE_SIDE / 4;

/** The size of a `w`×`h` picture made `scale` times larger, within MAX_UPSCALE_SIDE. */
export function upscaledSize(w: number, h: number, scale: number): { w: number; h: number } {
  const k = Math.min(scale, MAX_UPSCALE_SIDE / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Whether `scale` makes the picture noticeably larger (not already at the limit). */
export const canUpscale = (w: number, h: number, scale: number) =>
  upscaledSize(w, h, scale).w > w * 1.15;
