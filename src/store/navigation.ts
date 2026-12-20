/** Moving between the Home screen, the design editor and the tools. */
import { useChartStore } from './useChartStore';
import { useGifStore } from './useGifStore';
import { useFlipbookStore } from './useFlipbookStore';
import { useMangaStore } from './useMangaStore';
import { useMosaicStore } from './useMosaicStore';
import { useSheetStore } from './useSheetStore';
import { useTierStore } from './useTierStore';
import { useGraphStore } from './useGraphStore';
import { useUiStore, type PanelId } from './useUiStore';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useTemplatesStore } from './useTemplatesStore';
import { t } from '@/i18n';

/** Closes whatever tool screen is open (tier list, chart, GIF maker…). */
export function closeScreens(): void {
  if (useFlipbookStore.getState().active) useFlipbookStore.getState().close();
  if (useMangaStore.getState().active) useMangaStore.getState().close();
  if (useTierStore.getState().active) useTierStore.getState().close();
  if (useGraphStore.getState().active) useGraphStore.getState().close();
  if (useChartStore.getState().active) useChartStore.getState().close();
  if (useGifStore.getState().active) useGifStore.getState().close();
  if (useMosaicStore.getState().active) useMosaicStore.getState().close();
  if (useSheetStore.getState().active) useSheetStore.getState().close();
}

/** Closes whatever tool is open and shows Home. */
export function goHome(): void {
  closeScreens();
  useUiStore.getState().setHome(true);
}

/** True when the open design has pictures or texts (starting anew would clear them). */
export const designStarted = () => {
  const s = useEditorStore.getState();
  return Object.keys(s.cells).length > 0 || s.elements.length > 0;
};

/**
 * Starts a new design, then runs `then` (open a tab, pick pictures). The one being made
 * is cleared after asking (Undo brings it back); nothing happens if that's cancelled.
 */
export function startNewDesign(then: () => void): void {
  const started = designStarted();
  if (
    started &&
    !window.confirm(
      t('Start a new design? The one you were making is cleared (Undo brings it back).'),
    )
  ) {
    return;
  }
  if (started) {
    usePlaybackStore.getState().pause();
    usePlaybackStore.getState().seek(0);
    useEditorStore.getState().resetProject();
    useTemplatesStore.getState().clearCurrent();
  }
  then();
}

let picturePicker: (() => void) | null = null;

/** The file picker for "From my pictures" (registered by PicturePicker, always on the page). */
export function registerPicturePicker(open: (() => void) | null): void {
  picturePicker = open;
}

let pictureUpload: ((files: File[]) => void) | null = null;

/** What fills a new design's boxes with files (registered by PicturePicker). */
export function registerPictureUpload(upload: ((files: File[]) => void) | null): void {
  pictureUpload = upload;
}

/** Fills the (new) design's boxes with these pictures, e.g. ones shared to the app. */
export function addPicturesToDesign(files: File[]): void {
  pictureUpload?.(files);
}

/** Asks for pictures and clips; they fill a new design's boxes. */
export function pickPicturesForNewDesign(): void {
  picturePicker?.();
}

/** Leaves Home for the design editor, optionally on one of its tabs (opened on phones too). */
export function openEditor(panel?: PanelId): void {
  useUiStore.getState().setHome(false);
  if (panel) useUiStore.setState({ activePanel: panel, mobilePanelOpen: true });
}
