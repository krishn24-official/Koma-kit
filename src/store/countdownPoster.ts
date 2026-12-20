/**
 * Release countdown poster: the show's cover filling the canvas, its title on top, and
 * at the bottom what's coming ("Episode 12"), a big "3 / DAYS TO GO" and the day and time.
 */
import { toDesignSize } from '@/constants/canvasSizes';
import { LAYOUTS, getPreset } from '@/constants/layouts';
import type { CellMedia, PosterInfo, TextElement } from '@/types';
import { countdownWords, whenLine } from '@/utils/countdown';
import { readMediaFile } from '@/utils/media';
import { captureDesign } from '@/utils/savedTemplates';
import { evenGrids, rankLayouts } from '@/utils/smartLayout';
import { afterPicturesAdded } from './faceActions';
import { pieceOf, replacePieces, tagPoster } from './posterPieces';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useStyleKitStore } from './useStyleKitStore';
import { useTemplatesStore } from './useTemplatesStore';
import { band, downloadPicture, fitSize, posterText, wrap } from './todayPoster';

export interface CountdownInfo {
  title: string;
  /** What's coming: "Episode 12", "Season 2", "Movie". */
  label: string;
  when: Date;
  /** The cover to use (https), or null to keep the design's pictures. */
  image: string | null;
}

/** What the poster's pieces remember, to edit it again. */
const tagOf = (info: CountdownInfo): PosterInfo => ({
  tool: 'countdown',
  title: info.title,
  label: info.label,
  when: info.when.toISOString(),
});

/** Text lines are about this many times their size tall. */
const LINE = 1.15;

/** The poster's texts for a canvas `height` design units tall (1080 wide). */
export function countdownTexts(
  info: CountdownInfo,
  height: number,
  now = new Date(),
  accent = '#facc15',
): TextElement[] {
  const W = 1080;
  const H = height;
  // Smaller on short canvases (a 1080 × 1350 post is the reference).
  const k = Math.min(1.15, Math.max(0.3, H / 1350));
  const words = countdownWords(info.when, now);
  const elements: TextElement[] = [];

  // Long titles on two lines.
  const title = wrap(info.title.trim(), 26);
  if (title) {
    const lines = title.split('\n').length;
    const size = fitSize(title, W * 0.9, 96 * k, 40 * k);
    const y = (size * LINE * lines) / 2 + size * 0.35;
    elements.push(posterText(title, 0.5, y / H, size, { box: band(0.75) }));
  }

  // From the bottom up: the day, the word, the number, the label.
  const stack: Array<{ text: string; size: number; extra: Partial<TextElement>; gap: number }> = [];
  const label = info.label.trim().toUpperCase();
  if (label) {
    stack.push({
      text: label,
      size: fitSize(label, W * 0.8, 64 * k, 32 * k),
      extra: { box: band(0.75), letterSpacing: 4 },
      gap: 10 * k,
    });
  }
  if (words.number) {
    const size = fitSize(words.number, W * 0.9, 330 * k, 120 * k);
    // Digits have room above and below them: tuck the lines in closer.
    stack.push({ text: words.number, size, extra: { color: accent }, gap: -size * 0.12 });
    stack.push({
      text: words.word,
      size: fitSize(words.word, W * 0.8, 68 * k, 30 * k),
      extra: { letterSpacing: 10 },
      gap: 18 * k,
    });
  } else {
    stack.push({
      text: words.word,
      size: fitSize(words.word, W * 0.9, 190 * k, 70 * k),
      extra: { color: accent },
      gap: 14 * k,
    });
  }
  stack.push({
    text: whenLine(info.when).toUpperCase(),
    size: 40 * k,
    extra: { box: band(0.6), letterSpacing: 3 },
    gap: 0,
  });

  let bottom = H - 48 * k;
  for (let i = stack.length - 1; i >= 0; i--) {
    const line = stack[i]!;
    const h = line.size * LINE;
    elements.push(
      posterText(line.text, 0.5, (bottom - h / 2) / H, Math.round(line.size), line.extra),
    );
    bottom -= h + (stack[i - 1]?.gap ?? 0);
  }
  return elements;
}

