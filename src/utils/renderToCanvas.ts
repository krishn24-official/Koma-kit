import type {
  AspectRatio,
  BoxFade,
  CanvasElement,
  CanvasStyle,
  CellMedia,
  PictureEffects,
  PixelRect,
  ResolvedLayout,
  Size,
  Sound,
} from '@/types';
import { drawBackground, drawBoxFade } from './background';
import {
  drawElements,
  postImageKey,
  sceneImageKey,
  screenImageKey,
  screenMaskKey,
} from './drawElements';
import { AT_REST, boxAppearance } from './elementTiming';
import {
  clipToPolygon,
  drawSlashLine,
  drawStars,
  drawStreaks,
  drawTone,
  lookFilter,
  lookPolygon,
  AT_EASE,
  drawFocusLines,
  drawGlitchFringe,
  posterLook,
  posterMoments,
} from './animeFx';
import { buildEnd } from './buildUp';
import { drawFinish } from './finish';
import { elementFonts } from './elements';
import { getImageRect, getImageSize } from './imageTransform';
import { cellOutlinePath, getCellShapes } from './layoutMath';
import { loadImage, loadVideoFrame, releaseVideo, sourceSize } from './media';
import {
  addOutline,
  applyAdjust,
  applyFade,
  hasAdjust,
  hasEffects,
  hasFade,
  makeCanvas,
} from './pictureEffects';
import { strokeShapeBorder } from './stickerShape';
import { transformAt } from './reframe';
import { cellLayers, getTimelineDuration, getVideoLocalTime, postClipTiming } from './timeline';
import { postPictures } from './post';
import { screenClipTiming } from './screen';

export interface TemplateSnapshot {
  layout: ResolvedLayout;
  aspectRatio: AspectRatio;
  style: CanvasStyle;
  cells: Record<number, CellMedia[]>;
  boxFades: Record<number, BoxFade>;
  boxEffects: Record<number, PictureEffects>;
  elements: CanvasElement[];
  /** Sounds on the timeline. For drawing only their length matters (the video's end). */
  sounds?: Sound[];
}

/** Returns something drawable for an item (image, video frame, decoded canvas). */
export type MediaResolver = (item: CellMedia) => CanvasImageSource | null;

/** Pictures that don't change over time, loaded once per export. */
export interface DrawAssets {
  background: CanvasImageSource | null;
  stickers: Map<string, CanvasImageSource>;
}

/** Draws a box's picture/frame (cropped, zoomed, panned) into `rect`. Call inside its clip. */
function drawMedia(
  ctx: CanvasRenderingContext2D,
  rect: PixelRect,
  item: CellMedia,
  source: CanvasImageSource,
  time: number,
): void {
  const drawRect = getImageRect(getImageSize(item), rect, transformAt(item, rect, time));
  // Source rectangle = the cropped part of the picture/frame.
  const src = sourceSize(source);
  const { crop } = item;
  ctx.drawImage(
    source,
    crop.x * src.width,
    crop.y * src.height,
    crop.w * src.width,
    crop.h * src.height,
    rect.x + drawRect.x,
    rect.y + drawRect.y,
    drawRect.width,
    drawRect.height,
  );
}

/**
 * A box with effects, drawn on its own canvas in the same order as the preview:
 * picture → colors → color fade → edges fading out → glow → shadow.
 */
