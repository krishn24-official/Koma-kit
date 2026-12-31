/**
 * Words for posting a design: a caption made from its texts, and alt text (the
 * description X and Instagram ask for, read out by screen readers) for the picture or
 * for each slide of a carousel. Both are starting points: the app can't see what the
 * pictures show, so it says how many there are and lets the user name what's in them.
 */
import type { CanvasElement, MangaKind, PostChat, PostElement, PosterInfo, VersusInfo } from '@/types';
import { getCellShapes } from './layoutMath';
import type { TemplateSnapshot } from './renderToCanvas';

/** X takes up to 1,000 characters of alt text per picture. */
export const ALT_TEXT_LIMIT = 1000;

/** Part of the canvas, as fractions of its width and height. */
export interface TextRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

const WHOLE: TextRegion = { x: 0, y: 0, w: 1, h: 1 };

/** Line breaks and runs of spaces to single spaces. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

const quoted = (s: string) => `"${s}"`;

/** "A", "A and B", "A, B and C". */
function listWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const inRegion = (x: number, y: number, r: TextRegion) =>
  x >= r.x && x < r.x + r.w + 1e-9 && y >= r.y && y < r.y + r.h + 1e-9;

/** Shown at `at` seconds (always, when no time is given or it has no timing). */
function shownAt(el: CanvasElement, at: number | null): boolean {
  if (el.hidden) return false;
  if (at === null || !el.timing) return true;
  return el.timing.from <= at && (el.timing.until === null || at < el.timing.until);
}

const BUBBLE_NAME: Record<MangaKind, string> = {
  speech: 'A speech bubble',
  thought: 'A thought bubble',
  shout: 'A shout bubble',
  caption: 'A caption box',
  speed: 'Speed lines',
  focus: 'Focus lines',
};

/** "Mon 22 Dec, 6:30 PM" for an ISO time, or the text as typed if it isn't one. */
function whenText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** What a poster made by a tool shows, in words. */
function posterSentence(info: PosterInfo): string {
  if (info.tool === 'countdown') {
    const what = [info.title, info.label].map(oneLine).filter(Boolean).join(', ');
    return `Countdown poster${what ? `: ${what}` : ''}, out ${whenText(info.when)}.`;
  }
  if (info.tool === 'news') {
    const a = info.article;
    return `News: ${oneLine(a.title)}.${info.summary && a.summary.trim() ? ` ${oneLine(a.summary)}` : ''}`;
  }
  const picks = info.picks.map((p) => `${p.name}${p.detail ? ` (${oneLine(p.detail)})` : ''}`);
  const birthdays = info.picks.length > 0 && info.picks.every((p) => p.tab === 'birthdays');
  return birthdays
    ? `Birthday poster: happy birthday to ${listWords(picks)}.`
    : `Today in anime: ${listWords(picks)}.`;
}

function versusSentence(v: VersusInfo): string {
  const names = [v.left, v.middle, v.right].filter((n): n is string => !!n && !!n.trim());
  const head = `Versus poster: ${names.map(oneLine).join(' versus ')}.`;
  if (!v.stats.length) return head;
  const stats = v.stats.map((s) => {
    const label = oneLine(s.label);
    return `${label} ${s.left} to ${s.right}`;
  });
  return `${head} Stats, ${oneLine(v.left)} first: ${stats.join('; ')}.`;
}

/** A post card in words: who posted it, what it says, its pictures and the quoted post. */
const POST_ON = { x: 'X', instagram: 'Instagram', tiktok: 'TikTok' } as const;

/** A made-up chat, message by message. */
function chatSentence(post: PostElement, chat: PostChat): string {
  const name = oneLine(post.name) || 'someone';
  const said = chat.messages
    .filter((m) => m.text.trim())
    .map((m) => `${m.mine ? 'Me' : name}: ${quoted(oneLine(m.text))}`);
  return [`A made-up chat with ${name}.`, ...said.map((s) => `${s}.`)].join(' ');
}

