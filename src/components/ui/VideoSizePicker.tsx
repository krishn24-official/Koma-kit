import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import { VIDEO_SHAPES, type SizeChoice } from '@/utils/videoSizes';

/**
 * Which sizes to make the video in: one or several at once (a file each). The shape
 * being edited is the first choice; at least one stays picked.
 */
export function VideoSizePicker<T extends SizeChoice>({
  value,
  onChange,
  asIs,
}: {
  value: T[];
  onChange: (shapes: T[]) => void;
  /** Offer the tool's own shape first, described like "1080 × 1350, as you made it". */
  asIs?: { label: string; places: string; ratio: number };
}) {
  const shapes = [
    ...(asIs ? [{ value: 'as-is' as const, ...asIs }] : []),
    ...VIDEO_SHAPES,
  ] as Array<{ value: T; label: string; places: string; ratio: number }>;
  const toggle = (shape: T) => {
    if (value.includes(shape)) {
      if (value.length > 1) onChange(value.filter((s) => s !== shape));
    } else onChange([...value, shape]);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium text-neutral-200">
        Sizes{' '}
        <span className="font-normal text-neutral-500">· pick one or more, a video for each</span>
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {shapes.map((s) => {
          const on = value.includes(s.value);
          const box = s.ratio >= 1 ? { w: 22, h: 22 / s.ratio } : { w: 22 * s.ratio, h: 22 };
          return (
            <button
              key={s.value}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(s.value)}
              className={cn(
                'relative flex gap-2 rounded-lg border p-2 text-left transition-colors',
                on
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-neutral-800 hover:border-neutral-600',
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
                <span
                  className={cn(
                    'rounded-[3px] border-2',
                    on ? 'border-brand-400' : 'border-neutral-500',
                  )}
                  style={{ width: box.w, height: box.h }}
                />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-neutral-100">{s.label}</span>
                <span className="block text-[11px] leading-snug text-neutral-400">{s.places}</span>
              </span>
              {on && (
                <Check className="absolute top-1.5 right-1.5 size-4 text-brand-400" aria-hidden />
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
