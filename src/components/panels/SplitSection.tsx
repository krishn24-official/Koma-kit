import { Columns3 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DEFAULT_CANVAS_SIZE } from '@/constants/canvasSizes';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useEditorStore } from '@/store/useEditorStore';
import type { SlideShape, SlideSplit } from '@/types';
import {
  MAX_SLIDES,
  SLIDE_SIZES,
  slideRow,
  X_GRID_MAX,
  splitCanvasSize,
  splitLayout,
  splitPieces,
  type SplitPiece,
} from '@/utils/slideSplit';

type Mode = 'off' | 'instagram' | 'x';

const MODES = [
  { value: 'off', label: 'One picture' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'x', label: 'X post' },
] as const satisfies ReadonlyArray<{ value: Mode; label: string }>;

const SHAPES = (['4:5', '1:1', '3:4'] as const).map((shape) => ({
  value: shape,
  label: shape,
  hint: `${SLIDE_SIZES[shape].width}×${SLIDE_SIZES[shape].height}`,
}));

/** 2–4 make X's grid; "5 to 20" a row of pictures swiped through. */
const X_COUNTS = [
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5 to 20' },
] as const;

/** The pieces drawn small, numbered in posting order. */
function SplitDiagram({ pieces, ratio }: { pieces: SplitPiece[]; ratio: number }) {
  const width = 240;
  const height = Math.max(36, Math.min(160, width / ratio));
  return (
    <div
      className="relative mx-auto overflow-hidden rounded-md bg-neutral-800"
      style={{ width: Math.min(width, height * ratio), height }}
      aria-hidden
    >
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute flex items-center justify-center border border-neutral-950 bg-brand-500/20 text-xs font-semibold text-brand-300"
          style={{
            left: `${p.x * 100}%`,
            top: `${p.y * 100}%`,
            width: `${p.w * 100}%`,
            height: `${p.h * 100}%`,
          }}
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
}

/**
 * Turns the canvas into one wide design cut into slides: an Instagram carousel or the
 * 2–20 pictures of a post on X. The cuts show on the canvas; downloads come out in pieces.
 */
export function SplitSection() {
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const setCanvasSize = useEditorStore((s) => s.setCanvasSize);
  const split = canvasSize.split;
  const mode: Mode = split?.platform ?? 'off';
  const row = split ? slideRow(split) : null;

  const apply = (next: SlideSplit | null) =>
    setCanvasSize(next ? splitCanvasSize(next) : DEFAULT_CANVAS_SIZE);

  const setMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'off') apply(null);
    else if (next === 'instagram') apply({ platform: 'instagram', slides: 3, shape: '4:5' });
    else apply({ platform: 'x', pictures: 2 });
  };

  return (
    <div className="space-y-3">
      <SegmentedControl ariaLabel="Split into" options={MODES} value={mode} onChange={setMode} />

      {!split && (
        <p className="text-xs text-neutral-400">
          Make one wide design and download it in pieces that join up: an Instagram carousel, or the
          2 to 20 pictures of a post on X. Both take up to 20.
        </p>
      )}

      {split?.platform === 'instagram' && (
        <>
          <NumberStepper
            label="Slides"
            value={split.slides}
            min={2}
            max={MAX_SLIDES}
            onChange={(slides) => apply({ ...split, slides })}
          />
          <SegmentedControl
            ariaLabel="Slide shape"
            options={SHAPES}
            value={split.shape}
            onChange={(shape: SlideShape) => apply({ ...split, shape })}
          />
        </>
      )}

      {split?.platform === 'x' && (
        <>
          <SegmentedControl
            ariaLabel="Pictures in the post"
            options={X_COUNTS}
            value={Math.min(split.pictures, 5)}
            onChange={(pictures) =>
              apply(
                pictures > X_GRID_MAX
                  ? {
                      platform: 'x',
                      pictures: Math.max(pictures, split.pictures),
                      shape: split.shape,
                    }
                  : { platform: 'x', pictures },
              )
            }
          />
          {split.pictures > X_GRID_MAX && (
            <>
              <NumberStepper
                label="Pictures"
                value={split.pictures}
                min={X_GRID_MAX + 1}
                max={MAX_SLIDES}
                onChange={(pictures) => apply({ ...split, pictures })}
              />
              <SegmentedControl
                ariaLabel="Picture shape"
                options={SHAPES}
                value={split.shape ?? '1:1'}
                onChange={(shape: SlideShape) => apply({ ...split, shape })}
              />
            </>
          )}
        </>
      )}

      {split && (
        <>
          <SplitDiagram pieces={splitPieces(split)} ratio={canvasSize.width / canvasSize.height} />
          <p className="text-xs text-neutral-400">
            {split.platform === 'instagram'
              ? `Each slide is ${SLIDE_SIZES[split.shape].width} × ${SLIDE_SIZES[split.shape].height}. Let pictures and text run across the dashed cuts so they join up as people swipe.`
              : row
                ? `Each picture is ${SLIDE_SIZES[row.shape].width} × ${SLIDE_SIZES[row.shape].height}. X takes up to 20 in one post (since November 2026); people swipe through them in this order. Older X apps may show only the first 4 until they update.`
                : 'X shows them as this grid in the timeline, and one by one in this order when tapped. The grid can be cropped a little differently in the app and on the website, so keep faces and text away from the edges.'}
          </p>
          <Button
            fullWidth
            size="sm"
            icon={<Columns3 />}
            onClick={() => useEditorStore.getState().setLayoutTree(splitLayout(split))}
          >
            {split.platform === 'instagram' ? 'One box per slide' : 'One box per picture'}
          </Button>
          {row && row.slides > 4 && (
            <p className="text-xs text-amber-300">
              Each slide gets small on a phone screen. With 5 or more, a tablet or computer is
              easier.
            </p>
          )}
        </>
      )}
    </div>
  );
}
