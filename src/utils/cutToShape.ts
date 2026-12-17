import { canvasToBlob } from './download';
import { loadImage } from './media';

/**
 * The picture at `pictureSrc`, drawn at w × h and cut to the outline of the picture at
 * `shapeSrc` (its see-through parts stay see-through), as a PNG.
 */
export async function cutToShape(
  pictureSrc: string,
  shapeSrc: string,
  w: number,
  h: number,
): Promise<File> {
  const [picture, shape] = await Promise.all([loadImage(pictureSrc), loadImage(shapeSrc)]);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.drawImage(picture, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(shape, 0, 0, w, h);
  const blob = await canvasToBlob(canvas, 'image/png');
  return new File([blob], 'character.png', { type: 'image/png' });
}
