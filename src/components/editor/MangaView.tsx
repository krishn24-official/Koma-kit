import { useDrag } from '@use-gesture/react';
import { useMemo } from 'react';
import { useEditorStore } from '@/store/useEditorStore';
import type { MangaElement } from '@/types';
import { clamp } from '@/utils/math';
import { hasTail, isBubble, mangaShape, mangaTextStyle } from '@/utils/manga';

/** A manga bubble or effect on screen: the same paths as the download, drawn with SVG. */
export function MangaContent({ manga, unit }: { manga: MangaElement; unit: number }) {
  const w = manga.width * unit;
  const h = manga.height * unit;
  const stroke = manga.strokeWidth * unit;
  const shape = useMemo(() => mangaShape(manga, w, h, stroke), [manga, w, h, stroke]);
  const text = isBubble(manga.kind) ? mangaTextStyle(manga, unit) : null;

  return (
    <div className="relative" style={{ width: w, height: h }}>
      <svg
        width={w}
        height={h}
        className={
          shape.clip ? 'absolute inset-0 overflow-hidden' : 'absolute inset-0 overflow-visible'
        }
        aria-hidden
      >
        {stroke > 0 &&
          shape.strokes.map((d, i) => (
            <path
              key={`s${i}`}
              d={d}
              fill="none"
              stroke={manga.strokeColor}
              strokeWidth={stroke * 2}
              strokeLinejoin="round"
            />
          ))}
        {shape.fills.map((d, i) => (
          <path key={`f${i}`} d={d} fill={manga.fill} />
        ))}
      </svg>
      {text && manga.text && (
        <div
          className="absolute inset-0 flex items-center justify-center text-center whitespace-pre"
          style={{
            fontFamily: `"${text.family}"`,
            fontWeight: text.weight,
            fontSize: text.fontSize,
            lineHeight: `${text.lineHeight}px`,
            color: manga.textColor,
          }}
        >
          {manga.text}
        </div>
      )}
    </div>
  );
}

/**
 * Editor-only: a dot at the tip of a selected bubble's tail; drag it to point the bubble
 * at someone. Rendered inside the element, so it follows its rotation.
 */
export function TailHandle({ manga, unit }: { manga: MangaElement; unit: number }) {
  const bind = useDrag(
    ({ delta: [dx, dy], event }) => {
      event.stopPropagation();
      const current = useEditorStore.getState().elements.find((e) => e.id === manga.id);
      if (current?.type !== 'manga' || !current.tail) return;
      // Screen movement → the element's own (rotated) directions.
      const a = (-current.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      useEditorStore.getState().updateElement(manga.id, {
        tail: {
          x: clamp(current.tail.x + lx / (current.width * unit), -1.5, 1.5),
          y: clamp(current.tail.y + ly / (current.height * unit), -1.5, 1.5),
        },
      });
    },
    { pointer: { capture: true } },
  );

  if (!manga.tail || !hasTail(manga.kind)) return null;
  const w = manga.width * unit;
  const h = manga.height * unit;
  return (
    <div
      {...bind()}
      role="slider"
      aria-label="Drag to point the tail"
      aria-valuenow={0}
      className="absolute z-10 flex size-9 -translate-x-1/2 -translate-y-1/2 cursor-crosshair touch-none items-center justify-center"
      style={{ left: w / 2 + manga.tail.x * w, top: h / 2 + manga.tail.y * h }}
    >
      <span className="size-4 rounded-full border-2 border-white bg-sky-500 shadow" />
    </div>
  );
}

/** Small picture of a kind, for the Add buttons. */
export function MangaIcon({ manga }: { manga: MangaElement }) {
  const size = 40;
  // Fit the shape (and its tail) in the icon: scale the element down to about 26 px wide.
  const unit = 26 / Math.max(manga.width, manga.height);
  const w = manga.width * unit;
  const h = manga.height * unit;
  const shape = mangaShape(manga, w, h, 1.2);
  const line = manga.kind === 'speed' || manga.kind === 'focus';
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-(size - w) / 2} ${-(size - h) / 2} ${size} ${size}`}
      aria-hidden
    >
      {!line &&
        shape.strokes.map((d, i) => (
          <path key={`s${i}`} d={d} fill="none" stroke="currentColor" strokeWidth={2.4} />
        ))}
      {shape.fills.map((d, i) => (
        <path key={`f${i}`} d={d} className={line ? 'fill-current' : 'fill-neutral-900'} />
      ))}
    </svg>
  );
}
