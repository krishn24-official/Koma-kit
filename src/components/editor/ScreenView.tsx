import { useDrag } from '@use-gesture/react';
import { MonitorPlay } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useVideoSync } from '@/hooks/useVideoSync';
import { useEditorStore } from '@/store/useEditorStore';
import type { DeviceKind, ScreenElement, ScreenMask, ScreenMedia, Size } from '@/types';
import { maskTile } from '@/utils/reactionMask';
import {
  averageColor,
  cssMatrix3d,
  glareGradient,
  GLOW_REACH,
  moveCorner,
  deviceOf,
  mapPoint,
  screenBounds,
  screenClipTiming,
  screenCrop,
  screenLayout,
  screenShadow,
  squareToQuad,
  drawMaskedPicture,
} from '@/utils/screen';
import {
  DEVICE_SHAPES,
  drawDeviceBody,
  drawDeviceOverlay,
  hasDeviceOverlay,
} from '@/utils/devices';

/** The screen's average color while its clip plays, for the light it spills (null if off). */
function useScreenColor(
  ref: RefObject<HTMLVideoElement | HTMLImageElement>,
  media: ScreenMedia | null,
  on: boolean,
): string | null {
  const [color, setColor] = useState<string | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!on || !node || !media) return;
    let alive = true;
    let last = 0;
    const read = () => {
      if (!alive) return;
      const ready = node instanceof HTMLVideoElement ? node.readyState >= 2 : node.complete;
      if (ready) setColor(averageColor(node));
    };
    if (node instanceof HTMLImageElement) {
      if (node.complete) read();
      node.addEventListener('load', read);
      return () => {
        alive = false;
        node.removeEventListener('load', read);
      };
    }
    // A few times a second is enough for light that changes with the picture.
    let handle = 0;
    const tick = () => {
      const now = performance.now();
      if (now - last > 120) {
        last = now;
        read();
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    node.addEventListener('seeked', read);
    node.addEventListener('loadeddata', read);
    return () => {
      alive = false;
      cancelAnimationFrame(handle);
      node.removeEventListener('seeked', read);
      node.removeEventListener('loadeddata', read);
    };
  }, [ref, media, on]);
  return on ? color : null;
}

/** The clip, kept in step with the timeline. */
function ScreenVideo({
  screen,
  media,
  videoRef,
  hidden = false,
}: {
  screen: ScreenElement;
  media: ScreenMedia;
  videoRef: RefObject<HTMLVideoElement>;
  /** Plays (for its sound and timing) but isn't seen: a cut-out draws its frames instead. */
  hidden?: boolean;
}) {
  const timing = screenClipTiming(screen)!;
  useVideoSync(videoRef, {
    ...timing,
    id: `screen:${screen.id}`,
    muted: media.muted,
    volume: media.volume,
    duration: media.duration,
  });
  return (
    <video
      ref={videoRef}
      src={media.src}
      playsInline
      preload="auto"
      disablePictureInPicture
      className="pointer-events-none absolute inset-0 block size-full select-none"
      style={{ objectFit: screen.fit === 'fill' ? 'fill' : 'cover', opacity: hidden ? 0 : 1 }}
    />
  );
}

/**
 * A cut-out reaction on screen: each frame of the playing clip (or the picture) drawn
 * with the mask for that moment, as the download does.
 */
