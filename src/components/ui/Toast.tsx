import { Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { canShareFiles } from '@/hooks/useExport';
import { useUiStore, type ToastTone } from '@/store/useUiStore';
import { cn } from '@/utils/cn';

const TONES: Record<ToastTone, string> = {
  info: 'bg-neutral-100 text-neutral-900',
  success: 'bg-emerald-500 text-white',
  error: 'bg-red-500 text-white',
};

/** A message with a Share button stays longer, so there's time to tap it. */
const SHORT = 3000;
const WITH_SHARE = 7000;

export function Toast() {
  const toast = useUiStore((s) => s.toast);
  const dismiss = useUiStore((s) => s.dismissToast);
  const [canShare] = useState(canShareFiles);
  const share =
    canShare && toast?.share && navigator.canShare?.({ files: toast.share }) ? toast.share : null;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismiss, share ? WITH_SHARE : SHORT);
    return () => clearTimeout(timer);
  }, [toast, dismiss, share]);

  const onShare = async () => {
    if (!share) return;
    dismiss();
    try {
      await navigator.share({ files: share });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      useUiStore.getState().setReadyToShare(share);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-8"
    >
      {toast && (
        <div
          key={toast.id}
          className={cn(
            'pointer-events-auto flex max-w-sm items-center gap-3 rounded-full px-4 py-2 text-center text-sm font-medium shadow-lg',
            share && 'py-1.5 pr-1.5',
            TONES[toast.tone],
          )}
        >
          <span>{toast.message}</span>
          {share && (
            <button
              type="button"
              onClick={() => void onShare()}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 text-sm font-semibold hover:bg-black/30"
            >
              <Share2 className="size-4" aria-hidden />
              Share
            </button>
          )}
        </div>
      )}
    </div>
  );
}
