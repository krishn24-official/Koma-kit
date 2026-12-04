import { Download, Share2, X } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';

/**
 * Shown when a file took too long to make for the share sheet to open by itself (phones
 * only allow it right after a tap): one more tap on Share opens it.
 */
export function ShareReadyDialog() {
  const ready = useUiStore((s) => s.readyToShare);
  const setFile = useUiStore((s) => s.setReadyToShare);
  const files = ready === null ? [] : Array.isArray(ready) ? ready : [ready];
  const file = files[0] ?? null;

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setFile(null);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, setFile]);

  if (!file) return null;
  const close = () => setFile(null);
  const kind =
    files.length > 1
      ? `${files.length} pictures`
      : file.type.startsWith('video/')
        ? 'video'
        : file.type === 'image/gif'
          ? 'GIF'
          : 'picture';
  const downloadAll = async () => {
    for (const [i, f] of files.entries()) {
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, 300));
      downloadBlob(f, f.name);
    }
  };

  const share = async () => {
    try {
      await navigator.share({ files });
      close();
    } catch (error) {
      // Closing the share sheet without picking an app is fine: keep the box open.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      void downloadAll();
      useUiStore.getState().showToast("Couldn't share, so the file was downloaded", 'info');
      close();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-ready-title"
        className="w-full rounded-t-2xl border border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-2xl"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 id="share-ready-title" className="font-semibold">
            Your {kind} {files.length > 1 ? 'are' : 'is'} ready
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <p className="mb-4 text-sm text-neutral-400">
          Tap Share to send it to X, Instagram or any app.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            icon={<Download />}
            onClick={() => {
              void downloadAll();
              close();
            }}
          >
            Download
          </Button>
          <Button variant="primary" icon={<Share2 />} onClick={() => void share()}>
            Share
          </Button>
        </div>
      </div>
    </div>
  );
}