function postSentence(post: PostElement): string {
  if (post.chat) return chatSentence(post, post.chat);
  const who = [oneLine(post.name), post.handle.trim() ? `(@${post.handle.trim()})` : '']
    .filter(Boolean)
    .join(' ');
  const parts = [
    `A post on ${POST_ON[post.platform ?? 'x']}${who ? ` by ${who}` : ''}${post.verified !== 'none' ? ', verified' : ''}${
      post.text.trim() ? `: ${quoted(oneLine(post.text))}` : '.'
    }`,
  ];
  if (!parts[0]!.endsWith('.')) parts[0] += '.';
  const photos = post.clip ? 0 : (post.media ? 1 : 0) + (post.photos?.length ?? 0);
  if (post.clip) parts.push('It has a video.');
  else if (photos === 1) parts.push('It has a picture.');
  else if (photos > 1) parts.push(`It has ${photos} pictures.`);
  const q = post.quote;
  if (q) {
    const quotedWho = [oneLine(q.name), q.handle.trim() ? `(@${q.handle.trim()})` : '']
      .filter(Boolean)
      .join(' ');
    parts.push(
      `It quotes ${quotedWho || 'a post'}${q.text.trim() ? `: ${quoted(oneLine(q.text))}` : ''}.`,
    );
  }
  const stamp = [post.date.trim(), post.views.trim() ? `${post.views.trim()} views` : '']
    .filter(Boolean)
    .join(', ');
  if (stamp) parts.push(`Posted ${stamp}.`);
  if (post.showStats) {
    const counts = [
      post.replies.trim() && `${post.replies.trim()} replies`,
      post.reposts.trim() && `${post.reposts.trim()} reposts`,
      post.likes.trim() && `${post.likes.trim()} likes`,
    ].filter(Boolean);
    if (counts.length) parts.push(`${listWords(counts as string[])}.`);
  }
  return parts.join(' ');
}

/** Shortens to `limit` characters at a sentence or word, ending with "…". */
export function fitAltText(text: string, limit = ALT_TEXT_LIMIT): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  const sentence = cut.lastIndexOf('. ');
  const end = sentence > limit * 0.6 ? sentence + 1 : cut.lastIndexOf(' ');
  return `${cut.slice(0, end > 0 ? end : cut.length).trimEnd()}…`;
}

interface Found {
  /** Sentences for posters, post cards and bubbles, in reading order. */
  sentences: string[];
  /** Plain texts on the picture, in reading order. */
  texts: string[];
  pictures: number;
  videos: number;
}

/** What's in one part of the design. */
function findIn(snapshot: TemplateSnapshot, region: TextRegion, at: number | null): Found {
  const { width, height } = snapshot.aspectRatio;
  let pictures = 0;
  let videos = 0;
  getCellShapes(snapshot.layout, snapshot.aspectRatio, snapshot.style, 1).forEach((rect, i) => {
    const items = snapshot.cells[i];
    if (!items?.length) return;
    const cx = (rect.x + rect.width / 2) / width;
    const cy = (rect.y + rect.height / 2) / height;
    if (!inRegion(cx, cy, region)) return;
    if (items.some((it) => it.kind === 'video')) videos++;
    else pictures++;
  });

  const sentences: string[] = [];
  const texts: string[] = [];
  const posters = new Set<string>();
  const order = snapshot.elements
    .map((el, i) => ({ el, i }))
    .filter(({ el }) => shownAt(el, at) && inRegion(el.x, el.y, region))
    // Reading order: rows from the top (things within 3% of a line count as one row), then left to right.
    .sort((a, b) => Math.round(a.el.y * 33) - Math.round(b.el.y * 33) || a.el.x - b.el.x);

  for (const { el } of order) {
    // Pieces of a tool's poster are described once, from what the poster was made of.
    if (el.poster || el.versus) {
      const sentence = el.poster ? posterSentence(el.poster) : versusSentence(el.versus!);
      if (!posters.has(sentence)) {
        posters.add(sentence);
        sentences.push(sentence);
      }
      if (el.type === 'sticker' && el.src && !el.follows) pictures++;
      continue;
    }
    if (el.type === 'text' || el.type === 'badge') {
      const t = oneLine(el.text);
      if (t) texts.push(t);
    } else if (el.type === 'manga') {
      const t = oneLine(el.text);
      if (el.kind === 'speed' || el.kind === 'focus') continue;
      sentences.push(`${BUBBLE_NAME[el.kind]}${t ? ` says ${quoted(t)}` : ''}.`);
    } else if (el.type === 'post') {
      sentences.push(postSentence(el));
    } else if (el.type === 'screen') {
      // A clip or picture shown on a screen in the picture.
      if (el.media?.kind === 'video') videos++;
      else if (el.media) pictures++;
      if (el.scene) pictures++;
    } else if (el.type === 'sticker') {
      // A cut-out kept on top of its picture is the same picture, not another one.
      if (el.src && !el.follows) pictures++;
    }
  }
  return { sentences, texts, pictures, videos };
}

