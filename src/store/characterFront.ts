import { toDesignSize } from '@/constants/canvasSizes';
import { createSticker, createText } from '@/constants/elements';
import type { CanvasElement, FollowLink, StickerElement } from '@/types';
import { cutToShape } from '@/utils/cutToShape';
import { firstPlace, sameLink, syncFollowers } from '@/utils/follow';
import { kitTextPatch } from './styleKitActions';
import { useEditorStore } from './useEditorStore';

/**
 * "Character in front of text": a cut-out copy of a picture, kept exactly on top of it,
 * so texts below the copy show behind the character and in front of the background.
 * The copy can't be tapped (taps reach the picture and texts under it).
 */

/** The copy on a picture, if it has one. */
export const followerOf = (elements: CanvasElement[], link: FollowLink) =>
  elements.find((e): e is StickerElement => e.type === 'sticker' && sameLink(e.follows, link)) ??
  null;

/**
 * Adds the cut-out (`file`, w × h) as the picture's copy, just above the top text, so
 * the texts go behind the character and later things (bubbles, badges) stay in front.
 * With no text yet, a big title is added behind it. One undo step.
 */
export function addCharacterInFront(
  link: FollowLink,
  file: File,
  w: number,
  h: number,
  /** Where the character starts, as a share of the picture's height from the top. */
  characterTop = 0.15,
): boolean {
  const s = useEditorStore.getState();
  const place = firstPlace(s, link);
  if (!place) return false;
  const copy = createSticker({
    ...place,
    src: URL.createObjectURL(file),
    file,
    naturalWidth: w,
    naturalHeight: h,
    label: 'Character in front',
    locked: true,
    follows: link,
  });
  // Replace an earlier copy of the same picture.
  let elements = s.elements.filter((e) => !(e.type === 'sticker' && sameLink(e.follows, link)));
  let title: CanvasElement | null = null;
  if (!elements.some((e) => e.type === 'text')) {
    // A big title over the top of the character (its head), so the character covers
    // part of it, sized to fit the picture's width (about 5.5 letter widths per font
    // size for "YOUR TITLE").
    const width = place.width ?? 1080;
    const fontSize = Math.round(Math.min(200, Math.max(48, width / 5.5)));
    const design = toDesignSize(s.canvasSize);
    const crop = place.crop ?? { x: 0, y: 0, w: 1, h: 1 };
    const height = (width * h * crop.h) / (w * crop.w);
    const top = (place.y ?? 0.5) * design.height - height / 2;
    const headTop = top + ((characterTop - crop.y) / crop.h) * height;
    const y = Math.min(
      top + height - fontSize,
      Math.max(top + fontSize * 0.6, headTop + fontSize * 0.05),
    );
    title = createText({
      ...kitTextPatch(),
      text: 'YOUR TITLE',
      fontSize,
      x: place.x ?? 0.5,
      y: y / design.height,
    });
    elements = [...elements, title];
  }
  elements = pictureBelowTexts(elements, link);
  let lastText = -1;
  elements.forEach((e, i) => {
    if (e.type === 'text') lastText = i;
  });
  elements = [...elements.slice(0, lastText + 1), copy, ...elements.slice(lastText + 1)];
  useEditorStore.setState({
    elements,
    selection: title ? { kind: 'element', id: title.id } : s.selection,
  });
  return true;
}

/**
 * A picture on the canvas that is above a text would hide that text, and the copy (put
 * above the texts) would then sit under the picture, unseen. So the picture moves down to
 * just below the lowest text. Pictures in boxes are always under every element.
 */
function pictureBelowTexts(elements: CanvasElement[], link: FollowLink): CanvasElement[] {
  if (link.kind !== 'element') return elements;
  const at = elements.findIndex((e) => e.id === link.id);
  const firstText = elements.findIndex((e) => e.type === 'text');
  if (at < 0 || firstText < 0 || at < firstText) return elements;
  const picture = elements[at]!;
  const rest = elements.filter((_, i) => i !== at);
  return [...rest.slice(0, firstText), picture, ...rest.slice(firstText)];
}

