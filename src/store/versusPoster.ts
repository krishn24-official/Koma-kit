/**
 * Versus poster: two pictures split by a diagonal slash, a big "VS" on the cut, the two
 * names, and (if asked) stat bars comparing them.
 */
import { toDesignSize } from '@/constants/canvasSizes';
import { createShape } from '@/constants/elements';
import { getPreset } from '@/constants/layouts';
import type {
  BoxFade,
  CanvasElement,
  CellMedia,
  ElementTiming,
  VersusInfo,
  VersusStat,
} from '@/types';
import { clamp } from '@/utils/math';
import { readMediaFile } from '@/utils/media';
import { afterPicturesAdded } from './faceActions';
import { band, downloadPicture, fitSize, posterText } from './todayPoster';
import { useEditorStore, type EditorState } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export interface Fighter {
  name: string;
  /** A picture link (https, e.g. from AniList) or a file from the device. Null = keep. */
  picture: string | File | null;
}

export type Stat = VersusStat;

/** Up to this many stat rows (more get too small on a phone). */
export const MAX_STATS = 5;
export const LEFT_COLOR = '#ef4444';
export const RIGHT_COLOR = '#3b82f6';
const VS_COLOR = '#facc15';

/** The diagonal split: the cut runs from 30 % across at the top to 70 % at the bottom. */
const LAYOUT_ID = 'slash-2';
/** Three columns, leaning apart. Tilts match `leftCut` and `rightCut`. */
const LAYOUT_3 = 'slash-3';
const TILT3 = 0.12;
/** Where the cut is (fraction across) at `y` (fraction down). */
export const cutAt = (y: number) => 0.3 + 0.4 * y;
/** The two cuts of a three-way poster (same slant as the slash-3 layout). */
export const leftCut = (y: number) => 1 / 3 - TILT3 / 2 + TILT3 * y;
export const rightCut = (y: number) => 2 / 3 + TILT3 / 2 - TILT3 * y;

/** Text lines are about this many times their size tall. */
const LINE = 1.15;

/** The poster's texts and bars for a canvas `height` design units tall (1080 wide). */
export function versusElements(
  left: string,
  right: string,
  stats: Stat[],
  height: number,
  middle = '',
): CanvasElement[] {
  if (middle.trim()) return threeWayElements(left, right, middle.trim(), height);
  const W = 1080;
  const H = height;
  const k = Math.min(1.15, Math.max(0.3, H / 1350));
  const out: CanvasElement[] = [];
  const rows = stats.slice(0, MAX_STATS).filter((s) => s.label.trim());

  // Stats: a dark panel at the bottom, one row a stat, bars growing out from the middle.
  const rowH = 60 * k;
  const panelH = rows.length ? rows.length * rowH + 36 * k : 0;
  const panelTop = H - 28 * k - panelH;
  if (rows.length) {
    const panelW = 1000;
    out.push(
      createShape('rect', {
        x: 0.5,
        y: (panelTop + panelH / 2) / H,
        width: panelW,
        height: panelH,
        fill: '#000000',
        color: '#000000',
        strokeWidth: 0,
        roundness: 0.3,
        opacity: 0.72,
      }),
    );
    const inner = 125; // Half the label column.
    const reach = 270; // Longest bar.
    const barH = 20 * k;
    rows.forEach((stat, i) => {
      const y = (panelTop + 18 * k + rowH * (i + 0.5)) / H;
      out.push(
        posterText(stat.label.trim().toUpperCase(), 0.5, y, Math.round(28 * k), {
          strokeWidth: 0,
          shadow: false,
          letterSpacing: 2,
        }),
      );
      for (const side of [-1, 1] as const) {
        const value = clamp(side < 0 ? stat.left : stat.right, 0, 100);
        const color = side < 0 ? LEFT_COLOR : RIGHT_COLOR;
        const bar = (width: number, fill: string, opacity: number) =>
          createShape('rect', {
            x: (W / 2 + side * (inner + width / 2)) / W,
            y,
            width,
            height: barH,
            fill,
            color: fill,
            strokeWidth: 0,
            roundness: 1,
            opacity,
          });
        out.push(bar(reach, '#ffffff', 0.14));
        if (value > 0) out.push(bar(Math.max(barH, (reach * value) / 100), color, 1));
        out.push(
          posterText(
            String(Math.round(value)),
            (W / 2 + side * (inner + reach + 40)) / W,
            y,
            Math.round(30 * k),
            {
              strokeWidth: 0,
              shadow: false,
            },
          ),
        );
      }
    });
  }

  // "VS" on the cut, in the middle of the space above the stats.
  const vsY = (rows.length ? panelTop : H) / 2 / H;
  out.push(
    posterText('VS', cutAt(vsY), vsY, Math.round(230 * k), {
      color: VS_COLOR,
      strokeColor: '#000000',
      strokeWidth: 8,
      rotation: -8,
      box: null,
    }),
  );

  // Each name where its picture is widest: the left one low, the right one high.
  const nameSize = (name: string) => fitSize(name, W * 0.5, 84 * k, 36 * k);
  const l = left.trim();
  if (l) {
    const size = nameSize(l);
    const bottom = rows.length ? panelTop - 18 * k : H - 44 * k;
    out.push(
      posterText(l.toUpperCase(), 0.05, (bottom - (size * LINE) / 2) / H, size, {
        align: 'left',
        box: { ...band(1), color: LEFT_COLOR },
      }),
    );
  }
  const r = right.trim();
  if (r) {
    const size = nameSize(r);
    out.push(
      posterText(r.toUpperCase(), 0.95, (44 * k + (size * LINE) / 2) / H, size, {
        align: 'right',
        box: { ...band(1), color: RIGHT_COLOR },
      }),
    );
  }
  return out;
}

