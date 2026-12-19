import { Download, LayoutGrid, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { canShareFiles } from '@/hooks/useExport';
import { usePaste } from '@/hooks/usePaste';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { GRAPH_WIDTH, isTimeline, renderGraph, SHAPE_HEIGHT } from '@/utils/graph';
import { GraphCarouselOptions } from './GraphCarouselOptions';
import { GraphPostText } from './GraphPostText';
import { VideoOptions } from './VideoOptions';

type Format = 'png' | 'jpeg';
const FORMATS = [
  { value: 'png', label: 'PNG', hint: 'Sharpest' },
  { value: 'jpeg', label: 'JPG', hint: 'Smaller' },
] as const satisfies ReadonlyArray<{ value: Format; label: string; hint: string }>;

const WIDTHS = [1080, 1600, 2048] as const;

const KINDS = [
  { value: 'picture', label: 'Picture', hint: 'PNG or JPG' },
  { value: 'carousel', label: 'Carousel', hint: 'Slides to swipe' },
  { value: 'video', label: 'Video', hint: 'MP4 or GIF, grows in' },
] as const;

/**
 * The chart maker's Download: a picture, a carousel (its items over several slides) or a
 * video of it growing in; a race is a video.
 */
export function GraphDownloadOptions({ onDone }: { onDone: () => void }) {
  const race = useGraphStore((s) => isTimeline(s.look.type));
  // Opened by the "Chart carousel" tool: on Carousel, once.
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>(
    () => useGraphStore.getState().downloadAs ?? 'picture',
  );
  useEffect(() => {
    if (useGraphStore.getState().downloadAs) useGraphStore.setState({ downloadAs: null });
  }, []);
  return (
    <div className="space-y-4">
      {!race && (
        <SegmentedControl ariaLabel="Download as" options={KINDS} value={kind} onChange={setKind} />
      )}
      {race || kind === 'video' ? (
        <VideoOptions onDone={onDone} />
      ) : kind === 'carousel' ? (
        <GraphCarouselOptions onDone={onDone} />
      ) : (
        <PictureOptions onDone={onDone} />
      )}
      {(race || kind !== 'carousel') && <GraphPostText />}
    </div>
  );
}

/** Download the chart, share it, or put it into a box of the design. */
function PictureOptions({ onDone }: { onDone: () => void }) {
  const shape = useGraphStore((s) => s.look.shape);
  const title = useGraphStore((s) => s.look.title);
  const showToast = useUiStore((s) => s.showToast);
  const { place } = usePaste();
  const [format, setFormat] = useState<Format>('png');
  const [width, setWidth] = useState<(typeof WIDTHS)[number]>(2048);
  const [transparent, setTransparent] = useState(false);
  const [fileName, setFileName] = useState(() =>
    title.trim() ? sanitizeFileName(title) : 'chart',
  );
  const [busy, setBusy] = useState<'download' | 'share' | 'design' | null>(null);
  const [canShare] = useState(canShareFiles);
  const heightFor = (w: number) => Math.round((w * SHAPE_HEIGHT[shape]) / GRAPH_WIDTH);

  const create = async (type: Format, size: number, clear = false) => {
    const { data, look } = useGraphStore.getState();
    const canvas = await renderGraph(data, look, size, clear && type === 'png');
    const blob = await canvasToBlob(canvas, `image/${type}`, 0.95);
    canvas.width = canvas.height = 0; // free the memory right away (phones)
    const name = fileName.trim() ? sanitizeFileName(fileName) : 'chart';
    return new File([blob], `${name}.${type === 'png' ? 'png' : 'jpg'}`, { type: blob.type });
  };

  const run = async (action: 'download' | 'share' | 'design') => {
    setBusy(action);
    try {
      if (action === 'design') {
        const file = await create('png', 1600);
        useGraphStore.getState().close();
        await place([file]);
        showToast('Chart added to your design', 'success');
      } else {
        const file = await create(format, width, transparent);
        if (action === 'share') {
          try {
            await navigator.share({ files: [file] });
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return;
            useUiStore.getState().setReadyToShare(file);
          }
        } else {
          downloadBlob(file, file.name);
          showToast('Chart downloaded', 'success', file);
        }
      }
      onDone();
    } catch (e) {
      console.error(e);
      showToast("Couldn't make the chart. Try a smaller width", 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <SegmentedControl
        ariaLabel="Width"
        options={WIDTHS.map((w) => ({ value: w, label: `${w} px`, hint: `× ${heightFor(w)}` }))}
        value={width}
        onChange={setWidth}
      />
      <SegmentedControl ariaLabel="Format" options={FORMATS} value={format} onChange={setFormat} />
      {format === 'png' && (
        <div>
          <Toggle label="Transparent background" checked={transparent} onChange={setTransparent} />
          {transparent && (
            <p className="mt-1 text-xs text-neutral-500">
              Only the chart, to put over a video in CapCut or another editor. Pick dark or light in
              the Look tab to match what goes behind it.
            </p>
          )}
        </div>
      )}
      <Field label="File name">
        {(id) => (
          <TextInput id={id} value={fileName} onChange={(e) => setFileName(e.target.value)} />
        )}
      </Field>
      <div className={canShare ? 'grid grid-cols-2 gap-2' : undefined}>
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          disabled={busy !== null}
          onClick={() => void run('download')}
        >
          Download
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
      <Button
        fullWidth
        icon={<LayoutGrid />}
        loading={busy === 'design'}
        disabled={busy !== null}
        onClick={() => void run('design')}
      >
        Use in design
      </Button>
    </div>
  );
}
