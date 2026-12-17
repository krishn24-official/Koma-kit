/**
 * News banners: a design made from one news article, ready to edit. The article's
 * picture (or the anime's art from AniList when the feed has none) fills the box, fading
 * to dark where the words go; on it a badge ("ANIME NEWS", "NEW TRAILER"), the headline
 * sized to fit, a short summary if wanted, and the source and date.
 */
import { DEFAULT_STYLE, TEXT_LINE_HEIGHT } from '@/constants/editor';
import { DESIGN_WIDTH } from '@/constants/canvasSizes';
import { createBadge, createText } from '@/constants/elements';
import { getPreset } from '@/constants/layouts';
import type { CanvasElement, CanvasSize, CellMedia } from '@/types';
import {
  animeNameIn,
  anilistArt,
  badgeFor,
  bannerDate,
  headlineOf,
  isCjk,
  pictureChoices,
  shortSummary,
  sourceName,
  type NewsArticle,
} from '@/utils/animeNews';
import { readMediaFile } from '@/utils/media';
import { responseBlobCapped } from '@/utils/readCapped';
import { afterPicturesAdded } from './faceActions';
import { pieceOf, posterInfo, replacePieces, tagPoster } from './posterPieces';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export type BannerShape = 'wide' | 'post' | 'story';

export const BANNER_SIZES: Record<BannerShape, CanvasSize> = {
  wide: { presetId: '16:9', width: 1920, height: 1080, exact: false },
  post: { presetId: '4:5', width: 1080, height: 1350, exact: false },
  story: { presetId: '9:16', width: 1080, height: 1920, exact: false },
};

const DARK = '#07080f';
const ACCENT = '#e11d48';
/** News pictures bigger than this aren't used. */
const MAX_PICTURE_BYTES = 30 * 1024 * 1024;

