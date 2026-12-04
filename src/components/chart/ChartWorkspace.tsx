import { CalendarDays, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useChartModel } from '@/hooks/useChartModel';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useChartStore } from '@/store/useChartStore';
import { SEASONS } from '@/utils/animeSeason';
import {
  CHART_WIDTH,
  chartCoverUrls,
  drawChart,
  loadChartFonts,
  loadCover,
  type ChartModel,
  type CoverImages,
} from '@/utils/seasonChart';

/** Widest the preview gets (it's a picture of the chart, scrolled when long). */
const MAX_PREVIEW_WIDTH = 760;

function ChartPreview({ model }: { model: ChartModel }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useContainerSize(boxRef);
  const width = Math.max(0, Math.min(MAX_PREVIEW_WIDTH, box.width));
  const [covers] = useState<CoverImages>(() => new Map());
  // Bumped when covers or fonts arrive, to draw again.
  const [loaded, setLoaded] = useState(0);

  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const scale = (width / CHART_WIDTH) * ratio;

  useEffect(() => {
    let alive = true;
    void loadChartFonts(model).then(() => alive && setLoaded((n) => n + 1));
    let frame = 0;
    const redraw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => alive && setLoaded((n) => n + 1));
    };
    for (const url of chartCoverUrls(model, scale)) {
      if (covers.has(url)) continue;
      void loadCover(url).then((image) => {
        if (!image || !alive) return;
        covers.set(url, image);
        redraw();
      });
    }
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [model, scale, covers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || width <= 0) return;
    const height = drawChart(ctx, model, 1, covers, true);
    canvas.width = Math.round(CHART_WIDTH * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${(height * width) / CHART_WIDTH}px`;
    ctx.fillStyle = model.options.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawChart(ctx, model, scale, covers);
  }, [model, width, scale, covers, loaded]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6">
      <div ref={boxRef} className="mx-auto w-full" style={{ maxWidth: MAX_PREVIEW_WIDTH }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${model.heading}: ${model.sections.reduce((n, s) => n + s.shows.length, 0)} shows`}
          className="mx-auto block rounded-lg shadow-2xl"
        />
      </div>
    </div>
  );
}

function Message({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
          <CalendarDays className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">{title}</h2>
        {text && <p className="mt-1 text-sm text-neutral-400">{text}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

/** The season chart's main area. */
export function ChartWorkspace() {
  const status = useChartStore((s) => s.status);
  const error = useChartStore((s) => s.error);
  const season = useChartStore((s) => s.season);
  const year = useChartStore((s) => s.year);
  const count = useChartStore((s) => s.shows.length);
  const model = useChartModel();
  const seasonName = `${SEASONS.find((s) => s.value === season)?.label} ${year}`;
  const shown = model.sections.reduce((n, s) => n + s.shows.length, 0);

  if (status === 'error') {
    return (
      <Message
        title="Couldn't load the season"
        text={error ?? undefined}
        action={
          <Button icon={<RefreshCw />} onClick={() => void useChartStore.getState().load()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (status !== 'ready') {
    return <Message title={`Loading ${seasonName}…`} text="Getting the shows from AniList." />;
  }
  if (count === 0) {
    return (
      <Message
        title={`No shows for ${seasonName} yet`}
        text="AniList doesn't list anything for this season yet. Try another one."
      />
    );
  }
  if (shown === 0) {
    return (
      <Message
        title="No shows on the chart"
        text="Every show is hidden or filtered out. Turn some kinds back on, or show all."
      />
    );
  }
  return <ChartPreview model={model} />;
}
