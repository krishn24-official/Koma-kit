import { useId, useMemo } from 'react';
import type { ShapeElement } from '@/types';
import { TRACK_OPACITY, dashPattern, isLineKind, shapeBox, shapePaths } from '@/utils/shapes';

/** An arrow, line, box or circle on screen: the same paths as the download, drawn with SVG. */
export function ShapeContent({
  shape,
  unit,
  filled = 1,
}: {
  shape: ShapeElement;
  unit: number;
  /** For a progress bar: how far it's filled (0–1). */
  filled?: number;
}) {
  const box = shapeBox(shape);
  const w = box.width * unit;
  const h = box.height * unit;
  const s = shape.strokeWidth * unit;
  const paths = useMemo(() => shapePaths(shape, w, h, s), [shape, w, h, s]);
  const clipId = `bar${useId().replace(/[^\w-]/g, '')}`;

  return (
    <div className="relative" style={{ width: w, height: h }}>
      {/* Thin lines get a finger-sized area to grab (it doesn't change their size). */}
      {isLineKind(shape.kind) && (
        <div className="absolute" style={{ inset: `${-Math.max(0, (44 - h) / 2)}px -8px` }} />
      )}
      <svg width={w} height={h} className="block overflow-visible" aria-hidden>
        {paths.fill && shape.fill && (
          <path
            d={paths.fill}
            fill={shape.fill}
            fillOpacity={shape.progress ? TRACK_OPACITY : undefined}
          />
        )}
        {shape.progress && paths.fill && (
          <>
            <clipPath id={clipId}>
              <path d={paths.fill} />
            </clipPath>
            <rect
              width={w * filled}
              height={h}
              fill={shape.color}
              clipPath={`url(#${clipId})`}
            />
          </>
        )}
        {s > 0 && (
          <path
            d={paths.stroke}
            fill="none"
            stroke={shape.color}
            strokeWidth={s}
            strokeLinecap={paths.roundCaps ? 'round' : 'butt'}
            strokeLinejoin="round"
            strokeDasharray={shape.dashed ? dashPattern(s).join(' ') : undefined}
          />
        )}
        {paths.head && <path d={paths.head} fill={shape.color} />}
      </svg>
    </div>
  );
}
