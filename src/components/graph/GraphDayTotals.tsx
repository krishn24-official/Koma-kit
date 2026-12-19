import { Calculator, Copy, Sigma } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { Toggle } from '@/components/ui/Toggle';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import {
  MAX_COLUMNS,
  changeText,
  collections,
  collectionsText,
  daysAreColumns,
  formatValue,
  isSingle,
  isTimeline,
  isTotalColumn,
  unitScale,
  type Collection,
} from '@/utils/graph';
import { fmt } from '@/utils/graph/core';

/**
 * "Day-wise totals" in the Data tab: from each day's number, the change from the day
 * before, the total so far, the overall total, the average and the best day. Worked out as
 * you type; nothing to set up.
 */
export function GraphDayTotals() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const scale = unitScale(look);
  const list = useMemo(() => collections(data, scale), [data, scale]);
  const days = list.reduce((n, c) => n + c.counted, 0);
  // Something to add up: two days or more.
  if (days < 2 || list.every((c) => c.counted === 0)) return null;

  // Exact to 2 decimals where the chart rounds (254.6 shows as 255 there); big numbers
  // ("1.2M", "12 Cr") as on the chart.
  const format = (n: number) =>
    look.numberStyle === 'full' || Math.abs(n) < 1000
      ? (n < 0 ? '-' : '') + look.prefix + fmt(Math.abs(n), 2) + look.suffix
      : formatValue(n, look);
  const columns = daysAreColumns(data);
  const hasTotal = data.series.some(isTotalColumn);
  const timeline = isTimeline(look.type) || look.type === 'rank';
  const canAddTotal = columns && !hasTotal && !timeline && data.series.length < MAX_COLUMNS;
  // Charts that draw a total line under the title.
  const canShowTotals = ['bar', 'column', 'line', 'versus'].includes(look.type);
  const canAddUp =
    !isSingle(look.type) &&
    !['pie', 'donut', 'treemap', 'table', 'score', 'verdict', 'calendar', 'rank', 'map'].includes(
      look.type,
    );

  const copy = async () => {
    const ui = useUiStore.getState();
    try {
      await navigator.clipboard.writeText(collectionsText(list, format));
      ui.showToast('Copied: paste it in your caption', 'success');
    } catch {
      ui.showToast("Couldn't copy. Allow clipboard access and try again", 'error');
    }
  };

  return (
    <PanelSection title="Day-wise totals">
      <p className="-mt-1 text-xs text-neutral-500">
        Worked out from each day&apos;s number as you type.
      </p>
      <div className="space-y-2">
        {list.map((c, i) => (
          <CollectionCard key={`${c.name}-${i}`} collection={c} format={format} open={i === 0} />
        ))}
      </div>
      {canAddUp && (
        <Toggle
          label="Show the total so far on the chart"
          checked={look.cumulative}
          onChange={(cumulative) => useGraphStore.getState().updateLook({ cumulative })}
        />
      )}
      {canShowTotals && (
        <Toggle
          label={
            columns && list.length > 1
              ? "Each movie's total under the title"
              : 'Total under the title'
          }
          checked={look.showTotal && (!columns || look.totalBy === 'items')}
          onChange={(on) =>
            useGraphStore
              .getState()
              .updateLook(
                on
                  ? { showTotal: true, ...(columns ? { totalBy: 'items' as const } : {}) }
                  : { showTotal: false },
              )
          }
        />
      )}
      {canAddUp && look.cumulative && (
        <p className="text-xs text-neutral-500">
          Day 2 shows Day 1 + Day 2, and so on. Keep typing each day&apos;s own number.
        </p>
      )}
      <div className={cn('grid gap-2', canAddTotal && 'grid-cols-2')}>
        {canAddTotal && (
          <Button
            size="sm"
            icon={<Sigma />}
            title="Adds a Total column with each row's days added up"
            onClick={() => useGraphStore.getState().addTotalColumn()}
          >
            Add Total column
          </Button>
        )}
        <Button
          size="sm"
          icon={<Copy />}
          title="Each day, its change and the total, ready to paste"
          onClick={() => void copy()}
        >
          Copy as text
        </Button>
      </div>
      {hasTotal && columns && (
        <p className="text-xs text-neutral-500">
          The Total column isn&apos;t counted as a day. It doesn&apos;t update itself: delete it and
          add it again after changing the numbers.
        </p>
      )}
    </PanelSection>
  );
}

function CollectionCard({
  collection: c,
  format,
  open,
}: {
  collection: Collection;
  format: (n: number) => string;
  open: boolean;
}) {
  return (
    <details open={open} className="group rounded-xl border border-neutral-800 bg-neutral-900/60">
      <summary className="flex cursor-pointer list-none items-start gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <Calculator className="mt-0.5 size-4 shrink-0 text-neutral-500" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-white">{c.name}</span>
          <span className="block text-xs text-neutral-400">
            {c.counted} {c.counted === 1 ? 'day' : 'days'}
            {c.counted > 1 && <> · avg {format(c.average)}/day</>}
            {c.best && c.counted > 1 && <> · best {c.best.name}</>}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[10px] tracking-wider text-neutral-500 uppercase">Total</span>
          <span className="block font-mono text-sm font-semibold text-white">
            {format(c.total)}
          </span>
        </span>
      </summary>
      <table className="w-full border-t border-neutral-800 text-xs">
        <thead>
          <tr className="text-neutral-500">
            <th className="px-3 py-1.5 text-left font-normal">Day</th>
            <th className="px-1 py-1.5 text-right font-normal">Collection</th>
            <th className="px-1 py-1.5 text-right font-normal">Change</th>
            <th className="px-3 py-1.5 text-right font-normal">So far</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {c.days.map((d, i) => (
            <tr key={`${d.name}-${i}`} className="border-t border-neutral-800/60">
              <td className="max-w-24 truncate px-3 py-1.5 font-sans text-neutral-300">{d.name}</td>
              <td className="px-1 py-1.5 text-right text-neutral-200">
                {d.value === null ? '–' : format(d.value)}
              </td>
              <td
                className={cn(
                  'px-1 py-1.5 text-right',
                  d.change === null
                    ? 'text-neutral-600'
                    : d.change >= 0
                      ? 'text-emerald-400'
                      : 'text-red-400',
                )}
              >
                {d.change === null ? '–' : changeText(d.change)}
              </td>
              <td className="px-3 py-1.5 text-right text-neutral-400">
                {d.value === null ? '' : format(d.soFar)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
