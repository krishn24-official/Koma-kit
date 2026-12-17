import { toDesignSize } from '@/constants/canvasSizes';
import { createText } from '@/constants/elements';
import { LAYOUTS } from '@/constants/layouts';
import type { CanvasStyle, CellMedia, PixelRect, TextBox, TextElement } from '@/types';
import {
  caption,
  manyDays,
  posterDay,
  posterTitle,
  shortDay,
  singleDetail,
  type TodayItem,
} from '@/utils/animeToday';
import { getCellRects } from '@/utils/layoutMath';
import { resolveLayout } from '@/utils/layoutTree';
import { canvasToBlob } from '@/utils/download';
import { loadImage, readMediaFile } from '@/utils/media';
import { responseBlobCapped } from '@/utils/readCapped';
import { canUpscale } from '@/utils/upscaleSize';
import { captureDesign } from '@/utils/savedTemplates';
import { evenGrids, rankLayouts } from '@/utils/smartLayout';
import { afterPicturesAdded } from './faceActions';
import { pieceOf, replacePieces, tagPoster } from './posterPieces';
import { kitTextPatch } from './styleKitActions';
import { useEditorStore, type EditorState } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useStyleKitStore } from './useStyleKitStore';
import { useTemplatesStore } from './useTemplatesStore';

/** Pictures in one grid poster: more and the names get too small to read. */
export const MAX_GRID = 12;
/** Picks at once (one post each: a week of posts). */
export const MAX_PICKS = 30;
/** Pictures bigger than this aren't downloaded. */
const MAX_PICTURE_BYTES = 30 * 1024 * 1024;

