import { useEditorStore } from '@/store/useEditorStore';
import type { ObjectRemoveTarget } from '@/store/useUiStore';
import type { CellMedia, StickerElement } from '@/types';

/** The picture a target points at (a picture on the canvas, or a still picture in a box). */
export function usePictureTarget(target: ObjectRemoveTarget | null) {
  return useEditorStore((s) => {
    if (!target) return null;
    if (target.kind === 'element') {
      const el = s.elements.find((e) => e.id === target.id);
      return el?.type === 'sticker' && el.src ? el : null;
    }
    const item = s.cells[target.index]?.find((i) => i.id === target.itemId);
    return item?.kind === 'image' ? item : null;
  });
}

/** Puts an edited copy of the picture back in its place (one undo step). */
export function putBack(
  target: ObjectRemoveTarget,
  picture: StickerElement | CellMedia,
  file: File,
  w: number,
  h: number,
) {
  const src = URL.createObjectURL(file);
  const store = useEditorStore.getState();
  // Same shape as before, so crops and zoom (fractions of the picture) still fit.
  if (target.kind === 'element') {
    store.updateElement(target.id, { src, file, naturalWidth: w, naturalHeight: h });
  } else if ('kind' in picture && picture.kind === 'image') {
    store.replaceItem(target.index, target.itemId, {
      ...picture,
      src,
      file,
      fileName: file.name,
      naturalWidth: w,
      naturalHeight: h,
    });
  }
}