function drawBoxWithEffects(
  ctx: CanvasRenderingContext2D,
  rect: PixelRect,
  /** The box's outline as a path relative to `rect` (see cellOutlinePath). */
  outline: string,
  item: CellMedia,
  source: CanvasImageSource,
  fade: BoxFade | undefined,
  effects: PictureEffects,
  unit: number,
  time: number,
): void {
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const local: PixelRect = { x: 0, y: 0, width: w, height: h };
  const box = makeCanvas(w, h);
  box.ctx.imageSmoothingEnabled = true;
  box.ctx.imageSmoothingQuality = 'high';
  box.ctx.clip(new Path2D(outline));
  drawMedia(box.ctx, local, item, source, time);
  if (hasAdjust(effects.adjust)) applyAdjust(box.ctx, w, h, effects.adjust, unit);
  if (fade) drawBoxFade(box.ctx, local, fade);
  if (hasFade(effects.fade)) applyFade(box.ctx, w, h, effects.fade);
  strokeShapeBorder(box.ctx, outline, effects.border.width * unit, effects.border.color);
  const outlined = addOutline(box.canvas, effects, unit);
  ctx.drawImage(outlined.canvas, rect.x - outlined.offset, rect.y - outlined.offset);
}

/** Loads the fonts the elements use (texts can't be measured or drawn right before). */
export async function loadElementFonts(elements: TemplateSnapshot['elements']): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  await Promise.all(
    elementFonts(elements).map(({ font, text }) =>
      document.fonts.load(font, text).catch(() => undefined),
    ),
  );
}

/**
 * Loads fonts, the background picture and sticker pictures. Canvas silently falls
 * back to another font if one isn't ready, so fonts must be loaded first.
 */
export async function loadDrawAssets(snapshot: TemplateSnapshot): Promise<DrawAssets> {
  const { style, elements } = snapshot;

  const fonts = loadElementFonts(elements);

  const background =
    style.backgroundType === 'image' && style.backgroundImage
      ? loadImage(style.backgroundImage.src)
      : Promise.resolve(null);

  const stickers = Promise.all(
    elements.flatMap((el) => {
      if (el.type === 'sticker' && el.src) {
        return [loadImage(el.src).then((img) => [el.id, img] as const)];
      }
      if (el.type === 'post') {
        return postPictures(el).map(([key, picture]) =>
          loadImage(picture.src).then((img) => [postImageKey(el.id, key), img] as const),
        );
      }
      if (el.type === 'screen') {
        const loads = [];
        if (el.media?.kind === 'image') {
          loads.push(loadImage(el.media.src).then((img) => [screenImageKey(el.id), img] as const));
        }
        if ((el.reaction?.kind === 'cutout' || el.scene) && el.mask) {
          loads.push(loadImage(el.mask.src).then((img) => [screenMaskKey(el.id), img] as const));
        }
        if (el.scene) {
          const src = el.scene.picture.src;
          loads.push(loadImage(src).then((img) => [sceneImageKey(el.id), img] as const));
        }
        return loads;
      }
      return [];
    }),
  ).then((entries) => new Map<string, CanvasImageSource>(entries));

  const [bg, stickerMap] = await Promise.all([background, stickers, fonts]);
  return { background: bg, stickers: stickerMap };
}

/**
 * Draws one frame of the template at timeline `time`. Synchronous, so the video exporter
 * can call it for every frame. Image and video export both use it.
 */
