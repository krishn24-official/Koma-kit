import { useT } from '@/i18n';
import { Download, House, Redo2, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { redo, undo, useCanRedo, useCanUndo } from '@/store/useHistoryStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useGifStore } from '@/store/useGifStore';
import { useUiStore } from '@/store/useUiStore';
import { goHome } from '@/store/navigation';
import { Logo } from './Logo';

export function Header() {
  const openDownload = useUiStore((s) => s.setDownloadDialogOpen);
  const sheetOpen = useSheetStore((s) => s.active);
  const mosaicOpen = useMosaicStore((s) => s.active);
  const gifOpen = useGifStore((s) => s.active);
  const chartOpen = useChartStore((s) => s.active);
  const tierOpen = useTierStore((s) => s.active);
  const graphOpen = useGraphStore((s) => s.active);
  const mangaOpen = useMangaStore((s) => s.active);
  const flipbookOpen = useFlipbookStore((s) => s.active);
  // The card sheet, mosaic and GIF maker have no Reset/Save (they save themselves or aren't designs).
  const otherMode =
    sheetOpen ||
    mosaicOpen ||
    gifOpen ||
    chartOpen ||
    tierOpen ||
    graphOpen ||
    mangaOpen ||
    flipbookOpen;
  const atHome = useUiStore((s) => s.home) && !otherMode;
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const t = useT();
  // Crops and frame drawing have their own Cancel/Undo; stepping the design under them would confuse them.
  const busy = useUiStore((s) =>
    Boolean(s.cropRect || s.stickerCrop || s.mediaCrop || s.frameDraw),
  );

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 px-3 sm:px-5">
      {atHome ? (
        <Logo />
      ) : (
        <button
          type="button"
          onClick={goHome}
          aria-label={t('Home')}
          title={t('Home: all tools, new design')}
          className="-ml-1.5 flex items-center gap-1.5 rounded-lg py-1.5 pr-2 pl-1.5 text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          <House className="size-5 sm:hidden" aria-hidden />
          <span className="max-sm:hidden">
            <Logo />
          </span>
        </button>
      )}
      {!atHome && (
        <div className="flex items-center gap-1 sm:gap-2">
          {!otherMode && (
            <>
              <IconButton
                label={t('Undo (Ctrl+Z)')}
                icon={<Undo2 />}
                disabled={!canUndo || busy}
                onClick={() => undo()}
              />
              <IconButton
                label={t('Redo (Ctrl+Shift+Z)')}
                icon={<Redo2 />}
                disabled={!canRedo || busy}
                onClick={() => redo()}
              />
              <Button
                variant="ghost"
                size="sm"
                icon={<Save />}
                aria-haspopup="dialog"
                onClick={() => useTemplatesStore.getState().setSaveDialogOpen(true)}
              >
                <span className="hidden sm:inline">{t('Save')}</span>
                <span className="sr-only sm:hidden">{t('Save template')}</span>
              </Button>
            </>
          )}
          <Button
            variant="primary"
            size="sm"
            icon={<Download />}
            aria-haspopup="dialog"
            onClick={() => openDownload(true)}
          >
            {t('Download')}
          </Button>
        </div>
      )}
    </header>
  );
}