/**
 * Takes the picture's copy away (the texts are then in front again). Also used when the
 * picture is replaced by another one: the old character must not stay on top of it.
 * True if there was a copy.
 */
export function removeCharacterInFront(link: FollowLink): boolean {
  const s = useEditorStore.getState();
  const copy = followerOf(s.elements, link);
  if (copy) s.removeElement(copy.id);
  return copy !== null;
}

/**
 * For pictures edited in place (colours, blur, upscale…: same shape, new pixels): cuts
 * each one's copy again from the edited picture, with the same outline, so the character
 * in front matches it. Call before writing the edited pictures, and pass the elements
 * through the result in that same write (one undo step). A copy that can't be cut again
 * is taken away rather than left showing the old picture.
 */
export async function recutCopies(
  edits: { link: FollowLink; src: string }[],
): Promise<(elements: CanvasElement[]) => CanvasElement[]> {
  const { elements } = useEditorStore.getState();
  const patches = new Map<string, Pick<StickerElement, 'src' | 'file'> | null>();
  await Promise.all(
    edits.map(async ({ link, src }) => {
      const copy = followerOf(elements, link);
      if (!copy?.src) return;
      try {
        const file = await cutToShape(src, copy.src, copy.naturalWidth, copy.naturalHeight);
        patches.set(copy.id, { src: URL.createObjectURL(file), file });
      } catch (error) {
        console.error(error);
        patches.set(copy.id, null);
      }
    }),
  );
  return (list) =>
    patches.size === 0
      ? list
      : list.flatMap((el) => {
          if (!patches.has(el.id)) return [el];
          const patch = patches.get(el.id);
          return patch && el.type === 'sticker' ? [{ ...el, ...patch }] : [];
        });
}

/** Moves a text just below the lowest character copy, so it shows behind the character. */
export function putTextBehind(textId: string): void {
  const { elements } = useEditorStore.getState();
  const firstCopy = elements.findIndex((e) => e.type === 'sticker' && e.follows);
  const text = elements.find((e) => e.id === textId);
  if (firstCopy < 0 || !text) return;
  const rest = elements.filter((e) => e.id !== textId);
  const at = rest.findIndex((e) => e.type === 'sticker' && e.follows);
  useEditorStore.setState({ elements: [...rest.slice(0, at), text, ...rest.slice(at)] });
}

/** True when the text is in front of every character copy (so it hides the character). */
export function isInFrontOfCharacter(elements: CanvasElement[], textId: string): boolean {
  const index = elements.findIndex((e) => e.id === textId);
  const firstCopy = elements.findIndex((e) => e.type === 'sticker' && e.follows);
  return firstCopy >= 0 && index > firstCopy;
}

// Keep every copy on its picture, whatever moves it (dragging, zoom, layout, undo…).
let syncing = false;
useEditorStore.subscribe((state, prev) => {
  if (syncing) return;
  if (
    state.elements === prev.elements &&
    state.cells === prev.cells &&
    state.layoutRoot === prev.layoutRoot &&
    state.canvasSize === prev.canvasSize &&
    state.style === prev.style &&
    state.boxEffects === prev.boxEffects
  ) {
    return;
  }
  const elements = syncFollowers(state);
  if (!elements) return;
  syncing = true;
  try {
    useEditorStore.setState({ elements });
  } finally {
    syncing = false;
  }
});

/** Where the character starts in a cut-out, as a share of its height from the top. */
export function characterTop(cutout: HTMLCanvasElement): number {
  const side = 128;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(cutout, 0, 0, side, side);
  const data = ctx.getImageData(0, 0, side, side).data;
  for (let y = 0; y < side; y++) {
    let solid = 0;
    for (let x = 0; x < side; x++) if (data[(y * side + x) * 4 + 3]! > 128) solid++;
    if (solid >= side * 0.03) return y / side;
  }
  return 0.15;
}
