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

/** Closes whatever tool is open and shows Home. */
export function goHome(): void {
  if (useFlipbookStore.getState().active) useFlipbookStore.getState().close();
  if (useMangaStore.getState().active) useMangaStore.getState().close();
  if (useTierStore.getState().active) useTierStore.getState().close();
  if (useGraphStore.getState().active) useGraphStore.getState().close();
  if (useChartStore.getState().active) useChartStore.getState().close();
  if (useGifStore.getState().active) useGifStore.getState().close();
  if (useMosaicStore.getState().active) useMosaicStore.getState().close();
  if (useSheetStore.getState().active) useSheetStore.getState().close();
  useUiStore.getState().setHome(true);
}

/** Leaves Home for the design editor, optionally on one of its tabs (opened on phones too). */
export function openEditor(panel?: PanelId): void {
  useUiStore.getState().setHome(false);
  if (panel) useUiStore.setState({ activePanel: panel, mobilePanelOpen: true });
}
