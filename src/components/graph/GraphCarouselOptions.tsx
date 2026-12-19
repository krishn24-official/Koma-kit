import { Download, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { canShareFiles } from '@/hooks/useExport';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import {
  canSlide,
  chartSlides,
  GRAPH_WIDTH,
  MAX_CHART_SLIDES,
  renderGraph,
  SHAPE_HEIGHT,
  slideItemCount,
} from '@/utils/graph';
import { GraphPostText } from './GraphPostText';

type Format = 'png' | 'jpeg';
const FORMATS = [
  { value: 'png', label: 'PNG', hint: 'Sharpest' },
  { value: 'jpeg', label: 'JPG', hint: 'Smaller' },
] as const satisfies ReadonlyArray<{ value: Format; label: string; hint: string }>;

/** Width of each slide: Instagram's and X's full size. */
const SLIDE_WIDTH = 1080;
/** Width of the small previews. */
const PREVIEW_WIDTH = 216;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The chart as a carousel: its items shared out over slides (a top 30 as three slides of
 * 10), each slide the chart's shape at 1080 px wide, to post as an Instagram carousel or
 * an X post with several pictures.
 */
export function GraphCarouselOptions({ onDone }: { onDone: () => void }) {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const showToast = useUiStore((s) => s.showToast);
  const count = slideItemCount(data, look);
  const [perSlide, setPerSlide] = useState(() =>
    Math.max(2, Math.min(look.type === 'column' ? 8 : 10, Math.ceil(count / 2))),
  );
  const [numbered, setNumbered] = useState(true);
  const [format, setFormat] = useState<Format>('png');
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [canShare] = useState(canShareFiles);
  const [previews, setPreviews] = useState<string[]>([]);

  const slides = useMemo(
    () => chartSlides(data, look, perSlide, numbered),
    [data, look, perSlide, numbered],
  );
  const height = Math.round((SLIDE_WIDTH * SHAPE_HEIGHT[look.shape]) / GRAPH_WIDTH);
  // No more than 20 slides.
  const fewest = Math.max(1, Math.ceil(count / MAX_CHART_SLIDES));

  // Small pictures of the slides, remade a moment after a change.
  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(async () => {
      const urls: string[] = [];
      for (const slide of slides) {
        const canvas = await renderGraph(slide.data, slide.look, PREVIEW_WIDTH);
        if (stale) return;
        urls.push(canvas.toDataURL('image/jpeg', 0.7));
        canvas.width = canvas.height = 0;
      }
      if (!stale) setPreviews(urls);
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [slides]);

  if (!canSlide(look.type)) {
    return (
      <p className="text-sm text-neutral-400">
        A carousel shares a chart's items out over slides. Pick a bar, column, line or top table
        chart in the Chart tab to make one.
      </p>
    );
  }
  if (count < 2) {
    return (
      <p className="text-sm text-neutral-400">
        Add more rows in the Data tab: a carousel needs at least two items to share out.
      </p>
    );
  }

  const files = async (): Promise<File[]> => {
    const name = sanitizeFileName(look.title.trim() || 'chart') || 'chart';
    const ext = format === 'png' ? 'png' : 'jpg';
    const out: File[] = [];
    for (const [i, slide] of slides.entries()) {
      const canvas = await renderGraph(slide.data, slide.look, SLIDE_WIDTH);
      const blob = await canvasToBlob(canvas, `image/${format}`, 0.95);
      canvas.width = canvas.height = 0; // free the memory right away (phones)
      const number = String(i + 1).padStart(2, '0');
      out.push(new File([blob], `${name}-${number}.${ext}`, { type: blob.type }));
    }
    return out;
  };

  const run = async (action: 'download' | 'share') => {
    setBusy(action);
    try {
      const made = await files();
      if (action === 'share') {
        try {
          await navigator.share({ files: made });
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          useUiStore.getState().setReadyToShare(made);
        }
      } else {
        const { makeZipBlob } = await import('@/utils/zipWrite');
        const zip = await makeZipBlob(made.map((f) => ({ name: f.name, blob: f })));
        const name = sanitizeFileName(look.title.trim() || 'chart') || 'chart';
        downloadBlob(zip, `${name}-carousel.zip`);
        showToast(`${plural(made.length, 'slide')} saved in one ZIP file, in order`, 'success');
      }
      onDone();
    } catch (e) {
      console.error(e);
      showToast("Couldn't make the slides", 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <NumberStepper
        label={look.type === 'table' ? 'Rows per slide' : 'Items per slide'}
        value={perSlide}
        min={fewest}
        max={Math.max(1, count - 1)}
        onChange={setPerSlide}
      />
      <p className="text-xs text-neutral-400">
        {plural(count, 'item')} over {plural(slides.length, 'slide')} of {SLIDE_WIDTH} × {height}.
        Every slide keeps the whole chart's scale and order, so they carry on from each other.
        Instagram and X both take up to 20 pictures in one post.
      </p>
      {previews.length > 0 && (
        <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="Slides">
          {previews.map((url, i) => (
            <li key={i} className="shrink-0">
              <img
                src={url}
                alt={`Slide ${i + 1}`}
                className="h-28 w-auto rounded-md border border-neutral-800"
              />
            </li>
          ))}
        </ol>
      )}
      <Toggle label='Number the slides ("1/3")' checked={numbered} onChange={setNumbered} />
      <SegmentedControl ariaLabel="Format" options={FORMATS} value={format} onChange={setFormat} />
      <div className={canShare ? 'grid grid-cols-2 gap-2' : undefined}>
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          disabled={busy !== null}
          onClick={() => void run('download')}
        >
          Download (ZIP)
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
      <p className="text-xs text-neutral-500">
        Share sends them in order straight to Instagram or X on a phone. Pick them in the same order
        when you post.
      </p>
      <GraphPostText slides={slides} />
    </div>
  );
}
