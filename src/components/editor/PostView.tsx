import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PostElement } from '@/types';
import { drawPost, POST_FONTS, postLayout, postShadowReach, postText } from '@/utils/post';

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
 * A post card on screen: drawn on a canvas with the same code as the download, so line
 * breaks, sizes and colors match exactly.
 */
export function PostContent({ post, unit }: { post: PostElement; unit: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useFontsVersion(postText(post));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure when fonts load
  const layout = useMemo(() => postLayout(post), [post, fonts]);
  const avatar = useLoadedImage(post.avatar?.src);
  const media = useLoadedImage(post.media?.src);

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
    drawPost(ctx, post, unit, { avatar, media }, layout, ratio);
  }, [post, unit, layout, avatar, media, width, height, margin, ratio]);

  return (
    <div className="relative" style={{ width, height }}>
      <canvas
        ref={ref}
        aria-label={`Post by ${post.name}: ${post.text}`}
        role="img"
        className="pointer-events-none absolute block"
        style={{
          left: -margin,
          top: -margin,
          width: width + margin * 2,
          height: height + margin * 2,
        }}
      />
    </div>
  );
}
