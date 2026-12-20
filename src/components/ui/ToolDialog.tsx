import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useT } from '@/i18n';
import { IconButton } from './IconButton';

interface Props {
  /** Unique, for the title's id. */
  id: string;
  title: string;
  icon: ReactNode;
  /** While true, the dialog can't be closed (work in progress). */
  busy: boolean;
  /**
   * While true, a tap outside the dialog doesn't close it (so a slip after adjusting
   * something doesn't throw the work away); the close button and Escape still do.
   */
  keepOnOutsideTap?: boolean;
  onClose: () => void;
  /** Buttons at the bottom (kept in view while the rest scrolls). */
  footer?: ReactNode;
  children: ReactNode;
}

/** A tool in a sheet: rises from the bottom on phones, centred on bigger screens. */
export function ToolDialog({
  id,
  title,
  icon,
  busy,
  keepOnOutsideTap = false,
  onClose,
  footer,
  children,
}: Props) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !busy && !keepOnOutsideTap) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
            <span className="text-brand-400 [&_svg]:size-5" aria-hidden>
              {icon}
            </span>
            {title}
          </h2>
          <IconButton label={t('Close')} icon={<X />} onClick={onClose} disabled={busy} />
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
