/**
 * Takes pauses out of the whole design at once (utils/silences): the boxes' clips, the
 * sounds and every timed element, in one change, so one Undo puts them all back.
 */
import type { CellMedia } from '@/types';
import { createId } from '@/utils/id';
import { cutElements, cutItems, cutSounds, mapTime, type TimeRange } from '@/utils/silences';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';

const helpers = {
  newId: createId,
  newSrc: (file: Blob) => URL.createObjectURL(file),
};

export function cutPauses(cuts: readonly TimeRange[]): void {
  if (cuts.length === 0) return;
  const playback = usePlaybackStore.getState();
  playback.pause();
  const at = mapTime(cuts, playback.currentTime);
  useEditorStore.setState((s) => {
    const cells: Record<number, CellMedia[]> = {};
    for (const [index, items] of Object.entries(s.cells)) {
      cells[Number(index)] = cutItems(items, cuts, helpers);
    }
    return {
      cells,
      sounds: cutSounds(s.sounds, cuts, helpers),
      elements: cutElements(s.elements, cuts),
    };
  });
  usePlaybackStore.getState().seek(at);
}
