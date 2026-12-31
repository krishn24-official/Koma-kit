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
  /** Null where the source doesn't say (X's embed data has neither). */
  reposts: number | null;
  views: number | null;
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
  /** With several photos: the 2nd to the 4th (the first is `media`). */
  photos: PostPhoto[];
  /** The post it quotes, if any. */
  quote: QuotedPost | null;
}

export interface PostPhoto {
  url: string;
  width: number;
  height: number;
}

/** A quoted post: what its small box inside the card shows. */
export interface QuotedPost {
  name: string;
  handle: string;
  verified: PostData['verified'];
  avatar: string | null;
  text: string;
  /** ISO time. */
  createdAt: string;
  /** Its first picture, or a video's cover. */
  media: PostPhoto | null;
}

/** How long each source gets to answer (FxTwitter can take 4 to 5 seconds). */
const FX_TIMEOUT_MS = 7000;
const EMBED_TIMEOUT_MS = 4000;

/** Most photos a post shows. */
const MAX_PHOTOS = 4;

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
  quoted_tweet?: RawPost;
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

/** The post from X's embed data, or null if it doesn't exist or isn't public. */
async function fetchFromEmbed(id: string): Promise<PostData | null> {
  const response = await fetch(
    `https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${embedToken(id)}&lang=en`,
    { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(EMBED_TIMEOUT_MS) },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`X answered ${response.status}`);
  const raw = (await response.json().catch(() => null)) as RawPost | null;
  if (!raw || raw.__typename === 'TweetTombstone' || !raw.user) return null;

  const user = raw.user;
  const first = raw.mediaDetails?.[0];
  const mediaUrl = first?.media_url_https;
  const handle = user.screen_name ?? '';
  const photos =
    first?.type === 'photo'
      ? (raw.mediaDetails ?? [])
          .filter((m) => m.type === 'photo' && m.media_url_https)
          .slice(1, MAX_PHOTOS)
          .map((m) => embedPhoto(m)!)
      : [];
  return {
    id: raw.id_str ?? id,
    url: `https://x.com/${handle}/status/${raw.id_str ?? id}`,
    name: user.name ?? '',
    handle,
    verified: verifiedOf(user),
    // The bigger profile picture ("_normal" is 48 px).
    avatar: bigAvatar(user.profile_image_url_https),
    text: postText(raw),
    createdAt: raw.created_at ?? '',
    likes: raw.favorite_count ?? 0,
    replies: raw.conversation_count ?? 0,
    reposts: null,
    views: null,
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
    photos,
    quote: raw.quoted_tweet ? quoteFromEmbed(raw.quoted_tweet) : null,
  };
}

type RawMedia = NonNullable<RawPost['mediaDetails']>[number];

/** A picture from X's embed data, at a large size. */
function embedPhoto(m: RawMedia | undefined): PostPhoto | null {
  const url = m?.media_url_https;
  if (!url) return null;
  return {
    url: url.includes('/media/') ? `${url}?name=large` : url,
    width: m.original_info?.width ?? 0,
    height: m.original_info?.height ?? 0,
  };
}

const bigAvatar = (url: string | undefined) =>
  url?.replace(/_(normal|200x200)(\.\w+)$/, '_400x400$2') ?? null;

function quoteFromEmbed(raw: RawPost): QuotedPost | null {
  if (!raw.user || raw.__typename === 'TweetTombstone') return null;
  return {
    name: raw.user.name ?? '',
    handle: raw.user.screen_name ?? '',
    verified: verifiedOf(raw.user),
    avatar: bigAvatar(raw.user.profile_image_url_https),
    text: postText(raw),
    createdAt: raw.created_at ?? '',
    media: embedPhoto(raw.mediaDetails?.[0]),
  };
}

interface FxVerification {
  verified?: boolean;
  type?: string | null;
}

interface FxPost {
  id?: string;
  url?: string;
  text?: string;
  created_at?: string;
  likes?: number;
  replies?: number;
  retweets?: number;
  views?: number | null;
  author?: {
    name?: string;
    screen_name?: string;
    avatar_url?: string;
    verification?: FxVerification;
  };
  media?: {
    all?: Array<{
      type?: string;
      url?: string;
      thumbnail_url?: string;
      width?: number;
      height?: number;
      variants?: Array<{ content_type?: string; url?: string; bitrate?: number }>;
    }>;
  };
  quote?: FxPost;
}

type FxMedia = NonNullable<NonNullable<FxPost['media']>['all']>[number];

/** A picture from FxTwitter: a photo, or a video's cover. */
function fxPhoto(m: FxMedia | undefined): PostPhoto | null {
  const url = m?.type === 'video' || m?.type === 'gif' ? m.thumbnail_url : m?.url;
  return url ? { url, width: m?.width ?? 0, height: m?.height ?? 0 } : null;
}

