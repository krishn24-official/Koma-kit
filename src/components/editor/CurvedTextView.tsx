import { useEffect, useId, useState } from 'react';
import type { TextElement } from '@/types';
import { gradientLine, hexToRgba } from '@/utils/background';
import { layoutCurvedText } from '@/utils/curvedText';
import { textMotions } from '@/utils/textMotion';
import { getTextRenderStyle, textBoxRadius } from '@/utils/textStyle';

/** Re-renders once the font is loaded: letters are placed from measured widths. */
function useFontReady(cssFont: string, text: string): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (!('fonts' in document)) return;
    document.fonts
      .load(cssFont, text || 'A')
      .then(() => {
        if (!cancelled) setVersion((v) => v + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [cssFont, text]);
  return version;
}

/**
 * Curved text on screen: an SVG with each letter placed and turned from the same layout
 * as the download (utils/curvedText). Outlines (with the shadow) go under all letters,
 * the gradient spans the whole text, and the box sits behind it.
 */
export function CurvedTextView({
  text,
  unit,
  time = null,
}: {
  text: TextElement;
  unit: number;
  /** Timeline time for animated letters, or null to show them at rest. */
  time?: number | null;
}) {
  const s = getTextRenderStyle(text, unit);
  useFontReady(s.cssFont, text.text);
  const gradientId = `curve-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const layout = layoutCurvedText(text, s);
  const { moves, active } = textMotions(
    text,
    layout.letters,
    time ?? 0,
    s.fontSize,
    time !== null,
  );
  const { left, top, width, height, inner } = layout;
  const shadow = s.shadow
    ? `drop-shadow(0 ${s.shadow.offsetY}px ${s.shadow.blur}px ${s.shadow.color})`
    : undefined;
  const font = {
    fontFamily: `"${s.font.family}"`,
    fontWeight: s.font.weight,
    fontSize: s.fontSize,
  };
  /** The word being said gets its own color (only where letters are filled with `fill`). */
  const letters = (fill = false) =>
    layout.letters.map((l, i) => {
      const m = moves?.[i];
      return (
        <text
          key={i}
          fill={fill && l.word === active ? text.spoken?.color : undefined}
          x={0}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          opacity={m && m.opacity < 1 ? m.opacity : undefined}
          transform={
            `translate(${l.x - left + (m?.dx ?? 0)} ${l.y - top + (m?.dy ?? 0)}) ` +
            `rotate(${((l.angle + (m?.rotate ?? 0)) * 180) / Math.PI})` +
            (m && m.scale !== 1 ? ` scale(${m.scale})` : '')
          }
        >
          {l.ch}
        </text>
      );
    });
  const line = text.gradient ? gradientLine(inner, text.gradient.angle) : null;

  return (
    <svg
      width={width}
      height={height}
      className="block overflow-visible"
      style={{ ...font, whiteSpace: 'pre' }}
      aria-label={text.text}
    >
      {text.gradient && line && (
        <defs>
          <linearGradient
            id={gradientId}
            gradientUnits="userSpaceOnUse"
            x1={inner.left - left + line.x0}
            y1={inner.top - top + line.y0}
            x2={inner.left - left + line.x1}
            y2={inner.top - top + line.y1}
          >
            <stop offset="0" stopColor={text.gradient.from} />
            <stop offset="1" stopColor={text.gradient.to} />
          </linearGradient>
        </defs>
      )}
      {text.box && (
        <rect
          width={width}
          height={height}
          rx={textBoxRadius(text, width, height)}
          fill={hexToRgba(text.box.color, text.box.opacity)}
        />
      )}
      {s.outline > 0 && (
        <g
          style={{ filter: shadow }}
          fill="none"
          stroke={text.strokeColor}
          strokeWidth={s.outline * 2}
          strokeLinejoin="round"
        >
          {letters()}
        </g>
      )}
      {text.gradient ? (
        // A gradient on a turned letter would follow the letter's own turn, so one
        // gradient covers the whole text and the letters cut it out (as in the download).
        <>
          <mask id={`${gradientId}-letters`} maskUnits="userSpaceOnUse">
            <g fill="#fff">{letters()}</g>
          </mask>
          <g style={{ filter: s.outline > 0 ? undefined : shadow }}>
            <rect
              width={width}
              height={height}
              fill={`url(#${gradientId})`}
              mask={`url(#${gradientId}-letters)`}
            />
          </g>
        </>
      ) : (
        <g style={{ filter: s.outline > 0 ? undefined : shadow }} fill={text.color}>
          {letters(true)}
        </g>
      )}
    </svg>
  );
}
