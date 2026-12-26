/**
 * Makes a thumbnail design (utils/thumbnail) from one to three pictures: cuts the people
 * or characters out on the device (when asked), then replaces the design with the canvas,
 * the picture behind, the cut-outs and the title, in one change (Undo brings the old
 * design back).
 */
import { getPreset } from '@/constants/layouts';
import type { CutoutKind } from '@/constants/cutoutModel';
import type { CellMedia } from '@/types';
import { canvasToBlob } from '@/utils/download';
import { loadImage, readMediaFile } from '@/utils/media';
import {
  compareLayout,
  THUMBNAIL_SIZES,
  thumbnailLayout,
  type ThumbnailArrangement,
  type ThumbnailLookId,
  type ThumbnailShape,
} from '@/utils/thumbnail';
import { afterPicturesAdded } from './faceActions';
import { useEditorStore, type EditorState } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export interface ThumbnailRequest {
  arrangement: ThumbnailArrangement;
  /**
   * One picture; the main one, then its background; two or three people, left to right
   * (the first is also the blurred background); or the before, then the after.
   */
  files: File[];
  title: string;
  tag: string;
  /** What the before and the after are called. */
  labels: readonly [string, string];
  look: ThumbnailLookId;
  shape: ThumbnailShape;
  /** Cut the subjects out with this model, or null to keep the pictures whole (a before
   * and an after always are). */
  cutout: CutoutKind | null;
  /** 0–1 while the cut-out model downloads, then 1 while it runs on picture `index`. */
  onProgress: (fraction: number, index: number) => void;
}

/** Largest side of the cut-out, in pixels. */
const CUTOUT_SIDE = 1600;

/** The part of `canvas` that isn't see-through, or null when all of it is. */
export function trimToContent(canvas: HTMLCanvasElement): HTMLCanvasElement | null {
  const { width, height } = canvas;
  const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Faint edges of the mask don't count.
      if (data[(y * width + x) * 4 + 3]! < 24) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext('2d')!.drawImage(canvas, -minX, -minY);
  return out;
}

/** A picture standing in front. */
interface Subject {
  file: File;
  src: string;
  width: number;
  height: number;
}

/** The person or character cut out of `media`, or null when nothing was found. */
async function cutSubject(
  media: CellMedia,
  kind: CutoutKind,
  onProgress: (fraction: number) => void,
): Promise<Subject | null> {
  const image = await loadImage(media.src);
  const { cutOut, keptShare } = await import('@/utils/autoCutout');
  const result = await cutOut(kind, image, CUTOUT_SIDE, onProgress);
  const trimmed = keptShare(result) >= 0.005 ? trimToContent(result) : null;
  if (!trimmed) return null;
  const blob = await canvasToBlob(trimmed, 'image/png');
  const base = media.fileName.replace(/\.[^.]+$/, '') || 'picture';
  const file = new File([blob], `${base}-cutout.png`, { type: 'image/png' });
  return { file, src: URL.createObjectURL(file), width: trimmed.width, height: trimmed.height };
}

/** Replaces the design with `parts` on a canvas of `shape`: a new design. */
function replaceDesign(
  shape: ThumbnailShape,
  layoutId: string,
  parts: Pick<EditorState, 'cells' | 'boxEffects' | 'boxFades' | 'elements'>,
): void {
  const size = THUMBNAIL_SIZES[shape];
  const preset = getPreset(layoutId);
  useEditorStore.getState().setCanvasSize({
    presetId: size.presetId,
    width: size.width,
    height: size.height,
    exact: true,
  });
  useEditorStore.setState((s) => ({
    layoutRoot: preset.root,
    presetId: preset.id,
    style: { ...s.style, gap: 0, padding: 0, radius: 0 },
    ...parts,
    sounds: [],
    selection: null,
    swapSource: null,
  }));
  // It isn't one of a post set or a saved template any more.
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
}

/** A before and an after, half the canvas each. */
function placeCompare(request: ThumbnailRequest, pictures: [CellMedia, CellMedia]): void {
  const layout = compareLayout(request);
  replaceDesign(request.shape, layout.layoutId, {
    cells: { 0: [{ ...pictures[0], start: 0 }], 1: [{ ...pictures[1], start: 0 }] },
    boxEffects: {},
    boxFades: layout.fades ? { 0: layout.fades[0], 1: layout.fades[1] } : {},
    elements: layout.elements,
  });
  // Half a canvas can cut a face off: move it into view, as for any added picture.
  void afterPicturesAdded(pictures.map((p) => p.id));
}

/**
 * Replaces the design with a thumbnail. Returns how many pictures nothing could be cut
 * out of (those are used whole).
 */
export async function makeThumbnail(request: ThumbnailRequest): Promise<number> {
  const { arrangement, cutout } = request;
  const pictures: CellMedia[] = [];
  const subjects: Subject[] = [];
  let missed = 0;
  let background: CellMedia;
  try {
    for (const file of request.files) {
      const media = await readMediaFile(file);
      pictures.push(media);
      if (media.kind !== 'image') throw new Error('Pick a picture, not a video');
    }
    const first = pictures[0];
    if (!first) throw new Error('Pick a picture');
    if (arrangement === 'compare') {
      const second = pictures[1];
      if (!second) throw new Error('Pick a picture');
      placeCompare(request, [first, second]);
      return 0;
    }
    background = (arrangement === 'backdrop' && pictures[1]) || first;

    // One at a time, so a phone doesn't run out of memory.
    const front = arrangement === 'people' ? pictures : [first];
    for (const [i, media] of front.entries()) {
      const subject = cutout
        ? await cutSubject(media, cutout, (f) => request.onProgress(f, i))
        : null;
      if (cutout && !subject) missed++;
      if (subject) subjects.push(subject);
      else if (arrangement !== 'single') {
        // Not cut out: the whole picture stands there (one that's already cut out, too).
        subjects.push({
          file: media.file,
          src: URL.createObjectURL(media.file),
          width: media.naturalWidth,
          height: media.naturalHeight,
        });
      }
    }
  } catch (error) {
    for (const { src } of [...pictures, ...subjects]) URL.revokeObjectURL(src);
    throw error;
  }
  for (const media of pictures) if (media !== background) URL.revokeObjectURL(media.src);

  const layout = thumbnailLayout({
    shape: request.shape,
    look: request.look,
    title: request.title,
    tag: request.tag,
    arrangement,
    cutouts: subjects.map((s) => ({ aspect: s.width / s.height })),
  });
  const elements = [
    ...layout.subjects.map((placed, i) => {
      const subject = subjects[i]!;
      return {
        ...placed,
        src: subject.src,
        file: subject.file,
        naturalWidth: subject.width,
        naturalHeight: subject.height,
        slotAspect: subject.width / subject.height,
      };
    }),
    ...layout.texts,
  ];

  replaceDesign(request.shape, 'single', {
    cells: { 0: [{ ...background, start: 0 }] },
    boxEffects: { 0: layout.effects },
    boxFades: layout.fade ? { 0: layout.fade } : {},
    elements,
  });
  return missed;
}