/** Downloads the first of `links` that loads, as a file. */
async function download(links: string[], name: string): Promise<File | null> {
  for (const link of links) {
    if (!/^https:\/\//i.test(link)) continue;
    try {
      const response = await fetch(link);
      if (!response.ok) continue;
      const blob = await responseBlobCapped(response, MAX_PICTURE_BYTES);
      if (!blob.type.startsWith('image/')) continue;
      // YouTube's "no picture" stand-in is a tiny gray image.
      if (blob.size < 2000) continue;
      const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
      return new File([blob], `${name}.${ext}`, { type: blob.type });
    } catch {
      // Try the next one.
    }
  }
  return null;
}

/** The article's picture, or the anime's art from AniList, or null. */
async function pictureFor(
  article: NewsArticle,
): Promise<{ file: File; fromAniList: boolean } | null> {
  const name = article.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'news';
  const own = await download(pictureChoices(article), name);
  if (own) return { file: own, fromAniList: false };
  const anime = animeNameIn(article.title);
  const art = anime ? await anilistArt(anime) : null;
  const found = art ? await download([art], name) : null;
  return found ? { file: found, fromAniList: true } : null;
}

/**
 * Breaks `text` into lines of at most `perLine` letters (at spaces; anywhere for
 * Japanese and Chinese, which have none). Null if it needs more than `most` lines.
 */
function wrap(text: string, perLine: number, most: number): string[] | null {
  const lines: string[] = [];
  if (isCjk(text)) {
    const letters = [...text];
    for (let i = 0; i < letters.length; i += perLine) {
      lines.push(letters.slice(i, i + perLine).join(''));
    }
  } else {
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if ([...next].length > perLine && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines.length <= most ? lines : null;
}

/**
 * The biggest font size (from `max` down to `min`) at which `text` fits `width` design
 * units in `most` lines; at the smallest, extra words are cut with "…".
 */
function fit(
  text: string,
  width: number,
  max: number,
  min: number,
  most: number,
  /** Average letter width, in em. */
  em: number,
): { size: number; lines: string[] } {
  const letterEm = isCjk(text) ? 1 : em;
  for (let size = max; size >= min; size -= 2) {
    const lines = wrap(text, Math.max(4, Math.floor(width / (size * letterEm))), most);
    if (lines) return { size, lines };
  }
  const perLine = Math.max(4, Math.floor(width / (min * letterEm)));
  const all = wrap(text, perLine, 999) ?? [text];
  const lines = all.slice(0, most);
  if (all.length > most) lines[most - 1] = `${lines[most - 1]!.replace(/[\s,.:;–-]+$/, '')}…`;
  return { size: min, lines };
}

/** Width of a badge in design units (measured with its font when it's loaded). */
function badgeWidth(text: string, fontSize: number, letterSpacing: number, paddingX: number) {
  const ctx = document.createElement('canvas').getContext('2d');
  let width = [...text].length * fontSize * 0.68;
  if (ctx) {
    ctx.font = `800 ${fontSize}px Inter, sans-serif`;
    width = ctx.measureText(text).width;
  }
  return width + [...text].length * fontSize * (letterSpacing / 100) + paddingX * fontSize * 2;
}

/** The words of a banner, stacked up from the bottom (or around the middle for a story). */
function bannerElements(
  article: NewsArticle,
  shape: BannerShape,
  withSummary: boolean,
): CanvasElement[] {
  const size = BANNER_SIZES[shape];
  const W = DESIGN_WIDTH;
  const H = (W * size.height) / size.width;
  const margin = W * (shape === 'wide' ? 0.055 : 0.07);
  const textW = W - margin * 2;
  const title = headlineOf(article);
  const cjk = isCjk(title);
  const headlineFont = cjk ? 'noto-sans-jp' : 'montserrat-black';

  const big = { wide: [64, 30, 3], post: [80, 38, 4], story: [92, 44, 5] }[shape];
  const headline = fit(title, textW, big[0]!, big[1]!, big[2]!, 0.62);
  const summaryText = withSummary ? shortSummary(article) : '';
  const summarySize = { wide: 22, post: 28, story: 32 }[shape];
  const summary = summaryText
    ? fit(summaryText, textW, summarySize, summarySize - 6, shape === 'wide' ? 2 : 3, 0.5)
    : null;
  const footSize = { wide: 16, post: 20, story: 24 }[shape];
  const badgeSize = { wide: 18, post: 22, story: 26 }[shape];

  const blockH = (lines: number, fontSize: number) => lines * fontSize * TEXT_LINE_HEIGHT;
  const gap = headline.size * 0.4;
  const headH = blockH(headline.lines.length, headline.size);
  const sumH = summary ? blockH(summary.lines.length, summary.size) : 0;
  const footH = blockH(1, footSize);
  const badgeH = badgeSize * (TEXT_LINE_HEIGHT + 0.45 * 2);
  const total = badgeH + gap + headH + (summary ? gap + sumH : 0) + gap * 0.8 + footH;

  // Bottom of the stack: near the bottom, or (a story) in its lower part, leaving room
  // for the phone's reply bar.
  const bottom = shape === 'story' ? H * 0.84 : H - margin;
  let y = bottom - total;
  const left = margin / W;
  const elements: CanvasElement[] = [];

  const label = badgeFor(article);
  const letterSpacing = 6;
  const paddingX = 1.1;
  const bw = badgeWidth(label, badgeSize, letterSpacing, paddingX);
  elements.push(
    createBadge({
      text: label,
      fontSize: badgeSize,
      letterSpacing,
      fill: ACCENT,
      borderWidth: 0,
      paddingX,
      roundness: 0.2,
      x: (margin + bw / 2) / W,
      y: (y + badgeH / 2) / H,
    }),
  );
  y += badgeH + gap;

  elements.push(
    createText({
      text: headline.lines.join('\n'),
      fontId: headlineFont,
      fontSize: headline.size,
      align: 'left',
      color: '#ffffff',
      strokeWidth: 0,
      shadow: true,
      x: left,
      y: (y + headH / 2) / H,
    }),
  );
  y += headH;

  if (summary) {
    y += gap;
    elements.push(
      createText({
        text: summary.lines.join('\n'),
        fontId: isCjk(summaryText) ? 'noto-sans-jp' : 'inter-regular',
        fontSize: summary.size,
        align: 'left',
        color: '#e5e7eb',
        strokeWidth: 0,
        shadow: true,
        x: left,
        y: (y + sumH / 2) / H,
      }),
    );
    y += sumH;
  }

  y += gap * 0.8;
  elements.push(
    createText({
      text: `${sourceName(article.source).toUpperCase()}  ·  ${bannerDate(article.published)}`,
      fontId: 'inter',
      fontSize: footSize,
      align: 'left',
      color: '#cbd5e1',
      letterSpacing: 2,
      strokeWidth: 0,
      shadow: false,
      x: left,
      y: (y + footH / 2) / H,
    }),
  );
  return elements;
}

export interface BannerResult {
  /** No picture could be found: the box is empty, for the user's own. */
  noPicture: boolean;
  /** The picture is the anime's art from AniList (the feed had none). */
  fromAniList: boolean;
}

/** Dark at the bottom of the picture, under the words. */
const fadeFor = (shape: BannerShape) =>
  shape === 'wide'
    ? { color: DARK, opacity: 0.92, from: 'bottom' as const, reach: 0.85, hold: 0.25 }
    : { color: DARK, opacity: 0.95, from: 'bottom' as const, reach: 0.72, hold: 0.3 };

/**
 * Changes the news banner already in the design (its size or summary): its own words are
 * made again, its picture and what was added stay. A new size also brings the banner's
 * dark fade back. Undo brings the old banner back.
 */
function updateNewsBanner(article: NewsArticle, shape: BannerShape, withSummary: boolean) {
  const s = useEditorStore.getState();
  const before = posterInfo(s.elements, 'news');
  const words = tagPoster(bannerElements(article, shape, withSummary), {
    tool: 'news',
    article,
    shape,
    summary: withSummary,
  });
  const resized = before?.shape !== shape;
  if (resized) s.setCanvasSize(BANNER_SIZES[shape]);
  useEditorStore.setState((now) => ({
    elements: replacePieces(now.elements, words, pieceOf('news')),
    ...(resized ? { boxFades: { ...now.boxFades, 0: fadeFor(shape) } } : {}),
    selection: null,
    swapSource: null,
  }));
  return { noPicture: !s.cells[0]?.length, fromAniList: false };
}

/**
 * Replaces the design with a news banner for `article`. The texts are ordinary texts
 * (edit them like any), the picture can be replaced by tapping it, and Undo brings the
 * old design back. With `update`, changes the banner already in the design instead.
 */
export async function makeNewsBanner(
  article: NewsArticle,
  shape: BannerShape,
  withSummary: boolean,
  { update = false }: { update?: boolean } = {},
): Promise<BannerResult> {
  if (update) return updateNewsBanner(article, shape, withSummary);
  const picture = await pictureFor(article);
  let media: CellMedia | null = null;
  if (picture) {
    try {
      media = await readMediaFile(picture.file);
    } catch {
      media = null;
    }
  }
  const words = tagPoster(bannerElements(article, shape, withSummary), {
    tool: 'news',
    article,
    shape,
    summary: withSummary,
  });
  const fade = fadeFor(shape);
  useEditorStore.getState().loadTemplate({
    canvasSize: BANNER_SIZES[shape],
    layoutRoot: getPreset('single').root,
    presetId: 'single',
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: DARK },
    boxFades: { 0: fade },
    cells: media ? { 0: [media] } : {},
    elements: words,
  });
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
  if (media) void afterPicturesAdded([media.id]);
  return { noPicture: !media, fromAniList: !!media && !!picture?.fromAniList };
}