/** Three names, two "VS" marks on the cuts, no stat bars (they would cover the middle). */
function threeWayElements(
  left: string,
  right: string,
  middle: string,
  height: number,
): CanvasElement[] {
  const W = 1080;
  const H = height;
  const k = Math.min(1.15, Math.max(0.3, H / 1350));
  const out: CanvasElement[] = [];
  const vsSize = Math.round(120 * k);
  const vsY = 0.46;
  for (const x of [leftCut(vsY), rightCut(vsY)]) {
    out.push(
      posterText('VS', x, vsY, vsSize, {
        color: VS_COLOR,
        strokeColor: '#000000',
        strokeWidth: 8,
        rotation: -8,
        box: null,
      }),
    );
  }
  const nameSize = (name: string) => fitSize(name, W * 0.3, 64 * k, 28 * k);
  const place = (
    name: string,
    x: number,
    y: number,
    align: 'left' | 'center' | 'right',
    color: string,
  ) => {
    const text = name.trim();
    if (!text) return;
    const size = nameSize(text);
    out.push(
      posterText(text.toUpperCase(), x, y, size, {
        align,
        box: { ...band(1), color },
      }),
    );
  };
  const leftSize = nameSize(left);
  const rightSize = nameSize(right);
  place(left, 0.04, (H - 36 * k - (leftSize * LINE) / 2) / H, 'left', LEFT_COLOR);
  place(middle, 0.5, 0.78, 'center', VS_COLOR);
  place(right, 0.96, (36 * k + (rightSize * LINE) / 2) / H, 'right', RIGHT_COLOR);
  return out;
}

/** Dark at the bottom of the left picture and the top of the right one, under the names. */
const FADES: Record<number, BoxFade> = {
  0: { color: '#000000', opacity: 0.7, from: 'bottom', reach: 0.45 },
  1: { color: '#000000', opacity: 0.6, from: 'top', reach: 0.35 },
};

const FADES_3: Record<number, BoxFade> = {
  0: { color: '#000000', opacity: 0.7, from: 'bottom', reach: 0.4 },
  2: { color: '#000000', opacity: 0.6, from: 'top', reach: 0.35 },
};

const appear = (from: number, enter: ElementTiming['enter'], duration: number): ElementTiming => ({
  from,
  until: null,
  enter,
  exit: 'none',
  duration,
  slowZoom: false,
});

/** Pictures slash in, then the names, then VS. */
function animateElements(elements: CanvasElement[]): CanvasElement[] {
  let names = 0;
  return elements.map((el) => {
    if (el.type === 'shape') return { ...el, timing: appear(1.15, 'slide-up', 0.4) };
    if (el.type !== 'text') return el;
    if (el.text === 'VS') return { ...el, timing: appear(0.85, 'impact', 0.35) };
    return { ...el, timing: appear(0.55 + names++ * 0.08, 'fade', 0.4) };
  });
}

const withSlash = (media: CellMedia, start: number): CellMedia => ({
  ...media,
  start,
  enter: { kind: 'slash', duration: 0.65 },
});

async function load(f: Fighter): Promise<CellMedia | null> {
  if (!f.picture) return null;
  const file =
    typeof f.picture === 'string'
      ? await downloadPicture(f.picture, f.name || 'picture')
      : f.picture;
  return { ...(await readMediaFile(file)), fileName: f.name || file.name };
}

export interface VersusOptions {
  /** A third fighter, between the other two. Stats are left off. */
  middle?: Fighter | null;
  /** Slash the pictures in, then land VS. Plays on the timeline. */
  animate?: boolean;
  /**
   * Change the versus poster already in the design instead of starting over: only its
   * own texts and bars are made again; everything else added since stays, and so do the
   * box colours when the number of boxes doesn't change.
   */
  update?: boolean;
}

