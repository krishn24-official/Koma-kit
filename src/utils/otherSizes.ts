/** The open design in other platform sizes (see the Download window's "Other sizes"). */
import { fromPreset, PLATFORM_PRESETS, toDesignSize } from '@/constants/canvasSizes';
import type { CanvasPreset } from '@/types';
import { sanitizeFileName } from './download';
import type { TemplateSnapshot } from './renderToCanvas';

/** The design drawn in another size (same boxes, texts and stickers). */
export const inSize = (snapshot: TemplateSnapshot, preset: CanvasPreset): TemplateSnapshot => ({
  ...snapshot,
  aspectRatio: toDesignSize(fromPreset(preset)),
});

/** "my-design-x-header.png" */
export const sizeFileName = (base: string, preset: CanvasPreset, ext: 'png' | 'jpg') =>
  `${sanitizeFileName(base)}-${preset.id}.${ext}`;

/** Sizes that differ from the open design's. */
export function otherPresets(width: number, height: number): CanvasPreset[] {
  const seen = new Set([`${width}x${height}`]);
  return PLATFORM_PRESETS.filter((p) => {
    const key = `${p.width}x${p.height}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
