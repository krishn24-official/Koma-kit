import { Download, Images, LayoutGrid, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { VideoSizePicker } from '@/components/ui/VideoSizePicker';
import { canShareFiles } from '@/hooks/useExport';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useMangaStore } from '@/store/useMangaStore';
import { useUiStore } from '@/store/useUiStore';
import { sanitizeFileName } from '@/utils/download';
import {
  buildShots,
  mangaVideoSize,
  shotsDuration,
  videoPages,
  cropPanels,
  exportMangaVideo,
} from '@/utils/mangaVideo';
import { saveVideos } from '@/utils/saveVideos';
import { formatTime } from '@/utils/timeline';
import { orderedShapes, overallProgress, shapeFileName, type VideoShape } from '@/utils/videoSizes';

type Kind = 'video' | 'pictures';
const KINDS = [
  { value: 'video', label: 'Video (MP4)' },
  { value: 'pictures', label: 'Panel pictures' },
] as const satisfies ReadonlyArray<{ value: Kind; label: string }>;

const RESOLUTIONS = [
  { value: 1080, label: '1080p' },
  { value: 720, label: '720p', hint: 'Smaller, faster' },
] as const;

/** Make the MP4, or cut the pages into one picture per panel. */
export function MangaDownloadOptions({ onDone }: { onDone: () => void }) {
  const pages = useMangaStore((s) => s.pages);
  const options = useMangaStore((s) => s.options);
  const update = useMangaStore((s) => s.updateOptions);
  const { uploadMany } = useMediaUpload();
  const [kind, setKind] = useState<Kind>('video');
  const [busy, setBusy] = useState<'download' | 'share' | 'pictures' | 'design' | null>(null);
  const [canShare] = useState(canShareFiles);
  const included = videoPages(pages);
  const panels = included.reduce((n, p) => n + p.panels.length, 0);
  const duration = shotsDuration(buildShots(included, options));
  const [shapes, setShapes] = useState<VideoShape[]>(() => [options.shape]);
  const chosen = orderedShapes(shapes, options.shape);
  const sizes = chosen.map((s) => mangaVideoSize(s, options.resolution));
  const stillDetecting = included.some((p) => p.detecting);

  if (included.length === 0) {
    return <p className="text-sm text-neutral-400">Add a page first (or tick one to use).</p>;
  }

  const makeVideo = async (action: 'download' | 'share') => {
    const { setVideoExport, showToast } = useUiStore.getState();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    setBusy(action);
    setVideoExport({ progress: 0, cancel });
    try {
      const name = sanitizeFileName(options.fileName);
      const files: File[] = [];
      // One video per size: the camera frames the panels for each shape.
      for (const [i, shape] of chosen.entries()) {
        const label =
          chosen.length > 1 ? `Video ${i + 1} of ${chosen.length} · ${shape}` : undefined;
        const blob = await exportMangaVideo(
          included,
          { ...options, shape },
          (p) => setVideoExport({ progress: overallProgress(i, p, chosen.length), cancel, label }),
          controller.signal,
        );
        const fileName = chosen.length > 1 ? shapeFileName(name, shape, 'mp4') : `${name}.mp4`;
        files.push(new File([blob], fileName, { type: 'video/mp4' }));
      }
      setVideoExport(null);
      if (!(await saveVideos(files, action, 'Video downloaded'))) return;
      onDone();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        showToast('Video canceled', 'info');
      } else {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't make the video", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy(null);
    }
  };

  const makePictures = async (action: 'pictures' | 'design') => {
    const { showToast, setReadyToShare } = useUiStore.getState();
    setBusy(action);
    try {
      const files = await cropPanels(included, sanitizeFileName(options.fileName));
      if (files.length === 0) {
        showToast('No panel boxes to cut', 'error');
        return;
      }
      if (action === 'design') {
        useMangaStore.getState().close();
        onDone();
        await uploadMany(files);
      } else {
        // Several downloads at once get blocked: they're saved one tap each.
        setReadyToShare(files.length === 1 ? files[0]! : files);
        onDone();
      }
    } catch (error) {
      console.error(error);
      showToast("Couldn't cut the panels", 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <SegmentedControl ariaLabel="What to make" options={KINDS} value={kind} onChange={setKind} />
      <p className="text-sm text-neutral-300">
        {included.length} {included.length === 1 ? 'page' : 'pages'} · {panels}{' '}
        {panels === 1 ? 'panel' : 'panels'}
        {kind === 'video' &&
          ` · ${formatTime(duration)} · ${sizes.map((s) => `${s.width}×${s.height}`).join(', ')}`}
      </p>
      {stillDetecting && (
        <p className="text-xs text-amber-300">Still finding panels on some pages…</p>
      )}
      {kind === 'video' ? (
        <>
          <VideoSizePicker value={chosen} onChange={setShapes} />
          <SegmentedControl
            ariaLabel="Quality"
            options={RESOLUTIONS}
            value={options.resolution}
            onChange={(resolution) => update({ resolution })}
          />
        </>
      ) : (
        <p className="text-xs leading-relaxed text-neutral-400">
          One JPG per panel, in reading order, at the page&apos;s full sharpness. Post up to 4 on X,
          or up to 20 as an Instagram carousel.
        </p>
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
      {kind === 'video' ? (
        <div className="space-y-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            loading={busy === 'download'}
            disabled={busy !== null || stillDetecting}
            onClick={() => void makeVideo('download')}
          >
            Create & download MP4
          </Button>
          {canShare && (
            <Button
              fullWidth
              icon={<Share2 />}
              loading={busy === 'share'}
              disabled={busy !== null || stillDetecting}
              onClick={() => void makeVideo('share')}
            >
              Create & share
            </Button>
          )}
          <p className="text-xs text-neutral-500">No sound: add music in the app you post with.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Images />}
            loading={busy === 'pictures'}
            disabled={busy !== null || stillDetecting || panels === 0}
            onClick={() => void makePictures('pictures')}
          >
            Save {panels} panel {panels === 1 ? 'picture' : 'pictures'}
          </Button>
          <Button
            fullWidth
            icon={<LayoutGrid />}
            loading={busy === 'design'}
            disabled={busy !== null || stillDetecting || panels === 0}
            onClick={() => void makePictures('design')}
          >
            Put them in my design&apos;s boxes
          </Button>
        </div>
      )}
    </div>
  );
}
