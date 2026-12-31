/**
 * Making a post card straight from a link: used by pasting a link, the "Paste link"
 * button and sharing a post to the installed app from X.
 */
import { fromPreset, getCanvasPreset } from '@/constants/canvasSizes';
import { createPost, createText } from '@/constants/elements';
import { getPreset } from '@/constants/layouts';
import type { PostElement } from '@/types';
import { cachedPostLayout } from '@/utils/post';
import { findPostLink, importPost } from '@/utils/postImport';
import { placePostReel } from '@/utils/postReel';
import { useEditorStore } from './useEditorStore';
import { useUiStore } from './useUiStore';

/** Shapes a design made from a post can have (canvas preset ids). */
export type PostShape = 'story' | 'ig-post' | 'ig-square';

export interface PostDesignOptions {
  shape: PostShape;
  /** Big title above the card; '' for none. */
  headline: string;
  /** The post's picture (a video's cover), blurred and dimmed, behind everything. */
  blurBackground: boolean;
}

/** The card's default size, which its text size and corners grow with. */
const CARD = createPost();

/**
 * Fills the (just cleared) design from an imported post: the shape, one box, the headline
 * and the card placed together, and the blurred picture behind them.
 */
export function fillPostDesign(patch: Partial<PostElement>, options: PostDesignOptions): void {
  const editor = useEditorStore.getState();
  const preset = getCanvasPreset(options.shape)!;
  editor.setCanvasSize(fromPreset(preset));
  const height = (1080 * preset.height) / preset.width;
  const sized = (width: number) =>
    createPost({
      ...patch,
      width,
      fontSize: (CARD.fontSize * width) / CARD.width,
      radius: (CARD.radius * width) / CARD.width,
    });
  const headline = options.headline.trim();
  const place = placePostReel(
    height,
    (width) => cachedPostLayout(sized(width)).height,
    headline !== '',
  );
  // One box (left empty, so the background shows), no grid lines.
  const single = getPreset('single');
  const picture = options.blurBackground ? patch.media : null;
  useEditorStore.setState((s) => ({
    layoutRoot: single.root,
    presetId: single.id,
    style: {
      ...s.style,
      gap: 0,
      padding: 0,
      radius: 0,
      ...(picture
        ? {
            backgroundType: 'image' as const,
            backgroundImage: {
              src: URL.createObjectURL(picture.file),
              file: new File([picture.file], 'post-background', { type: picture.file.type }),
              naturalWidth: picture.width,
              naturalHeight: picture.height,
            },
            backgroundBlur: 32,
            backgroundDim: 0.45,
          }
        : {}),
    },
  }));
  if (headline) {
    editor.addElement(
      createText({
        text: headline,
        x: 0.5,
        y: place.headlineY!,
        fontId: 'luckiest-guy',
        fontSize: place.headlineSize,
        color: '#facc15',
        strokeColor: '#000000',
        strokeWidth: 10,
        shadow: true,
      }),
    );
  }
  // Added last, so the card is the one selected for editing.
  editor.addElement({ ...sized(place.cardWidth), x: 0.5, y: place.cardY });
}

let importing = false;

/**
 * Imports the post linked in `text` and adds it to the canvas as a new card (selected,
 * with the Elements panel open). Returns false if `text` holds no link to a post on X.
 */
export function addPostFromText(text: string): boolean {
  const link = findPostLink(text);
  if (!link) return false;
  void addPost(link);
  return true;
}

async function addPost(link: string): Promise<void> {
  const ui = useUiStore.getState();
  if (importing) return;
  importing = true;
  ui.showToast('Importing post…', 'info');
  try {
    let told = -1;
    // Imported first, so the card appears filled in rather than as a placeholder.
    const { patch, warning } = await importPost(link, (fraction) => {
      // A message every quarter, so a long clip doesn't look stuck.
      const now = Math.floor(fraction * 4) * 25;
      if (now === told || now >= 100) return;
      told = now;
      ui.showToast(`Getting the video… ${now}%`, 'info');
    });
    useEditorStore.getState().addElement(createPost(patch));
    useUiStore.setState({ activePanel: 'elements' });
    ui.showToast(
      warning ?? (patch.clip ? 'Post card added with its clip' : 'Post card added'),
      warning ? 'info' : 'success',
    );
  } catch (error) {
    ui.showToast(error instanceof Error ? error.message : "Couldn't import that post", 'error');
  } finally {
    importing = false;
  }
}

/** True where a tap can read text from the clipboard ("Paste link"). */
export const canReadClipboardText = (): boolean =>
  typeof navigator.clipboard?.readText === 'function' && window.isSecureContext;

/** "Paste link": reads the clipboard and makes a card from the link in it. */
export async function pastePostLink(): Promise<void> {
  const ui = useUiStore.getState();
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    ui.showToast("Couldn't read the clipboard. Allow clipboard access and try again", 'error');
    return;
  }
  if (!addPostFromText(text)) {
    ui.showToast('No link to a post on X in the clipboard. Copy one first', 'info');
  }
}
