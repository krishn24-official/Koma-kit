import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { CellToolbar } from '@/components/editor/CellToolbar';
import { PostSetBar } from '@/components/editor/PostSetBar';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { ShareReadyDialog } from '@/components/download/ShareReadyDialog';
import { InstallBanner } from '@/components/layout/InstallBanner';
import { Workspace } from '@/components/editor/Workspace';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { Header } from '@/components/layout/Header';
import { HomeScreen, useSkipHomeForLastDesign } from '@/components/home/HomeScreen';
import { StorageDialog } from '@/components/home/StorageDialog';
import { NavDrawer } from '@/components/home/NavSidebar';
import { PicturePicker } from '@/components/home/PicturePicker';
import { ToolSearch } from '@/components/home/ToolSearch';
import { VersionsDialog } from '@/components/home/VersionsDialog';
import { MobilePanel } from '@/components/layout/MobilePanel';
import { Sidebar } from '@/components/layout/Sidebar';
import { EditingCardBar, SheetMobilePanel, SheetSidebar } from '@/components/sheet/SheetChrome';
import { SheetToolbar } from '@/components/sheet/SheetToolbar';
import { SheetWorkspace } from '@/components/sheet/SheetWorkspace';
import { TimelineBar } from '@/components/timeline/TimelineBar';
import { SoundsPlayer } from '@/components/timeline/SoundsPlayer';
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
import { useShallow } from 'zustand/react/shallow';
import { useModelAskStore } from '@/store/modelAsk';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { goHome } from '@/store/navigation';

