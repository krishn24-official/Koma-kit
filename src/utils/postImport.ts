/**
 * Filling a post card: from a link to a post on X (through the app's /api/post
 * function), or with pictures picked on the device.
 */
import type { PostClip, PostElement, PostPicture } from '@/types';
import { readVideoInfo } from './media';
import { compactNumber, formatPostDate } from './post';
import { responseBlobCapped, TooBigError } from './readCapped';

/** Clips bigger than this aren't downloaded (the card keeps the cover picture). */
const MAX_CLIP_BYTES = 150 * 1024 * 1024;
/** Post pictures bigger than this aren't downloaded. */
const MAX_PICTURE_BYTES = 30 * 1024 * 1024;

/** Only https links are downloaded. */
const isHttps = (url: string) => /^https:\/\//i.test(url);

/** What /api/post returns (see api/post.ts). */
interface PostData {
  url: string;
  name: string;
  handle: string;
  verified: PostElement['verified'];
  avatar: string | null;
  text: string;
  createdAt: string;
  likes: number;
  replies: number;
  /** Missing or null when the source doesn't say. */
  reposts?: number | null;
  views?: number | null;
  media: {
    url: string;
    width: number;
    height: number;
    video: boolean;
    videoUrl: string | null;
    gif: boolean;
  } | null;
  /** Missing from an older server. */
  photos?: Array<{ url: string; width: number; height: number }>;
  quote?: {
    name: string;
    handle: string;
    verified: PostElement['verified'];
    avatar: string | null;
    text: string;
    createdAt: string;
    media: { url: string } | null;
  } | null;
}

/** "Mar 22" this year, "Mar 22, 2025" before: how a quoted post's date reads. */
export function shortPostDate(date: Date, now = new Date()): string {
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** A card's content from a link, and anything the user should know about it. */
export interface ImportedPost {
  patch: Partial<PostElement>;
  warning: string | null;
}

/** A card clip from a video file or blob. GIFs (from X, as MP4) loop without sound. */
export async function clipFromBlob(blob: Blob, gif = false): Promise<PostClip> {
  const src = URL.createObjectURL(blob);
  try {
    const { width, height, duration } = await readVideoInfo(src);
    return { src, file: blob, width, height, duration, muted: gif, loop: gif };
  } catch (error) {
    URL.revokeObjectURL(src);
    throw error;
  }
}

/** Downloads a post's clip. Null with a reason if it can't be used. */
async function downloadClip(
  url: string,
  gif: boolean,
): Promise<{ clip: PostClip | null; warning: string | null }> {
  const failed = {
    clip: null,
    warning: "Couldn't download the clip, so the card shows its cover picture",
  };
  if (!isHttps(url)) return failed;
  try {
    // X's video server refuses requests that say which page they come from.
    const response = await fetch(url, { mode: 'cors', referrerPolicy: 'no-referrer' });
    if (!response.ok) return failed;
    const blob = await responseBlobCapped(response, MAX_CLIP_BYTES);
    return { clip: await clipFromBlob(blob, gif), warning: null };
  } catch (error) {
    if (error instanceof TooBigError) {
      return {
        clip: null,
        warning: 'The clip is too big to use, so the card shows its cover picture',
      };
    }
    return failed;
  }
}

/** True if `text` looks like a link to a post on X (or a post number). */
export const isPostLink = (text: string): boolean =>
  /^\d{5,25}$/.test(text.trim()) ||
  /^(https?:\/\/)?([\w-]+\.)*(x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/[^/]+\/status(es)?\/\d{5,25}/i.test(
    text.trim(),
  );

/**
 * The first link to a post on X inside some text, e.g. what the X app shares:
 * "Look at this https://x.com/user/status/123?s=46". Null if there is none.
 */
export function findPostLink(text: string): string | null {
  const match =
    /(https?:\/\/)?([\w-]+\.)*(x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/[^/\s]+\/status(es)?\/\d{5,25}/i.exec(
      text,
    );
  return match ? match[0] : null;
}

/** A card picture from a file or blob (its own URL, and its size). */
export async function pictureFromBlob(blob: Blob): Promise<PostPicture> {
  const src = URL.createObjectURL(blob);
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(src);
    throw error;
  }
  return { src, file: blob, width: image.naturalWidth, height: image.naturalHeight };
}

/** Downloads a picture from the post (null if it can't be loaded). */
async function downloadPicture(url: string | null | undefined): Promise<PostPicture | null> {
  if (!url || !isHttps(url)) return null;
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    return await pictureFromBlob(await responseBlobCapped(response, MAX_PICTURE_BYTES));
  } catch {
    return null;
  }
}

/** The card's content for the post at `link`. Throws an Error with a message to show. */
export async function importPost(link: string): Promise<ImportedPost> {
  if (!isPostLink(link)) throw new Error("That doesn't look like a link to a post on X");
  let response: Response;
  try {
    response = await fetch(`/api/post?url=${encodeURIComponent(link.trim())}`);
  } catch {
    throw new Error('No connection. Check the internet and try again.');
  }
  const body = (await response.json().catch(() => null)) as
    (PostData & { error?: undefined }) | { error: string } | null;
  if (!response.ok || !body || body.error !== undefined) {
    throw new Error(body?.error ?? "Couldn't import that post");
  }
  const post = body as PostData;
  const q = post.quote ?? null;
  const [avatar, media, video, photos, quoteAvatar, quoteMedia] = await Promise.all([
    downloadPicture(post.avatar),
    downloadPicture(post.media?.url),
    post.media?.videoUrl
      ? downloadClip(post.media.videoUrl, post.media.gif)
      : Promise.resolve({ clip: null, warning: null }),
    Promise.all((post.photos ?? []).map((photo) => downloadPicture(photo.url))),
    downloadPicture(q?.avatar),
    downloadPicture(q?.media?.url),
  ]);
  const created = new Date(post.createdAt);
  const patch: Partial<PostElement> = {
    name: post.name,
    handle: post.handle,
    verified: post.verified,
    text: post.text,
    avatar,
    media,
    date: Number.isNaN(created.getTime()) ? '' : formatPostDate(created),
    replies: compactNumber(post.replies),
    likes: compactNumber(post.likes),
    // Only when known: an empty box hides views on the card.
    ...(post.reposts != null ? { reposts: compactNumber(post.reposts) } : {}),
    ...(post.views != null ? { views: compactNumber(post.views) } : {}),
    sourceUrl: post.url,
    clip: video.clip,
    // Photos that didn't download are left out of the grid.
    photos: photos.filter((photo): photo is NonNullable<typeof photo> => photo !== null),
    quote: q
      ? {
          name: q.name,
          handle: q.handle,
          verified: q.verified,
          avatar: quoteAvatar,
          text: q.text,
          media: quoteMedia,
          date: shortPostDate(new Date(q.createdAt)),
        }
      : null,
  };
  return { patch, warning: video.warning };
}
