import { Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { canShareFiles } from '@/hooks/useExport';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob, sanitizeFileName } from '@/utils/download';
import { raceSteps, videoDuration } from '@/utils/graph';
import { videoSize } from '@/utils/graphVideo';

const GROW_TIMES = [
  { value: 1, label: 'Quick', hint: '1 s' },
  { value: 2, label: 'Normal', hint: '2 s' },
  { value: 3.5, label: 'Slow', hint: '3.5 s' },
] as const;

const RESOLUTIONS = [
  { value: 1080, label: '1080p' },
  { value: 720, label: '720p', hint: 'Smaller, faster' },
] as const;

/** The chart's video as an MP4 (a race, or the chart growing in), downloaded or shared. */
export function VideoOptions({ onDone }: { onDone: () => void }) {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const race = look.type === 'race';
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]['value']>(1080);
  const [fileName, setFileName] = useState(() =>
    look.title.trim() ? sanitizeFileName(look.title) : race ? 'bar-chart-race' : 'chart',
  );
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [canShare] = useState(canShareFiles);
  const size = videoSize(look, resolution);
  const steps = raceSteps(data);

  if (race && steps < 2) {
    return (
      <p className="text-sm text-neutral-400">
        A race needs at least two moments (number columns). Add them in the Data tab, or try the
        example race in the Chart tab.
      </p>
    );
  }

  const run = async (action: 'download' | 'share') => {
    const { setVideoExport, showToast, setReadyToShare } = useUiStore.getState();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    setBusy(action);
    setVideoExport({ progress: 0, cancel });
    try {
      const { exportVideo } = await import('@/utils/graphVideo');
      const state = useGraphStore.getState();
      const blob = await exportVideo(
        state.data,
        state.look,
        resolution,
        (progress) => setVideoExport({ progress, cancel }),
        controller.signal,
      );
      setVideoExport(null);
      const name = fileName.trim() ? sanitizeFileName(fileName) : 'chart';
      const file = new File([blob], `${name}.mp4`, { type: 'video/mp4' });
      if (action === 'download') {
        downloadBlob(file, file.name);
        showToast('Video downloaded', 'success');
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
        showToast(error instanceof Error ? error.message : "Couldn't make the video", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-neutral-300">
        {race ? `${steps} moments · ` : ''}
        {videoDuration(data, look).toFixed(1)} s · {size.width}×{size.height}
      </p>
      {!race && (
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">Growing time</p>
          <SegmentedControl
            ariaLabel="Growing time"
            options={GROW_TIMES}
            value={look.growSeconds as (typeof GROW_TIMES)[number]['value']}
            onChange={(growSeconds) => useGraphStore.getState().updateLook({ growSeconds })}
          />
        </div>
      )}
      <SegmentedControl
        ariaLabel="Quality"
        options={RESOLUTIONS}
        value={resolution}
        onChange={setResolution}
      />
      <Field label="File name">
        {(id) => (
          <TextInput id={id} value={fileName} onChange={(e) => setFileName(e.target.value)} />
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
          Create & download MP4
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
          {race
            ? 'No sound. Change the speed under Chart → Race. For a still picture, pick Bars.'
            : `No sound. The chart grows in, then the finished chart stays for a moment. Press play under the chart to watch it first.`}
        </p>
      </div>
    </div>
  );
}