/** Dialogs are loaded the first time they open, then stay (they keep what was picked). */
const FrameGrabber = lazy(() =>
  import('@/components/framegrab/FrameGrabber').then((mod) => ({ default: mod.FrameGrabber })),
);
const DownloadDialog = lazy(() =>
  import('@/components/download/DownloadDialog').then((mod) => ({ default: mod.DownloadDialog })),
);
const SaveTemplateDialog = lazy(() =>
  import('@/components/templates/SaveTemplateDialog').then((mod) => ({
    default: mod.SaveTemplateDialog,
  })),
);
const RemoveBackgroundDialog = lazy(() =>
  import('@/components/editor/RemoveBackgroundDialog').then((mod) => ({
    default: mod.RemoveBackgroundDialog,
  })),
);
const RemoveObjectDialog = lazy(() =>
  import('@/components/editor/RemoveObjectDialog').then((mod) => ({
    default: mod.RemoveObjectDialog,
  })),
);
const UpscaleDialog = lazy(() =>
  import('@/components/editor/UpscaleDialog').then((mod) => ({ default: mod.UpscaleDialog })),
);
const BlurBackgroundDialog = lazy(() =>
  import('@/components/editor/BlurBackgroundDialog').then((mod) => ({
    default: mod.BlurBackgroundDialog,
  })),
);
const ScreentoneDialog = lazy(() =>
  import('@/components/editor/ScreentoneDialog').then((mod) => ({ default: mod.ScreentoneDialog })),
);
const LineArtDialog = lazy(() =>
  import('@/components/editor/LineArtDialog').then((mod) => ({ default: mod.LineArtDialog })),
);
const AnimeNewsDialog = lazy(() =>
  import('@/components/editor/AnimeNewsDialog').then((mod) => ({ default: mod.AnimeNewsDialog })),
);
const ScreenshotCaptionsDialog = lazy(() =>
  import('@/components/editor/ScreenshotCaptionsDialog').then((mod) => ({
    default: mod.ScreenshotCaptionsDialog,
  })),
);
const FormPhotoDialog = lazy(() =>
  import('@/components/editor/FormPhotoDialog').then((mod) => ({ default: mod.FormPhotoDialog })),
);
const PassportPhotoDialog = lazy(() =>
  import('@/components/editor/PassportPhotoDialog').then((mod) => ({
    default: mod.PassportPhotoDialog,
  })),
);
const StickerMakerDialog = lazy(() =>
  import('@/components/sticker/StickerMakerDialog').then((mod) => ({
    default: mod.StickerMakerDialog,
  })),
);
const ModelAskDialog = lazy(() =>
  import('@/components/ui/ModelAskDialog').then((mod) => ({ default: mod.ModelAskDialog })),
);
const PhotoPdfDialog = lazy(() =>
  import('@/components/tools/PhotoPdfDialog').then((mod) => ({ default: mod.PhotoPdfDialog })),
);
const VersusDialog = lazy(() =>
  import('@/components/tools/VersusDialog').then((mod) => ({ default: mod.VersusDialog })),
);
const ThumbnailDialog = lazy(() =>
  import('@/components/tools/ThumbnailDialog').then((mod) => ({ default: mod.ThumbnailDialog })),
);
const CountdownDialog = lazy(() =>
  import('@/components/tools/CountdownDialog').then((mod) => ({ default: mod.CountdownDialog })),
);
const QrPosterDialog = lazy(() =>
  import('@/components/tools/QrPosterDialog').then((mod) => ({ default: mod.QrPosterDialog })),
);
const StatusMakerDialog = lazy(() =>
  import('@/components/tools/StatusMakerDialog').then((mod) => ({
    default: mod.StatusMakerDialog,
  })),
);
const XPostDialog = lazy(() =>
  import('@/components/tools/XPostDialog').then((mod) => ({
    default: mod.XPostDialog,
  })),
);
const SharedPictureDialog = lazy(() =>
  import('@/components/tools/SharedPictureDialog').then((mod) => ({
    default: mod.SharedPictureDialog,
  })),
);
const WallpaperDialog = lazy(() =>
  import('@/components/tools/WallpaperDialog').then((mod) => ({
    default: mod.WallpaperDialog,
  })),
);
const CompressImageDialog = lazy(() =>
  import('@/components/editor/CompressImageDialog').then((mod) => ({
    default: mod.CompressImageDialog,
  })),
);
const PosterLooksDialog = lazy(() =>
  import('@/components/editor/PosterLooksDialog').then((mod) => ({
    default: mod.PosterLooksDialog,
  })),
);
const CharacterFrontDialog = lazy(() =>
  import('@/components/editor/CharacterFrontDialog').then((mod) => ({
    default: mod.CharacterFrontDialog,
  })),
);
const BatchPostsDialog = lazy(() =>
  import('@/components/editor/BatchPostsDialog').then((mod) => ({ default: mod.BatchPostsDialog })),
);
const EmojiPicker = lazy(() =>
  import('@/components/editor/EmojiPicker').then((mod) => ({ default: mod.EmojiPicker })),
);
const TodayAnimeDialog = lazy(() =>
  import('@/components/editor/TodayAnimeDialog').then((mod) => ({ default: mod.TodayAnimeDialog })),
);
const BatchBackgroundDialog = lazy(() =>
  import('@/components/editor/BatchBackgroundDialog').then((mod) => ({
    default: mod.BatchBackgroundDialog,
  })),
);
const PictureToolStartDialog = lazy(() =>
  import('@/components/editor/PictureToolStartDialog').then((mod) => ({
    default: mod.PictureToolStartDialog,
  })),
);

