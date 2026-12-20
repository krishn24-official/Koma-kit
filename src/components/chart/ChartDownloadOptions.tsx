import { Download, LayoutGrid, Share2 } from 'lucide-react';
import { useState } from 'react';
import { PostTextBox } from '@/components/download/PostTextBox';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useChartModel } from '@/hooks/useChartModel';
import { canShareFiles } from '@/hooks/useExport';
import { usePaste } from '@/hooks/usePaste';
import { useChartStore } from '@/store/useChartStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { seasonAltText, seasonPostText } from '@/utils/listText';
import { renderChart } from '@/utils/seasonChart';

type Format = 'png' | 'jpeg';
const FORMATS = [
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
] as const satisfies ReadonlyArray<{ value: Format; label: string }>;

const WIDTHS = [
  { value: 1080, label: '1080 px' },
  { value: 1600, label: '1600 px' },
  { value: 2048, label: '2048 px', hint: 'Sharpest on X' },
] as const;

/** Download the chart, share it, or put it into a box of the design. */
export function ChartDownloadOptions({ onDone }: { onDone: () => void }) {
  const model = useChartModel();
  const season = useChartStore((s) => s.season);
  const year = useChartStore((s) => s.year);
  const showToast = useUiStore((s) => s.showToast);
  const { place } = usePaste();
  const [format, setFormat] = useState<Format>('jpeg');
  const [width, setWidth] = useState<(typeof WIDTHS)[number]['value']>(2048);
  const [fileName, setFileName] = useState(`${season.toLowerCase()}-${year}-anime-chart`);
  const [busy, setBusy] = useState<'download' | 'share' | 'design' | null>(null);
  const [canShare] = useState(canShareFiles);
  const count = model.sections.reduce((n, s) => n + s.shows.length, 0);

  if (count === 0) {
    return <p className="text-sm text-neutral-400">There are no shows on the chart yet.</p>;
  }

  const create = async (type: Format, size: number) => {
    const canvas = await renderChart(model, size);
    const blob = await canvasToBlob(canvas, `image/${type}`, 0.92);
    canvas.width = canvas.height = 0; // free the memory right away (phones)
    const ext = type === 'png' ? 'png' : 'jpg';
    return new File([blob], `${sanitizeFileName(fileName)}.${ext}`, { type: blob.type });
  };

  const run = async (action: 'download' | 'share' | 'design') => {
    setBusy(action);
    try {
      if (action === 'design') {
        const file = await create('jpeg', 1600);
        useChartStore.getState().close();
        await place([file]);
        showToast('Chart added to your design', 'success');
      } else {
        const file = await create(format, width);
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
      <p className="text-sm text-neutral-300">
        {count} shows · covers load from AniList, so this needs a connection
      </p>
      <SegmentedControl ariaLabel="Width" options={WIDTHS} value={width} onChange={setWidth} />
      <SegmentedControl ariaLabel="Format" options={FORMATS} value={format} onChange={setFormat} />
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
      <PostTextBox
        post={seasonPostText(model)}
        alts={[seasonAltText(model)]}
        hashtagsKey="koma-season-hashtags"
        hashtagsHint="Hashtags, kept for next time: #anime #AnimeChart"
        madeFrom="the shows on the chart"
        complete
      />
    </div>
  );
}
