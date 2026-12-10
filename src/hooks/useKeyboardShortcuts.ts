import { useEffect } from 'react';
import { useEditorStore } from '@/store/useEditorStore';
import { redo, undo } from '@/store/useHistoryStore';
import { useChartStore } from '@/store/useChartStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useTierStore } from '@/store/useTierStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { useGifStore } from '@/store/useGifStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { getCurrentDuration, usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import { getActiveItem } from '@/utils/timeline';

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Space plays/pauses the timeline, Delete/Backspace removes the selected item,
 * Escape clears the selection, Ctrl/⌘+Z undoes, Ctrl/⌘+Shift+Z or Ctrl/⌘+Y redoes.
 */
export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      // The GIF maker handles its own keys (Space plays the moment).
      if (
        useGifStore.getState().active ||
        useChartStore.getState().active ||
        useTierStore.getState().active ||
        useGraphStore.getState().active ||
        useMangaStore.getState().active ||
        useFlipbookStore.getState().active ||
        useFrameGrabStore.getState().open
      ) {
        return;
      }

      // While cropping (canvas or a logo), only Escape (cancel) does anything.
      const ui = useUiStore.getState();
      if (ui.cropRect || ui.stickerCrop || ui.mediaCrop || ui.frameDraw) {
        if (event.key === 'Escape') {
          ui.setCropRect(null);
          ui.setStickerCrop(null);
          ui.setMediaCrop(null);
          ui.setFrameDraw(null);
        }
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y')) {
        event.preventDefault();
        // The card sheet and mosaic aren't the editor's design.
        if (useSheetStore.getState().active || useMosaicStore.getState().active) return;
        if (key === 'y' || event.shiftKey) redo();
        else undo();
        return;
      }

      const { selection, cells, removeItem, removeElement, clearSelection } =
        useEditorStore.getState();

      if (event.key === 'Escape') {
        clearSelection();
        return;
      }

      if (event.key === ' ' && getCurrentDuration() > 0) {
        // Buttons also react to Space; don't let a focused button fire twice.
        event.preventDefault();
        usePlaybackStore.getState().toggle();
        return;
      }

      if ((event.key === 'Delete' || event.key === 'Backspace') && selection) {
        event.preventDefault();
        if (selection.kind === 'element') {
          removeElement(selection.id);
          return;
        }
        const item = getActiveItem(cells[selection.index], usePlaybackStore.getState().currentTime);
        if (item) removeItem(selection.index, item.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
