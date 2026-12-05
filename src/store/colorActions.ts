import { createEffects } from '@/constants/elements';
import { COLOR_KEYS } from '@/constants/looks';
import type { StickerAdjust } from '@/types';
import { fullAdjust } from '@/utils/pictureEffects';
import { useUiStore } from './useUiStore';
import { useEditorStore } from './useEditorStore';

/** Gives every picture (boxes with media, pictures on the canvas) the same colors: one undo step. */
export function applyColorsToAll(adjust: StickerAdjust): void {
  const s = useEditorStore.getState();
  const source = fullAdjust(adjust);
  // Only the colors: each picture keeps its own blur and sharpness.
  const withColors = (target: StickerAdjust): StickerAdjust => {
    const next = { ...fullAdjust(target) };
    for (const key of COLOR_KEYS) next[key] = source[key];
    return next;
  };
  const boxEffects = { ...s.boxEffects };
  let count = 0;
  for (const [key, items] of Object.entries(s.cells)) {
    if (!items?.length) continue;
    const index = Number(key);
    const current = boxEffects[index] ?? createEffects();
    boxEffects[index] = { ...current, adjust: withColors(current.adjust) };
    count += 1;
  }
  const elements = s.elements.map((el) => {
    if (el.type !== 'sticker' || !el.src) return el;
    count += 1;
    return { ...el, adjust: withColors(el.adjust) };
  });
  useEditorStore.setState({ boxEffects, elements });
  useUiStore
    .getState()
    .showToast(`Colors used on ${count} ${count === 1 ? 'picture' : 'pictures'}`, 'success');
}
