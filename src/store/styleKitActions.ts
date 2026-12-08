import { createText } from '@/constants/elements';
import type { TextElement } from '@/types';
import { useEditorStore } from './useEditorStore';
import { useStyleKitStore, type StyleKit } from './useStyleKitStore';
import { useUiStore } from './useUiStore';

/** What a new text takes from the kit (nothing without a kit). */
export function kitTextPatch(kit: StyleKit | null = useStyleKitStore.getState().kit) {
  return kit ? { fontId: kit.fontId, color: kit.textColor, strokeColor: kit.outlineColor } : {};
}

/**
 * Restyles the design with the kit: every text gets its font and colors (a gradient
 * gives way to the kit's color; a box behind it takes the accent), every badge its
 * font, text color and accent. One undo step.
 */
export function applyKitToDesign(kit: StyleKit): void {
  const s = useEditorStore.getState();
  let count = 0;
  const elements = s.elements.map((el) => {
    if (el.type === 'text') {
      count += 1;
      return {
        ...el,
        fontId: kit.fontId,
        color: kit.textColor,
        strokeColor: kit.outlineColor,
        gradient: null,
        box: el.box ? { ...el.box, color: kit.accent } : el.box,
      };
    }
    if (el.type === 'badge') {
      count += 1;
      return {
        ...el,
        fontId: kit.fontId,
        textColor: kit.textColor,
        borderColor: kit.accent,
        fill: el.fill ? kit.accent : null,
      };
    }
    return el;
  });
  const ui = useUiStore.getState();
  if (count === 0) {
    ui.showToast('Add some text first: it will use your kit', 'info');
    return;
  }
  useEditorStore.setState({ elements });
  ui.showToast(`Kit used on ${count} ${count === 1 ? 'text' : 'texts and badges'}`, 'success');
}

/** Adds the handle as a small text in the bottom-right corner, selected. */
export function addHandle(kit: StyleKit): void {
  const handle = kit.handle.trim();
  if (!handle) return;
  const text: TextElement = createText({
    ...kitTextPatch(kit),
    text: handle,
    fontSize: 40,
    strokeWidth: 8,
    align: 'right',
    x: 0.96,
    y: 0.95,
  });
  useEditorStore.getState().addElement(text);
}

/** Fills the kit from a text's look (font and colors). */
export function saveTextToKit(text: TextElement): void {
  useStyleKitStore.getState().update({
    fontId: text.fontId,
    textColor: text.gradient?.from ?? text.color,
    outlineColor: text.strokeColor,
  });
  useUiStore.getState().showToast("Saved this text's style to your kit", 'success');
}

/** What a new badge takes from the kit (nothing without a kit). */
export function kitBadgePatch(kit: StyleKit | null = useStyleKitStore.getState().kit) {
  return kit ? { fontId: kit.fontId, textColor: kit.textColor, borderColor: kit.accent } : {};
}