/** Each tool's screen is loaded when it's opened (and kept for offline by the service worker). */
const FlipbookMobilePanel = lazy(() =>
  import('@/components/flipbook/FlipbookPanels').then((m) => ({ default: m.FlipbookMobilePanel })),
);
const FlipbookSidebar = lazy(() =>
  import('@/components/flipbook/FlipbookPanels').then((m) => ({ default: m.FlipbookSidebar })),
);
const FlipbookWorkspace = lazy(() =>
  import('@/components/flipbook/FlipbookWorkspace').then((m) => ({ default: m.FlipbookWorkspace })),
);
const ChartMobilePanel = lazy(() =>
  import('@/components/chart/ChartPanels').then((m) => ({ default: m.ChartMobilePanel })),
);
const ChartSidebar = lazy(() =>
  import('@/components/chart/ChartPanels').then((m) => ({ default: m.ChartSidebar })),
);
const ChartWorkspace = lazy(() =>
  import('@/components/chart/ChartWorkspace').then((m) => ({ default: m.ChartWorkspace })),
);
const MangaMobilePanel = lazy(() =>
  import('@/components/manga/MangaPanels').then((m) => ({ default: m.MangaMobilePanel })),
);
const MangaSidebar = lazy(() =>
  import('@/components/manga/MangaPanels').then((m) => ({ default: m.MangaSidebar })),
);
const MangaWorkspace = lazy(() =>
  import('@/components/manga/MangaWorkspace').then((m) => ({ default: m.MangaWorkspace })),
);
const TierMobilePanel = lazy(() =>
  import('@/components/tier/TierPanels').then((m) => ({ default: m.TierMobilePanel })),
);
const TierSidebar = lazy(() =>
  import('@/components/tier/TierPanels').then((m) => ({ default: m.TierSidebar })),
);
const TierWorkspace = lazy(() =>
  import('@/components/tier/TierWorkspace').then((m) => ({ default: m.TierWorkspace })),
);
const GraphMobilePanel = lazy(() =>
  import('@/components/graph/GraphPanels').then((m) => ({ default: m.GraphMobilePanel })),
);
const GraphSidebar = lazy(() =>
  import('@/components/graph/GraphPanels').then((m) => ({ default: m.GraphSidebar })),
);
const GraphWorkspace = lazy(() =>
  import('@/components/graph/GraphWorkspace').then((m) => ({ default: m.GraphWorkspace })),
);
const GifMobilePanel = lazy(() =>
  import('@/components/gif/GifPanels').then((m) => ({ default: m.GifMobilePanel })),
);
const GifSidebar = lazy(() =>
  import('@/components/gif/GifPanels').then((m) => ({ default: m.GifSidebar })),
);
const GifWorkspace = lazy(() =>
  import('@/components/gif/GifWorkspace').then((m) => ({ default: m.GifWorkspace })),
);
const MosaicMobilePanel = lazy(() =>
  import('@/components/mosaic/MosaicPanels').then((m) => ({ default: m.MosaicMobilePanel })),
);
const MosaicSidebar = lazy(() =>
  import('@/components/mosaic/MosaicPanels').then((m) => ({ default: m.MosaicSidebar })),
);
const MosaicWorkspace = lazy(() =>
  import('@/components/mosaic/MosaicWorkspace').then((m) => ({ default: m.MosaicWorkspace })),
);