/** The versus poster in the design: what it was made from, and each box's picture. */
export interface CurrentVersus {
  info: VersusInfo;
  /** The picture showing in each box (left, [middle,] right), or null. */
  pictures: Array<string | null>;
}

export function currentVersus(s: Pick<EditorState, 'elements' | 'cells'>): CurrentVersus | null {
  const info = s.elements.find((e) => e.versus)?.versus;
  if (!info) return null;
  const boxes = info.middle !== null ? 3 : 2;
  const pictures = Array.from({ length: boxes }, (_, i) => {
    const item = s.cells[i]?.find((m) => m.kind === 'image');
    return item?.src ?? null;
  });
  return { info, pictures };
}

/** `fresh` in place of the old poster pieces, where the first of them was. */
function replacePoster(elements: CanvasElement[], fresh: CanvasElement[]): CanvasElement[] {
  const at = elements.findIndex((e) => e.versus);
  const kept = elements.filter((e) => !e.versus);
  if (at < 0) return [...fresh, ...kept];
  const before = elements.slice(0, at).filter((e) => !e.versus).length;
  return [...kept.slice(0, before), ...fresh, ...kept.slice(before)];
}

/**
 * Replaces the design with a versus poster (Undo brings the old design back), or with
 * `update`, changes the one already there. The gap and outer padding go to zero so the
 * slash meets, and a carousel is turned off. A side without a new picture keeps the
 * design's picture in that box. Returns the sides whose picture couldn't load.
 */
export async function makeVersusPoster(
  left: Fighter,
  right: Fighter,
  stats: Stat[],
  options: VersusOptions = {},
): Promise<Array<'left' | 'right' | 'middle'>> {
  const middle = options.middle ?? null;
  const fighters: Array<['left' | 'right' | 'middle', Fighter]> = [
    ['left', left],
    ['right', right],
  ];
  if (middle) fighters.splice(1, 0, ['middle', middle]);
  const failed: Array<'left' | 'right' | 'middle'> = [];
  const loaded = await Promise.all(
    fighters.map(async ([side, fighter]) => {
      try {
        return await load(fighter);
      } catch (error) {
        console.error(error);
        failed.push(side);
        return null;
      }
    }),
  );
  const s = useEditorStore.getState();
  let cells = { ...s.cells };
  const boxes = middle ? 3 : 2;
  const previous = options.update ? currentVersus(s) : null;
  const before = previous ? previous.pictures.length : boxes;
  if (before !== boxes) {
    // A fighter added or taken away: the right side's picture moves to the last box.
    const moved: typeof cells = {};
    if (s.cells[0]) moved[0] = s.cells[0];
    if (s.cells[before - 1]) moved[boxes - 1] = s.cells[before - 1]!;
    cells = moved;
  }
  for (const key of Object.keys(cells)) if (Number(key) >= boxes) delete cells[Number(key)];
  loaded.forEach((media, i) => {
    if (!media) return;
    cells[i] = [options.animate ? withSlash(media, i * 0.2) : media];
  });
  const design = toDesignSize(s.canvasSize);
  const preset = getPreset(middle ? LAYOUT_3 : LAYOUT_ID);
  const info: VersusInfo = {
    left: left.name,
    right: right.name,
    middle: middle ? middle.name : null,
    stats: middle ? [] : stats.slice(0, MAX_STATS).map((st) => ({ ...st })),
    animate: Boolean(options.animate),
  };
  const made = versusElements(
    left.name,
    right.name,
    info.stats,
    design.height,
    middle?.name ?? '',
  ).map((el) => ({ ...el, versus: info }));
  const elements = options.animate ? animateElements(made) : made;
  // Same boxes as before: the layout, spacing and box colours the user set stay.
  const sameBoxes = previous !== null && before === boxes;
  useEditorStore.setState({
    ...(sameBoxes
      ? {}
      : {
          layoutRoot: preset.root,
          presetId: preset.id,
          canvasSize: { ...s.canvasSize, split: undefined },
          style: { ...s.style, gap: 0, padding: 0, radius: 0 },
          boxFades: { ...(middle ? FADES_3 : FADES) },
          boxEffects: {},
        }),
    cells,
    elements: previous ? replacePoster(s.elements, elements) : elements,
    selection: null,
    swapSource: null,
  });
  const added = loaded.flatMap((m) => (m ? [m.id] : []));
  if (added.length) void afterPicturesAdded(added);
  if (!previous) {
    usePostSetStore.getState().leave();
    useTemplatesStore.getState().clearCurrent();
  }
  if (options.animate) {
    const playback = usePlaybackStore.getState();
    playback.seek(0);
    playback.play();
  }
  return failed;
}
