/**
 * Making a post card straight from a link: used by pasting a link, the "Paste link"
 * button and sharing a post to the installed app from X.
 */
import { createPost } from '@/constants/elements';
import { findPostLink, importPost } from '@/utils/postImport';
import { useEditorStore } from './useEditorStore';
import { useUiStore } from './useUiStore';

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
    // Imported first, so the card appears filled in rather than as a placeholder.
    const { patch, warning } = await importPost(link);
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