function CutoutCanvas({
  screen,
  mask,
  sourceRef,
  width,
  height,
}: {
  screen: ScreenElement;
  mask: ScreenMask;
  sourceRef: RefObject<HTMLVideoElement | HTMLImageElement>;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [maskImage, setMaskImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let alive = true;
    const image = new Image();
    image.src = mask.src;
    image
      .decode()
      .then(() => alive && setMaskImage(image))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [mask.src]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !maskImage || !screen.media) return;
    const media = screen.media;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.min(ratio, 1024 / Math.max(1, width, height));
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    const crop = screenCrop(screen, media);
    let drawnAt = -1;
    let handle = 0;
    const draw = () => {
      handle = requestAnimationFrame(draw);
      const source = sourceRef.current;
      if (!source) return;
      const isVideo = source instanceof HTMLVideoElement;
      if (isVideo ? source.readyState < 2 : !source.complete) return;
      const at = isVideo ? source.currentTime : 0;
      if (at === drawnAt) return;
      drawnAt = at;
      const sw = isVideo ? source.videoWidth : source.naturalWidth;
      const sh = isVideo ? source.videoHeight : source.naturalHeight;
      const tile = maskTile(mask, at);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        source,
        crop.x * sw,
        crop.y * sh,
        crop.w * sw,
        crop.h * sh,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(
        maskImage,
        tile.x + crop.x * tile.w,
        tile.y + crop.y * tile.h,
        crop.w * tile.w,
        crop.h * tile.h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    };
    draw();
    return () => cancelAnimationFrame(handle);
  }, [screen, mask, maskImage, sourceRef, width, height]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 block size-full"
    />
  );
}

/**
 * A device's body (under the clip) or what lies on its screen (over the clip), drawn with
 * the same code as the download, at the size it's shown.
 */
export function DeviceCanvas({
  kind,
  color,
  width,
  height,
  part,
}: {
  kind: Exclude<DeviceKind, 'none'>;
  color: string;
  width: number;
  height: number;
  part: 'body' | 'overlay';
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // Sharp on screen without huge canvases for big devices.
    const k = Math.min(ratio, 2048 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    const shape = DEVICE_SHAPES[kind];
    ctx.setTransform(canvas.width / shape.width, 0, 0, canvas.height / shape.height, 0, 0);
    ctx.clearRect(0, 0, shape.width, shape.height);
    if (part === 'body') drawDeviceBody(ctx, kind, color);
    else drawDeviceOverlay(ctx, kind);
  }, [kind, color, width, height, part, ratio]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 block size-full"
    />
  );
}

/** Loads a picture for drawing on a canvas (null until it's ready). */
function useDecodedImage(src: string | undefined): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    const image = new Image();
    image.src = src;
    image
      .decode()
      .then(() => alive && setLoaded({ src, image }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.image : null;
}

/** A scene's character, cut out of its picture, in front of the clip (as the download draws it). */
function SceneFront({
  picture,
  mask,
  width,
  height,
}: {
  picture: string;
  mask: ScreenMask;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = useDecodedImage(picture);
  const maskImage = useDecodedImage(mask.src);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !image || !maskImage) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.min(ratio, 2048 / Math.max(1, width, height));
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMaskedPicture(ctx, image, maskImage, mask, 0, 0, canvas.width, canvas.height, 1);
  }, [image, maskImage, mask, width, height]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute"
      style={{ width, height }}
    />
  );
}

const CORNER_NAMES = ['top left', 'top right', 'bottom right', 'bottom left'] as const;

/**
 * A screen on the canvas: its clip stretched onto the four corners with a CSS perspective
 * transform (the download draws the same shape), the light it spills and the reflection.
 * When selected, a dot on each corner moves that corner alone.
 */
