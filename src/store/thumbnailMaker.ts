/**
 * Makes a thumbnail design (utils/thumbnail) from a picture: cuts the person or
 * character out on the device (when asked), then replaces the design with the canvas,
 * the picture behind, the cut-out and the title, in one change (Undo brings the old
 * design back).
 */
import { getPreset } from '@/constants/layouts';
import type { CutoutKind } from '@/constants/cutoutModel';
import type { BoxFade } from '@/types';
import { canvasToBlob } from '@/utils/download';
import { loadImage, readMediaFile } from '@/utils/media';
import {
  THUMBNAIL_SIZES,
  thumbnailLayout,
  type ThumbnailLookId,
  type ThumbnailShape,
} from '@/utils/thumbnail';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

export interface ThumbnailRequest {
  file: File;
  title: string;
  tag: string;
  look: ThumbnailLookId;
  shape: ThumbnailShape;
  /** Cut the subject out with this model, or null to keep the picture whole. */
  cutout: CutoutKind | null;
  /** 0–1 while the cut-out model downloads, then 1 while it runs. */
  onProgress: (fraction: number) => void;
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

/**
 * Replaces the design with a thumbnail. Returns false when nothing could be cut out of
 * the picture (the thumbnail is then made with the whole picture).
 */
export async function makeThumbnail(request: ThumbnailRequest): Promise<boolean> {
  const media = await readMediaFile(request.file);
  if (media.kind !== 'image') {
    URL.revokeObjectURL(media.src);
    throw new Error('Pick a picture, not a video');
  }

  let subject: { file: File; src: string; width: number; height: number } | null = null;
  let found = true;
  if (request.cutout) {
    const image = await loadImage(media.src);
    const { cutOut, keptShare } = await import('@/utils/autoCutout');
    const result = await cutOut(request.cutout, image, CUTOUT_SIDE, request.onProgress);
    const trimmed = keptShare(result) >= 0.005 ? trimToContent(result) : null;
    if (trimmed) {
      const blob = await canvasToBlob(trimmed, 'image/png');
      const base = request.file.name.replace(/\.[^.]+$/, '') || 'picture';
      const file = new File([blob], `${base}-cutout.png`, { type: 'image/png' });
      subject = {
        file,
        src: URL.createObjectURL(file),
        width: trimmed.width,
        height: trimmed.height,
      };
    } else {
      found = false;
    }
  }

  const layout = thumbnailLayout({
    shape: request.shape,
    look: request.look,
    title: request.title,
    tag: request.tag,
    cutout: subject ? { aspect: subject.width / subject.height } : null,
  });
  const elements = [
    ...(layout.subject && subject
      ? [
          {
            ...layout.subject,
            src: subject.src,
            file: subject.file,
            naturalWidth: subject.width,
            naturalHeight: subject.height,
            slotAspect: subject.width / subject.height,
          },
        ]
      : []),
    ...layout.texts,
  ];

  const size = THUMBNAIL_SIZES[request.shape];
  const single = getPreset('single');
  const editor = useEditorStore.getState();
  editor.setCanvasSize({
    presetId: size.presetId,
    width: size.width,
    height: size.height,
    exact: true,
  });
  useEditorStore.setState((s) => ({
    layoutRoot: single.root,
    presetId: single.id,
    style: { ...s.style, gap: 0, padding: 0, radius: 0 },
    cells: { 0: [{ ...media, start: 0 }] },
    boxEffects: { 0: layout.effects },
    boxFades: (layout.fade ? { 0: layout.fade } : {}) as Record<number, BoxFade>,
    elements,
    sounds: [],
    selection: null,
    swapSource: null,
  }));
  // A different design now: it isn't one of a post set or a saved template any more.
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
  return found;
}
