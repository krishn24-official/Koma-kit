import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVideoSync } from '@/hooks/useVideoSync';
import type { PostClip, PostElement } from '@/types';
import {
  drawPost,
  POST_FONTS,
  POST_THEMES,
  postImagesFrom,
  postLayout,
  postPictures,
  postShadowReach,
  postText,
  type PostLayout,
  type PostPictureKey,
  type StyledLayout,
} from '@/utils/post';
import { postClipTiming } from '@/utils/timeline';

/** The picture at `src`, once it has loaded (null until then). */
function useLoadedImage(src: string | undefined): HTMLImageElement | null {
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

/** Changes once the card's fonts have loaded, so lines are measured with the real font. */
function useFontsVersion(text: string): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!('fonts' in document)) return;
    let alive = true;
    void Promise.all(
      POST_FONTS.map((font) => document.fonts.load(font, text).catch(() => [])),
    ).then(() => alive && setVersion((v) => v + 1));
    return () => {
      alive = false;
    };
  }, [text]);
  return version;
}

/**
 * The card's clip on screen: the video itself, over the picture area of the drawn card,
 * playing in step with the timeline (as the download will show it).
 */
function PostClipView({
  post,
  clip,
  rect,
  unit,
  outline,
}: {
  post: PostElement;
  clip: PostClip;
  rect: NonNullable<PostLayout['media']>;
  unit: number;
  /** The thin line around the picture (X only). */
  outline: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const timing = postClipTiming(post)!;
  useVideoSync(ref, {
    ...timing,
    id: `post:${post.id}`,
    muted: clip.muted,
    volume: clip.volume,
    duration: clip.duration,
  });
  const box = {
    left: rect.x * unit,
    top: rect.y * unit,
    width: rect.w * unit,
    height: rect.h * unit,
    borderRadius: rect.r * unit,
  };
  return (
    <>
      <video
        ref={ref}
        src={clip.src}
        playsInline
        preload="auto"
        disablePictureInPicture
        className="pointer-events-none absolute block object-cover select-none"
        style={box}
      />
      {/* The thin outline the download draws around the picture. */}
      {outline && (
        <div
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            ...box,
            border: `${Math.max(0.5, 0.05 * post.fontSize * unit)}px solid ${POST_THEMES[post.theme].line}`,
          }}
        />
      )}
    </>
  );
}

/** What a style draws over the picture (TikTok's names and buttons), over the clip. */
function OverClip({
  layout,
  unit,
  ratio,
  avatar,
}: {
  layout: StyledLayout;
  unit: number;
  ratio: number;
  avatar: HTMLImageElement | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = layout.width * unit;
  const height = layout.height * unit;
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    ctx.scale(ratio * unit, ratio * unit);
    ctx.imageSmoothingQuality = 'high';
    layout.paintOver?.(ctx, { avatar });
  }, [layout, unit, ratio, avatar, width, height]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 block"
      style={{ width, height }}
    />
  );
}

/**
 * A post card on screen: drawn on a canvas with the same code as the download, so line
 * breaks, sizes and colors match exactly.
 */
export function PostContent({
  post,
  unit,
  now = null,
}: {
  post: PostElement;
  unit: number;
  /** Seconds since a chat whose messages pop up appeared; null shows all of it. */
  now?: number | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useFontsVersion(postText(post));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure when fonts load
  const layout = useMemo(() => postLayout(post), [post, fonts]);
  const pictures = new Map(postPictures(post));
  const src = (key: PostPictureKey) => pictures.get(key)?.src;
  // Always the same seven, in the same order (hooks can't be called in a loop that changes).
  const avatar = useLoadedImage(src('avatar'));
  const media = useLoadedImage(src('media'));
  const photo1 = useLoadedImage(src('photo1'));
  const photo2 = useLoadedImage(src('photo2'));
  const photo3 = useLoadedImage(src('photo3'));
  const quoteAvatar = useLoadedImage(src('quoteAvatar'));
  const quoteMedia = useLoadedImage(src('quoteMedia'));

  const width = layout.width * unit;
  const height = layout.height * unit;
  // Room for the shadow around the card.
  const margin = postShadowReach(post) * unit;
  const ratio = Math.min(3, window.devicePixelRatio || 1);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = Math.max(1, Math.round((width + margin * 2) * ratio));
    canvas.height = Math.max(1, Math.round((height + margin * 2) * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(margin + width / 2, margin + height / 2);
    ctx.imageSmoothingQuality = 'high';
    const loaded = { avatar, media, photo1, photo2, photo3, quoteAvatar, quoteMedia };
    drawPost(
      ctx,
      post,
      unit,
      postImagesFrom((key) => loaded[key]),
      layout,
      ratio,
      now,
    );
  }, [
    post,
    unit,
    layout,
    avatar,
    media,
    photo1,
    photo2,
    photo3,
    quoteAvatar,
    quoteMedia,
    width,
    height,
    margin,
    ratio,
    now,
  ]);

  return (
    <div className="relative" style={{ width, height }}>
      <canvas
        ref={ref}
        aria-label={post.chat ? `Chat with ${post.name}` : `Post by ${post.name}: ${post.text}`}
        role="img"
        className="pointer-events-none absolute block"
        style={{
          left: -margin,
          top: -margin,
          width: width + margin * 2,
          height: height + margin * 2,
        }}
      />
      {post.clip && layout.media && (
        <PostClipView
          post={post}
          clip={post.clip}
          rect={layout.media}
          unit={unit}
          outline={!('paint' in layout)}
        />
      )}
      {post.clip && 'paint' in layout && layout.paintOver && (
        <OverClip layout={layout} unit={unit} ratio={ratio} avatar={avatar} />
      )}
    </div>
  );
}
