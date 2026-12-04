/**
 * GET /api/post?url=<link to a post on X, or its number>
 *
 * Reads a public post through X's embed data (the same source X's own embedded posts
 * use; no account or key needed) and returns what a post card shows. Pictures are not
 * proxied: their server allows the app to load them directly.
 *
 * Runs as a Vercel function; `npm run dev` serves it too (see vite.config.ts).
 */

export interface PostData {
  id: string;
  url: string;
  name: string;
  handle: string;
  verified: 'none' | 'blue' | 'gold' | 'gray';
  avatar: string | null;
  text: string;
  /** ISO time. */
  createdAt: string;
  likes: number;
  replies: number;
  /** First picture, or a video's cover. */
  media: {
    /** The picture, or the clip's cover. */
    url: string;
    width: number;
    height: number;
    video: boolean;
    /** For a clip or GIF: an MP4 of it, at most 720p. */
    videoUrl: string | null;
    /** GIFs loop and have no sound. */
    gif: boolean;
  } | null;
}

/** The post number in a link (x.com, twitter.com, fxtwitter…) or on its own. */
export function parsePostId(input: string): string | null {
  const text = input.trim();
  if (/^\d{5,25}$/.test(text)) return text;
  const match = /\/status(?:es)?\/(\d{5,25})/.exec(text);
  return match ? match[1]! : null;
}

/** The token X's embed data asks for (worked out from the number). */
const embedToken = (id: string) =>
  ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');

interface RawEntityUrl {
  url: string;
  display_url?: string;
  expanded_url?: string;
}

interface RawPost {
  __typename?: string;
  id_str?: string;
  text?: string;
  display_text_range?: [number, number];
  created_at?: string;
  favorite_count?: number;
  conversation_count?: number;
  entities?: { urls?: RawEntityUrl[]; media?: RawEntityUrl[] };
  note_tweet?: { note_tweet_results?: { result?: { text?: string } } };
  user?: {
    name?: string;
    screen_name?: string;
    is_blue_verified?: boolean;
    verified?: boolean;
    verified_type?: string;
    profile_image_url_https?: string;
  };
  mediaDetails?: Array<{
    type?: string;
    media_url_https?: string;
    original_info?: { width?: number; height?: number };
    video_info?: {
      variants?: Array<{ content_type?: string; url?: string; bitrate?: number }>;
    };
  }>;
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};
const decodeEntities = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m]!);

/** The post's own text: without the trailing picture link, with links written out. */
function postText(raw: RawPost): string {
  const long = raw.note_tweet?.note_tweet_results?.result?.text;
  let text = long ?? raw.text ?? '';
  if (!long && raw.display_text_range) {
    // The range counts characters, not UTF-16 units.
    const [start, end] = raw.display_text_range;
    text = Array.from(text).slice(start, end).join('');
  }
  for (const link of raw.entities?.urls ?? []) {
    if (link.display_url) text = text.split(link.url).join(link.display_url);
  }
  for (const link of raw.entities?.media ?? []) text = text.split(link.url).join('');
  return decodeEntities(text).trim();
}

function verifiedOf(user: NonNullable<RawPost['user']>): PostData['verified'] {
  if (user.verified_type === 'Business') return 'gold';
  if (user.verified_type === 'Government') return 'gray';
  return user.is_blue_verified || user.verified ? 'blue' : 'none';
}

/** Short side of an MP4 variant, read from its address (".../vid/1280x720/..."). */
const variantSize = (url: string) => {
  const match = /\/(\d+)x(\d+)\//.exec(url);
  return match ? Math.min(Number(match[1]), Number(match[2])) : 0;
};

/** The best MP4 of a clip that's at most 720p (light enough for phones). */
function pickVideo(
  variants: NonNullable<NonNullable<RawPost['mediaDetails']>[number]['video_info']>['variants'],
): string | null {
  const mp4s = (variants ?? [])
    .filter((v) => v.content_type === 'video/mp4' && v.url)
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  const fits = mp4s.find((v) => variantSize(v.url!) <= 720);
  return (fits ?? mp4s[mp4s.length - 1])?.url ?? null;
}

/** The post, or null if it doesn't exist or isn't public. */
export async function fetchPost(id: string): Promise<PostData | null> {
  const response = await fetch(
    `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${embedToken(id)}&lang=en`,
    { headers: { accept: 'application/json' } },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`X answered ${response.status}`);
  const raw = (await response.json().catch(() => null)) as RawPost | null;
  if (!raw || raw.__typename === 'TweetTombstone' || !raw.user) return null;

  const user = raw.user;
  const first = raw.mediaDetails?.[0];
  const mediaUrl = first?.media_url_https;
  const handle = user.screen_name ?? '';
  return {
    id: raw.id_str ?? id,
    url: `https://x.com/${handle}/status/${raw.id_str ?? id}`,
    name: user.name ?? '',
    handle,
    verified: verifiedOf(user),
    // The bigger profile picture ("_normal" is 48 px).
    avatar: user.profile_image_url_https?.replace(/_normal(\.\w+)$/, '_400x400$1') ?? null,
    text: postText(raw),
    createdAt: raw.created_at ?? '',
    likes: raw.favorite_count ?? 0,
    replies: raw.conversation_count ?? 0,
    media: mediaUrl
      ? {
          url: mediaUrl.includes('/media/') ? `${mediaUrl}?name=large` : mediaUrl,
          width: first.original_info?.width ?? 0,
          height: first.original_info?.height ?? 0,
          video: first.type === 'video' || first.type === 'animated_gif',
          videoUrl:
            first.type === 'video' || first.type === 'animated_gif'
              ? pickVideo(first.video_info?.variants)
              : null,
          gif: first.type === 'animated_gif',
        }
      : null,
  };
}

const json = (body: unknown, status: number, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });

export async function GET(request: Request): Promise<Response> {
  const input = new URL(request.url).searchParams.get('url') ?? '';
  const id = parsePostId(input);
  if (!id) return json({ error: "That doesn't look like a link to a post on X" }, 400);
  try {
    const post = await fetchPost(id);
    if (!post) {
      return json({ error: "Couldn't find that post. It may be deleted or private." }, 404);
    }
    // Same answer for a while: cached by Vercel's edge, so repeats are instant.
    return json(post, 200, 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  } catch {
    return json({ error: "Couldn't reach X. Try again in a moment." }, 502);
  }
}