/**
 * Replaces the design with a countdown poster (the canvas size and style stay; Undo
 * brings the old design back). Without a cover, or if it can't load, the design's own
 * pictures stay and only the texts change. Returns false when the cover couldn't load.
 *
 * With `update`, changes the countdown poster already in the design: only its own texts
 * are made again (so the days left are counted again), and what was added stays.
 */
export async function makeCountdownPoster(
  info: CountdownInfo,
  { update = false }: { update?: boolean } = {},
): Promise<boolean> {
  let media: CellMedia | null = null;
  let loaded = true;
  if (info.image) {
    try {
      const file = await downloadPicture(info.image, info.title || 'cover');
      media = { ...(await readMediaFile(file)), fileName: info.title || 'cover' };
    } catch (error) {
      console.error(error);
      loaded = false;
    }
  }
  const s = useEditorStore.getState();
  const design = toDesignSize(s.canvasSize);
  const accent = useStyleKitStore.getState().kit?.accent;
  const made = tagPoster(countdownTexts(info, design.height, new Date(), accent), tagOf(info));
  const elements = update ? replacePieces(s.elements, made, pieceOf('countdown')) : made;
  if (media) {
    const shape = media.naturalWidth / Math.max(1, media.naturalHeight);
    const fit = rankLayouts([shape], design, s.style, [...LAYOUTS, ...evenGrids(1)])[0]!;
    useEditorStore.setState({
      layoutRoot: fit.preset.root,
      presetId: fit.preset.id.startsWith('even-') ? null : fit.preset.id,
      cells: { 0: [media] },
      boxFades: {},
      boxEffects: {},
      elements,
      selection: null,
      swapSource: null,
    });
    void afterPicturesAdded([media.id]);
  } else {
    useEditorStore.setState({ elements, selection: null, swapSource: null });
  }
  if (!update) {
    // A different design now: it isn't one of a post set any more.
    usePostSetStore.getState().leave();
    useTemplatesStore.getState().clearCurrent();
  }
  return loaded;
}

/** How many countdown posts to make at once (one per show this week). */
export const MAX_COUNTDOWN_POSTS = 12;

/**
 * One countdown poster per show, opened as a post set. Covers that fail to load still
 * get a poster, with the design's own pictures. Returns how many were made.
 */
export async function makeCountdownPosts(list: CountdownInfo[]): Promise<number> {
  const picks = list.slice(0, MAX_COUNTDOWN_POSTS);
  if (picks.length === 0) return 0;
  const s = useEditorStore.getState();
  const accent = useStyleKitStore.getState().kit?.accent;
  const designSize = toDesignSize(s.canvasSize);
  const single = getPreset('single');
  const posts: Array<{ name: string; design: ReturnType<typeof captureDesign> }> = [];
  for (const info of picks) {
    let media: CellMedia | null = null;
    if (info.image) {
      try {
        const file = await downloadPicture(info.image, info.title || 'cover');
        media = { ...(await readMediaFile(file)), fileName: info.title || 'cover' };
      } catch (error) {
        console.error(error);
      }
    }
    const elements = tagPoster(
      countdownTexts(info, designSize.height, new Date(), accent),
      tagOf(info),
    );
    let layoutRoot = single.root;
    let presetId: string | null = single.id;
    let cells: Record<number, CellMedia[]> = {};
    if (media) {
      const shape = media.naturalWidth / Math.max(1, media.naturalHeight);
      const fit = rankLayouts([shape], designSize, s.style, [...LAYOUTS, ...evenGrids(1)])[0]!;
      layoutRoot = fit.preset.root;
      presetId = fit.preset.id.startsWith('even-') ? null : fit.preset.id;
      cells = { 0: [media] };
    }
    posts.push({
      name: info.title.trim() || info.label || 'Countdown',
      design: captureDesign(
        {
          ...s,
          layoutRoot,
          presetId,
          cells,
          boxFades: {},
          boxEffects: {},
          elements,
          sounds: [],
        },
        true,
      ),
    });
    if (media) URL.revokeObjectURL(media.src);
  }
  useTemplatesStore.getState().clearCurrent();
  usePostSetStore.getState().start(posts);
  return posts.length;
}
