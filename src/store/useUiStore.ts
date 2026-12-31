import { create } from 'zustand';
import type { CanvasElement, CellMedia, CellRect } from '@/types';

export interface MediaCrop {
  index: number;
  itemId: string;
  rect: CellRect;
  bars: CellRect | null;
}

/** What a drawn outline applies to: a picture/frame on the canvas, or a box's picture. */
export type DrawTarget =
  { kind: 'element'; id: string } | { kind: 'cell'; index: number; itemId: string };

/** A picture on the canvas, or one picture in a box. */
export type ObjectRemoveTarget =
  { kind: 'element'; id: string } | { kind: 'cell'; index: number; itemId: string };

/** A picture tool a link can open (from a search landing page). */
export type PictureTool =
  | 'bgRemove'
  | 'objectRemove'
  | 'upscale'
  | 'manga'
  | 'bgBlur'
  | 'lineArt'
  | 'posterLook'
  | 'charFront';

export type PanelId = 'layout' | 'canvas' | 'style' | 'elements' | 'templates';
export type ToastTone = 'info' | 'success' | 'error';

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
  /** A saved file the message offers to share (a tap on Share opens the share sheet). */
  share?: File[];
}

export interface VideoExportProgress {
  /** 0–1 */
  progress: number;
  cancel: () => void;
  /** Which of several videos is being made ("Video 2 of 3 · 16:9"). */
  label?: string;
}

interface UiStore {
  /** The Home screen (pick what to make) instead of the editor. */
  home: boolean;
  activePanel: PanelId;
  /** Whether the settings panel is expanded on small screens. */
  mobilePanelOpen: boolean;
  toast: Toast | null;
  /** Set while an MP4 is being created. */
  videoExport: VideoExportProgress | null;
  /** The download screen (format, size, file name). */
  downloadDialogOpen: boolean;
  /** Crop frame while cropping (fractions of the canvas); null when not cropping. */
  cropRect: CellRect | null;
  /** Logo/picture being cropped and its crop frame (fractions of the picture). */
  stickerCrop: { id: string; rect: CellRect } | null;
  /** Picture whose image is being moved inside its frame (drag pans, pinch zooms). */
  stickerPan: string | null;
  /**
   * Picture/clip in a box being cropped: its crop frame (fractions of the media) and
   * the detected picture area inside black bars, once known.
   */
  mediaCrop: MediaCrop | null;
  /**
   * Drawing an outline: corners so far (fractions of the canvas), and what it's for
   * (null = a new frame; a frame to reshape; a picture to cut out).
   */
  frameDraw: {
    points: Array<[number, number]>;
    target: DrawTarget | null;
    /** Earlier outlines, for Undo (each corner or trace is one step). */
    history: Array<Array<[number, number]>>;
  } | null;
  /**
   * One-step undo for the last cut / extraction / drawn frame: the design before and
   * right after it. Only offered while nothing else has changed since.
   */
  drawUndo: {
    before: { elements: CanvasElement[]; cells: Record<number, CellMedia[]> };
    after: { elements: CanvasElement[]; cells: Record<number, CellMedia[]> };
  } | null;
  /**
   * Eyedropper: waiting for a tap on the design. `onPick` gets the color; the phone
   * panel is put back afterwards if it was open.
   */
  colorPick: { label: string; onPick: (color: string) => void; reopenPanel: boolean } | null;
  /** The picture whose background is being removed, or null. */
  bgRemove: ObjectRemoveTarget | null;
  /** The picture being cleaned up with Remove object, or null. */
  objectRemove: ObjectRemoveTarget | null;
  /** The picture being made sharper and larger with Upscale, or null. */
  upscale: ObjectRemoveTarget | null;
  /** The picture whose background is being blurred, or null. */
  bgBlur: ObjectRemoveTarget | null;
  /** The picture getting the manga screentone look, or null. */
  screentone: ObjectRemoveTarget | null;
  /** The picture getting the line art look, or null. */
  lineArt: ObjectRemoveTarget | null;
  /** The picture whose character is being put in front of the text, or null. */
  charFront: ObjectRemoveTarget | null;
  /** The picture getting a poster look (duotone, glitch, pixel), or null. */
  posterLook: ObjectRemoveTarget | null;
  /** Remove background from several pictures at once: open or not. */
  batchCutout: boolean;
  /** Asking which picture to open in this tool (a link opened it), or null. */
  pictureToolStart: PictureTool | null;
  /** A picture to start that tool with (shared to the app), instead of asking for one. */
  pictureToolStartFile: File | null;
  /** Pictures shared to the app from the gallery, while asking what to make with them. */
  sharedPictures: File[] | null;
  /** One post per picture: open or not. */
  batchPosts: boolean;
  /** The emoji picker: open or not. */
  emojiPicker: boolean;
  /** Today in anime (birthdays and releases to make a poster): open or not. */
  todayAnime: boolean;
  /** The Anime news dialog (news banners). */
  animeNews: boolean;
  /** The Anime screenshot captions dialog. */
  screenshotCaptions: boolean;
  /** Photo & signature for forms (exact cm size and KB range). */
  formPhoto: boolean;
  /** Passport photo maker. */
  passportPhoto: boolean;
  /** WhatsApp sticker maker (still, moving, or a clip with sound). */
  stickerMaker: boolean;
  /** A picture to start the sticker maker with (e.g. the design from the editor). */
  stickerSource: Blob | null;
  /** Photos of pages made into one PDF. */
  photoPdf: boolean;
  /** A UPI or link QR code on a poster to print. */
  qrPoster: boolean;
  /** Release countdown poster dialog. */
  countdown: boolean;
  /** Thumbnail maker dialog. */
  thumbnail: boolean;
  /** Versus poster dialog. */
  versus: boolean;
  /** A 9:16 WhatsApp Status from photos and music. */
  statusMaker: boolean;
  /** A reel or post made from a post on X (paste its link). */
  xPost: boolean;
  /** Link filled in when "Video from an X post" opens (shared from the X app). */
  xPostLink: string;
  /** Compress images to a file size. */
  compressImage: boolean;
  /** Pictures to start Compress images with (shared to the app). */
  compressFiles: File[] | null;
  wallpaper: boolean;
  /** A picture to start the wallpaper with (shared to the app from the gallery). */
  wallpaperFile: File | null;
  /** What this app keeps on the device: models to delete, or erase everything. */
  storage: boolean;
  /** Earlier versions of the design, to open one. */
  versions: boolean;
  /**
   * A finished file waiting for a tap to share it (the share sheet only opens right
   * after a tap, and long video exports outlast that).
   */
  readyToShare: File | File[] | null;