function quoteFromFx(raw: FxPost): QuotedPost | null {
  if (!raw.author) return null;
  return {
    name: raw.author.name ?? '',
    handle: raw.author.screen_name ?? '',
    verified: fxVerified(raw.author.verification),
    avatar: bigAvatar(raw.author.avatar_url),
    text: decodeEntities(raw.text ?? '').trim(),
    createdAt: raw.created_at ?? '',
    media: fxPhoto(raw.media?.all?.[0]),
  };
}

/** The verified badge from FxTwitter's "individual" / "business" / "government". */
function fxVerified(verification: FxVerification | undefined): PostData['verified'] {
  if (!verification?.verified) return 'none';
  const type = (verification.type ?? '').toLowerCase();
  if (type === 'business') return 'gold';
  if (type === 'government') return 'gray';
  return 'blue';
}

/** A post in FxTwitter's shape as a card's data. Null if it has no author. */
export function postFromFx(raw: FxPost, id: string): PostData | null {
  const author = raw.author;
  if (!author) return null;
  const handle = author.screen_name ?? '';
  const first = raw.media?.all?.[0];
  const moving = first?.type === 'video' || first?.type === 'gif';
  const picture = moving ? first?.thumbnail_url : first?.url;
  return {
    id: raw.id ?? id,
    url: `https://x.com/${handle}/status/${raw.id ?? id}`,
    name: author.name ?? '',
    handle,
    verified: fxVerified(author.verification),
    avatar: bigAvatar(author.avatar_url),
    text: decodeEntities(raw.text ?? '').trim(),
    createdAt: raw.created_at ?? '',
    likes: raw.likes ?? 0,
    replies: raw.replies ?? 0,
    reposts: typeof raw.retweets === 'number' ? raw.retweets : null,
    views: typeof raw.views === 'number' ? raw.views : null,
    media:
      first && picture
        ? {
            url: picture,
            width: first.width ?? 0,
            height: first.height ?? 0,
            video: moving,
            videoUrl: moving ? pickVideo(first.variants) : null,
            gif: first.type === 'gif',
          }
        : null,
    photos:
      first?.type === 'photo'
        ? (raw.media?.all ?? [])
            .filter((m) => m.type === 'photo' && m.url)
            .slice(1, MAX_PHOTOS)
            .map((m) => fxPhoto(m)!)
        : [],
    quote: raw.quote ? quoteFromFx(raw.quote) : null,
  };
}

/**
 * The post from FxTwitter (api.fxtwitter.com, a free open-source embed service), used
 * first (see fetchPost). Null if it doesn't exist or isn't public.
 */
async function fetchFromFx(id: string): Promise<PostData | null> {
  const response = await fetch(`https://api.fxtwitter.com/status/${id}`, {
    headers: { accept: 'application/json', 'user-agent': 'komakit-post-card' },
    signal: AbortSignal.timeout(FX_TIMEOUT_MS),
  });
  if (response.status === 404 || response.status === 401) return null;
  if (!response.ok) throw new Error(`FxTwitter answered ${response.status}`);
  // A post it can't find comes back as its HTML home page.
  const body = (await response.json().catch(() => null)) as {
    code?: number;
    tweet?: FxPost;
  } | null;
  if (!body) throw new Error('FxTwitter gave no data');
  if (body.code === 404 || body.code === 401 || !body.tweet) return null;
  return postFromFx(body.tweet, id);
}

/**
 * The post, or null if it doesn't exist or isn't public. FxTwitter first: X's own embed
 * data has answered 403 for every post since late 2026, so asking it first only made each
 * import about a second slower. It's still tried when FxTwitter fails or takes too long.
 */
export async function fetchPost(id: string): Promise<PostData | null> {
  try {
    return await fetchFromFx(id);
  } catch {
    return await fetchFromEmbed(id);
  }
}

/** Posts one address may look up in this instance, per minute (the edge cache answers repeats). */
const MAX_PER_MINUTE = 30;
const WINDOW_MS = 60_000;
/** Addresses remembered before the old ones are cleared out. */
const MAX_ADDRESSES = 5000;

const recent = new Map<string, number[]>();

/** True when this address is still under the limit. */
export function allowLookup(ip: string, now = Date.now()): boolean {
  if (recent.size >= MAX_ADDRESSES) {
    for (const [address, times] of recent) {
      if (now - times[times.length - 1]! >= WINDOW_MS) recent.delete(address);
    }
  }
  const kept = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (kept.length >= MAX_PER_MINUTE) return false;
  kept.push(now);
  recent.set(ip, kept);
  return true;
}

/** For tests. */
export function resetLookupLimit(): void {
  recent.clear();
}

const clientOf = (request: Request) =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

const json = (body: unknown, status: number, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });

export async function GET(request: Request): Promise<Response> {
  const input = new URL(request.url).searchParams.get('url') ?? '';
  const id = parsePostId(input);
  if (!id) return json({ error: "That doesn't look like a link to a post on X" }, 400);
  if (!allowLookup(clientOf(request))) {
    return json({ error: 'Too many posts at once. Wait a minute and try again.' }, 429);
  }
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