function describe(found: Found): string {
  const { pictures, videos } = found;
  const parts: string[] = [];
  const media = [
    pictures === 1 ? 'a picture' : pictures > 1 ? `${pictures} pictures` : '',
    videos === 1 ? 'a video clip' : videos > 1 ? `${videos} video clips` : '',
  ].filter(Boolean);
  if (media.length) {
    const lead = listWords(media);
    parts.push(
      `${lead[0]!.toUpperCase()}${lead.slice(1)}${pictures + videos > 1 ? ' together' : ''}.`,
    );
  }
  parts.push(...found.sentences);
  if (found.texts.length) {
    parts.push(
      `${found.texts.length === 1 ? 'Text' : 'Texts'}: ${found.texts.map(quoted).join(', ')}.`,
    );
  }
  return fitAltText(parts.join(' '));
}

/**
 * Alt text for the design: one for the whole picture, or one for each slide when
 * `regions` are given (the slides of a carousel, in order). `at` is the moment a still
 * picture is taken at (elements timed to be off then are left out); null for videos.
 */
export function designAltTexts(
  snapshot: TemplateSnapshot,
  regions: TextRegion[] | null = null,
  at: number | null = null,
): string[] {
  return (regions?.length ? regions : [WHOLE]).map((r) => describe(findIn(snapshot, r, at)));
}

/**
 * A caption for the post: the design's headline (a tool poster's subject, or its biggest
 * text), then credit for an X post shown on it.
 */
export function designPostText(snapshot: TemplateSnapshot, at: number | null = null): string {
  const shown = snapshot.elements.filter((el) => shownAt(el, at));
  const lines: string[] = [];

  const poster = shown.find((el) => el.poster)?.poster;
  const versus = shown.find((el) => el.versus)?.versus;
  if (poster?.tool === 'countdown') {
    const what = [poster.title, poster.label].map(oneLine).filter(Boolean).join(': ');
    if (what) lines.push(`${what}, out ${whenText(poster.when)}`);
  } else if (poster?.tool === 'news') {
    lines.push(oneLine(poster.article.title));
    if (poster.article.url) lines.push(`Source: ${poster.article.url}`);
  } else if (poster?.tool === 'today') {
    const names = poster.picks.map((p) => p.name);
    if (names.length) {
      lines.push(
        poster.picks.every((p) => p.tab === 'birthdays')
          ? `Happy birthday, ${listWords(names)}!`
          : `Today in anime: ${listWords(names)}`,
      );
    }
  } else if (versus) {
    const names = [versus.left, versus.middle, versus.right].filter(
      (n): n is string => !!n && !!n.trim(),
    );
    lines.push(`${names.map(oneLine).join(' vs ')}: who wins?`);
  } else {
    // The biggest text on the design (its headline), and the next one if it's short.
    const texts = shown
      .filter(
        (el): el is Extract<CanvasElement, { type: 'text' | 'badge' }> =>
          (el.type === 'text' && !el.subtitle) || el.type === 'badge',
      )
      .filter((el) => oneLine(el.text))
      .sort((a, b) => b.fontSize - a.fontSize);
    const head = texts[0];
    if (head) lines.push(oneLine(head.text));
    const next = texts[1];
    if (next && oneLine(next.text).length <= 120) lines.push(oneLine(next.text));
  }

  const post = shown.find((el): el is PostElement => el.type === 'post' && !el.chat);
  if (post) {
    if (!lines.length && post.text.trim()) lines.push(oneLine(post.text));
    const handle = post.handle.trim();
    if (handle || post.sourceUrl) {
      lines.push(['Via', handle && `@${handle}`, post.sourceUrl].filter(Boolean).join(' '));
    }
  }
  return lines.join('\n');
}
