/**
 * Background blur ("portrait mode"): the character stays sharp and everything behind
 * it is blurred (and optionally darkened), so it stands out in a design.
 *
 * The character comes from the anime cut-out model (utils/animeCutout.ts). To keep the
 * character's colors from smearing into the background as a halo, the character is
 * cut out of the picture before blurring, and the blur is then evened out by how much
 * background each spot had (a canvas holds colors multiplied by their transparency,
 * so reading the blurred, partly transparent layer back does exactly that division).
 */

export interface BlurSettings {
  /** 0–1: how strong the blur is (1 = MAX_BLUR_SHARE of the picture's longest side). */
  blur: number;
  /** 0–1: how much darker the background gets. */
  darken: number;
}

/** The strongest blur, as a share of the picture's longest side. */
const MAX_BLUR_SHARE = 0.04;

/**
 * `picture` with its background blurred, at `w`×`h`. `character` is the cut-out (the
 * picture with only the character left, any size: it's scaled to fit).
 */
export function blurBackground(
  picture: CanvasImageSource,
  character: CanvasImageSource,
  w: number,
  h: number,
  { blur, darken }: BlurSettings,
): HTMLCanvasElement {
  // The background alone: the picture with the character taken out.
  const back = document.createElement('canvas');
  back.width = w;
  back.height = h;
  const backCtx = back.getContext('2d')!;
  backCtx.drawImage(picture, 0, 0, w, h);
  backCtx.globalCompositeOperation = 'destination-out';
  backCtx.drawImage(character, 0, 0, w, h);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  const radius = blur * MAX_BLUR_SHARE * Math.max(w, h);
  if (radius >= 0.5) ctx.filter = `blur(${radius}px)`;
  ctx.drawImage(back, 0, 0);
  ctx.filter = 'none';
  back.width = 0; // frees its memory right away

  // Reading back gives the evened-out colors. Spots with (almost) no background nearby
  // (deep inside the character, which covers them anyway) take the picture's own color.
  const blurred = ctx.getImageData(0, 0, w, h);
  const own = document.createElement('canvas');
  own.width = w;
  own.height = h;
  const ownCtx = own.getContext('2d', { willReadFrequently: true })!;
  ownCtx.drawImage(picture, 0, 0, w, h);
  const original = ownCtx.getImageData(0, 0, w, h).data;
  own.width = 0;
  const d = blurred.data;
  const keep = 1 - darken;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 8) {
      d[i] = original[i]!;
      d[i + 1] = original[i + 1]!;
      d[i + 2] = original[i + 2]!;
    }
    d[i] = d[i]! * keep;
    d[i + 1] = d[i + 1]! * keep;
    d[i + 2] = d[i + 2]! * keep;
    d[i + 3] = 255;
  }
  ctx.putImageData(blurred, 0, 0);

  // The sharp character on top, then the picture's own see-through parts (if any).
  ctx.drawImage(character, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(picture, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  return out;
}
