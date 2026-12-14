/**
 * Versus poster: two pictures split by a diagonal slash, a big "VS" on the cut, the two
 * names, and (if asked) stat bars comparing them.
 */
import { toDesignSize } from '@/constants/canvasSizes';
import { createShape } from '@/constants/elements';
import { getPreset } from '@/constants/layouts';
import type { BoxFade, CanvasElement, CellMedia } from '@/types';
import { clamp } from '@/utils/math';
import { readMediaFile } from '@/utils/media';
import { afterPicturesAdded } from './faceActions';
import { band, downloadPicture, fitSize, posterText } from './todayPoster';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export interface Fighter {
  name: string;
  /** A picture link (https, e.g. from AniList) or a file from the device. Null = keep. */
  picture: string | File | null;
}

export interface Stat {
  label: string;
  /** 0–100 each. */
  left: number;
  right: number;
}

/** Up to this many stat rows (more get too small on a phone). */
export const MAX_STATS = 5;
export const LEFT_COLOR = '#ef4444';
export const RIGHT_COLOR = '#3b82f6';
const VS_COLOR = '#facc15';

/** The diagonal split: the cut runs from 30 % across at the top to 70 % at the bottom. */
const LAYOUT_ID = 'slash-2';
/** Where the cut is (fraction across) at `y` (fraction down). */
export const cutAt = (y: number) => 0.3 + 0.4 * y;

/** Text lines are about this many times their size tall. */
const LINE = 1.15;

/** The poster's texts and bars for a canvas `height` design units tall (1080 wide). */
export function versusElements(
  left: string,
  right: string,
  stats: Stat[],
  height: number,
): CanvasElement[] {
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

/** Dark at the bottom of the left picture and the top of the right one, under the names. */
const FADES: Record<number, BoxFade> = {
  0: { color: '#000000', opacity: 0.7, from: 'bottom', reach: 0.45 },
  1: { color: '#000000', opacity: 0.6, from: 'top', reach: 0.35 },
};

async function load(f: Fighter): Promise<CellMedia | null> {
  if (!f.picture) return null;
  const file =
    typeof f.picture === 'string'
      ? await downloadPicture(f.picture, f.name || 'picture')
      : f.picture;
  return { ...(await readMediaFile(file)), fileName: f.name || file.name };
}

/**
 * Replaces the design with a versus poster (the canvas size and style stay; Undo brings
 * the old design back). A side without a new picture keeps the design's picture in that
 * box. Returns the sides whose picture couldn't load.
 */
export async function makeVersusPoster(
  left: Fighter,
  right: Fighter,
  stats: Stat[],
): Promise<Array<'left' | 'right'>> {
  const failed: Array<'left' | 'right'> = [];
  const [a, b] = await Promise.all(
    [left, right].map((f, i) =>
      load(f).catch((error: unknown) => {
        console.error(error);
        failed.push(i === 0 ? 'left' : 'right');
        return null;
      }),
    ),
  );
  const s = useEditorStore.getState();
  const cells = { ...s.cells };
  // Only two boxes now.
  for (const key of Object.keys(cells)) if (Number(key) > 1) delete cells[Number(key)];
  if (a) cells[0] = [a];
  if (b) cells[1] = [b];
  const design = toDesignSize(s.canvasSize);
  const preset = getPreset(LAYOUT_ID);
  useEditorStore.setState({
    layoutRoot: preset.root,
    presetId: preset.id,
    cells,
    boxFades: { ...FADES },
    boxEffects: {},
    elements: versusElements(left.name, right.name, stats, design.height),
    selection: null,
    swapSource: null,
  });
  const added = [a, b].flatMap((m) => (m ? [m.id] : []));
  if (added.length) void afterPicturesAdded(added);
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
  return failed;
}
