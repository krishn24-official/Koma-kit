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

/**
 * Auto enhance for every picture (boxes with a still picture, pictures on the canvas),
 * each with its own settings: one undo step. A box is judged by its first picture.
 * Blur stays as it was. Returns how many pictures changed.
 */
export async function autoEnhanceAll(): Promise<number> {
  const { autoEnhance } = await import('@/utils/autoEnhance');
  const s = useEditorStore.getState();
  const boxes = Object.entries(s.cells).flatMap(([key, items]) => {
    const picture = items?.find((item) => item.kind === 'image');
    return picture ? [{ index: Number(key), src: picture.src }] : [];
  });
  const stickers = s.elements.flatMap((el) =>
    el.type === 'sticker' && el.src ? [{ id: el.id, src: el.src }] : [],
  );
  const settle = (src: string) => autoEnhance(src).catch(() => null);
  const [boxSettings, stickerSettings] = await Promise.all([
    Promise.all(boxes.map((b) => settle(b.src))),
    Promise.all(stickers.map((el) => settle(el.src))),
  ]);

  // Read again: the design may have changed while the pictures were looked at.
  const now = useEditorStore.getState();
  const boxEffects = { ...now.boxEffects };
  let count = 0;
  boxes.forEach(({ index }, i) => {
    const settings = boxSettings[i];
    if (!settings || !now.cells[index]?.length) return;
    const current = boxEffects[index] ?? createEffects();
    boxEffects[index] = {
      ...current,
      adjust: { ...settings, blur: fullAdjust(current.adjust).blur },
    };
    count += 1;
  });
  const byId = new Map(stickers.map(({ id }, i) => [id, stickerSettings[i]]));
  const elements = now.elements.map((el) => {
    const settings = byId.get(el.id);
    if (!settings || el.type !== 'sticker') return el;
    count += 1;
    return { ...el, adjust: { ...settings, blur: fullAdjust(el.adjust).blur } };
  });
  if (count > 0) useEditorStore.setState({ boxEffects, elements });
  return count;
}