/** Downloads a picture from `link` (https only) as a file named after `name`. */
export async function downloadPicture(link: string, name: string): Promise<File> {
  // The list's small picture may be the same file, cached without the header that lets
  // the page use it: then ask the server again.
  if (!/^https:\/\//i.test(link)) throw new Error('Not an https link');
  const response = await fetch(link).catch(() => fetch(link, { cache: 'reload' }));
  if (!response.ok) throw new Error(`${response.status}`);
  const blob = await responseBlobCapped(response, MAX_PICTURE_BYTES);
  if (!blob.type.startsWith('image/')) throw new Error('Not a picture');
  const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
  const base = name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'picture';
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}

const download = (item: TodayItem) => downloadPicture(item.image, item.name);

/** Pictures smaller than this (longest side, px) are made sharper when asked. */
export const SHARPEN_BELOW = 1000;

/**
 * The picture made larger and sharper with the anime upscaler (on this device): 4× for
 * small ones (AniList characters are 230 px wide), 2× for medium ones. Bigger pictures,
 * and any the device can't do, come back as they are.
 */
async function sharpen(
  file: File,
  onProgress: (share: number, downloading: boolean) => void,
): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const long = Math.max(w, h);
    if (long >= SHARPEN_BELOW) return file;
    const scale = long <= SHARPEN_BELOW / 2 ? 4 : 2;
    if (!canUpscale(w, h, scale)) return file;
    const { upscalePicture } = await import('@/utils/upscale');
    const out = await upscalePicture(image, w, h, scale, (p) =>
      onProgress(p.progress, p.step === 'download'),
    );
    const jpeg = file.type === 'image/jpeg';
    const blob = await canvasToBlob(out, jpeg ? 'image/jpeg' : 'image/png', 0.92);
    const base = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${base}-sharp.${jpeg ? 'jpg' : 'png'}`, { type: blob.type });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A font size that fits the longest line of `text` in `width` (about 0.6 em a letter). */
export function fitSize(text: string, width: number, max: number, min: number): number {
  const longest = Math.max(...text.split('\n').map((line) => [...line].length), 1);
  return Math.round(Math.max(min, Math.min(max, (width * 0.9) / (longest * 0.6))));
}

/** Breaks a long name into two lines near the middle (at a space). */
export function wrap(line: string, max: number): string {
  if ([...line].length <= max) return line;
  const middle = line.length / 2;
  let best = -1;
  for (let i = line.indexOf(' '); i >= 0; i = line.indexOf(' ', i + 1)) {
    if (best < 0 || Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  }
  return best < 0 ? line : `${line.slice(0, best)}\n${line.slice(best + 1)}`;
}

/** A dark band behind the text (the kit's accent if there is a kit), so it reads on any picture. */
export function band(opacity: number): TextBox {
  const kit = useStyleKitStore.getState().kit;
  return { color: kit?.accent ?? '#000000', opacity, padding: 0.3, roundness: 0.25 };
}

export function posterText(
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
  /** How many pictures were made sharper, and how many couldn't be. */
  sharpened: number;
  sharpenFailed: number;
}

export interface PosterOptions {
  /** Make small pictures larger and sharper first (the upscaler, on this device). */
  sharpen?: boolean;
  /**
   * Change the poster already in the design: picks it already shows keep their picture
   * (not downloaded again), only its own texts are made again, and what was added stays.
   */
  update?: boolean;
  /** What's happening, for the dialog. */
  onStatus?: (message: string) => void;
}

type Loaded = { item: TodayItem; media: CellMedia };

/**
 * Downloads every pick's picture (the ones that fail are left out), sharpening the
 * small ones first if asked, one at a time (the upscaler is heavy on a phone).
 */
async function loadAll(
  picks: TodayItem[],
  { sharpen: wantSharp = false, onStatus }: PosterOptions,
): Promise<{ loaded: Loaded[] } & PosterResult> {
  onStatus?.('Getting the pictures…');
  const results = await Promise.allSettled(picks.map(download));
  const files: { item: TodayItem; file: File }[] = [];
  const failed: TodayItem[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') files.push({ item: picks[i]!, file: r.value });
    else failed.push(picks[i]!);
  });

  let sharpened = 0;
  let sharpenFailed = 0;
  if (wantSharp) {
    for (const [i, entry] of files.entries()) {
      const label = files.length > 1 ? `picture ${i + 1} of ${files.length}` : 'the picture';
      try {
        const sharp = await sharpen(entry.file, (share, downloading) =>
          onStatus?.(
            downloading
              ? `Downloading the sharpening model… ${Math.round(share * 100)}%`
              : `Sharpening ${label}… ${Math.round(share * 100)}%`,
          ),
        );
        if (sharp !== entry.file) {
          entry.file = sharp;
          sharpened += 1;
        }
      } catch (error) {
        console.error(error);
        sharpenFailed += 1;
      }
    }
  }

  const loaded: Loaded[] = [];
  for (const { item, file } of files) {
    try {
      const media = await readMediaFile(file);
      loaded.push({ item, media: { ...media, fileName: item.name } });
    } catch {
      failed.push(item);
    }
  }
  return { loaded, failed, sharpened, sharpenFailed };
}

/** The design parts of a poster of `loaded` (layout, pictures, texts) for this canvas. */
function posterParts(loaded: Loaded[], canvasSize: EditorState['canvasSize'], style: CanvasStyle) {
  const design = toDesignSize(canvasSize);
  const items = loaded.map((l) => l.item);
  const day = posterDay(items);
  const days = manyDays(items);
  const shapes = loaded.map(({ media }) => media.naturalWidth / Math.max(1, media.naturalHeight));
  const title = posterTitle(items);

  const n = loaded.length;
  const candidates = [...LAYOUTS, ...evenGrids(n)];
  const fit = rankLayouts(shapes, design, style, candidates)[0]!;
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
    elements.push(posterText(title, 0.5, (titleSize * 0.9) / H, titleSize, { box: band(0.75) }));
    const nameSize = fitSize(item.name, W * 0.9, 120, 44);
    const detail = singleDetail(item);
    const detailSize = fitSize(detail, W * 0.9, 44, 24);
    const detailY = H - detailSize * 1.4;
    elements.push(
      posterText(item.name, 0.5, (detailY - detailSize * 0.9 - nameSize * 0.75) / H, nameSize, {
        box: band(0.75),
      }),
      posterText(detail, 0.5, detailY / H, detailSize, { box: band(0.6) }),
    );
  } else {
    const rects: PixelRect[] = getCellRects(resolveLayout(fit.preset.root).cells, design, style, 1);
    // One size for every name (the smallest box decides), long names on two lines.
    const captions = rects.flatMap((rect, box) => {
      const picture = fit.order[box];
      if (picture === undefined) return [];
      const words = caption(loaded[picture]!.item, days)
        .split('\n')
        .map((line, i) => (i === 0 ? wrap(line, 20) : line))
        .join('\n');
      return [{ rect, words, fits: fitSize(words, rect.width * 0.92, 52, 24) }];
    });
    const size = Math.min(...captions.map((c) => c.fits));
    captions.forEach(({ rect, words }) => {
      const lines = words.split('\n').length;
      const y = rect.y + rect.height - (lines * size * 1.2) / 2 - size * 0.45;
      elements.push(
        posterText(words, (rect.x + rect.width / 2) / W, y / H, size, { box: band(0.6) }),
      );
    });
    const titleSize = fitSize(title, W * 0.8, 96, 44);
    const daySize = Math.round(titleSize * 0.42);
    const titleY = titleSize * 0.85;
    elements.push(
      posterText(title, 0.5, titleY / H, titleSize, { box: band(0.8) }),
      posterText(day.toUpperCase(), 0.5, (titleY + titleSize * 0.6 + daySize * 0.9) / H, daySize, {
        box: band(0.7),
        letterSpacing: 8,
      }),
    );
  }

  return {
    layoutRoot: fit.preset.root,
    presetId: fit.preset.id.startsWith('even-') ? null : fit.preset.id,
    cells,
    boxFades: {},
    boxEffects: {},
    elements: tagPoster(elements, { tool: 'today', picks: items }),
  };
}

/**
 * Replaces the design with a poster of `picks`: one pick makes a single picture with
 * a title, its name and what day it is; more make a grid (the layout that cuts the
 * pictures least) with a name on each and a title on top. The canvas size and style
 * stay; Undo brings the old design back.
 */
export async function makeTodayPoster(
  picks: TodayItem[],
  options: PosterOptions = {},
): Promise<PosterResult> {
  const update = options.update ?? false;
  // The pictures the poster already shows, by the pick they're for.
  const shown = new Map<string, CellMedia>();
  if (update) {
    for (const items of Object.values(useEditorStore.getState().cells)) {
      for (const media of items ?? []) {
        if (media.kind === 'image' && media.fileName) shown.set(media.fileName, media);
      }
    }
  }
  const { loaded: fresh, ...result } = await loadAll(
    picks.filter((p) => !shown.has(p.name)),
    options,
  );
  const loaded = picks.flatMap((item): Loaded[] => {
    const media = shown.get(item.name);
    if (media) return [{ item, media }];
    return fresh.filter((l) => l.item === item);
  });
  if (loaded.length === 0) return result;
  const s = useEditorStore.getState();
  const parts = posterParts(loaded, s.canvasSize, s.style);
  useEditorStore.setState({
    ...parts,
    elements: update ? replacePieces(s.elements, parts.elements, pieceOf('today')) : parts.elements,
    selection: null,
    swapSource: null,
  });
  if (!update) {
    // A different design now: it isn't one of a post set any more.
    usePostSetStore.getState().leave();
    useTemplatesStore.getState().clearCurrent();
  }
  if (fresh.length) void afterPicturesAdded(fresh.map((l) => l.media.id));
  return result;
}

/**
 * One post per pick, each its own design (same canvas size and style), opened as a
 * post set: the first is in the editor, the bar above the canvas switches.
 */
export async function makeTodayPosts(
  picks: TodayItem[],
  options: PosterOptions = {},
): Promise<PosterResult> {
  const { loaded, ...result } = await loadAll(picks, options);
  if (loaded.length === 0) return result;
  const s = useEditorStore.getState();
  const posts = loaded.map((l) => ({
    name: manyDays(picks) ? `${shortDay(l.item.date)} · ${l.item.name}` : l.item.name,
    design: captureDesign({ ...s, ...posterParts([l], s.canvasSize, s.style), sounds: [] }, true),
  }));
  // The saved designs keep the files; these first page URLs aren't needed.
  loaded.forEach((l) => URL.revokeObjectURL(l.media.src));
  useTemplatesStore.getState().clearCurrent();
  usePostSetStore.getState().start(posts);
  return result;
}
