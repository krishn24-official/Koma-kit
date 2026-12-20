/**
 * A chart as a carousel: its items (the bars, columns or points along the bottom, or a
 * top table's rows) shared out over slides, a few per slide, to swipe through on
 * Instagram or X. Every slide keeps the whole chart's order, scale, totals and places,
 * so slide 2 carries on from slide 1.
 */
import {
  type GraphData,
  type GraphLook,
  type GraphType,
  THEMES,
  prepare,
  readsAsIs,
  stillAcross,
  turned,
} from './core';
import { tableItems } from './table';

/** Instagram and X both take up to 20 pictures in one post. */
export const MAX_CHART_SLIDES = 20;

/** Charts whose items can be shared out over slides. */
export const SLIDE_TYPES: readonly GraphType[] = ['bar', 'column', 'line', 'table'];

export const canSlide = (type: GraphType) => SLIDE_TYPES.includes(type);

/** How many items the whole chart has along the bottom (or rows in a top table). */
export function slideItemCount(data: GraphData, look: GraphLook): number {
  if (!canSlide(look.type)) return 0;
  if (look.type === 'table') return tableItems(data, look).length;
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;
  return prepare(still, look, THEMES[look.theme]).labels.length;
}

/**
 * Items per slide: `wanted`, raised when there would be more than 20 slides. The items
 * are shared out evenly (25 at 10 a slide: 9, 8, 8), so the last slide isn't nearly empty.
 */
export function slideWindows(count: number, wanted: number): Array<{ from: number; to: number }> {
  if (count <= 0) return [];
  const per = Math.max(1, Math.round(wanted), Math.ceil(count / MAX_CHART_SLIDES));
  const slides = Math.ceil(count / per);
  const base = Math.floor(count / slides);
  const extra = count % slides;
  const windows: Array<{ from: number; to: number }> = [];
  let from = 0;
  for (let i = 0; i < slides; i++) {
    const to = from + base + (i < extra ? 1 : 0);
    windows.push({ from, to });
    from = to;
  }
  return windows;
}

export interface ChartSlide {
  data: GraphData;
  look: GraphLook;
}

/**
 * The chart's slides. Numbered: "1/3" after the subtitle, so people know to swipe.
 * A table shows all its rows over the slides (not only its first `barsShown`).
 */
export function chartSlides(
  data: GraphData,
  look: GraphLook,
  perSlide: number,
  numbered: boolean,
): ChartSlide[] {
  const windows = slideWindows(slideItemCount(data, look), perSlide);
  return windows.map((slide, i) => {
    const count = `${i + 1}/${windows.length}`;
    const subtitle = look.subtitle.trim();
    return {
      data: { ...data, slide },
      look: numbered ? { ...look, subtitle: subtitle ? `${subtitle} · ${count}` : count } : look,
    };
  });
}