export function drawTemplate(
  ctx: CanvasRenderingContext2D,
  snapshot: TemplateSnapshot,
  size: Size,
  time: number,
  resolve: MediaResolver,
  assets: DrawAssets,
  /** Animated texts move (videos and GIFs); stills show them at rest. */
  motion = false,
): void {
  const { layout, aspectRatio, style, cells, boxFades, boxEffects, elements } = snapshot;
  const unit = size.width / aspectRatio.width;
  const rects = getCellShapes(layout, size, style, unit);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // "Impact" parts and the finisher shake or zoom the whole poster (zoomed a little so
  // its edges stay hidden while it shakes).
  const shake = posterLook(posterMoments(snapshot, layout.cells.length), time);
  if (shake !== AT_EASE) {
    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.scale(shake.zoom, shake.zoom);
    ctx.translate(
      -size.width / 2 + shake.dx * size.width,
      -size.height / 2 + shake.dy * size.height,
    );
  }
  drawBackground(ctx, style, size, unit, assets.background);

  rects.forEach((rect, i) => {
    const layers = cellLayers(cells[i], time);
    const under = layers.length > 1 ? layers[0]! : null;
    const top = layers.length > 0 ? layers[layers.length - 1]! : null;
    const item = top?.item ?? null;
    const source = item ? resolve(item) : null;
    const fade = boxFades[i];
    if (!(item && source) && !fade && !under) return;
    const outline = cellOutlinePath(rect, style.radius * unit);
    // The clip fading out stays underneath, full strength, while the new one appears.
    if (under) {
      const underSource = resolve(under.item);
      if (underSource) {
        ctx.save();
        ctx.translate(rect.x, rect.y);
        ctx.clip(new Path2D(outline));
        ctx.translate(-rect.x, -rect.y);
        drawMedia(ctx, rect, under.item, underSource, time);
        ctx.restore();
      }
    }
    const fadingIn = top !== null && top.opacity < 1;
    if (fadingIn) {
      ctx.save();
      ctx.globalAlpha *= top.opacity;
    }
    const effects = boxEffects[i];
    // While its picture comes in (build-up animation), the whole box moves with it.
    const look = boxAppearance(item, time);
    const moving = look !== AT_REST;
    if (moving) {
      ctx.save();
      ctx.globalAlpha *= look.opacity;
      const cx = rect.x + rect.width / 2 + look.dx * size.width;
      const cy = rect.y + rect.height / 2 + look.dy * size.height;
      ctx.translate(cx, cy);
      ctx.scale(look.scale, look.scale);
      ctx.translate(-(rect.x + rect.width / 2), -(rect.y + rect.height / 2));
      // The glitch's split colours are drawn below (the box's own cut would hide them).
      const filter = lookFilter(look, unit, false);
      if (filter) ctx.filter = filter;
    }
    const box = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    const wipe = look.wipe ?? 1;
    const cutOut = moving ? lookPolygon(look) : null;
    if (moving && (look.streak ?? 0) > 0) drawStreaks(ctx, box, look.streak ?? 0, size.width, unit);
    if (cutOut) clipToPolygon(ctx, box, cutOut);
    if (moving && (look.glitch ?? 0) > 0) {
      drawGlitchFringe(ctx, new Path2D(outline), rect, look.glitch ?? 0, unit);
    }
    if (item && source && effects && hasEffects(effects)) {
      drawBoxWithEffects(ctx, rect, outline, item, source, fade, effects, unit, time);
    } else {
      ctx.save();
      ctx.translate(rect.x, rect.y);
      ctx.clip(new Path2D(outline));
      ctx.translate(-rect.x, -rect.y);
      if (item && source) drawMedia(ctx, rect, item, source, time);
      if (fade) drawBoxFade(ctx, rect, fade);
      ctx.restore();
    }
    if (moving) {
      ctx.filter = 'none';
      // Manga to colour: screentone over the picture while it's black-and-white.
      if ((look.mono ?? 0) > 0) {
        ctx.save();
        ctx.translate(rect.x, rect.y);
        ctx.clip(new Path2D(outline));
        ctx.translate(-rect.x, -rect.y);
        drawTone(ctx, box, look.mono ?? 0, unit);
        ctx.restore();
      }
      if (wipe < 1) drawSlashLine(ctx, box, wipe, unit);
      if (look.sparkle !== undefined && look.sparkle < 1) drawStars(ctx, box, look.sparkle, unit);
      ctx.restore();
    }
    if (fadingIn) ctx.restore();
  });

  const end = getTimelineDuration(cells, layout.cells.length, elements, snapshot.sounds);
  drawElements(ctx, elements, size, unit, assets.stickers, time, end, motion);
  drawFinish(ctx, style, size);
  if (shake !== AT_EASE) {
    ctx.restore();
    if (shake.focus) drawFocusLines(ctx, size.width, size.height, shake.focus);
    if (shake.flash > 0) {
      ctx.save();
      ctx.globalAlpha = shake.flash;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.restore();
    }
  }
}