export function ScreenContent({
  screen,
  unit,
  canvasSize,
  editing,
}: {
  screen: ScreenElement;
  unit: number;
  canvasSize: Size;
  /** Selected and unlocked: show the outline and the corner dots. */
  editing: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const media = screen.media;
  const corners = screen.corners.map((p) => ({
    x: p.x * unit,
    y: p.y * unit,
  })) as ScreenElement['corners'];
  const shape = screenBounds(corners);
  // The element's box on the page is centred on its anchor (like every element), so it
  // reaches as far as the farthest corner on each side; the download draws around the
  // anchor too, so both agree even if the corners aren't centred.
  // A scene's picture is centred on the anchor too.
  const scene = screen.scene ?? null;
  const sceneW = scene ? scene.width * unit : 0;
  const sceneH = scene ? scene.height * unit : 0;
  const halfW = Math.max(sceneW / 2, ...corners.map((p) => Math.abs(p.x)));
  const halfH = Math.max(sceneH / 2, ...corners.map((p) => Math.abs(p.y)));
  const sceneBox = { left: halfW - sceneW / 2, top: halfH - sceneH / 2, width: sceneW, height: sceneH };
  const bounds = { width: halfW * 2, height: halfH * 2 };
  // Corners relative to that box's top left.
  const local = corners.map((p) => ({
    x: p.x + halfW,
    y: p.y + halfH,
  })) as ScreenElement['corners'];
  // A flat box the screen's shape and about its size, stretched onto the corners.
  const flatW = Math.max(2, shape.width);
  const layout = screenLayout(screen);
  const reaction = screen.reaction ?? null;
  // Cut out once its masks are made (until then the whole clip shows).
  const cutout = reaction?.kind === 'cutout' && Boolean(screen.mask);
  const device = deviceOf(screen);
  const shadow = screenShadow(screen, shape.width > shape.height ? shape.width : shape.height);
  const flatH = Math.max(2, flatW / Math.max(0.05, layout.aspect));
  const transform = cssMatrix3d(local, flatW, flatH);
  // Where the clip plays inside the flat box (all of it for a bare screen).
  const area = layout.screen;
  const screenBox = {
    left: area.x * flatW,
    top: area.y * flatH,
    width: area.w * flatW,
    height: area.h * flatH,
    borderRadius: area.r * flatW,
  };
  const color = useScreenColor(
    media?.kind === 'video' ? videoRef : imageRef,
    media,
    screen.glow > 0,
  );
  const points = local.map((p) => `${p.x},${p.y}`).join(' ');
  // The light comes from the screen only, not a device's body.
  const m = squareToQuad(local);
  const glowPoints = [
    mapPoint(m, area.x, area.y),
    mapPoint(m, area.x + area.w, area.y),
    mapPoint(m, area.x + area.w, area.y + area.h),
    mapPoint(m, area.x, area.y + area.h),
  ];
  const glowBounds = screenBounds(glowPoints as ScreenElement['corners']);

  const bindCorner = useDrag(
    ({ args: [index], delta: [dx, dy], event }) => {
      event.stopPropagation();
      const store = useEditorStore.getState();
      const current = store.elements.find((el) => el.id === screen.id);
      if (!current || current.type !== 'screen') return;
      const patch = moveCorner(current, index as number, dx / unit, dy / unit, {
        width: canvasSize.width / unit,
        height: canvasSize.height / unit,
      });
      if (patch) store.updateElement(screen.id, patch);
    },
    { pointer: { capture: true } },
  );

  return (
    <div className="relative" style={{ width: bounds.width, height: bounds.height }}>
      {scene && (
        <img
          src={scene.picture.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute block max-w-none select-none"
          style={sceneBox}
        />
      )}
      {color && (
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-visible"
          width={bounds.width}
          height={bounds.height}
          style={{ mixBlendMode: 'screen' }}
        >
          <filter
            id={`glow-${screen.id}`}
            x="-100%"
            y="-100%"
            width="300%"
            height="300%"
            filterUnits="objectBoundingBox"
          >
            <feGaussianBlur
              stdDeviation={(Math.max(glowBounds.width, glowBounds.height) * GLOW_REACH) / 2}
            />
          </filter>
          <polygon
            points={glowPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill={`rgb(${color})`}
            opacity={Math.min(1, screen.glow)}
            filter={`url(#glow-${screen.id})`}
          />
        </svg>
      )}
      {/* The shadow is drawn around the stretched result, as in the download. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          filter: shadow
            ? `drop-shadow(0 ${shadow.offset}px ${shadow.blur}px rgba(0, 0, 0, ${shadow.alpha}))`
            : undefined,
        }}
      >
        <div
          className="pointer-events-none absolute top-0 left-0"
          style={{ width: flatW, height: flatH, transform, transformOrigin: '0 0' }}
        >
          {device && (
            <DeviceCanvas
              kind={device}
              color={screen.deviceColor}
              width={flatW}
              height={flatH}
              part="body"
            />
          )}
          <div
            className="absolute overflow-hidden"
            style={{ ...screenBox, background: device ? '#060607' : undefined }}
          >
            {media?.kind === 'video' && (
              <ScreenVideo screen={screen} media={media} videoRef={videoRef} hidden={cutout} />
            )}
            {media?.kind === 'image' && (
              <img
                ref={imageRef}
                src={media.src}
                alt=""
                draggable={false}
                className="absolute inset-0 block size-full select-none"
                style={{
                  objectFit: screen.fit === 'fill' ? 'fill' : 'cover',
                  opacity: cutout ? 0 : 1,
                }}
              />
            )}
            {cutout && screen.mask && (
              <CutoutCanvas
                screen={screen}
                mask={screen.mask}
                sourceRef={media?.kind === 'video' ? videoRef : imageRef}
                width={screenBox.width}
                height={screenBox.height}
              />
            )}
            {reaction && reaction.kind !== 'cutout' && reaction.borderWidth > 0 && (
              <div
                aria-hidden
                className="absolute inset-0"
                style={{
                  borderRadius: screenBox.borderRadius,
                  border: `${reaction.borderWidth * (flatW / Math.max(1, screenBounds(screen.corners).width))}px solid ${reaction.borderColor}`,
                }}
              />
            )}
            {media && screen.glare > 0 && !reaction && (
              <div
                aria-hidden
                className="absolute inset-0"
                style={{ background: glareGradient(screen.glare) }}
              />
            )}
            {!media && (
              // Empty: shown in the editor only (a device downloads with its screen off).
              <div
                className="flex size-full flex-col items-center justify-center gap-1 bg-black/40 text-white/90"
                style={{
                  fontSize: Math.max(10, Math.min(screenBox.width, screenBox.height) * 0.09),
                }}
              >
                <MonitorPlay style={{ width: '1.8em', height: '1.8em' }} aria-hidden />
                <span className="font-medium whitespace-nowrap">Tap to add a clip</span>
              </div>
            )}
          </div>
          {device && hasDeviceOverlay(device) && (
            <DeviceCanvas
              kind={device}
              color={screen.deviceColor}
              width={flatW}
              height={flatH}
              part="overlay"
            />
          )}
        </div>
      </div>

      {scene && screen.mask && (
        <div className="pointer-events-none absolute" style={sceneBox}>
          <SceneFront
            picture={scene.picture.src}
            mask={screen.mask}
            width={sceneW}
            height={sceneH}
          />
        </div>
      )}

      {((editing && !reaction) || (!media && !device)) && (
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-visible"
          width={bounds.width}
          height={bounds.height}
        >
          <polygon points={points} fill="none" stroke="rgb(0 0 0 / 0.6)" strokeWidth={3} />
          <polygon
            points={points}
            fill="none"
            stroke="white"
            strokeWidth={1.5}
            strokeDasharray={editing ? undefined : '6 5'}
          />
        </svg>
      )}

      {editing &&
        !reaction &&
        local.map((p, i) => (
          <div
            key={CORNER_NAMES[i]}
            {...bindCorner(i)}
            role="slider"
            aria-label={`Drag the ${CORNER_NAMES[i]} corner onto the screen's corner`}
            aria-valuenow={0}
            className="absolute z-10 flex size-10 -translate-x-1/2 -translate-y-1/2 cursor-crosshair touch-none items-center justify-center"
            style={{ left: p.x, top: p.y }}
          >
            {/* A ring with a dot in the middle, so the exact point stays visible. */}
            <span className="flex size-5 items-center justify-center rounded-full border-2 border-brand-500 bg-white/30 shadow">
              <span className="size-1 rounded-full bg-brand-500" />
            </span>
          </div>
        ))}
    </div>
  );
}
