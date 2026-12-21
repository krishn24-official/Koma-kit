import { sizeForRatio, toDesignSize } from '@/constants/canvasSizes';
import { STYLE_LIMITS } from '@/constants/editor';
import type {
  CanvasSize,
  CanvasStyle,
  CellMedia,
  CellRect,
  ImageTransform,
  PixelRect,
  CanvasElement,
} from '@/types';
import { clampTransform, getCoverScale, getImageRect, getImageSize } from './imageTransform';
import { getCellRects } from './layoutMath';
import { clamp } from './math';
import { scaleCorners } from './screen';

export interface CropInput {
  canvasSize: CanvasSize;
  style: CanvasStyle;
  layoutCells: CellRect[];
  cells: Record<number, CellMedia[]>;
  elements: CanvasElement[];
}

export type CropResult = Pick<CropInput, 'canvasSize' | 'style' | 'cells' | 'elements'>;

/**
 * Transform that draws an item at `target` (absolute design pixels) inside `cell`.
 * Inverse of getImageRect.
 */
function transformForRect(item: CellMedia, cell: PixelRect, target: PixelRect): ImageTransform {
  const size = getImageSize(item);
  const scale = target.width / size.width / getCoverScale(size, cell);
  const offsetX = (target.x + target.width / 2 - (cell.x + cell.width / 2)) / cell.width;
  const offsetY = (target.y + target.height / 2 - (cell.y + cell.height / 2)) / cell.height;
  return clampTransform({ scale, offsetX, offsetY }, size, cell);
}

/**
 * Crops the canvas to `crop` (fractions of the canvas) and keeps everything inside it
 * where it was: pictures, text, gaps and the border are moved and scaled so the
 * result looks like the cropped area of the old canvas.
 */
export function cropCanvas(input: CropInput, crop: CellRect): CropResult {
  const old = toDesignSize(input.canvasSize);
  const x0 = crop.x * old.width;
  const y0 = crop.y * old.height;
  const cropW = crop.w * old.width;
  const cropH = crop.h * old.height;

  const canvasSize: CanvasSize = {
    ...sizeForRatio(cropW / cropH, input.canvasSize.width, false),
    exact: input.canvasSize.exact,
  };
  const next = toDesignSize(canvasSize);
  // Everything is stored in design units (canvas = 1080 wide), so a narrower crop
  // makes everything inside it proportionally bigger.
  const k = next.width / cropW;

  const style: CanvasStyle = {
    ...input.style,
    gap: clamp(input.style.gap * k, 0, STYLE_LIMITS.gap.max),
    padding: clamp(input.style.padding * k, 0, STYLE_LIMITS.padding.max),
    radius: clamp(input.style.radius * k, 0, STYLE_LIMITS.radius.max),
    backgroundBlur: input.style.backgroundBlur * k,
  };

  const oldRects = getCellRects(input.layoutCells, old, input.style, 1);
  const newRects = getCellRects(input.layoutCells, next, style, 1);

  const cells: Record<number, CellMedia[]> = {};
  for (const [key, items] of Object.entries(input.cells)) {
    const i = Number(key);
    const oldCell = oldRects[i];
    const newCell = newRects[i];
    if (!oldCell || !newCell || newCell.width <= 0 || newCell.height <= 0) {
      cells[i] = items;
      continue;
    }
    cells[i] = items.map((item) => {
      const drawn = getImageRect(getImageSize(item), oldCell, item.transform);
      const target = {
        x: (oldCell.x + drawn.x - x0) * k,
        y: (oldCell.y + drawn.y - y0) * k,
        width: drawn.width * k,
        height: drawn.height * k,
      };
      return { ...item, transform: transformForRect(item, newCell, target) };
    });
  }

  const elements = input.elements.map((el): CanvasElement => {
    const moved = {
      ...el,
      x: (el.x * old.width - x0) / cropW,
      y: (el.y * old.height - y0) / cropH,
    };
    if (moved.type === 'sticker') return { ...moved, width: moved.width * k };
    if (moved.type === 'post') {
      return {
        ...moved,
        width: moved.width * k,
        fontSize: moved.fontSize * k,
        radius: moved.radius * k,
      };
    }
    if (moved.type === 'manga') {
      return {
        ...moved,
        width: moved.width * k,
        height: moved.height * k,
        fontSize: moved.fontSize * k,
        strokeWidth: moved.strokeWidth * k,
      };
    }
    if (moved.type === 'shape') {
      return {
        ...moved,
        width: moved.width * k,
        height: moved.height * k,
        strokeWidth: moved.strokeWidth * k,
      };
    }
    if (moved.type === 'badge') {
      return { ...moved, fontSize: moved.fontSize * k, borderWidth: moved.borderWidth * k };
    }
    if (moved.type === 'screen') {
      const scene = moved.scene;
      return {
        ...moved,
        corners: scaleCorners(moved.corners, k),
        scene: scene ? { ...scene, width: scene.width * k, height: scene.height * k } : scene,
      };
    }
    return { ...moved, fontSize: moved.fontSize * k };
  });

  return { canvasSize, style, cells, elements };
}
