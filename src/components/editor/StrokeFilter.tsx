import type { PictureStroke } from '@/types';
import { hasStroke, strokeParams } from '@/utils/pictureEffects';

/**
 * The sticker outline as an SVG filter, the same steps as the download (addStroke):
 * the shape's transparency blurred, cut off at a low level (a linear alpha step), filled
 * with the color, with the picture on top. `unit` is screen pixels per design unit;
 * `width` and `height` are the element's size, to give the filter room around it.
 */
export function StrokeFilter({
  id,
  stroke,
  unit,
  width,
  height,
}: {
  id: string;
  stroke: PictureStroke | undefined;
  unit: number;
  width: number;
  height: number;
}) {
  if (!hasStroke(stroke)) return null;
  const { sigma, slope, intercept, pad } = strokeParams(stroke.width * unit);
  const px = pad / Math.max(1, width);
  const py = pad / Math.max(1, height);
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <filter
        id={id}
        x={-px}
        y={-py}
        width={1 + 2 * px}
        height={1 + 2 * py}
        colorInterpolationFilters="sRGB"
      >
        <feGaussianBlur in="SourceAlpha" stdDeviation={sigma} result="spread" />
        <feComponentTransfer in="spread" result="band">
          <feFuncA type="linear" slope={slope} intercept={intercept} />
        </feComponentTransfer>
        <feFlood floodColor={stroke.color} result="color" />
        <feComposite in="color" in2="band" operator="in" result="outline" />
        <feMerge>
          <feMergeNode in="outline" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </svg>
  );
}
