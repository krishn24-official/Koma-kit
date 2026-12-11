import { Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import { GifQualityFields } from '@/components/download/GifQualityFields';
import { useGifEstimate } from '@/hooks/useGifEstimate';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { canShareFiles } from '@/hooks/useExport';
import { useGifStore } from '@/store/useGifStore';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob, sanitizeFileName } from '@/utils/download';
import { fitGif, formatBytes, X_GIF_LIMIT_BYTES } from '@/utils/gifSize';
import { formatTime } from '@/utils/timeline';

/** The GIF maker's Download: size, speed, estimate, then download or share. */
export function GifDownloadOptions({ onDone }: { onDone: () => void }) {
  const source = useGifStore((s) => s.source);
  const from = useGifStore((s) => s.from);
  const to = useGifStore((s) => s.to);
  const caption = useGifStore((s) => s.caption);
  const quality = useGifStore((s) => s.quality);
  const fit = useGifStore((s) => s.fit);
  const fileName = useGifStore((s) => s.fileName);
  const updateOutput = useGifStore((s) => s.updateOutput);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [canShare] = useState(canShareFiles);

  const estimate = useGifEstimate(
    [source?.src, from, to, quality.resolution, quality.fps, JSON.stringify(caption)].join('|'),
    async () => {
      if (!source) return 0;
      const { estimateGifMaker } = await import('@/utils/gifMaker');
      return estimateGifMaker({ source, from, to, caption, quality });
    },
  );

  if (!source) {
    return <p className="text-sm text-neutral-400">Choose a video first.</p>;
  }

  const create = async (): Promise<{ file: File; warning: string | null }> => {
    const { setVideoExport, showToast } = useUiStore.getState();
    const controller = new AbortController();
    setVideoExport({ progress: 0, cancel: () => controller.abort() });
    try {
      const { makeGif, estimateGifMaker } = await import('@/utils/gifMaker');
      let use = quality;
      let warning: string | null = null;
      if (fit) {
        const bytes =
          estimate.state === 'done'
            ? estimate.bytes
            : await estimateGifMaker({ source, from, to, caption, quality });
        const fitted = fitGif(bytes, quality);
        if (fitted.resolution !== quality.resolution || fitted.fps !== quality.fps) {
          warning = `Made at ${fitted.resolution}p, ${fitted.fps} fps to stay under 15 MB`;
        }
        use = { resolution: fitted.resolution, fps: fitted.fps };
      }
      const blob = await makeGif(
        { source, from, to, caption, quality: use },
        (progress) => setVideoExport({ progress, cancel: () => controller.abort() }),
        controller.signal,
      );
      if (blob.size > X_GIF_LIMIT_BYTES) {
        warning = `The GIF is ${formatBytes(blob.size)}, over X's 15 MB limit. Pick a shorter moment or a smaller size`;
      }
      const file = new File([blob], `${sanitizeFileName(fileName)}.gif`, { type: 'image/gif' });
      if (warning) showToast(warning, 'info');
      return { file, warning };
    } finally {
      setVideoExport(null);
    }
  };

  const run = async (action: 'download' | 'share') => {
    const { showToast, setReadyToShare } = useUiStore.getState();
    setBusy(action);
    try {
      const { file, warning } = await create();
      if (action === 'download') {
        downloadBlob(file, file.name);
        if (!warning) showToast('GIF downloaded', 'success', file);
      } else {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          // Making the GIF outlasted the tap's permission to open the share sheet.
          setReadyToShare(file);
        }
      }
      onDone();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        showToast('GIF canceled', 'info');
      } else {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't make the GIF", 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-neutral-300">
        {formatTime(from)} to {formatTime(to)} ({formatTime(to - from)}) · loops, no sound
      </p>
      <GifQualityFields
        quality={quality}
        fit={fit}
        aspectRatio={{ width: source.width, height: source.height }}
        estimate={estimate}
        onChange={updateOutput}
      />
      <Field label="File name">
        {(id) => (
          <TextInput
            id={id}
            value={fileName}
            onChange={(e) => updateOutput({ fileName: e.target.value })}
          />
        )}
      </Field>
      <div className="space-y-2">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          disabled={busy !== null}
          onClick={() => void run('download')}
        >
          Create & download GIF
        </Button>
        {canShare && (
          <Button
            fullWidth
            icon={<Share2 />}
            loading={busy === 'share'}
            disabled={busy !== null}
            onClick={() => void run('share')}
          >
            Share
          </Button>
        )}
      </div>
    </div>
  );
}
