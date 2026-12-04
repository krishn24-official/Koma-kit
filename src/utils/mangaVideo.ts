/**
 * Manga pages to video: a camera that shows the page, then moves to each panel in reading
 * order, holding on each. The same drawing is used for the preview and the MP4.
 */
import type { MangaPage, MangaShape, MangaVideoOptions } from '@/store/useMangaStore';
import type { PanelRect } from './panelDetect';

/** Seconds for the camera to move from one panel to the next. */
const MOVE = 0.7;
/** Seconds on the whole page before its panels. */
const PAGE_HOLD = 1.4;
/** Space around a panel, as a share of the panel. */
const PANEL_PAD = 0.05;
export const VIDEO_FPS = 30;

const WHOLE: PanelRect = { x: 0, y: 0, w: 1, h: 1 };
/** How dark the page around the panel gets. */
const DIM = 0.6;

export const SHAPE_RATIO: Record<MangaShape, number> = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '1:1': 1,
  '16:9': 16 / 9,
};

/** Video size (even numbers) for a shape, with the short side `resolution`. */
export function mangaVideoSize(shape: MangaShape, resolution: number) {
  const ratio = SHAPE_RATIO[shape];
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return ratio < 1
    ? { width: even(resolution), height: even(resolution / ratio) }
    : { width: even(resolution * ratio), height: even(resolution) };
}

export interface Shot {
  /** Index into the pages given to `buildShots`. */
  page: number;
  focus: PanelRect;
  hold: number;
}

/** Pages that go in the video (included, with a picture). */
export const videoPages = (pages: MangaPage[]) => pages.filter((p) => p.include);

export function buildShots(pages: MangaPage[], options: MangaVideoOptions): Shot[] {
  const shots: Shot[] = [];
  pages.forEach((page, i) => {
    const panels = page.panels.length ? page.panels : [WHOLE];
    const onlyWhole = panels.length === 1 && panels[0]!.w > 0.9 && panels[0]!.h > 0.9;
    if (options.showPage && !onlyWhole) shots.push({ page: i, focus: WHOLE, hold: PAGE_HOLD });
    panels.forEach((focus) => shots.push({ page: i, focus, hold: options.hold }));
  });
  return shots;
}

/** Length of the video in seconds. */
export const shotsDuration = (shots: Shot[]) =>
  shots.reduce((t, s, i) => t + s.hold + (i > 0 ? MOVE : 0), 0);

interface View {
  cx: number;
  cy: number;
  /** Width of the page area shown, in page pixels. */
  w: number;
}

/** The camera view that shows `focus` (with a little room) in a frame of `ratio`. */
function viewFor(focus: PanelRect, pageW: number, pageH: number, ratio: number): View {
  const pad = focus === WHOLE ? 0.03 : PANEL_PAD;
  const fw = focus.w * pageW * (1 + pad * 2);
  const fh = focus.h * pageH * (1 + pad * 2);
  const w = Math.max(fw, fh * ratio);
  const h = w / ratio;
  // Stay on the page where it's bigger than the view (no empty background above a top
  // panel); the panel is still all in view, just not centered.
  const keepIn = (center: number, size: number, page: number) =>
    size >= page ? page / 2 : Math.min(page - size / 2, Math.max(size / 2, center));
  return {
    cx: keepIn((focus.x + focus.w / 2) * pageW, w, pageW),
    cy: keepIn((focus.y + focus.h / 2) * pageH, h, pageH),
    w,
  };
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** What the camera shows at time t. */
export interface CameraState {
  /** One page, or two while turning the page (the second fades in). */
  layers: { page: number; focus: PanelRect; zoom: number; alpha: number }[];
  /** For moves on the same page: the shot being left, the shot arrived at, and progress. */
  move: { from: Shot; to: Shot; p: number } | null;
}

export function cameraAt(shots: Shot[], t: number): CameraState {
  let start = 0;
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i]!;
    const moveStart = start;
    const holdStart = i > 0 ? start + MOVE : start;
    const end = holdStart + shot.hold;
    if (t < end || i === shots.length - 1) {
      const prev = shots[i - 1];
      if (prev && t < holdStart) {
        const p = ease(Math.min(1, Math.max(0, (t - moveStart) / MOVE)));
        if (prev.page === shot.page) return { layers: [], move: { from: prev, to: shot, p } };
        return {
          layers: [
            { page: prev.page, focus: prev.focus, zoom: 1.03, alpha: 1 },
            { page: shot.page, focus: shot.focus, zoom: 1, alpha: p },
          ],
          move: null,
        };
      }
      // A slow push-in while holding keeps the picture alive.
      const k = Math.min(1, Math.max(0, (t - holdStart) / shot.hold));
      return {
        layers: [{ page: shot.page, focus: shot.focus, zoom: 1 + 0.03 * k, alpha: 1 }],
        move: null,
      };
    }
    start = end;
  }
  return { layers: [], move: null };
}

