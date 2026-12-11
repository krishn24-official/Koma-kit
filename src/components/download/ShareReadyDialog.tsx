import { Download, RotateCw, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { canShareFiles } from '@/hooks/useExport';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';

/** Small previews of the files, freed when the files change. */
function usePreviews(files: File[]): string[] {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

/**
 * Files that are ready, waiting for a tap. Used when a file took too long to make for
 * the share sheet to open by itself (phones only allow it right after a tap), and for
 * the slides of a carousel: browsers block several downloads at once, so each slide gets
 * its own Save button (a tap is always allowed).
 */
export function ShareReadyDialog() {
  const ready = useUiStore((s) => s.readyToShare);
  const setFile = useUiStore((s) => s.setReadyToShare);
  const files = useMemo(
    () => (ready === null ? [] : Array.isArray(ready) ? ready : [ready]),
    [ready],
  );
  const file = files[0] ?? null;
  const many = files.length > 1;
  const previews = usePreviews(many ? files : []);
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [canShare] = useState(canShareFiles);

  useEffect(() => setSaved(new Set()), [files]);

  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setFile(null);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, setFile]);

  if (!file) return null;
  const close = () => setFile(null);
  // Several videos are the same video in several sizes; several pictures are slides.
  const videos = many && files.every((f) => f.type.startsWith('video/') || f.type === 'image/gif');
  const item = videos ? 'video' : 'picture';
  const kind = many
    ? `${files.length} ${videos ? (files.every((f) => f.type === 'image/gif') ? 'GIFs' : 'videos') : 'pictures'}`
    : file.type.startsWith('video/')
      ? 'video'
      : file.type === 'image/gif'
        ? 'GIF'
        : 'picture';

  const save = (i: number) => {
    const f = files[i]!;
    downloadBlob(f, f.name);
    setSaved((s) => new Set(s).add(i));
  };

  const share = async () => {
    try {
      await navigator.share({ files });
      close();
    } catch (error) {
      // Closing the share sheet without picking an app is fine: keep the box open.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (many) {
        useUiStore.getState().showToast("Couldn't share. Save them one by one instead", 'info');
        return;
      }
      downloadBlob(file, file.name);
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
        className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-2xl"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 id="share-ready-title" className="font-semibold">
            Your {kind} {many ? 'are' : 'is'} ready
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <p className="mb-4 text-sm text-neutral-400">
          {many
            ? videos
              ? 'One for each size. Save the ones you need, or share them all at once.'
              : 'Save each one, then post them in this order. Or share them all at once.'
            : 'Tap Share to send it to X, Instagram or any app.'}
        </p>

        {many ? (
          <>
            <ul
              className="mb-3 min-h-0 space-y-2 overflow-y-auto"
              aria-label={videos ? 'Videos' : 'Pictures'}
            >
              {files.map((f, i) => (
                <li key={f.name} className="flex items-center gap-3">
                  <span className="w-5 shrink-0 text-center text-sm font-semibold text-neutral-400 tabular-nums">
                    {i + 1}
                  </span>
                  {f.type.startsWith('video/') ? (
                    <video
                      src={previews[i]}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-12 w-16 shrink-0 rounded border border-neutral-700 bg-neutral-800 object-contain"
                    />
                  ) : (
                    <img
                      src={previews[i]}
                      alt=""
                      className="h-12 w-16 shrink-0 rounded border border-neutral-700 bg-neutral-800 object-contain"
                    />
                  )}
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm break-all text-neutral-300">
                    {f.name}
                  </span>
                  <Button
                    size="sm"
                    icon={saved.has(i) ? <RotateCw /> : <Download />}
                    onClick={() => save(i)}
                    aria-label={`Save ${item} ${i + 1}`}
                  >
                    {saved.has(i) ? 'Again' : 'Save'}
                  </Button>
                </li>
              ))}
            </ul>
            {saved.size > 0 && (
              <p className="mb-3 rounded-lg bg-neutral-800/60 px-3 py-2 text-xs text-neutral-300">
                They go to your browser's download folder (Ctrl+J shows them in Chrome). Nothing
                there? Chrome may be blocking this page's downloads: look for a blocked-download
                icon at the right of the address bar and allow it, or reload the page (your design
                stays) and save again.
              </p>
            )}
            <div className={canShare ? 'grid grid-cols-2 gap-2' : undefined}>
              <Button fullWidth onClick={close}>
                Done
              </Button>
              {canShare && (
                <Button variant="primary" icon={<Share2 />} onClick={() => void share()}>
                  Share all
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button
              icon={<Download />}
              onClick={() => {
                downloadBlob(file, file.name);
                close();
              }}
            >
              Download
            </Button>
            <Button variant="primary" icon={<Share2 />} onClick={() => void share()}>
              Share
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
