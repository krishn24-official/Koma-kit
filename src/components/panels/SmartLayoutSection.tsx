import { Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { PanelSection } from '@/components/ui/PanelSection';
import { DEFAULT_TRANSFORM } from '@/constants/editor';
import { useCurrentAspectRatio, useCurrentLayout } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { CellMedia } from '@/types';
import { cn } from '@/utils/cn';
import { getCellRects } from '@/utils/layoutMath';
import { resolveLayout } from '@/utils/layoutTree';
import { currentKept, pictureShape, rankLayouts, type LayoutFit } from '@/utils/smartLayout';
import { LayoutThumbnail } from './LayoutThumbnail';

/**
 * Layouts that suit the pictures' shapes (least cut off), for the pictures already in
 * the boxes. Picking one also puts each picture in the box that suits it.
 */
export function SmartLayoutSection() {
  const cells = useEditorStore((s) => s.cells);
  const style = useEditorStore((s) => s.style);
  const presetId = useEditorStore((s) => s.presetId);
  const layout = useCurrentLayout();
  const design = useCurrentAspectRatio();

  /** Filled boxes, in box order (each box's items move together). */
  const groups = useMemo(
    () =>
      layout.cells
        .map((_, i) => cells[i])
        .filter((items): items is CellMedia[] => !!items && items.length > 0),
    [cells, layout],
  );
  const shapes = useMemo(() => groups.map((items) => pictureShape(items[0]!)), [groups]);
  const fits = useMemo(
    () => rankLayouts(shapes, design, style).slice(0, 3),
    [shapes, design, style],
  );
  const nowKept = useMemo(() => {
    const filled = layout.cells.map((_, i) => !!cells[i]?.length);
    const rects = getCellRects(layout.cells, design, style, 1).filter((_, i) => filled[i]);
    return currentKept(
      shapes,
      rects.map((r) => r.width / Math.max(1, r.height)),
    );
  }, [cells, layout, design, style, shapes]);

  if (groups.length < 2 || fits.length === 0) return null;
  const ratio = design.height / design.width;

  const apply = (fit: LayoutFit) => {
    const root = fit.preset.root;
    const next: Record<number, CellMedia[]> = {};
    fit.order.forEach((group, box) => {
      // A new box shape: start filled and centred.
      next[box] = groups[group]!.map((item) => ({ ...item, transform: { ...DEFAULT_TRANSFORM } }));
    });
    useEditorStore.setState({
      layoutRoot: root,
      presetId: fit.preset.id,
      cells: next,
      selection: null,
      swapSource: null,
    });
    useUiStore
      .getState()
      .showToast(
        `${fit.preset.name}: keeps ${Math.round(fit.kept * 100)}% of your pictures`,
        'success',
      );
  };

  return (
    <PanelSection title="Best fit for your pictures">
      <p className="mb-3 text-xs text-neutral-400">
        Layouts that cut off the least of your {groups.length} pictures. Now:{' '}
        {Math.round(nowKept * 100)}% shown.
      </p>
      <div className="grid grid-cols-3 gap-2">
        {fits.map((fit) => {
          const active = fit.preset.id === presetId;
          return (
            <button
              key={fit.preset.id}
              type="button"
              aria-label={`${fit.preset.name}, keeps ${Math.round(fit.kept * 100)}%`}
              aria-pressed={active}
              onClick={() => apply(fit)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg border p-2 transition-colors',
                active
                  ? 'border-brand-500 bg-brand-500/10 text-brand-400'
                  : 'border-neutral-800 text-neutral-500 hover:border-neutral-600',
              )}
            >
              <span className="flex aspect-square w-full items-center justify-center">
                <LayoutThumbnail layout={resolveLayout(fit.preset.root)} ratio={ratio} />
              </span>
              <span className="flex items-center gap-1 text-xs text-neutral-200">
                <Sparkles className="size-3" aria-hidden />
                {Math.round(fit.kept * 100)}%
              </span>
            </button>
          );
        })}
      </div>
    </PanelSection>
  );
}
