import { useId } from 'react';
import type { StickerAdjust } from '@/types';
import {
  hasDetail,
  hasTone,
  SHARPEN_MAX,
  SHARPEN_RADIUS,
  toneMatrixValues,
} from '@/utils/pictureEffects';

/** An id that's safe inside CSS `url(#…)`. */
export function useToneFilterId(): string {
  return `tone-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * Blurs `input` the way the download does: the blur is made opaque (which divides out
 * the transparent outside, so edge colors stay true), then cut back to the picture's own
 * transparency.
 */
function TrueBlur({ input, radius, result }: { input: string; radius: number; result: string }) {
  return (
    <>
      <feGaussianBlur in={input} stdDeviation={radius} result={`${result}-raw`} />
      <feComponentTransfer in={`${result}-raw`} result={`${result}-opaque`}>
        <feFuncA type="linear" slope="0" intercept="1" />
      </feComponentTransfer>
      <feComposite in={`${result}-opaque`} in2="SourceAlpha" operator="in" result={result} />
    </>
  );
}

/**
 * The SVG filter for what CSS filters can't do: temperature, tint and fade (one color
 * matrix), then blur and sharpness. Same steps as the download (applyAdjust), in sRGB
 * like the CSS filters before it. `unit` is screen pixels per design unit.
 */
export function ToneFilter({
  id,
  adjust,
  unit,
}: {
  id: string;
  adjust: StickerAdjust;
  unit: number;
}) {
  if (!hasTone(adjust) && !hasDetail(adjust)) return null;
  const blur = (adjust.blur ?? 0) * unit;
  const amount = (adjust.sharpen ?? 0) * SHARPEN_MAX;
  let last = 'SourceGraphic';
  const steps = [];
  if (hasTone(adjust)) {
    steps.push(
      <feColorMatrix
        key="tone"
        in={last}
        type="matrix"
        values={toneMatrixValues(adjust)}
        result="tone"
      />,
    );
    last = 'tone';
  }
  if (blur > 0) {
    steps.push(<TrueBlur key="blur" input={last} radius={blur} result="blur" />);
    last = 'blur';
  }
  if (amount > 0) {
    steps.push(<TrueBlur key="soft" input={last} radius={SHARPEN_RADIUS * unit} result="soft" />);
    steps.push(
      <feComposite
        key="sharpen"
        in={last}
        in2="soft"
        operator="arithmetic"
        k1="0"
        k2={1 + amount}
        k3={-amount}
        k4="0"
      />,
    );
  }
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
        {steps}
      </filter>
    </svg>
  );
}
