import { toDesignSize } from '@/constants/canvasSizes';
import { FACE_MODEL_MB, isFaceModelSaved } from '@/constants/faceModel';
import type { CellMedia } from '@/types';
import { getCellRects } from '@/utils/layoutMath';
import { resolveLayout } from '@/utils/layoutTree';
import { loadImage } from '@/utils/media';
import { useEditorStore } from './useEditorStore';
import { useFaceAutoStore } from './useFaceAutoStore';
import { useUiStore } from './useUiStore';

type Target = { index: number; item: CellMedia };
type Moves = Map<string, { from: CellMedia['transform']; to: CellMedia['transform'] }>;

/** Asks before the first download of the face finder. False if the user says no. */
export async function confirmFaceModel(): Promise<boolean> {
  return (
    (await isFaceModelSaved()) ||
    window.confirm(
      `This downloads the anime face finder (${FACE_MODEL_MB} MB) once and keeps it on this device. Continue?`,
    )
  );
}

/** Box sizes of the design as it is now (design units). */
function boxRects() {
  const s = useEditorStore.getState();
  return getCellRects(resolveLayout(s.layoutRoot).cells, toDesignSize(s.canvasSize), s.style, 1);
}

/** Where each picture should move to show its faces (pictures without one are counted). */
async function findMoves(targets: Target[]): Promise<{ moves: Moves; noFace: number }> {
  const [{ findFaces }, { facesCenter, transformToShow }] = await Promise.all([
    import('@/utils/faceDetect'),
    import('@/utils/faceFocus'),
  ]);
  const moves: Moves = new Map();
  let noFace = 0;
  for (const { index, item } of targets) {
    // Read for each picture: the design may change while pictures are looked at.
    const cell = boxRects()[index];
    if (!cell || cell.width <= 0 || cell.height <= 0) continue;
    const image = await loadImage(item.src);
    const center = facesCenter(await findFaces(image, image.naturalWidth, image.naturalHeight));
    if (!center) {
      noFace += 1;
      continue;
    }
    moves.set(item.id, { from: item.transform, to: transformToShow(item, cell, center) });
  }
  return { moves, noFace };
}

/**
 * Moves the pictures, in one undo step. A picture moved by hand meanwhile (its place
 * no longer what it was when looked at) stays where it was put. Returns how many moved.
 */
function applyMoves(moves: Moves): number {
  const cells = { ...useEditorStore.getState().cells };
  let moved = 0;
  for (const [key, items] of Object.entries(cells)) {
    if (!items?.some((item) => moves.has(item.id))) continue;
    cells[Number(key)] = items.map((item) => {
      const move = moves.get(item.id);
      if (!move || JSON.stringify(item.transform) !== JSON.stringify(move.from)) return item;
      moved += 1;
      return { ...item, transform: move.to };
    });
  }
  if (moved > 0) useEditorStore.setState({ cells });
  return moved;
}

/** Still pictures in boxes, all of them or only those with the given ids. */
function boxPictures(ids?: Set<string>): Target[] {
  const targets: Target[] = [];
  for (const [key, items] of Object.entries(useEditorStore.getState().cells)) {
    for (const item of items ?? []) {
      if (item.kind === 'image' && (!ids || ids.has(item.id))) {
        targets.push({ index: Number(key), item });
      }
    }
  }
  return targets;
}

/**
 * Smart crop: moves pictures in their boxes so the face is in view (see
 * utils/faceFocus). `only` limits it to one box's picture; otherwise every box's
 * still pictures. One undo step for all. Asks before the first download of the model.
 */
export async function centerOnFaces(only?: { index: number; itemId: string }): Promise<void> {
  const ui = useUiStore.getState();
  if (!(await confirmFaceModel())) return;

  const targets = boxPictures(only ? new Set([only.itemId]) : undefined).filter(
    (t) => !only || t.index === only.index,
  );
  if (targets.length === 0) {
    ui.showToast('Add pictures first', 'info');
    return;
  }

  ui.showToast(only ? 'Looking for the face…' : 'Looking for faces…', 'info');
  try {
    const { moves, noFace } = await findMoves(targets);
    applyMoves(moves);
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

/**
 * Centers newly added pictures (by id) on their faces, quietly: no questions, and a
 * toast only when something moved. Used when "Center new pictures on faces" is on.
 */
export async function centerNewPictures(ids: Set<string>): Promise<void> {
  const targets = boxPictures(ids);
  if (targets.length === 0) return;
  try {
    const moved = applyMoves((await findMoves(targets)).moves);
    if (moved > 0) {
      useUiStore
        .getState()
        .showToast(
          moved === 1
            ? 'Centered the new picture on the face'
            : `Centered ${moved} new pictures on faces`,
          'success',
        );
    }
  } catch (error) {
    console.error(error); // quietly: the pictures just stay as they were added
  }
}

/** After pictures are added: centers them if "Center new pictures on faces" is on. */
export async function afterPicturesAdded(ids: string[]): Promise<void> {
  if (ids.length === 0 || !useFaceAutoStore.getState().auto) return;
  // Never downloads by surprise: only once the face finder is on this device.
  if (!(await isFaceModelSaved())) return;
  await centerNewPictures(new Set(ids));
}

/** Turns "Center new pictures on faces" on (asking about the download) or off. */
export async function setAutoCenter(on: boolean): Promise<void> {
  const ui = useUiStore.getState();
  if (!on) {
    useFaceAutoStore.getState().setAuto(false);
    return;
  }
  if (!(await confirmFaceModel())) return;
  try {
    if (!(await isFaceModelSaved())) {
      ui.showToast('Downloading the face finder…', 'info');
      const { loadFaceModel } = await import('@/utils/faceDetect');
      await loadFaceModel(() => undefined);
    }
    useFaceAutoStore.getState().setAuto(true);
    ui.showToast('New pictures will be centered on faces', 'success');
  } catch (error) {
    console.error(error);
    ui.showToast("Couldn't download the face finder. Check the connection and try again", 'error');
  }
}
