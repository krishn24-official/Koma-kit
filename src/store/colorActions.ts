import { createEffects } from '@/constants/elements';
import type { StickerAdjust } from '@/types';
import { useUiStore } from './useUiStore';
import { useEditorStore } from './useEditorStore';

/** Gives every picture (boxes with media, pictures on the canvas) the same colors: one undo step. */
export function applyColorsToAll(adjust: StickerAdjust): void {
  const s = useEditorStore.getState();
  const boxEffects = { ...s.boxEffects };
  let count = 0;
  for (const [key, items] of Object.entries(s.cells)) {
    if (!items?.length) continue;
    const index = Number(key);
    boxEffects[index] = { ...(boxEffects[index] ?? createEffects()), adjust: { ...adjust } };
    count += 1;
  }
  const elements = s.elements.map((el) => {
    if (el.type !== 'sticker' || !el.src) return el;
    count += 1;
    return { ...el, adjust: { ...adjust } };
  });
  useEditorStore.setState({ boxEffects, elements });
  useUiStore
    .getState()
    .showToast(`Colors used on ${count} ${count === 1 ? 'picture' : 'pictures'}`, 'success');
}
