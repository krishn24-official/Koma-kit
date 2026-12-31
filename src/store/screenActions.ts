/** Putting a clip or picture on a screen (see utils/screen). */
import type { ScreenElement, ScreenMedia } from '@/types';
import { isVideoFile } from '@/utils/media';

/** Checked here, not imported from gifToVideo, which loads the video library. */
const isGifFile = (file: File): boolean => file.type === 'image/gif' || /\.gif$/i.test(file.name);
import { clipFromBlob, pictureFromBlob } from '@/utils/postImport';
import { createId } from '@/utils/id';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

/** A screen's clip or picture from a file the user picked. */
export async function screenMediaFromFile(file: File): Promise<ScreenMedia> {
  // A GIF becomes a short clip that repeats, so it moves in the download too.
  if (isGifFile(file)) {
    const { gifToVideo } = await import('@/utils/gifToVideo');
    const clip = await gifToVideo(file).catch(() => null);
    if (clip) {
      const media = await clipFromBlob(clip, true);
      return { ...media, kind: 'video', loop: true, muted: true };
    }
  }
  if (isVideoFile(file)) {
    const clip = await clipFromBlob(file);
    return { ...clip, kind: 'video' };
  }
  const picture = await pictureFromBlob(file);
  return { ...picture, kind: 'image', duration: 0, muted: true, loop: false };
}

/** Shows `file` on the screen `id`, replacing what was on it. */
export async function setScreenFile(id: string, file: File): Promise<void> {
  try {
    const media = await screenMediaFromFile(file);
    const patch: Partial<ScreenElement> = { media, clipStart: 0, mask: null };
    useEditorStore.getState().updateElement(id, patch);
  } catch {
    useUiStore.getState().showToast("Couldn't open that clip or picture", 'error');
  }
}

/**
 * The shot changes at the playhead and the screen is seen from another angle: this screen
 * stops there and a copy takes over from there, its clip carrying on where it was, so its
 * corners can be set for the new shot.
 */
export function carryOnInNextShot(id: string): void {
  const store = useEditorStore.getState();
  const el = store.elements.find((e) => e.id === id);
  if (!el || el.type !== 'screen') return;
  const at = usePlaybackStore.getState().currentTime;
  const timing = el.timing ?? {
    from: 0,
    until: null,
    enter: 'none',
    exit: 'none',
    duration: 0.3,
    slowZoom: false,
  };
  const end = timing.until ?? Infinity;
  if (at <= timing.from + 0.05 || at >= end - 0.05) {
    useUiStore
      .getState()
      .showToast(
        'First move the playhead to where the shot changes, while the screen shows',
        'info',
      );
    return;
  }
  // Where the clip is at the cut, in seconds into the file.
  let clipAt = el.clipStart + (at - timing.from);
  const length = el.media?.duration ?? 0;
  if (el.media?.loop && length > 0) clipAt %= length;
  else if (length > 0) clipAt = Math.min(clipAt, length);

  store.updateElement(id, { timing: { ...timing, until: at, exit: 'none' } });
  const copy: ScreenElement = {
    ...el,
    id: createId(),
    clipStart: el.media?.kind === 'video' ? clipAt : 0,
    timing: { ...timing, from: at, enter: 'none' },
    versus: undefined,
    poster: undefined,
  };
  store.addElement(copy);
  useUiStore.getState().showToast('Now drag the corners onto the screen in this shot', 'success');
}