  setHome: (home: boolean) => void;
  setActivePanel: (id: PanelId) => void;
  setDownloadDialogOpen: (open: boolean) => void;
  setCropRect: (rect: CellRect | null) => void;
  setStickerCrop: (crop: { id: string; rect: CellRect } | null) => void;
  setStickerPan: (id: string | null) => void;
  setMediaCrop: (crop: MediaCrop | null) => void;
  setFrameDraw: (draw: UiStore['frameDraw']) => void;
  setDrawUndo: (undo: UiStore['drawUndo']) => void;
  setVideoExport: (state: VideoExportProgress | null) => void;
  setBgRemove: (target: ObjectRemoveTarget | null) => void;
  setObjectRemove: (target: ObjectRemoveTarget | null) => void;
  setUpscale: (target: ObjectRemoveTarget | null) => void;
  setBgBlur: (target: ObjectRemoveTarget | null) => void;
  setScreentone: (target: ObjectRemoveTarget | null) => void;
  setLineArt: (target: ObjectRemoveTarget | null) => void;
  setCharFront: (target: ObjectRemoveTarget | null) => void;
  setPosterLook: (target: ObjectRemoveTarget | null) => void;
  setBatchCutout: (open: boolean) => void;
  setPictureToolStart: (tool: PictureTool | null, file?: File | null) => void;
  setSharedPictures: (files: File[] | null) => void;
  setBatchPosts: (open: boolean) => void;
  setEmojiPicker: (open: boolean) => void;
  setTodayAnime: (open: boolean) => void;
  setAnimeNews: (open: boolean) => void;
  setScreenshotCaptions: (open: boolean) => void;
  setFormPhoto: (open: boolean) => void;
  setPassportPhoto: (open: boolean) => void;
  setStickerMaker: (open: boolean, source?: Blob | null) => void;
  setPhotoPdf: (open: boolean) => void;
  setQrPoster: (open: boolean) => void;
  setThumbnail: (open: boolean) => void;
  setCountdown: (open: boolean) => void;
  setVersus: (open: boolean) => void;
  setStatusMaker: (open: boolean) => void;
  setXPost: (open: boolean, link?: string) => void;
  setCompressImage: (open: boolean, files?: File[] | null) => void;
  setWallpaper: (open: boolean, file?: File | null) => void;
  setStorage: (open: boolean) => void;
  setVersions: (open: boolean) => void;
  setReadyToShare: (file: File | File[] | null) => void;
  startColorPick: (label: string, onPick: (color: string) => void) => void;
  /** Ends the eyedropper, using `color` if one was picked. */
  endColorPick: (color: string | null) => void;
  toggleMobilePanel: (id: PanelId) => void;
  closeMobilePanel: () => void;
  /** `share`: the file just saved, for a Share button in the message. */
  showToast: (message: string, tone?: ToastTone, share?: File | File[]) => void;
  dismissToast: () => void;
}

let toastId = 0;

/**
 * Home shows first, except for links that go straight somewhere: a tool (?open=…) or
 * something shared to the installed app. It's hidden again if the last design comes back.
 */
function startsAtHome(): boolean {
  try {
    const params = new URL(window.location.href).searchParams;
    return !['open', 'share_text', 'share_url', 'share_title'].some((key) => params.has(key));
  } catch {
    return true;
  }
}

