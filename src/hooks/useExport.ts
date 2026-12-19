import { useCallback, useState } from 'react';
import { EXPORT_EXTENSION, EXPORT_MIME, isVideoFormat, VIDEO_FPS } from '@/constants/editor';
import { getTemplateSnapshot } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { getCurrentDuration, usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import { getExactScale } from '@/constants/canvasSizes';
import type { ExportFormat, SlideSplit, VideoFormat } from '@/types';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { renderRegions, renderStill } from '@/utils/renderToCanvas';
import { splitPieces } from '@/utils/slideSplit';
import { reshaped } from '@/utils/otherSizes';
import { overallProgress, shapeFileName, VIDEO_SHAPES, type SizeChoice } from '@/utils/videoSizes';

export type ExportAction = 'download' | 'copy' | 'share';

/** Videos and GIFs only make sense with a timeline. Otherwise fall back to PNG. */
export const getEffectiveFormat = (): ExportFormat => {
  const { format } = useEditorStore.getState().exportOptions;
  return isVideoFormat(format) && getCurrentDuration() <= 0 ? 'png' : format;
};

const getFileName = (format: ExportFormat) =>
  `${sanitizeFileName(useEditorStore.getState().exportOptions.fileName)}.${EXPORT_EXTENSION[format]}`;

async function renderStillBlob(format: 'png' | 'jpeg'): Promise<Blob> {
  const { scale, quality } = useEditorStore.getState().exportOptions;
  const time = usePlaybackStore.getState().currentTime;
  // At a moment on the timeline (not the start), animated texts show as they are then.
  const canvas = await renderStill(getTemplateSnapshot(), scale, time, time > 0);
  try {
    return await canvasToBlob(canvas, EXPORT_MIME[format], format === 'jpeg' ? quality : undefined);
  } finally {
    canvas.width = canvas.height = 0; // free the memory right away (phones)
  }
}

/** The design as a PNG at the export size, e.g. to make a sticker of it. */
export const designPng = (): Promise<Blob> => renderStillBlob('png');

/** A picture made ahead of time while the Download window is open (see prepareStill). */
let prepared: { format: 'png' | 'jpeg'; blob: Promise<Blob> } | null = null;

async function createStillBlob(format: 'png' | 'jpeg'): Promise<Blob> {
  const ready = prepared?.format === format ? prepared.blob : null;
  if (ready) {
    try {
      return await ready;
    } catch {
      // Make it again below.
    }
  }
  return renderStillBlob(format);
}

/** Everything a still picture depends on, to notice when it changes. */
function stillInputs(): unknown[] {
  const { exportOptions, ...design } = useEditorStore.getState();
  return [
    ...Object.values(design),
    exportOptions.format,
    exportOptions.scale,
    exportOptions.quality,
    exportOptions.keepWhole,
    usePlaybackStore.getState().currentTime,
  ];
}

const sameInputs = (a: unknown[], b: unknown[]) =>
  a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/**
 * Makes the picture in the background while the Download window is open, so Download
 * saves it at once. Any change to the design or the picture options starts it again.
 * Call the returned function when the window closes.
 */
export function prepareStill(): () => void {
  let timer = 0;
  let last = stillInputs();
  const build = () => {
    const format = getEffectiveFormat();
    if (isVideoFormat(format) || getActiveSplit()) {
      prepared = null;
      return;
    }
    const blob = renderStillBlob(format);
    blob.catch(() => undefined);
    prepared = { format, blob };
  };
  const onChange = () => {
    const now = stillInputs();
    if (sameInputs(now, last)) return;
    last = now;
    prepared = null;
    window.clearTimeout(timer);
    timer = window.setTimeout(build, 400);
  };
  // A moment later, so the window opens smoothly first.
  timer = window.setTimeout(build, 150);
  const stopEditor = useEditorStore.subscribe(onChange);
  const stopPlayback = usePlaybackStore.subscribe(onChange);
  return () => {
    window.clearTimeout(timer);
    stopEditor();
    stopPlayback();
    prepared = null;
  };
}

/** The carousel split the download uses, or null for one picture. */
export const getActiveSplit = () => {
  const { canvasSize, exportOptions } = useEditorStore.getState();
  return canvasSize.split && !exportOptions.keepWhole && !isVideoFormat(exportOptions.format)
    ? canvasSize.split
    : null;
};

/** The design cut into its slides, at each slide's full size, in posting order. */
async function createSlideBlobs(format: 'png' | 'jpeg', split: SlideSplit): Promise<Blob[]> {
  const { canvasSize, exportOptions } = useEditorStore.getState();
  const time = usePlaybackStore.getState().currentTime;
  const blobs: Blob[] = [];
  // Slide by slide: 20 slides as one picture would be too big for many phones.
  await renderRegions(
    getTemplateSnapshot(),
    getExactScale(canvasSize),
    time,
    time > 0,
    splitPieces(split),
    async (canvas) => {
      blobs.push(
        await canvasToBlob(
          canvas,
          EXPORT_MIME[format],
          format === 'jpeg' ? exportOptions.quality : undefined,
        ),
      );
    },
  );
  return blobs;
}

/** Keeps the phone screen on during long exports (where supported). */
async function keepScreenOn(): Promise<() => void> {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    return () => void lock?.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}

/** The best GIF size and speed, up to the chosen ones, estimated to fit X's limit. */
async function fitDesignGif(
  snapshot: ReturnType<typeof getTemplateSnapshot>,
  clip: { from: number; to: number } | null,
  chosen: { resolution: number; fps: number },
  signal: AbortSignal,
) {
  const [{ estimateDesignGif }, { fitGif }] = await Promise.all([
    import('@/utils/designGif'),
    import('@/utils/gifSize'),
  ]);
  if (signal.aborted) throw new DOMException('Export canceled', 'AbortError');
  const range = clip ?? { from: 0, to: getCurrentDuration() };
  const bytes = await estimateDesignGif(snapshot, range, chosen, snapshot.aspectRatio, signal);
  if (signal.aborted) throw new DOMException('Export canceled', 'AbortError');
  return fitGif(bytes, chosen);
}

/** Creates the video or GIF, showing a progress overlay that can cancel it. */
async function createVideoBlob(
  format: VideoFormat,
  /** One of several videos; `ratio` (width ÷ height) is another shape, null the design's own. */
  part?: { ratio: number | null; index: number; count: number; label: string },
  controller = new AbortController(),
): Promise<{ blob: Blob; warning: string | null }> {
  const { setVideoExport } = useUiStore.getState();
  const label = part?.label;
  const overall = (p: number) => (part ? overallProgress(part.index, p, part.count) : p);
  setVideoExport({ progress: overall(0), cancel: () => controller.abort(), label });
  usePlaybackStore.getState().pause();
  const releaseWakeLock = await keepScreenOn();

  try {
    // Loaded on demand so the encoder isn't part of the initial download.
    const { exportVideo } = await import('@/utils/videoExport');
    const { videoWidth, gifWidth, gifFps, gifFit, clip } = useEditorStore.getState().exportOptions;
    const design = getTemplateSnapshot();
    // Boxes stretch to the other shape; texts and stickers keep their place (as fractions)
    // unless that would cut them off.
    const snapshot = part?.ratio
      ? await reshaped(design, { width: 1080, height: Math.round(1080 / part.ratio) })
      : design;
    let quality = { resolution: format === 'gif' ? gifWidth : videoWidth, fps: VIDEO_FPS };
    let fitNote: string | null = null;
    if (format === 'gif') {
      quality = { resolution: gifWidth, fps: gifFps };
      if (gifFit) {
        // Lowers the size or speed only if the GIF would be over X's limit.
        const fitted = await fitDesignGif(snapshot, clip, quality, controller.signal);
        if (fitted.resolution !== gifWidth || fitted.fps !== gifFps) {
          fitNote = `Made at ${fitted.resolution}p, ${fitted.fps} fps to stay under 15 MB`;
        }
        quality = { resolution: fitted.resolution, fps: fitted.fps };
      }
    }
    let lastPercent = 0;
    const result = await exportVideo(snapshot, {
      container: format,
      resolution: quality.resolution,
      fps: quality.fps,
      range: clip,
      signal: controller.signal,
      onProgress: (fraction) => {
        const percent = Math.floor(fraction * 100);
        if (percent === lastPercent) return;
        lastPercent = percent;
        setVideoExport({ progress: overall(fraction), cancel: () => controller.abort(), label });
      },
    });
    if (format === 'gif') {
      const { X_GIF_LIMIT_BYTES, formatBytes } = await import('@/utils/gifSize');
      if (result.blob.size > X_GIF_LIMIT_BYTES) {
        return {
          ...result,
          warning: `The GIF is ${formatBytes(result.blob.size)}, over X's 15 MB limit. Pick a shorter part or a smaller size`,
        };
      }
      if (fitNote) return { ...result, warning: fitNote };
    }
    return result;
  } finally {
    releaseWakeLock();
    setVideoExport(null);
  }
}

const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

export const canCopyImage = (): boolean =>
  typeof window !== 'undefined' &&
  'ClipboardItem' in window &&
  typeof navigator.clipboard?.write === 'function';

export const canShareFiles = (): boolean => {
  try {
    return (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([''], 'test.png', { type: 'image/png' })] })
    );
  } catch {
    return false;
  }
};

