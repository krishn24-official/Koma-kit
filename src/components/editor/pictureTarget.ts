import { recutCopies } from '@/store/characterFront';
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

/**
 * Puts an edited copy of the picture back in its place (one undo step). A character kept
 * in front of the picture is cut again from the edited one, so it matches.
 */
export async function putBack(
  target: ObjectRemoveTarget,
  picture: StickerElement | CellMedia,
  file: File,
  w: number,
  h: number,
) {
  const src = URL.createObjectURL(file);
  const recut = await recutCopies([{ link: target, src }]);
  // Same shape as before, so crops and zoom (fractions of the picture) still fit.
  if (target.kind === 'element') {
    useEditorStore.setState((s) => ({
      elements: recut(
        s.elements.map((el) =>
          el.id === target.id && el.type === 'sticker'
            ? { ...el, src, file, naturalWidth: w, naturalHeight: h }
            : el,
        ),
      ),
    }));
  } else if ('kind' in picture && picture.kind === 'image') {
    const store = useEditorStore.getState();
    store.replaceItem(target.index, target.itemId, {
      ...picture,
      src,
      file,
      fileName: file.name,
      naturalWidth: w,
      naturalHeight: h,
    });
    // Right after, so both are one undo step.
    useEditorStore.setState((s) => ({ elements: recut(s.elements) }));
  }
}

/** A still picture in the design that a picture tool can work on. */
export interface DesignPicture {
  target: ObjectRemoveTarget;
  src: string;
  /** Where it is, e.g. "Box 2". */
  label: string;
  fileName?: string;
}

/** Every still picture in the design: boxes first (in order), then pictures on the canvas. */
export function listDesignPictures(): DesignPicture[] {
  const s = useEditorStore.getState();
  const list: DesignPicture[] = [];
  const indexes = Object.keys(s.cells)
    .map(Number)
    .sort((a, b) => a - b);
  for (const index of indexes) {
    for (const item of s.cells[index] ?? []) {
      if (item.kind !== 'image') continue;
      list.push({
        target: { kind: 'cell', index, itemId: item.id },
        src: item.src,
        label: `Box ${index + 1}`,
        fileName: item.fileName,
      });
    }
  }
  for (const el of s.elements) {
    if (el.type !== 'sticker' || !el.src) continue;
    list.push({
      target: { kind: 'element', id: el.id },
      src: el.src,
      label: 'On the canvas',
      fileName: el.file?.name,
    });
  }
  return list;
}

/** Puts several edited pictures back at once: one undo step for all of them. */
export async function putBackMany(
  edits: { target: ObjectRemoveTarget; file: File; w: number; h: number }[],
) {
  const placed = edits.map((edit) => ({ ...edit, src: URL.createObjectURL(edit.file) }));
  const recut = await recutCopies(placed.map(({ target, src }) => ({ link: target, src })));
  const s = useEditorStore.getState();
  let cells = s.cells;
  let elements = s.elements;
  for (const { target, file, w, h, src } of placed) {
    if (target.kind === 'element') {
      elements = elements.map((el) =>
        el.id === target.id && el.type === 'sticker'
          ? { ...el, src, file, naturalWidth: w, naturalHeight: h }
          : el,
      );
    } else {
      const items = cells[target.index];
      if (!items) continue;
      cells = {
        ...cells,
        [target.index]: items.map((item) =>
          item.id === target.itemId && item.kind === 'image'
            ? { ...item, src, file, fileName: file.name, naturalWidth: w, naturalHeight: h }
            : item,
        ),
      };
    }
  }
  useEditorStore.setState({ cells, elements: recut(elements) });
}
