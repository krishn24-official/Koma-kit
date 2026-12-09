/**
 * Anime screenshot captions: screenshots stacked into one picture, each with its line of
 * subtitles. "Strips" shows the first screenshot whole and only the subtitle strip
 * (the bottom part) of the rest, like the classic anime caption memes; "Full" stacks
 * every screenshot whole.
 */
import { DEFAULT_STYLE, TEXT_LINE_HEIGHT } from '@/constants/editor';
import { DESIGN_WIDTH, MAX_RATIO } from '@/constants/canvasSizes';
import { createText } from '@/constants/elements';
import type { CanvasElement, CellMedia, LayoutNode } from '@/types';
import { isCjk } from '@/utils/animeNews';
import { cell, split } from '@/utils/layoutTree';
import { afterPicturesAdded } from './faceActions';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export type CaptionLayout = 'strips' | 'full';
export type CaptionColor = 'white' | 'yellow';

export interface CaptionShot {
  media: CellMedia;
  caption: string;
}

/** Share of a screenshot's height kept for each strip after the first. */
const STRIP = 0.24;
/** Picture width in pixels when exported. */
const EXPORT_WIDTH = 1080;

export const CAPTION_COLORS: Record<CaptionColor, string> = {
  white: '#ffffff',
  yellow: '#ffe14d',
};

/** Height ÷ width of the screenshots (the first one's; 16:9 if it has none). */
const shapeOf = (shots: CaptionShot[]) => {
  const first = shots[0]?.media;
  return first && first.naturalWidth > 0 ? first.naturalHeight / first.naturalWidth : 9 / 16;
};

/** Each screenshot's height, as a share of one whole screenshot. */
const heightsOf = (count: number, layout: CaptionLayout) =>
  Array.from({ length: count }, (_, i) => (layout === 'full' || i === 0 ? 1 : STRIP));

/** The most screenshots that fit (the picture can be at most 4 times as tall as wide). */
export function mostShots(shots: CaptionShot[], layout: CaptionLayout): number {
  const shape = shapeOf(shots);
  const per = layout === 'full' ? shape : shape * STRIP;
  const first = shape;
  return Math.max(1, 1 + Math.floor((MAX_RATIO - first) / per + 1e-6));
}

/** Breaks a caption into at most two lines of about `perLine` letters. */
function lines(text: string, perLine: number): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if ([...clean].length <= perLine) return [clean];
  if (isCjk(clean)) {
    const letters = [...clean];
    const half = Math.ceil(letters.length / 2);
    return [letters.slice(0, half).join(''), letters.slice(half).join('')];
  }
  // Split at the space nearest the middle, so the two lines are about as long.
  const middle = clean.length / 2;
  let best = -1;
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === ' ' && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i;
  }
  return best < 0 ? [clean] : [clean.slice(0, best), clean.slice(best + 1)];
}

/**
 * Replaces the design with the screenshots and their captions. Captions are ordinary
 * texts (edit, move or restyle them like any), and Undo brings the old design back.
 */
export function makeCaptionPicture(
  shots: CaptionShot[],
  layout: CaptionLayout,
  color: CaptionColor,
): void {
  const count = Math.min(shots.length, mostShots(shots, layout));
  const used = shots.slice(0, count);
  const shape = shapeOf(used);
  const heights = heightsOf(count, layout);
  const total = heights.reduce((a, b) => a + b, 0);
  const W = DESIGN_WIDTH;
  const H = W * shape * total;

  const root: LayoutNode =
    count === 1
      ? cell(0)
      : split(
          'vertical',
          used.map((_, i) => cell(i)),
          heights.map((h) => h / total),
        );

  const cells: Record<number, CellMedia[]> = {};
  used.forEach((shot, i) => {
    const strip = heights[i]! < 1;
    cells[i] = [
      {
        ...shot.media,
        // A strip shows the bottom of its screenshot, where the subtitles are.
        crop: strip ? { x: 0, y: 1 - STRIP, w: 1, h: STRIP } : { x: 0, y: 0, w: 1, h: 1 },
      },
    ];
  });

  // Subtitles: the same size on every screenshot, near the bottom of each.
  const frameH = W * shape;
  const size = Math.round(Math.min(frameH * 0.085, 64));
  const elements: CanvasElement[] = [];
  let top = 0;
  used.forEach((shot, i) => {
    const boxH = frameH * heights[i]!;
    const text = shot.caption.trim();
    if (text) {
      const cjk = isCjk(text);
      // Smaller words when two lines wouldn't fit a strip with room around them.
      let fontSize = size;
      let textLines: string[] = [];
      for (; fontSize >= size * 0.6; fontSize -= 2) {
        textLines = lines(text, Math.floor((W * 0.9) / (fontSize * (cjk ? 1 : 0.55))));
        if (textLines.length * fontSize * TEXT_LINE_HEIGHT <= boxH * 0.78) break;
      }
      const blockH = textLines.length * fontSize * TEXT_LINE_HEIGHT;
      // In a strip the words fill its middle; on a whole screenshot they sit low.
      const centre =
        heights[i]! < 1
          ? top + boxH / 2
          : top + boxH - Math.max(boxH * 0.06, size * 0.5) - blockH / 2;
      elements.push(
        createText({
          text: textLines.join('\n'),
          fontId: cjk ? 'noto-sans-jp' : 'inter',
          fontSize,
          align: 'center',
          color: CAPTION_COLORS[color],
          strokeColor: '#000000',
          strokeWidth: 9,
          shadow: true,
          x: 0.5,
          y: centre / H,
        }),
      );
    }
    top += boxH;
  });

  useEditorStore.getState().loadTemplate({
    canvasSize: {
      presetId: null,
      width: EXPORT_WIDTH,
      height: Math.round(EXPORT_WIDTH * shape * total),
      exact: false,
    },
    layoutRoot: root,
    presetId: null,
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: '#000000' },
    boxFades: {},
    cells,
    elements,
  });
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
  void afterPicturesAdded(used.map((s) => s.media.id));
}