export interface PagePicture {
  image: ImageBitmap;
  /** Small copy, scaled up for the soft background. */
  blurred: HTMLCanvasElement;
}

/** Loads page pictures as they are needed, keeping only a few in memory (phones). */
export class PagePictures {
  private cache = new Map<number, { promise: Promise<PagePicture>; value: PagePicture | null }>();
  constructor(
    private pages: MangaPage[],
    private keep = 3,
    /** Pictures wider than this are shrunk (the preview doesn't need full size). */
    private maxWidth = Infinity,
  ) {}

  get(index: number): Promise<PagePicture> {
    const known = this.cache.get(index);
    if (known) {
      // Most recently used last.
      this.cache.delete(index);
      this.cache.set(index, known);
      return known.promise;
    }
    const page = this.pages[index]!;
    const entry = {
      promise: load(page.blob, Math.min(page.width, this.maxWidth)),
      value: null as PagePicture | null,
    };
    entry.promise.then((p) => (entry.value = p)).catch(() => undefined);
    this.cache.set(index, entry);
    while (this.cache.size > this.keep) {
      const [oldest, old] = this.cache.entries().next().value!;
      this.cache.delete(oldest);
      void old.promise.then((p) => p.image.close()).catch(() => undefined);
    }
    return entry.promise;
  }

  /** The picture if it's loaded (and starts loading it if not). */
  peek(index: number): PagePicture | null {
    void this.get(index).catch(() => undefined);
    return this.cache.get(index)?.value ?? null;
  }

  close() {
    this.cache.forEach((e) => void e.promise.then((p) => p.image.close()).catch(() => undefined));
    this.cache.clear();
  }
}

async function load(blob: Blob, width: number): Promise<PagePicture> {
  const image = await createImageBitmap(blob, {
    resizeWidth: Math.round(width),
    resizeQuality: 'high',
  });
  const blurred = document.createElement('canvas');
  blurred.width = 24;
  blurred.height = Math.max(2, Math.round((24 * image.height) / image.width));
  blurred.getContext('2d')!.drawImage(image, 0, 0, blurred.width, blurred.height);
  return { image, blurred };
}

