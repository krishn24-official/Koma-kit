import { useEffect } from 'react';
import { lastDesignRestored } from '@/store/autosave';
import { findPostLink } from '@/utils/postImport';
import { takeSharedPictures } from '@/utils/sharedFiles';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { useGifStore } from '@/store/useGifStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useUiStore, type PanelId, type PictureTool } from '@/store/useUiStore';

/** `?open=…` values that open a panel (on phones, the panel is opened too). */
const PANELS: Record<string, PanelId> = {
  layout: 'layout',
  collage: 'layout',
  canvas: 'canvas',
  style: 'style',
  elements: 'elements',
  templates: 'templates',
};

/** Picture tools a link can open; each asks for the picture first. */
const PICTURE_TOOLS: Record<string, PictureTool> = {
  'remove-bg': 'bgRemove',
  'remove-object': 'objectRemove',
  upscale: 'upscale',
  'manga-filter': 'manga',
  'blur-bg': 'bgBlur',
  'line-art': 'lineArt',
  'poster-looks': 'posterLook',
  'character-front': 'charFront',
};

/** What the phone's Share menu sends to the installed app (see manifest.webmanifest). */
const SHARE_PARAMS = ['share_title', 'share_text', 'share_url'];

/**
 * Something shared to the installed app (e.g. Share → Koma Kit on a post in the X app):
 * "Video from an X post" opens with the link filled in, to make a reel or add the card to
 * the open design. The X app puts the link in the text or the URL.
 */
function handleShared(url: URL): boolean {
  const shared = SHARE_PARAMS.map((key) => url.searchParams.get(key) ?? '').join(' ');
  if (!shared.trim()) return false;
  // After the last design is back: restoring it would replace a new one, and "Add the card
  // to my design" needs to see it.
  void lastDesignRestored.then(() => {
    const link = findPostLink(shared);
    if (link) useUiStore.getState().setXPost(true, link);
    else {
      useUiStore
        .getState()
        .showToast("That isn't a link to a post on X. Share a post from the X app", 'info');
    }
  });
  return true;
}

/**
 * A picture shared to the installed app (Share → Koma Kit in the gallery): the service
 * worker kept it and opened /?shared=pictures; it starts the Wallpaper tool. "again"
 * means it arrived before the service worker was running, so nothing was kept.
 */
function handleSharedPictures(url: URL): boolean {
  const shared = url.searchParams.get('shared');
  if (!shared) return false;
  void lastDesignRestored.then(async () => {
    const ui = useUiStore.getState();
    if (shared === 'again') {
      ui.showToast('Koma Kit was just getting ready. Please share the picture again', 'info');
      return;
    }
    const [first, ...more] = await takeSharedPictures();
    if (!first) {
      ui.showToast("The shared picture didn't arrive. Please share it again", 'info');
      return;
    }
    ui.setWallpaper(true, first);
    if (more.length > 0) ui.showToast('Only the first picture is used for a wallpaper', 'info');
  });
  return true;
}

/**
 * Links like komakit.site/?open=mosaic open that tool straight away (used by the
 * search landing pages), and things shared to the installed app arrive here too. The
 * parameters are removed from the address afterwards, so a reload or a shared link
 * shows the plain editor.
 */
export function useDeepLink(): void {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (handleSharedPictures(url)) {
      url.searchParams.delete('shared');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      return;
    }
    if (handleShared(url)) {
      SHARE_PARAMS.forEach((key) => url.searchParams.delete(key));
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      return;
    }
    const open = url.searchParams.get('open')?.toLowerCase();
    if (!open) return;

    if (open === 'mosaic') void useMosaicStore.getState().open();
    else if (open === 'gif') void useGifStore.getState().open();
    else if (open === 'chart') useChartStore.getState().open();
    else if (open === 'x-post') useUiStore.getState().setXPost(true);
    else if (open === 'news') useUiStore.getState().setAnimeNews(true);
    else if (open === 'captions') useUiStore.getState().setScreenshotCaptions(true);
    else if (open === 'form-photo') useUiStore.getState().setFormPhoto(true);
    else if (open === 'passport') useUiStore.getState().setPassportPhoto(true);
    else if (open === 'sticker') useUiStore.getState().setStickerMaker(true);
    else if (open === 'compress') useUiStore.getState().setCompressImage(true);
    else if (open === 'wallpaper') useUiStore.getState().setWallpaper(true);
    else if (open === 'pdf') useUiStore.getState().setPhotoPdf(true);
    else if (open === 'qr') useUiStore.getState().setQrPoster(true);
    else if (open === 'status') useUiStore.getState().setStatusMaker(true);
    else if (open === 'tier') useTierStore.getState().open();
    else if (open === 'graph') void useGraphStore.getState().open();
    else if (open === 'race') {
      // A race kept from before, or a new one to try.
      void useGraphStore
        .getState()
        .open()
        .then(() => {
          const graph = useGraphStore.getState();
          if (graph.look.type === 'race') return;
          const kept = graph.charts.find((c) => c.look.type === 'race');
          if (kept) graph.switchChart(kept.id);
          else graph.newChart('race');
        });
    } else if (open === 'manga') useMangaStore.getState().open();
    else if (open === 'flipbook') useFlipbookStore.getState().open();
    else if (open === 'frames') void useFrameGrabStore.getState().show();
    else if (open === 'allframes') void useFrameGrabStore.getState().show(undefined, 0, 'all');
    // The sheet starts with the open design: wait until the last one is back.
    else if (open === 'sheet') void lastDesignRestored.then(() => useSheetStore.getState().open());
    else if (PICTURE_TOOLS[open]) {
      // After the last design is back, so its pictures can be offered too.
      const tool = PICTURE_TOOLS[open];
      void lastDesignRestored.then(() => useUiStore.getState().setPictureToolStart(tool));
    } else {
      const panel = PANELS[open];
      if (panel) useUiStore.setState({ activePanel: panel, mobilePanelOpen: true });
    }

    url.searchParams.delete('open');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);
}