export default function App() {
  useKeyboardShortcuts();
  usePlaybackLoop();
  usePasteShortcut();
  useDeepLink();
  useVideoFormatDefault();
  useSkipHomeForLastDesign();
  const home = useUiStore((s) => s.home);
  const ui = useUiStore(
    useShallow((s) => ({
      animeNews: Boolean(s.animeNews),
      batchCutout: Boolean(s.batchCutout),
      batchPosts: Boolean(s.batchPosts),
      bgBlur: Boolean(s.bgBlur),
      bgRemove: Boolean(s.bgRemove),
      charFront: Boolean(s.charFront),
      compressImage: Boolean(s.compressImage),
      wallpaper: Boolean(s.wallpaper),
      sharedPictures: Boolean(s.sharedPictures),
      downloadDialogOpen: Boolean(s.downloadDialogOpen),
      emojiPicker: Boolean(s.emojiPicker),
      formPhoto: Boolean(s.formPhoto),
      lineArt: Boolean(s.lineArt),
      objectRemove: Boolean(s.objectRemove),
      passportPhoto: Boolean(s.passportPhoto),
      photoPdf: Boolean(s.photoPdf),
      pictureToolStart: Boolean(s.pictureToolStart),
      posterLook: Boolean(s.posterLook),
      qrPoster: Boolean(s.qrPoster),
      countdown: Boolean(s.countdown),
      thumbnail: Boolean(s.thumbnail),
      versus: Boolean(s.versus),
      screenshotCaptions: Boolean(s.screenshotCaptions),
      screentone: Boolean(s.screentone),
      statusMaker: Boolean(s.statusMaker),
      xPost: Boolean(s.xPost),
      stickerMaker: Boolean(s.stickerMaker),
      todayAnime: Boolean(s.todayAnime),
      upscale: Boolean(s.upscale),
    })),
  );
  const modelAskOpen = useModelAskStore((s) => s.ask !== null);
  const frameGrabOpen = useFrameGrabStore((s) => s.open);
  const saveTemplateOpen = useTemplatesStore((s) => s.saveDialogOpen);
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
  // Kept on the page for crash reports (which screen broke).
  useEffect(() => {
    document.body.dataset.screen = screen;
  }, [screen]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header />
      <div className="flex min-h-0 flex-1">
        <ErrorBoundary actionLabel="Back to Home" onRecover={goHome} resetKey={screen}>
          <Suspense fallback={<ScreenLoading />}>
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
                  <SoundsPlayer />
                  <CellToolbar />
                  <MobilePanel />
                </main>
              </>
            )}
          </Suspense>
        </ErrorBoundary>
      </div>
      <Deferred when={frameGrabOpen}>
        <FrameGrabber />
      </Deferred>
      <Deferred when={ui.downloadDialogOpen}>
        <DownloadDialog />
      </Deferred>
      <Deferred when={saveTemplateOpen}>
        <SaveTemplateDialog />
      </Deferred>
      <Deferred when={ui.bgRemove}>
        <RemoveBackgroundDialog />
      </Deferred>
      <Deferred when={ui.objectRemove}>
        <RemoveObjectDialog />
      </Deferred>
      <Deferred when={ui.upscale}>
        <UpscaleDialog />
      </Deferred>
      <Deferred when={ui.bgBlur}>
        <BlurBackgroundDialog />
      </Deferred>
      <Deferred when={ui.screentone}>
        <ScreentoneDialog />
      </Deferred>
      <Deferred when={ui.lineArt}>
        <LineArtDialog />
      </Deferred>
      <Deferred when={ui.animeNews}>
        <AnimeNewsDialog />
      </Deferred>
      <Deferred when={ui.screenshotCaptions}>
        <ScreenshotCaptionsDialog />
      </Deferred>
      <Deferred when={ui.formPhoto}>
        <FormPhotoDialog />
      </Deferred>
      <Deferred when={ui.passportPhoto}>
        <PassportPhotoDialog />
      </Deferred>
      <Deferred when={ui.stickerMaker}>
        <StickerMakerDialog />
      </Deferred>
      <Deferred when={ui.photoPdf}>
        <PhotoPdfDialog />
      </Deferred>
      <Deferred when={ui.versus}>
        <VersusDialog />
      </Deferred>
      <Deferred when={ui.thumbnail}>
        <ThumbnailDialog />
      </Deferred>
      <Deferred when={ui.countdown}>
        <CountdownDialog />
      </Deferred>
      <Deferred when={ui.qrPoster}>
        <QrPosterDialog />
      </Deferred>
      <Deferred when={ui.statusMaker}>
        <StatusMakerDialog />
      </Deferred>
      <Deferred when={ui.xPost}>
        <XPostDialog />
      </Deferred>
      <Deferred when={ui.compressImage}>
        <CompressImageDialog />
      </Deferred>
      <Deferred when={ui.wallpaper}>
        <WallpaperDialog />
      </Deferred>
      <Deferred when={ui.sharedPictures}>
        <SharedPictureDialog />
      </Deferred>
      <Deferred when={ui.posterLook}>
        <PosterLooksDialog />
      </Deferred>
      <Deferred when={ui.charFront}>
        <CharacterFrontDialog />
      </Deferred>
      <Deferred when={ui.batchPosts}>
        <BatchPostsDialog />
      </Deferred>
      <Deferred when={ui.emojiPicker}>
        <EmojiPicker />
      </Deferred>
      <Deferred when={ui.todayAnime}>
        <TodayAnimeDialog />
      </Deferred>
      <Deferred when={ui.batchCutout}>
        <BatchBackgroundDialog />
      </Deferred>
      <Deferred when={ui.pictureToolStart}>
        <PictureToolStartDialog />
      </Deferred>
      <ShareReadyDialog />
      <Deferred when={modelAskOpen}>
        <ModelAskDialog />
      </Deferred>
      <StorageDialog />
      <VersionsDialog />
      <NavDrawer />
      <ToolSearch />
      <PicturePicker />
      <InstallBanner />
      <Toast />
      <ExportProgress />
    </div>
  );
}

/** Shown for the moment a tool's screen is loading. */
function ScreenLoading() {
  return (
    <div className="flex flex-1 items-center justify-center" role="status" aria-label="Loading">
      <span className="size-8 animate-spin rounded-full border-2 border-neutral-700 border-t-brand-500" />
    </div>
  );
}

/** Renders `children` (a lazy dialog) from the first time `when` is true, and keeps it. */
function Deferred({ when, children }: { when: boolean; children: ReactNode }) {
  const [seen, setSeen] = useState(when);
  if (when && !seen) setSeen(true);
  if (!seen && !when) return null;
  return <Suspense fallback={null}>{children}</Suspense>;
}
