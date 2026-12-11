import { DownloadDialog } from '@/components/download/DownloadDialog';
import { SaveTemplateDialog } from '@/components/templates/SaveTemplateDialog';
import { CellToolbar } from '@/components/editor/CellToolbar';
import { RemoveBackgroundDialog } from '@/components/editor/RemoveBackgroundDialog';
import { RemoveObjectDialog } from '@/components/editor/RemoveObjectDialog';
import { UpscaleDialog } from '@/components/editor/UpscaleDialog';
import { BlurBackgroundDialog } from '@/components/editor/BlurBackgroundDialog';
import { ScreentoneDialog } from '@/components/editor/ScreentoneDialog';
import { LineArtDialog } from '@/components/editor/LineArtDialog';
import { AnimeNewsDialog } from '@/components/editor/AnimeNewsDialog';
import { ScreenshotCaptionsDialog } from '@/components/editor/ScreenshotCaptionsDialog';
import { FormPhotoDialog } from '@/components/editor/FormPhotoDialog';
import { PassportPhotoDialog } from '@/components/editor/PassportPhotoDialog';
import { StickerMakerDialog } from '@/components/sticker/StickerMakerDialog';
import { CompressImageDialog } from '@/components/editor/CompressImageDialog';
import { PosterLooksDialog } from '@/components/editor/PosterLooksDialog';
import { CharacterFrontDialog } from '@/components/editor/CharacterFrontDialog';
import { BatchPostsDialog } from '@/components/editor/BatchPostsDialog';
import { EmojiPicker } from '@/components/editor/EmojiPicker';
import { PostSetBar } from '@/components/editor/PostSetBar';
import { TodayAnimeDialog } from '@/components/editor/TodayAnimeDialog';
import { BatchBackgroundDialog } from '@/components/editor/BatchBackgroundDialog';
import { PictureToolStartDialog } from '@/components/editor/PictureToolStartDialog';
import { FlipbookMobilePanel, FlipbookSidebar } from '@/components/flipbook/FlipbookPanels';
import { FlipbookWorkspace } from '@/components/flipbook/FlipbookWorkspace';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { FrameGrabber } from '@/components/framegrab/FrameGrabber';
import { ShareReadyDialog } from '@/components/download/ShareReadyDialog';
import { InstallBanner } from '@/components/layout/InstallBanner';
import { Workspace } from '@/components/editor/Workspace';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { Header } from '@/components/layout/Header';
import { HomeScreen, useSkipHomeForLastDesign } from '@/components/home/HomeScreen';
import { StorageDialog } from '@/components/home/StorageDialog';
import { VersionsDialog } from '@/components/home/VersionsDialog';
import { MobilePanel } from '@/components/layout/MobilePanel';
import { Sidebar } from '@/components/layout/Sidebar';
import { ChartMobilePanel, ChartSidebar } from '@/components/chart/ChartPanels';
import { ChartWorkspace } from '@/components/chart/ChartWorkspace';
import { MangaMobilePanel, MangaSidebar } from '@/components/manga/MangaPanels';
import { MangaWorkspace } from '@/components/manga/MangaWorkspace';
import { TierMobilePanel, TierSidebar } from '@/components/tier/TierPanels';
import { TierWorkspace } from '@/components/tier/TierWorkspace';
import { GraphMobilePanel, GraphSidebar } from '@/components/graph/GraphPanels';
import { GraphWorkspace } from '@/components/graph/GraphWorkspace';
import { GifMobilePanel, GifSidebar } from '@/components/gif/GifPanels';
import { GifWorkspace } from '@/components/gif/GifWorkspace';
import { MosaicMobilePanel, MosaicSidebar } from '@/components/mosaic/MosaicPanels';
import { MosaicWorkspace } from '@/components/mosaic/MosaicWorkspace';
import { EditingCardBar, SheetMobilePanel, SheetSidebar } from '@/components/sheet/SheetChrome';
import { SheetToolbar } from '@/components/sheet/SheetToolbar';
import { SheetWorkspace } from '@/components/sheet/SheetWorkspace';
import { TimelineBar } from '@/components/timeline/TimelineBar';
import { VoiceNotePlayer } from '@/components/timeline/VoiceNotePlayer';
import { ExportProgress } from '@/components/ui/ExportProgress';
import { Toast } from '@/components/ui/Toast';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useDeepLink } from '@/hooks/useDeepLink';
import { usePasteShortcut } from '@/hooks/usePaste';
import { usePlaybackLoop } from '@/hooks/usePlaybackLoop';
import { useVideoFormatDefault } from '@/hooks/useVideoFormatDefault';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useGifStore } from '@/store/useGifStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useUiStore } from '@/store/useUiStore';
import { goHome } from '@/store/navigation';

