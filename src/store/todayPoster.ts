import { toDesignSize } from '@/constants/canvasSizes';
import { createText } from '@/constants/elements';
import { LAYOUTS } from '@/constants/layouts';
import type { CellMedia, PixelRect, TextBox, TextElement } from '@/types';
import { caption, dayLabel, posterTitle, singleDetail, type TodayItem } from '@/utils/animeToday';
import { getCellRects } from '@/utils/layoutMath';
import { resolveLayout } from '@/utils/layoutTree';
import { readMediaFile } from '@/utils/media';
import { evenGrids, rankLayouts } from '@/utils/smartLayout';
import { afterPicturesAdded } from './faceActions';
import { kitTextPatch } from './styleKitActions';
import { useEditorStore } from './useEditorStore';
import { useStyleKitStore } from './useStyleKitStore';

/** More than this and the names get too small to read. */
export const MAX_PICKS = 12;

/** Downloads a picture as a file the editor can use. */
async function download(item: TodayItem): Promise<CellMedia> {
  // The list's small picture may be the same file, cached without the header that lets
  // the page use it: then ask the server again.
  const response = await fetch(item.image).catch(() => fetch(item.image, { cache: 'reload' }));
  if (!response.ok) throw new Error(`${response.status}`);
  const blob = await response.blob();
  const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
  const name = item.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'picture';
  const media = await readMediaFile(new File([blob], `${name}.${ext}`, { type: blob.type }));
  return { ...media, fileName: item.name };
}

/** A font size that fits the longest line of `text` in `width` (about 0.6 em a letter). */
function fitSize(text: string, width: number, max: number, min: number): number {
  const longest = Math.max(...text.split('\n').map((line) => [...line].length), 1);
  return Math.round(Math.max(min, Math.min(max, (width * 0.9) / (longest * 0.6))));
}

/** Breaks a long name into two lines near the middle (at a space). */
function wrap(line: string, max: number): string {
  if ([...line].length <= max) return line;
  const middle = line.length / 2;
  let best = -1;
  for (let i = line.indexOf(' '); i >= 0; i = line.indexOf(' ', i + 1)) {
    if (best < 0 || Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  }
  return best < 0 ? line : `${line.slice(0, best)}\n${line.slice(best + 1)}`;
}

/** A dark band behind the text (the kit's accent if there is a kit), so it reads on any picture. */
function band(opacity: number): TextBox {
  const kit = useStyleKitStore.getState().kit;
  return { color: kit?.accent ?? '#000000', opacity, padding: 0.3, roundness: 0.25 };
}

function text(
  content: string,
  x: number,
  y: number,
  fontSize: number,
  extra: Partial<TextElement> = {},
) {
  return createText({
    ...kitTextPatch(),
    text: content,
    fontSize,
    strokeWidth: 0,
    shadow: true,
    x,
    y,
    ...extra,
  });
}

export interface PosterResult {
  /** Picks whose picture couldn't be loaded (left out). */
  failed: TodayItem[];
}

/**
 * Replaces the design with a poster of `picks`: one picks makes a single picture with
 * a title, its name and what day it is; more make a grid (the layout that cuts the
 * pictures least) with a name on each and a title on top. The canvas size and style
 * stay; Undo brings the old design back.
 */
export async function makeTodayPoster(picks: TodayItem[]): Promise<PosterResult> {
  const results = await Promise.allSettled(picks.map(download));
  const loaded: { item: TodayItem; media: CellMedia }[] = [];
  const failed: TodayItem[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') loaded.push({ item: picks[i]!, media: r.value });
    else failed.push(picks[i]!);
  });
  if (loaded.length === 0) return { failed };

  const s = useEditorStore.getState();
  const design = toDesignSize(s.canvasSize);
  const day = dayLabel();
  const shapes = loaded.map(({ media }) => media.naturalWidth / Math.max(1, media.naturalHeight));
  const title = posterTitle(loaded.map((l) => l.item));

  const n = loaded.length;
  const candidates = [...LAYOUTS, ...evenGrids(n)];
  const fit = rankLayouts(shapes, design, s.style, candidates)[0]!;
  const cells: Record<number, CellMedia[]> = {};
  fit.order.forEach((picture, box) => {
    cells[box] = [loaded[picture]!.media];
  });

  const W = design.width;
  const H = design.height;
  const elements: TextElement[] = [];

  if (n === 1) {
    const { item } = loaded[0]!;
    const titleSize = fitSize(title, W * 0.9, 110, 48);
    elements.push(text(title, 0.5, (titleSize * 0.9) / H, titleSize, { box: band(0.75) }));
    const nameSize = fitSize(item.name, W * 0.9, 120, 44);
    const detail = singleDetail(item, day);
    const detailSize = fitSize(detail, W * 0.9, 44, 24);
    const detailY = H - detailSize * 1.4;
    elements.push(
      text(item.name, 0.5, (detailY - detailSize * 0.9 - nameSize * 0.75) / H, nameSize, {
        box: band(0.75),
      }),
      text(detail, 0.5, detailY / H, detailSize, { box: band(0.6) }),
    );
  } else {
    const rects: PixelRect[] = getCellRects(
      resolveLayout(fit.preset.root).cells,
      design,
      s.style,
      1,
    );
    // One size for every name (the smallest box decides), long names on two lines.
    const captions = rects.flatMap((rect, box) => {
      const picture = fit.order[box];
      if (picture === undefined) return [];
      const words = caption(loaded[picture]!.item)
        .split('\n')
        .map((line, i) => (i === 0 ? wrap(line, 20) : line))
        .join('\n');
      return [{ rect, words, fits: fitSize(words, rect.width * 0.92, 52, 24) }];
    });
    const size = Math.min(...captions.map((c) => c.fits));
    captions.forEach(({ rect, words }) => {
      const lines = words.split('\n').length;
      const y = rect.y + rect.height - (lines * size * 1.2) / 2 - size * 0.45;
      elements.push(text(words, (rect.x + rect.width / 2) / W, y / H, size, { box: band(0.6) }));
    });
    const titleSize = fitSize(title, W * 0.8, 96, 44);
    const daySize = Math.round(titleSize * 0.42);
    const titleY = titleSize * 0.85;
    elements.push(
      text(title, 0.5, titleY / H, titleSize, { box: band(0.8) }),
      text(day.toUpperCase(), 0.5, (titleY + titleSize * 0.6 + daySize * 0.9) / H, daySize, {
        box: band(0.7),
        letterSpacing: 8,
      }),
    );
  }

  useEditorStore.setState({
    layoutRoot: fit.preset.root,
    presetId: fit.preset.id.startsWith('even-') ? null : fit.preset.id,
    cells,
    boxFades: {},
    boxEffects: {},
    elements,
    selection: null,
    swapSource: null,
  });
  void afterPicturesAdded(loaded.map((l) => l.media.id));
  return { failed };
}
