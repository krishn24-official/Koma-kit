import { X } from 'lucide-react';
import { useEffect } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { SheetDownloadOptions } from '@/components/sheet/SheetDownloadOptions';
import { ChartDownloadOptions } from '@/components/chart/ChartDownloadOptions';
import { GifDownloadOptions } from '@/components/gif/GifDownloadOptions';
import { MosaicDownloadOptions } from '@/components/mosaic/MosaicDownloadOptions';
import { TierDownloadOptions } from '@/components/tier/TierDownloadOptions';
import { GraphDownloadOptions } from '@/components/graph/GraphDownloadOptions';
import { MangaDownloadOptions } from '@/components/manga/MangaDownloadOptions';
import { FlipbookDownloadOptions } from '@/components/flipbook/FlipbookDownloadOptions';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useGifStore } from '@/store/useGifStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { DownloadOptions } from './DownloadOptions';

/**
 * Opens from the header Download button: pick PNG / JPG / MP4, size and file name,
 * then download. Bottom sheet on phones, centred dialog on larger screens.
 */
export function DownloadDialog() {
  const open = useUiStore((s) => s.downloadDialogOpen);
  const setOpen = useUiStore((s) => s.setDownloadDialogOpen);
  // Hidden (but kept) under the progress screen: its blur would be redrawn every frame.
  const exporting = useUiStore((s) => s.videoExport !== null);
  const sheetOpen = useSheetStore((s) => s.active);
  const mosaicOpen = useMosaicStore((s) => s.active);
  const gifOpen = useGifStore((s) => s.active);
  const chartOpen = useChartStore((s) => s.active);
  const tierOpen = useTierStore((s) => s.active);
  const graphOpen = useGraphStore((s) => s.active);
  const mangaOpen = useMangaStore((s) => s.active);
  const flipbookOpen = useFlipbookStore((s) => s.active);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;
  const close = () => setOpen(false);

  return (
    <div
      className={cn(
        'fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4',
        exporting && 'hidden',
      )}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="download-dialog-title"
        className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="download-dialog-title" className="font-semibold">
            {flipbookOpen
              ? 'Download flipbook'
              : mangaOpen
                ? 'Download video or panels'
                : graphOpen
                  ? 'Download chart'
                  : tierOpen
                    ? 'Download tier list'
                    : chartOpen
                      ? 'Download chart'
                      : gifOpen
                        ? 'Download GIF'
                        : mosaicOpen
                          ? 'Download mosaic'
                          : sheetOpen
                            ? 'Download sheet'
                            : 'Download'}
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <div className="overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {flipbookOpen ? (
            <FlipbookDownloadOptions onDone={close} />
          ) : mangaOpen ? (
            <MangaDownloadOptions onDone={close} />
          ) : graphOpen ? (
            <GraphDownloadOptions onDone={close} />
          ) : tierOpen ? (
            <TierDownloadOptions onDone={close} />
          ) : chartOpen ? (
            <ChartDownloadOptions onDone={close} />
          ) : gifOpen ? (
            <GifDownloadOptions onDone={close} />
          ) : mosaicOpen ? (
            <MosaicDownloadOptions onDone={close} />
          ) : sheetOpen ? (
            <SheetDownloadOptions onDone={close} />
          ) : (
            <DownloadOptions onDone={close} />
          )}
        </div>
      </div>
    </div>
  );
}
