/**
 * Preview pieces of the anime entrances (see utils/animeFx): the bright line along a
 * slash's cut and the speed lines behind a dashing part. Both sit inside the part's
 * box and are drawn from the same numbers as the download.
 */
import {
  SLASH_LINE,
  slashEdge,
  slashLineAlpha,
  STAR_PATH,
  starScale,
  STARS,
  STREAK_LINE,
  STREAKS,
} from '@/utils/animeFx';

/** The glowing line along the slash's cut, over the part's box. */
export function SlashLine({ wipe, unit }: { wipe: number; unit: number }) {
  const alpha = slashLineAlpha(wipe);
  if (alpha <= 0) return null;
  const [[x0, y0], [x1, y1]] = slashEdge(wipe);
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      style={{ opacity: alpha, filter: `drop-shadow(0 0 ${SLASH_LINE * unit}px #fff)` }}
    >
      <line
        x1={x0}
        y1={y0}
        x2={x1}
        y2={y1}
        stroke="#fff"
        strokeWidth={SLASH_LINE * unit}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Speed lines trailing to the right of the part's box. `canvasWidth` in pixels. */
export function SpeedLines({
  streak,
  canvasWidth,
  unit,
}: {
  streak: number;
  canvasWidth: number;
  unit: number;
}) {
  if (streak <= 0) return null;
  const thick = STREAK_LINE * unit;
  const strength = 0.85 * Math.min(1, streak * 2);
  return (
    <div aria-hidden className="pointer-events-none absolute top-0 left-full h-full">
      {STREAKS.map((line) => (
        <div
          key={line.y}
          className="absolute"
          style={{
            left: line.gap * canvasWidth,
            top: `calc(${line.y * 100}% - ${thick / 2}px)`,
            width: line.length * streak * canvasWidth,
            height: thick,
            background: `linear-gradient(to right, rgba(255,255,255,${strength}), rgba(255,255,255,0))`,
          }}
        />
      ))}
    </div>
  );
}

/** Sparkle: twinkling stars around the part's box, from the same list as the download. */
export function Stars({ p, unit }: { p: number; unit: number }) {
  if (p >= 1) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {STARS.map((star) => {
        const s = starScale(star.at, p);
        if (s <= 0) return null;
        const side = star.size * unit;
        return (
          <svg
            key={star.at}
            viewBox="-1 -1 2 2"
            className="absolute overflow-visible"
            style={{
              left: `${star.x * 100}%`,
              top: `${star.y * 100}%`,
              width: side,
              height: side,
              transform: `translate(-50%, -50%) rotate(${star.at * 2}rad) scale(${s})`,
              filter: `drop-shadow(0 0 ${side * 0.4 * s}px rgba(255, 240, 180, 0.95))`,
            }}
          >
            <path d={STAR_PATH} fill="#fff" />
          </svg>
        );
      })}
    </div>
  );
}
