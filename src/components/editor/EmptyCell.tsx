import { ClipboardPaste, Clock, ImagePlus } from 'lucide-react';
import { cn } from '@/utils/cn';

interface EmptyCellProps {
  compact: boolean;
  highlighted: boolean;
  /** The box is selected: shows its Choose / Paste buttons. */
  selected: boolean;
  /** Set when the cell has media scheduled for later, e.g. "Starts at 0:05.0". */
  upcomingLabel?: string;
  /** Opens the file picker (only from the Choose button, never from tapping the box). */
  onChoose: () => void;
  /** Shows a Paste button next to Choose (where the clipboard can be read). */
  onPaste?: () => void;
}

const pill =
  'flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium [&_svg]:size-3.5';

/**
 * Placeholder for a cell with nothing showing. Tapping the box only selects it, so a
 * picture can be pasted; the file picker opens from its Choose button. Editor only.
 */
export function EmptyCell({
  compact,
  highlighted,
  selected,
  upcomingLabel,
  onChoose,
  onPaste,
}: EmptyCellProps) {
  const Icon = upcomingLabel ? Clock : ImagePlus;
  const showButtons = selected && !compact && !upcomingLabel;

  return (
    <div
      className={cn(
        'absolute inset-0 flex flex-col items-center justify-center gap-1.5 border border-dashed px-1 text-center text-neutral-400 transition-colors',
        highlighted
          ? 'border-brand-400 bg-brand-500/20 text-neutral-200'
          : 'border-neutral-400/30 bg-neutral-500/10 hover:bg-neutral-500/20 hover:text-neutral-200',
      )}
      style={{ borderRadius: 'inherit' }}
    >
      {showButtons ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={onChoose}
            className={cn(pill, 'bg-brand-500 text-white hover:bg-brand-400')}
          >
            <ImagePlus aria-hidden />
            Choose file
          </button>
          {onPaste && (
            <button
              type="button"
              onClick={onPaste}
              className={cn(
                pill,
                'border border-neutral-500/50 bg-neutral-900/80 text-neutral-200 hover:border-brand-400',
              )}
            >
              <ClipboardPaste aria-hidden />
              Paste
            </button>
          )}
        </div>
      ) : (
        <>
          <Icon className={compact ? 'size-4' : 'size-6'} aria-hidden />
          <span className={compact ? 'sr-only' : 'text-xs font-medium'}>
            {upcomingLabel ?? 'Photo or video'}
          </span>
        </>
      )}
    </div>
  );
}
