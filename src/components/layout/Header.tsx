import { Download, Redo2, RotateCcw, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useEditorStore } from '@/store/useEditorStore';
import { redo, undo, useCanRedo, useCanUndo } from '@/store/useHistoryStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useTierStore } from '@/store/useTierStore';
import { useGifStore } from '@/store/useGifStore';
import { useUiStore } from '@/store/useUiStore';
import { Logo } from './Logo';

export function Header() {
  const resetProject = useEditorStore((s) => s.resetProject);
  const openDownload = useUiStore((s) => s.setDownloadDialogOpen);
  const sheetOpen = useSheetStore((s) => s.active);
  const mosaicOpen = useMosaicStore((s) => s.active);
  const gifOpen = useGifStore((s) => s.active);
  const chartOpen = useChartStore((s) => s.active);
  const tierOpen = useTierStore((s) => s.active);
  const mangaOpen = useMangaStore((s) => s.active);
  // The card sheet, mosaic and GIF maker have no Reset/Save (they save themselves or aren't designs).
  const otherMode = sheetOpen || mosaicOpen || gifOpen || chartOpen || tierOpen || mangaOpen;
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  // Crops and frame drawing have their own Cancel/Undo; stepping the design under them would confuse them.
  const busy = useUiStore((s) =>
    Boolean(s.cropRect || s.stickerCrop || s.mediaCrop || s.frameDraw),
  );

  const handleReset = () => {
    if (
      !window.confirm(
        'Start over? All images, videos and text will be removed. (Undo brings them back.)',
      )
    )
      return;
    usePlaybackStore.getState().pause();
    usePlaybackStore.getState().seek(0);
    resetProject();
    useTemplatesStore.getState().clearCurrent();
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 px-3 sm:px-5">
      <Logo />
      <div className="flex items-center gap-1 sm:gap-2">
        {!otherMode && (
          <>
            <IconButton
              label="Undo (Ctrl+Z)"
              icon={<Undo2 />}
              disabled={!canUndo || busy}
              onClick={() => undo()}
            />
            <IconButton
              label="Redo (Ctrl+Shift+Z)"
              icon={<Redo2 />}
              disabled={!canRedo || busy}
              onClick={() => redo()}
            />
            <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={handleReset}>
              <span className="hidden sm:inline">Reset</span>
              <span className="sr-only sm:hidden">Reset</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<Save />}
              aria-haspopup="dialog"
              onClick={() => useTemplatesStore.getState().setSaveDialogOpen(true)}
            >
              <span className="hidden sm:inline">Save</span>
              <span className="sr-only sm:hidden">Save template</span>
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
          Download
        </Button>
      </div>
    </header>
  );
}
