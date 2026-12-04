import { useEffect, useState } from 'react';

export interface VideoThumbnails {
  /** The time span the pictures cover (seconds). */
  start: number;
  end: number;
  /** Evenly spaced pictures: picture i shows the middle of its share of the span. */
  urls: string[];
  /** False while pictures for a newer span are still being made (these are the old ones). */
  current: boolean;
}

interface VideoLike {
  src: string;
  width: number;
  height: number;
}

/**
 * Small pictures of a video between `start` and `end` seconds, made with a hidden video
 * element. Keeps showing the last pictures until new ones are ready (null before the
 * first ones).
 */
export function useVideoThumbnails(
  video: VideoLike,
  start: number,
  end: number,
  count: number,
  height = 56,
): VideoThumbnails | null {
  const [thumbs, setThumbs] = useState<(Omit<VideoThumbnails, 'current'> & { key: string }) | null>(
    null,
  );
  const key = `${video.src}|${start.toFixed(2)}|${end.toFixed(2)}|${count}`;
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      const el = document.createElement('video');
      el.muted = true;
      el.preload = 'auto';
      el.src = video.src;
      try {
        await new Promise((resolve, reject) => {
          el.onloadeddata = resolve;
          el.onerror = reject;
        });
        const h = height;
        const w = Math.round((h * video.width) / video.height);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        const urls: string[] = [];
        for (let i = 0; i < count && alive; i++) {
          el.currentTime = start + ((i + 0.5) / count) * (end - start);
          await new Promise((resolve) => (el.onseeked = resolve));
          ctx.drawImage(el, 0, 0, w, h);
          urls.push(canvas.toDataURL('image/jpeg', 0.6));
        }
        if (alive) setThumbs({ key, start, end, urls });
      } catch {
        // No pictures: the strip stays plain.
      } finally {
        el.removeAttribute('src');
        el.load();
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // `key` covers everything the pictures depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    thumbs && {
      start: thumbs.start,
      end: thumbs.end,
      urls: thumbs.urls,
      current: thumbs.key === key,
    }
  );
}
