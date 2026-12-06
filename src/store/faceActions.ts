import { toDesignSize } from '@/constants/canvasSizes';
import { FACE_MODEL_MB, isFaceModelSaved } from '@/constants/faceModel';
import type { CellMedia } from '@/types';
import { getCellRects } from '@/utils/layoutMath';
import { resolveLayout } from '@/utils/layoutTree';
import { loadImage } from '@/utils/media';
import { useEditorStore } from './useEditorStore';
import { useUiStore } from './useUiStore';

/**
 * Smart crop: moves pictures in their boxes so the face is in view (see
 * utils/faceFocus). `only` limits it to one box's picture; otherwise every box's
 * still pictures. One undo step for all. Asks before the first download of the model.
 */
export async function centerOnFaces(only?: { index: number; itemId: string }): Promise<void> {
  const ui = useUiStore.getState();
  if (
    !(await isFaceModelSaved()) &&
    !window.confirm(
      `This downloads the anime face finder (${FACE_MODEL_MB} MB) once and keeps it on this device. Continue?`,
    )
  ) {
    return;
  }

  const s = useEditorStore.getState();
  const rects = getCellRects(
    resolveLayout(s.layoutRoot).cells,
    toDesignSize(s.canvasSize),
    s.style,
    1,
  );
  const targets: { index: number; item: CellMedia }[] = [];
  for (const [key, items] of Object.entries(s.cells)) {
    const index = Number(key);
    for (const item of items ?? []) {
      if (item.kind !== 'image') continue;
      if (only && (only.index !== index || only.itemId !== item.id)) continue;
      targets.push({ index, item });
    }
  }
  if (targets.length === 0) {
    ui.showToast('Add pictures first', 'info');
    return;
  }

  ui.showToast(only ? 'Looking for the face…' : 'Looking for faces…', 'info');
  try {
    const [{ findFaces }, { facesCenter, transformToShow }] = await Promise.all([
      import('@/utils/faceDetect'),
      import('@/utils/faceFocus'),
    ]);
    const moves = new Map<string, CellMedia['transform']>();
    let noFace = 0;
    for (const { index, item } of targets) {
      const cell = rects[index];
      if (!cell || cell.width <= 0 || cell.height <= 0) continue;
      const image = await loadImage(item.src);
      const center = facesCenter(await findFaces(image, image.naturalWidth, image.naturalHeight));
      if (!center) {
        noFace += 1;
        continue;
      }
      moves.set(item.id, transformToShow(item, cell, center));
    }

    // Read again: the design may have changed while the pictures were looked at.
    const now = useEditorStore.getState();
    const cells = { ...now.cells };
    for (const [key, items] of Object.entries(cells)) {
      if (!items?.some((item) => moves.has(item.id))) continue;
      cells[Number(key)] = items.map((item) => {
        const transform = moves.get(item.id);
        return transform ? { ...item, transform } : item;
      });
    }
    if (moves.size > 0) useEditorStore.setState({ cells });

    ui.showToast(
      only
        ? moves.size
          ? 'Centered on the face'
          : 'No face found in this picture'
        : moves.size
          ? `Centered ${moves.size} ${moves.size === 1 ? 'picture' : 'pictures'} on faces` +
            (noFace ? ` (no face in ${noFace})` : '')
          : 'No faces found',
      moves.size ? 'success' : 'info',
    );
  } catch (error) {
    console.error(error);
    ui.showToast(
      error instanceof Error && /download/i.test(error.message)
        ? "Couldn't download the face finder. Check the connection and try again"
        : "Couldn't look for faces on this device",
      'error',
    );
  }
}
