import { useId } from 'react';
import type { StickerAdjust } from '@/types';
import { hasTone, toneMatrixValues } from '@/utils/pictureEffects';

/** An id that's safe inside CSS `url(#…)`. */
export function useToneFilterId(): string {
  return `tone-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * The SVG filter for temperature, tint and fade (CSS has no filter function for them).
 * Same math as the download (applyAdjust), in sRGB like the CSS filters before it.
 */
export function ToneFilter({ id, adjust }: { id: string; adjust: StickerAdjust }) {
  if (!hasTone(adjust)) return null;
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={toneMatrixValues(adjust)} />
      </filter>
    </svg>
  );
}