export default function App() {
  useKeyboardShortcuts();
  usePlaybackLoop();
  usePasteShortcut();
  useDeepLink();
  useVideoFormatDefault();
  useSkipHomeForLastDesign();
  const home = useUiStore((s) => s.home);
  const sheetOpen = useSheetStore((s) => s.active);
  const mosaicOpen = useMosaicStore((s) => s.active);
  const gifOpen = useGifStore((s) => s.active);
  const chartOpen = useChartStore((s) => s.active);
  const mangaOpen = useMangaStore((s) => s.active);
  const tierOpen = useTierStore((s) => s.active);
  const graphOpen = useGraphStore((s) => s.active);
  const flipbookOpen = useFlipbookStore((s) => s.active);
  /** Which screen shows, so a crash in one is cleared when another opens. */
  const screen = flipbookOpen
    ? 'flipbook'
    : mangaOpen
      ? 'manga'
      : graphOpen
        ? 'graph'
        : tierOpen
          ? 'tier'
          : chartOpen
            ? 'chart'
            : gifOpen
              ? 'gif'
              : mosaicOpen
                ? 'mosaic'
                : sheetOpen
                  ? 'sheet'
                  : home
                    ? 'home'
                    : 'editor';

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header />
      <div className="flex min-h-0 flex-1">
        <ErrorBoundary actionLabel="Back to Home" onRecover={goHome} resetKey={screen}>
          {flipbookOpen ? (
            <>
              <FlipbookSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <FlipbookWorkspace />
                <FlipbookMobilePanel />
              </main>
            </>
          ) : mangaOpen ? (
            <>
              <MangaSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <MangaWorkspace />
                <MangaMobilePanel />
              </main>
            </>
          ) : graphOpen ? (
            <>
              <GraphSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <GraphWorkspace />
                <GraphMobilePanel />
              </main>
            </>
          ) : tierOpen ? (
            <>
              <TierSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <TierWorkspace />
                <TierMobilePanel />
              </main>
            </>
          ) : chartOpen ? (
            <>
              <ChartSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <ChartWorkspace />
                <ChartMobilePanel />
              </main>
            </>
          ) : gifOpen ? (
            <>
              <GifSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <GifWorkspace />
                <GifMobilePanel />
              </main>
            </>
          ) : mosaicOpen ? (
            <>
              <MosaicSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <MosaicWorkspace />
                <MosaicMobilePanel />
              </main>
            </>
          ) : sheetOpen ? (
            <>
              <SheetSidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <SheetWorkspace />
                <SheetToolbar />
                <SheetMobilePanel />
              </main>
            </>
          ) : home ? (
            <HomeScreen />
          ) : (
            <>
              <Sidebar />
              <main className="flex min-w-0 flex-1 flex-col">
                <EditingCardBar />
                <PostSetBar />
                <Workspace />
                <TimelineBar />
                <VoiceNotePlayer />
                <CellToolbar />
                <MobilePanel />
              </main>
            </>
          )}
        </ErrorBoundary>
      </div>
      <FrameGrabber />
      <DownloadDialog />
      <SaveTemplateDialog />
      <RemoveBackgroundDialog />
      <RemoveObjectDialog />
      <UpscaleDialog />
      <BlurBackgroundDialog />
      <ScreentoneDialog />
      <LineArtDialog />
      <AnimeNewsDialog />
      <ScreenshotCaptionsDialog />
      <FormPhotoDialog />
      <PassportPhotoDialog />
      <StickerMakerDialog />
      <CompressImageDialog />
      <PosterLooksDialog />
      <CharacterFrontDialog />
      <BatchPostsDialog />
      <EmojiPicker />
      <TodayAnimeDialog />
      <BatchBackgroundDialog />
      <PictureToolStartDialog />
      <ShareReadyDialog />
      <StorageDialog />
      <VersionsDialog />
      <InstallBanner />
      <Toast />
      <ExportProgress />
    </div>
  );
}