/** Draws one frame. `pictures` holds the pages the camera state needs. */
export function drawMangaFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: CameraState,
  pictures: Map<number, PagePicture>,
  dim: boolean,
) {
  const ratio = width / height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  /** `dimAlpha`: how dark the page around `focus` gets (0 for none). */
  const draw = (page: number, view: View, focus: PanelRect, alpha: number, dimAlpha: number) => {
    const picture = pictures.get(page);
    if (!picture) return;
    const { image, blurred } = picture;
    ctx.globalAlpha = alpha;
    // Soft, dark background where the page doesn't reach.
    const cover = Math.max(width / blurred.width, height / blurred.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      blurred,
      (width - blurred.width * cover) / 2,
      (height - blurred.height * cover) / 2,
      blurred.width * cover,
      blurred.height * cover,
    );
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, width, height);
    // The page, through the camera.
    const scale = width / view.w;
    const ox = width / 2 - view.cx * scale;
    const oy = height / 2 - view.cy * scale;
    ctx.drawImage(image, ox, oy, image.width * scale, image.height * scale);
    // Darken the rest of the page around the panel.
    if (dim && dimAlpha > 0) {
      const fx = ox + focus.x * image.width * scale;
      const fy = oy + focus.y * image.height * scale;
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.rect(fx, fy, focus.w * image.width * scale, focus.h * image.height * scale);
      ctx.fillStyle = `rgba(0,0,0,${dimAlpha})`;
      ctx.fill('evenodd');
    }
    ctx.globalAlpha = 1;
  };

  if (state.move) {
    const { from, to, p } = state.move;
    const picture = pictures.get(to.page);
    if (!picture) return;
    const { width: pw, height: ph } = picture.image;
    const a = viewFor(from.focus, pw, ph, ratio);
    const b = viewFor(to.focus, pw, ph, ratio);
    // Zoom changes evenly (in steps of ×), not in pixels, so it doesn't rush.
    const view = {
      cx: mix(a.cx, b.cx, p),
      cy: mix(a.cy, b.cy, p),
      w: Math.exp(mix(Math.log(a.w * 0.97), Math.log(b.w), p)),
    };
    const focus = {
      x: mix(from.focus.x, to.focus.x, p),
      y: mix(from.focus.y, to.focus.y, p),
      w: mix(from.focus.w, to.focus.w, p),
      h: mix(from.focus.h, to.focus.h, p),
    };
    // Coming from (or going to) the whole page, the darkening fades in (or out).
    const dimAlpha = from.focus === WHOLE ? DIM * p : to.focus === WHOLE ? DIM * (1 - p) : DIM;
    draw(to.page, view, focus, 1, dimAlpha);
    return;
  }
  for (const layer of state.layers) {
    const picture = pictures.get(layer.page);
    if (!picture) continue;
    const view = viewFor(layer.focus, picture.image.width, picture.image.height, ratio);
    draw(
      layer.page,
      { ...view, w: view.w / layer.zoom },
      layer.focus,
      layer.alpha,
      layer.focus === WHOLE ? 0 : DIM,
    );
  }
}

/** Pages the frame at time t needs. */
export function pagesAt(state: CameraState): number[] {
  return state.move ? [state.move.to.page] : state.layers.map((l) => l.page);
}

/** Makes the MP4. */
export async function exportMangaVideo(
  pages: MangaPage[],
  options: MangaVideoOptions,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH } =
    await import('mediabunny');
  const shots = buildShots(pages, options);
  if (shots.length === 0) throw new Error('Add a page first');
  const duration = shotsDuration(shots);
  const frames = Math.ceil(duration * VIDEO_FPS);

  let size = mangaVideoSize(options.shape, options.resolution);
  for (let r: number = options.resolution; ; r = Math.round(r * 0.8)) {
    size = mangaVideoSize(options.shape, r);
    if (await canEncodeVideo('avc', { ...size, bitrate: QUALITY_HIGH })) break;
    if (r <= 360) throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  const pictures = new PagePictures(pages);
  try {
    await output.start();
    const ready = new Map<number, PagePicture>();
    for (let f = 0; f < frames; f++) {
      if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
      const state = cameraAt(shots, f / VIDEO_FPS);
      ready.clear();
      for (const page of pagesAt(state)) ready.set(page, await pictures.get(page));
      drawMangaFrame(ctx, size.width, size.height, state, ready, options.dim);
      await source.add(f / VIDEO_FPS, 1 / VIDEO_FPS);
      onProgress((f + 1) / frames);
    }
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    pictures.close();
    canvas.width = canvas.height = 0;
  }
}

/** Each panel of the pages as its own JPEG, in reading order. */
export async function cropPanels(pages: MangaPage[], baseName: string): Promise<File[]> {
  const files: File[] = [];
  let n = 0;
  for (const page of pages) {
    const image = await createImageBitmap(page.blob);
    try {
      for (const panel of page.panels) {
        n++;
        const sx = Math.round(panel.x * image.width);
        const sy = Math.round(panel.y * image.height);
        const sw = Math.max(1, Math.round(panel.w * image.width));
        const sh = Math.max(1, Math.round(panel.h * image.height));
        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        canvas.getContext('2d')!.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Crop failed'))),
            'image/jpeg',
            0.92,
          ),
        );
        canvas.width = canvas.height = 0;
        files.push(
          new File([blob], `${baseName}-${String(n).padStart(2, '0')}.jpg`, { type: 'image/jpeg' }),
        );
      }
    } finally {
      image.close();
    }
  }
  return files;
}
