/** Saving or sharing one video or several (one per size) the same way in every tool. */
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from './download';

/**
 * One file: downloaded (or the share sheet opened). Several: browsers quietly block a
 * page's second and later downloads, so they wait in the "ready" sheet with a Save
 * button each (a tap is always allowed), or go to the share sheet together.
 * Returns false if the person closed the share sheet.
 */
export async function saveVideos(
  files: File[],
  action: 'download' | 'share',
  doneText: string,
  warning: string | null = null,
): Promise<boolean> {
  const { showToast, setReadyToShare } = useUiStore.getState();
  if (warning) showToast(warning, 'info');
  if (action === 'share') {
    try {
      await navigator.share({ files });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // Making them outlasted the tap's permission to open the share sheet.
      setReadyToShare(files.length === 1 ? files[0]! : files);
    }
    return true;
  }
  if (files.length > 1) {
    setReadyToShare(files);
    return true;
  }
  const file = files[0]!;
  downloadBlob(file, file.name);
  if (!warning) showToast(doneText, 'success', file);
  return true;
}
