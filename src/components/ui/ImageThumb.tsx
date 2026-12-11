import { useEffect, useRef } from 'react';

/**
 * A small copy of a loaded picture, drawn into a canvas: the picture's own address may
 * already be let go (pictures are kept as decoded images, not as links).
 */
export function ImageThumb({
  image,
  turns = 0,
  className,
}: {
  image: HTMLImageElement;
  /** Quarter turns clockwise. */
  turns?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const side = 160;
    const sideways = turns % 2 === 1;
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    const scale = side / Math.max(w, h);
    canvas.width = Math.max(1, Math.round((sideways ? h : w) * scale));
    canvas.height = Math.max(1, Math.round((sideways ? w : h) * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((turns * Math.PI) / 2);
    ctx.drawImage(image, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
  }, [image, turns]);
  return <canvas ref={ref} aria-hidden className={className} />;
}
