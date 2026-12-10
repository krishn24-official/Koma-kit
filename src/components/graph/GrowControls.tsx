import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useGraphStore } from '@/store/useGraphStore';
import { growItems, growTime, type GrowStyle } from '@/utils/graph';

const STYLES = [
  { value: 'together', label: 'Together', hint: 'All at once' },
  { value: 'oneByOne', label: 'One by one', hint: 'Day 2 after Day 1' },
] as const satisfies ReadonlyArray<{ value: GrowStyle; label: string; hint: string }>;

const GROW_TIMES = [
  { value: 1, label: 'Quick', hint: '1 s' },
  { value: 2, label: 'Normal', hint: '2 s' },
  { value: 3.5, label: 'Slow', hint: '3.5 s' },
] as const;

const ITEM_TIMES = [
  { value: 0.3, label: 'Fast', hint: '0.3 s' },
  { value: 0.6, label: 'Normal', hint: '0.6 s' },
  { value: 1, label: 'Slow', hint: '1 s' },
  { value: 1.5, label: 'Slower', hint: '1.5 s' },
] as const;

/** How a still chart grows in its video: together or one by one, and how fast. */
export function GrowControls() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  const oneByOne = look.growStyle === 'oneByOne';
  const items = growItems(data, look);
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-sm text-neutral-300">How it grows</p>
        <SegmentedControl
          ariaLabel="How it grows"
          options={STYLES}
          value={look.growStyle}
          onChange={(growStyle) => update({ growStyle })}
        />
      </div>
      <div>
        <p className="mb-1.5 text-sm text-neutral-300">
          {oneByOne ? 'Time for each one' : 'Growing time'}
        </p>
        {oneByOne ? (
          <SegmentedControl
            ariaLabel="Time for each one"
            options={ITEM_TIMES}
            value={look.itemSeconds as (typeof ITEM_TIMES)[number]['value']}
            onChange={(itemSeconds) => update({ itemSeconds })}
          />
        ) : (
          <SegmentedControl
            ariaLabel="Growing time"
            options={GROW_TIMES}
            value={look.growSeconds as (typeof GROW_TIMES)[number]['value']}
            onChange={(growSeconds) => update({ growSeconds })}
          />
        )}
      </div>
      <p className="text-xs text-neutral-500">
        {oneByOne
          ? `Each grows and counts up before the next starts: ${items} × ${look.itemSeconds} s = ${growTime(data, look).toFixed(1)} s, then the finished chart stays for a moment.`
          : 'Everything grows at once, then the finished chart stays for a moment.'}{' '}
        Press play under the chart to watch.
      </p>
    </div>
  );
}
