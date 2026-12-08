/**
 * Smart crop: moves a picture inside its box so the face (or the faces, together) is
 * in view: in the middle across, and a little above the middle (where a face looks
 * natural in a portrait). The zoom stays as it is; the usual limits keep the box filled.
 */
import type { CellMedia, ImageTransform, Size } from '@/types';
import type { Face } from './faceDetect';
import { clampTransform, getCoverScale, getImageSize } from './imageTransform';

/** Where the face's centre goes in the box (fractions of the box). */
const TARGET = { x: 0.5, y: 0.42 };
/** Faces at least this sure (relative to the best one) count as part of the group. */
const GROUP_SCORE = 0.6;

/** The centre of the faces to show, as fractions of the whole picture. */
export function facesCenter(faces: Face[]): { x: number; y: number } | null {
  const best = faces[0];
  if (!best) return null;
  const group = faces.filter((f) => f.score >= best.score * GROUP_SCORE);
  const left = Math.min(...group.map((f) => f.x));
  const top = Math.min(...group.map((f) => f.y));
  const right = Math.max(...group.map((f) => f.x + f.w));
  const bottom = Math.max(...group.map((f) => f.y + f.h));
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** The transform that puts `center` (fractions of the whole picture) in view in `cell`. */
export function transformToShow(
  item: Pick<CellMedia, 'naturalWidth' | 'naturalHeight' | 'crop' | 'transform'>,
  cell: Size,
  center: { x: number; y: number },
): ImageTransform {
  const image = getImageSize(item);
  // The point within the used (cropped) part of the picture.
  const u = (center.x - item.crop.x) / item.crop.w;
  const v = (center.y - item.crop.y) / item.crop.h;
  const scale = item.transform.scale;
  const shown = getCoverScale(image, cell) * scale;
  const width = image.width * shown;
  const height = image.height * shown;
  // The picture's centre so that the point lands on TARGET.
  const centerX = TARGET.x * cell.width + width / 2 - u * width;
  const centerY = TARGET.y * cell.height + height / 2 - v * height;
  return clampTransform(
    {
      scale,
      offsetX: (centerX - cell.width / 2) / cell.width,
      offsetY: (centerY - cell.height / 2) / cell.height,
    },
    image,
    cell,
  );
}
