import { Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { canShareFiles } from '@/hooks/useExport';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob, sanitizeFileName } from '@/utils/download';
import { flipDuration, flipVideoSize, frameRatio } from '@/utils/flipbook';
import { formatBytes, X_GIF_LIMIT_BYTES } from '@/utils/gifSize';
import { formatTime } from '@/utils/timeline';

const FORMATS = [
  { value: 'mp4', label: 'MP4', hint: 'Video' },
  { value: 'gif', label: 'GIF', hint: 'Loops' },
] as const;

const RESOLUTIONS = [
  { value: 1080, label: '1080p' },
  { value: 720, label: '720p', hint: 'Smaller, faster' },
] as const;

const GIF_SIZES = [
  { value: 360, label: '360p' },
  { value: 480, label: '480p' },
  { value: 600, label: '600p' },
] as const;

const GIF_FPS = [
  { value: 10, label: '10 fps' },
  { value: 15, label: '15 fps' },
  { value: 20, label: '20 fps', hint: 'Smoother' },
] as const;

/** The flipbook maker's Download: MP4 or GIF, size, then download or share. */
export function FlipbookDownloadOptions({ onDone }: { onDone: () => void }) {
  const pages = useFlipbookStore((s) => s.pages);
  const options = useFlipbookStore((s) => s.options);
  const sound = useFlipbookStore((s) => s.sound);
  const update = useFlipbookStore((s) => s.updateOptions);
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [canShare] = useState(canShareFiles);

  if (pages.length === 0) {
    return <p className="text-sm text-neutral-400">Add pages first.</p>;
  }
  const gif = options.format === 'gif';
  const ratio = frameRatio(options.shape, pages[0]!.width / pages[0]!.height);
  const size = flipVideoSize(ratio, gif ? options.gifSize : options.resolution);
  const duration = flipDuration(pages.length, options.speed);
  const withSound = sound !== null || options.rustle;

  const run = async (action: 'download' | 'share') => {
    const { setVideoExport, showToast, setReadyToShare } = useUiStore.getState();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    setBusy(action);
    setVideoExport({ progress: 0, cancel });
    try {
      const { exportFlipbook } = await import('@/utils/flipbookVideo');
      const { blob, warning } = await exportFlipbook(
        pages,
        options,
        useFlipbookStore.getState().sound,
        (progress) => setVideoExport({ progress, cancel }),
        controller.signal,
      );
      setVideoExport(null);
      if (warning) showToast(warning, 'info');
      const file = new File(
        [blob],
        `${sanitizeFileName(options.fileName)}.${gif ? 'gif' : 'mp4'}`,
        {
          type: gif ? 'image/gif' : 'video/mp4',
        },
      );
      const tooBig = gif && blob.size > X_GIF_LIMIT_BYTES;
      if (tooBig) {
        showToast(
          `The GIF is ${formatBytes(blob.size)}, over X's 15 MB limit. Try a smaller size or fewer pages`,
          'info',
        );
      }
      if (action === 'download') {
        downloadBlob(file, file.name);
        if (!tooBig) showToast(gif ? 'GIF downloaded' : 'Video downloaded', 'success', file);
      } else {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          // Making it outlasted the tap's permission to open the share sheet.
          setReadyToShare(file);
        }
      }
      onDone();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        showToast('Canceled', 'info');
      } else {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't make the flipbook", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <SegmentedControl
        ariaLabel="Format"
        options={FORMATS}
        value={options.format}
        onChange={(format) => update({ format })}
      />
      <p className="text-sm text-neutral-300">
        {pages.length} {pages.length === 1 ? 'page' : 'pages'} · {formatTime(duration)} ·{' '}
        {size.width}×{size.height}
      </p>
      {gif ? (
        <>
          <SegmentedControl
            ariaLabel="GIF size"
            options={GIF_SIZES}
            value={options.gifSize}
            onChange={(gifSize) => update({ gifSize })}
          />
          <SegmentedControl
            ariaLabel="GIF smoothness"
            options={GIF_FPS}
            value={options.gifFps}
            onChange={(gifFps) => update({ gifFps })}
          />
        </>
      ) : (
        <SegmentedControl
          ariaLabel="Quality"
          options={RESOLUTIONS}
          value={options.resolution}
          onChange={(resolution) => update({ resolution })}
        />
      )}
      <Field label="File name">
        {(id) => (
          <TextInput
            id={id}
            value={options.fileName}
            onChange={(e) => update({ fileName: e.target.value })}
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
          {gif ? 'Create & download GIF' : 'Create & download MP4'}
        </Button>
        {canShare && (
          <Button
            fullWidth
            icon={<Share2 />}
            loading={busy === 'share'}
            disabled={busy !== null}
            onClick={() => void run('share')}
          >
            Create & share
          </Button>
        )}
        <p className="text-xs text-neutral-500">
          {gif
            ? withSound
              ? 'GIFs have no sound. Choose MP4 to keep it.'
              : 'GIFs have no sound.'
            : withSound
              ? `With sound${sound ? `: ${sound.name}` : ''}${options.rustle ? `${sound ? ' and' : ':'} page flips` : ''}.`
              : 'No sound. Add music in the Sound panel.'}
        </p>
      </div>
    </div>
  );
}