export const useUiStore = create<UiStore>()((set) => ({
  home: startsAtHome(),
  activePanel: 'elements',
  mobilePanelOpen: false,
  toast: null,
  videoExport: null,
  downloadDialogOpen: false,
  cropRect: null,
  stickerCrop: null,
  stickerPan: null,
  mediaCrop: null,
  frameDraw: null,
  drawUndo: null,
  colorPick: null,
  bgRemove: null,
  objectRemove: null,
  upscale: null,
  bgBlur: null,
  screentone: null,
  lineArt: null,
  charFront: null,
  posterLook: null,
  batchCutout: false,
  pictureToolStart: null,
  pictureToolStartFile: null,
  sharedPictures: null,
  batchPosts: false,
  emojiPicker: false,
  todayAnime: false,
  animeNews: false,
  screenshotCaptions: false,
  formPhoto: false,
  passportPhoto: false,
  stickerMaker: false,
  stickerSource: null,
  photoPdf: false,
  qrPoster: false,
  countdown: false,
  thumbnail: false,
  versus: false,
  statusMaker: false,
  xPost: false,
  xPostLink: '',
  compressImage: false,
  compressFiles: null,
  wallpaper: false,
  wallpaperFile: null,
  storage: false,
  versions: false,
  readyToShare: null,

  setHome: (home) => set({ home, mobilePanelOpen: false }),
  setActivePanel: (activePanel) => set({ activePanel }),
  setDownloadDialogOpen: (downloadDialogOpen) => set({ downloadDialogOpen }),
  setCropRect: (cropRect) => set({ cropRect }),
  setStickerCrop: (stickerCrop) => set({ stickerCrop }),
  setStickerPan: (stickerPan) => set({ stickerPan }),
  setMediaCrop: (mediaCrop) => set({ mediaCrop }),
  setFrameDraw: (frameDraw) => set({ frameDraw }),
  setDrawUndo: (drawUndo) => set({ drawUndo }),
  setVideoExport: (videoExport) => set({ videoExport }),
  setBgRemove: (bgRemove) => set({ bgRemove }),
  setObjectRemove: (objectRemove) => set({ objectRemove }),
  setUpscale: (upscale) => set({ upscale }),
  setBgBlur: (bgBlur) => set({ bgBlur }),
  setScreentone: (screentone) => set({ screentone }),
  setLineArt: (lineArt) => set({ lineArt }),
  setCharFront: (charFront) => set({ charFront }),
  setPosterLook: (posterLook) => set({ posterLook }),
  setBatchCutout: (batchCutout) => set({ batchCutout }),
  setPictureToolStart: (pictureToolStart, file = null) =>
    set({ pictureToolStart, pictureToolStartFile: pictureToolStart ? file : null }),
  setSharedPictures: (sharedPictures) => set({ sharedPictures }),
  setBatchPosts: (batchPosts) => set({ batchPosts }),
  setEmojiPicker: (emojiPicker) => set({ emojiPicker }),
  setTodayAnime: (todayAnime) => set({ todayAnime }),
  setAnimeNews: (animeNews) => set({ animeNews }),
  setScreenshotCaptions: (screenshotCaptions) => set({ screenshotCaptions }),
  setFormPhoto: (formPhoto) => set({ formPhoto }),
  setPassportPhoto: (passportPhoto) => set({ passportPhoto }),
  setStickerMaker: (stickerMaker, source = null) =>
    set({ stickerMaker, stickerSource: stickerMaker ? source : null }),
  setPhotoPdf: (photoPdf) => set({ photoPdf }),
  setQrPoster: (qrPoster) => set({ qrPoster }),
  setCountdown: (countdown) => set({ countdown }),
  setThumbnail: (thumbnail) => set({ thumbnail }),
  setVersus: (versus) => set({ versus }),
  setStatusMaker: (statusMaker) => set({ statusMaker }),
  setXPost: (xPost, link = '') => set({ xPost, xPostLink: link }),
  setCompressImage: (compressImage, files = null) => set({ compressImage, compressFiles: files }),
  setWallpaper: (wallpaper, file = null) => set({ wallpaper, wallpaperFile: file }),
  setStorage: (storage) => set({ storage }),
  setVersions: (versions) => set({ versions }),
  setReadyToShare: (readyToShare) => set({ readyToShare }),
  startColorPick: (label, onPick) =>
    // The phone panel covers part of the design: hide it while picking.
    set((s) => ({
      colorPick: { label, onPick, reopenPanel: s.mobilePanelOpen },
      mobilePanelOpen: false,
    })),
  endColorPick: (color) => {
    const pick = useUiStore.getState().colorPick;
    if (!pick) return;
    set((s) => ({ colorPick: null, mobilePanelOpen: pick.reopenPanel || s.mobilePanelOpen }));
    if (color) pick.onPick(color);
  },

  toggleMobilePanel: (id) =>
    set((s) =>
      s.mobilePanelOpen && s.activePanel === id
        ? { mobilePanelOpen: false }
        : { activePanel: id, mobilePanelOpen: true },
    ),

  closeMobilePanel: () => set({ mobilePanelOpen: false }),

  showToast: (message, tone = 'info', share) =>
    set({
      toast: {
        id: ++toastId,
        message,
        tone,
        share: share ? (Array.isArray(share) ? share : [share]) : undefined,
      },
    }),
  dismissToast: () => set({ toast: null }),
}));
