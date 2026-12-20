import type { CanvasStyle } from '@/types';
import { blurMargin } from '@/utils/background';

interface CanvasBackgroundProps {
  style: CanvasStyle;
  /** Preview pixels per design unit. */
  unit: number;
}

/**
 * Picture background in the editor (filling the canvas or shown whole, blurred and dimmed). Solid colors and gradients
 * are plain CSS on the canvas element itself. The export draws the same thing in
 * utils/background.ts.
 */
export function CanvasBackground({ style, unit }: CanvasBackgroundProps) {
  const image = style.backgroundImage;
  if (style.backgroundType !== 'image' || !image) return null;

  const blur = style.backgroundBlur * unit;
  const margin = blurMargin(blur);
  const fit = style.backgroundFit ?? 'cover';
  const url = `url("${image.src}")`;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {fit !== 'contain' && (
        <div
          className="absolute bg-cover bg-center"
          style={{
            inset: -margin,
            backgroundImage: url,
            filter: blur > 0 ? `blur(${blur}px)` : undefined,
          }}
        />
      )}
      {fit !== 'cover' && (
        <div
          className="absolute inset-0 bg-contain bg-center bg-no-repeat"
          style={{
            backgroundImage: url,
            filter: fit === 'contain' && blur > 0 ? `blur(${blur}px)` : undefined,
          }}
        />
      )}
      {style.backgroundDim > 0 && (
        <div
          className="absolute inset-0"
          style={{ backgroundColor: `rgba(0, 0, 0, ${style.backgroundDim})` }}
        />
      )}
    </div>
  );
}