/**
 * Renders a still image of the template at timeline `time` and resolution `scale`. At
 * the very start of a build-up animation the poster is still empty: a still asked for
 * then shows the finished poster instead.
 */
export async function renderStill(
  snapshot: TemplateSnapshot,
  scale: number,
  at: number,
  motion = false,
): Promise<HTMLCanvasElement> {
  let whole: HTMLCanvasElement | null = null;
  await renderRegions(snapshot, scale, at, motion, [{ x: 0, y: 0, w: 1, h: 1 }], (canvas) => {
    whole = canvas;
    return true;
  });
  return whole!;
}

/** A part of the design, as fractions of its width and height. */
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Renders parts of the design, each on its own canvas, with the pictures loaded once: a
 * 20-slide carousel comes out slide by slide instead of as one picture 20 slides wide
 * (too big for many phones). Each edge is rounded the same way, so neighbors meet
 * exactly. `each` gets every canvas in turn; one it doesn't keep is freed when it returns.
 */
export async function renderRegions(
  snapshot: TemplateSnapshot,
  scale: number,
  at: number,
  motion: boolean,
  regions: readonly Region[],
  each: (canvas: HTMLCanvasElement, index: number) => void | boolean | Promise<void | boolean>,
): Promise<void> {
  const time = at <= 0 ? buildEnd(snapshot) : at;
  const width = Math.round(snapshot.aspectRatio.width * scale);
  const height = Math.round(snapshot.aspectRatio.height * scale);

  const active = snapshot.layout.cells.flatMap((_, i) =>
    cellLayers(snapshot.cells[i], time).map((layer) => layer.item),
  );

  const sources = new Map<string, CanvasImageSource>();
  const videos: HTMLVideoElement[] = [];
  // Post cards with a clip show its frame at `time`.
  const clipFrames = new Map<string, HTMLVideoElement>();

  try {
    const [assets] = await Promise.all([
      loadDrawAssets(snapshot),
      ...snapshot.elements.map(async (el) => {
        const timing = el.type === 'post' && !el.hidden ? postClipTiming(el) : null;
        if (el.type !== 'post' || !el.clip || !timing) return;
        const video = await loadVideoFrame(el.clip.src, getVideoLocalTime(timing, time));
        videos.push(video);
        clipFrames.set(postImageKey(el.id, 'media'), video);
      }),
      // Screens with a clip show its frame at `time` too.
      ...snapshot.elements.map(async (el) => {
        if (el.type !== 'screen' || el.hidden || !el.media) return;
        const timing = screenClipTiming(el);
        if (!timing) return;
        const video = await loadVideoFrame(el.media.src, getVideoLocalTime(timing, time));
        videos.push(video);
        clipFrames.set(screenImageKey(el.id), video);
      }),
      ...active.map(async (item) => {
        if (item.kind === 'image') {
          sources.set(item.id, await loadImage(item.src));
        } else {
          const video = await loadVideoFrame(item.src, getVideoLocalTime(item, time));
          videos.push(video);
          sources.set(item.id, video);
        }
      }),
    ]);

    clipFrames.forEach((video, key) => assets.stickers.set(key, video));
    for (const [index, region] of regions.entries()) {
      const left = Math.round(region.x * width);
      const top = Math.round(region.y * height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((region.x + region.w) * width) - left;
      canvas.height = Math.round((region.y + region.h) * height) - top;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not supported in this browser');
      ctx.translate(-left, -top);
      drawTemplate(
        ctx,
        snapshot,
        { width, height },
        time,
        (item) => sources.get(item.id) ?? null,
        assets,
        motion,
      );
      // `true`: the caller keeps the canvas (renderStill); otherwise it's freed (phones).
      if ((await each(canvas, index)) !== true) canvas.width = canvas.height = 0;
    }
  } finally {
    videos.forEach(releaseVideo);
  }
}
