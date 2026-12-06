/**
 * One post per picture: the current design used as a template, once per picture. Each
 * post is the design's snapshot with the picture in the chosen box (its own zoom and
 * place) and, optionally, one text changed. Rendered by the same code as any download.
 */
import type { CellMedia, ImageTransform } from '@/types';
import type { TemplateSnapshot } from './renderToCanvas';

export interface BatchPost {
  id: string;
  media: CellMedia;
  /** The changing text's words for this post (when a text is picked to change). */
  text: string;
  transform: ImageTransform;
}

/** The design as it looks for one post. */
export function postSnapshot(
  base: TemplateSnapshot,
  post: BatchPost,
  box: number,
  textId: string | null,
): TemplateSnapshot {
  return {
    ...base,
    cells: { ...base.cells, [box]: [{ ...post.media, start: 0, transform: post.transform }] },
    elements: base.elements
      // A "character in front" copy belongs to the design's own picture in that box.
      .filter(
        (el) => !(el.type === 'sticker' && el.follows?.kind === 'cell' && el.follows.index === box),
      )
      .map((el) => (el.id === textId && el.type === 'text' ? { ...el, text: post.text } : el)),
  };
}

/**
 * The text for the post at `index` (0-based): a number in it counts up ("Day 1" →
 * "Day 2"…); text without a number stays the same.
 */
export function numbered(text: string, index: number): string {
  const match = /\d+/.exec(text);
  if (!match) return text;
  const n = Number(match[0]) + index;
  const digits = String(n).padStart(match[0].length, '0');
  return text.slice(0, match.index) + digits + text.slice(match.index + match[0].length);
}