export function useExport() {
  const [busy, setBusy] = useState<ExportAction | null>(null);
  const showToast = useUiStore((s) => s.showToast);

  const run = useCallback(
    async (action: ExportAction, failMessage: string, task: () => Promise<void>) => {
      setBusy(action);
      try {
        await task();
      } catch (error) {
        if (isAbortError(error)) {
          if (action !== 'share') showToast('Export canceled', 'info');
        } else {
          console.error(error);
          showToast(errorMessage(error, failMessage), 'error');
        }
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  /**
   * Builds the file in the current format (several for a carousel's slides, or a video
   * for each of several sizes).
   */
  const createFiles = useCallback(
    async (sizes?: SizeChoice[]): Promise<{ files: File[]; warning: string | null }> => {
      const format = getEffectiveFormat();
      if (isVideoFormat(format) && sizes && (sizes.length > 1 || sizes[0] !== 'as-is')) {
        const controller = new AbortController();
        const files: File[] = [];
        let warning: string | null = null;
        const base = sanitizeFileName(useEditorStore.getState().exportOptions.fileName);
        for (const [index, size] of sizes.entries()) {
          const shape = VIDEO_SHAPES.find((s) => s.value === size);
          const label =
            sizes.length > 1
              ? `Video ${index + 1} of ${sizes.length} · ${shape?.value ?? 'as designed'}`
              : '';
          const result = await createVideoBlob(
            format,
            { ratio: shape?.ratio ?? null, index, count: sizes.length, label },
            controller,
          );
          warning ??= result.warning;
          const name =
            shape && sizes.length > 1
              ? shapeFileName(base, shape.value, EXPORT_EXTENSION[format])
              : getFileName(format);
          files.push(new File([result.blob], name, { type: EXPORT_MIME[format] }));
        }
        return { files, warning };
      }
      const split = getActiveSplit();
      if (split && !isVideoFormat(format)) {
        const blobs = await createSlideBlobs(format, split);
        const base = sanitizeFileName(useEditorStore.getState().exportOptions.fileName);
        const files = blobs.map(
          (blob, i) =>
            new File([blob], `${base}-${i + 1}.${EXPORT_EXTENSION[format]}`, {
              type: EXPORT_MIME[format],
            }),
        );
        return { files, warning: null };
      }
      const result = isVideoFormat(format)
        ? await createVideoBlob(format)
        : { blob: await createStillBlob(format), warning: null };
      const file = new File([result.blob], getFileName(format), { type: EXPORT_MIME[format] });
      return { files: [file], warning: result.warning };
    },
    [],
  );

  const download = useCallback(
    (sizes?: SizeChoice[]) =>
      run('download', 'Export failed. Please try again', async () => {
        const { files, warning } = await createFiles(sizes);
        if (files.length > 1) {
          // Browsers block several downloads started by a page (Chrome asks once, then
          // blocks quietly), so each picture gets its own Save button: a tap is allowed.
          useUiStore.getState().setReadyToShare(files);
          return;
        }
        const file = files[0]!;
        downloadBlob(file, file.name);
        showToast(
          warning ??
            (file.type.startsWith('video/')
              ? 'Video downloaded'
              : file.type === 'image/gif'
                ? 'GIF downloaded'
                : 'Image downloaded'),
          warning ? 'info' : 'success',
          file,
        );
      }),
    [run, createFiles, showToast],
  );

  const copy = useCallback(
    () =>
      run('copy', "Couldn't copy. Try Download instead", async () => {
        // The ClipboardItem must be created synchronously inside the click (Safari),
        // so it gets the blob promise rather than the blob.
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': createStillBlob('png') }),
        ]);
        showToast('Copied to clipboard', 'success');
      }),
    [run, showToast],
  );

  const share = useCallback(
    (sizes?: SizeChoice[]) =>
      run('share', "Couldn't share. Try Download instead", async () => {
        const { files, warning } = await createFiles(sizes);
        const file = files[0]!;
        if (warning) showToast(warning, 'info');
        if (!navigator.canShare?.({ files })) {
          // e.g. MP4 sharing unsupported: download instead.
          if (files.length > 1) {
            useUiStore.getState().setReadyToShare(files);
            return;
          }
          downloadBlob(file, file.name);
          showToast('Sharing not supported here, so the file was downloaded', 'info');
          return;
        }
        try {
          await navigator.share({ files });
        } catch (error) {
          // Long video exports outlast the tap's permission to open the share sheet:
          // keep the file and ask for one more tap.
          if (!(error instanceof DOMException && error.name === 'NotAllowedError')) throw error;
          if (files.length > 1) useUiStore.getState().setReadyToShare(files);
          else useUiStore.getState().setReadyToShare(file);
        }
      }),
    [run, createFiles, showToast],
  );

  const downloadCover = useCallback(
    () =>
      run('download', "Couldn't save the cover", async () => {
        const blob = await renderStillBlob('jpeg');
        const name = `${sanitizeFileName(useEditorStore.getState().exportOptions.fileName)}-cover.jpg`;
        downloadBlob(blob, name);
        showToast('Cover saved from this frame', 'success');
      }),
    [run, showToast],
  );

  return { download, copy, share, busy, downloadCover };
}
