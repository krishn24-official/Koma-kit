import { Copy, FileDown, FileUp, Plus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob, sanitizeFileName } from '@/utils/download';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { useGraphStore, type SavedChart } from '@/store/useGraphStore';
import type { GraphData, GraphLook, GraphType } from '@/utils/graph';
import { GRAPH_STARTERS } from '@/utils/graphStarters';
import { cn } from '@/utils/cn';

const TYPE_NAME: Record<GraphType, string> = {
  bar: 'Bars',
  column: 'Columns',
  line: 'Line',
  pie: 'Pie',
  donut: 'Donut',
  race: 'Race',
  linerace: 'Line race',
  counter: 'Counter',
  table: 'Top table',
  versus: 'Head to head',
  ring: 'Progress ring',
  score: 'Score card',
  treemap: 'Share blocks',
  verdict: 'Budget vs collection',
  calendar: 'Calendar',
  rank: 'Rank chart',
  map: 'World map',
  countdown: 'Countdown',
};

/** What a chart file holds: its rows and its look (pictures included). */
interface ChartFile {
  app: 'koma-kit';
  kind: 'chart';
  version: 1;
  data: GraphData;
  look: GraphLook;
}

const CHART_FILE_END = '.chart.json';

/** Saves the open chart as a file, to open on another device or keep as a backup. */
function saveChartFile() {
  const { data, look } = useGraphStore.getState();
  const file: ChartFile = { app: 'koma-kit', kind: 'chart', version: 1, data, look };
  const name = look.title.trim() ? sanitizeFileName(look.title) : 'chart';
  downloadBlob(
    new Blob([JSON.stringify(file)], { type: 'application/json' }),
    `${name}${CHART_FILE_END}`,
  );
}

/** Opens a chart file as a new chart. */
async function openChartFile(file: File) {
  const { showToast } = useUiStore.getState();
  try {
    if (file.size > 30 * 1024 * 1024) throw new Error('too big');
    const parsed = JSON.parse(await file.text()) as Partial<ChartFile>;
    const ok =
      parsed?.app === 'koma-kit' &&
      parsed.kind === 'chart' &&
      Array.isArray(parsed.data?.series) &&
      Array.isArray(parsed.data?.rows);
    if (!ok) throw new Error('not a chart');
    useGraphStore.getState().addChart(parsed.data!, parsed.look ?? {});
    showToast('Chart opened', 'success');
  } catch {
    showToast("That isn't a Koma Kit chart file", 'error');
  }
}

const nameOf = (c: Pick<SavedChart, 'look'>) =>
  `${c.look.title.trim() || 'Untitled chart'} · ${TYPE_NAME[c.look.type]}`;

/** The charts kept in this browser: open one, start a new one from a starter, copy, delete. */
export function GraphChartList() {
  const charts = useGraphStore((s) => s.charts);
  const currentId = useGraphStore((s) => s.currentId);
  const look = useGraphStore((s) => s.look);
  const store = useGraphStore.getState();
  const [starting, setStarting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const sorted = [...charts].sort((a, b) => b.updated - a.updated);

  return (
    <PanelSection title={`Your charts (${charts.length})`}>
      <div className="space-y-2">
        {charts.length > 1 && (
          <select
            aria-label="Open a chart"
            value={currentId}
            onChange={(e) => store.switchChart(e.target.value)}
            className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800/60 px-2 text-sm text-neutral-100 focus:border-brand-500 focus:outline-none"
          >
            {sorted.map((c) => (
              <option key={c.id} value={c.id}>
                {nameOf(c.id === currentId ? { look } : c)}
              </option>
            ))}
          </select>
        )}
        <div className="grid grid-cols-3 gap-2">
          <Button
            size="sm"
            variant={starting ? 'primary' : undefined}
            icon={starting ? <X /> : <Plus />}
            onClick={() => setStarting((v) => !v)}
          >
            {starting ? 'Cancel' : 'New'}
          </Button>
          <Button size="sm" icon={<Copy />} onClick={store.duplicateChart}>
            Copy
          </Button>
          <Button
            size="sm"
            icon={<Trash2 />}
            variant="danger"
            onClick={() => {
              if (window.confirm(`Delete "${nameOf({ look })}"? This can't be undone.`)) {
                store.deleteChart(currentId);
              }
            }}
          >
            Delete
          </Button>
        </div>
        {starting && (
          <ul className="space-y-1.5" aria-label="Start from">
            {GRAPH_STARTERS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    store.newChart(s.id);
                    setStarting(false);
                  }}
                  className={cn(
                    'w-full rounded-lg border border-neutral-800 px-3 py-2 text-left transition-colors',
                    'hover:border-brand-500 hover:bg-brand-500/10',
                  )}
                >
                  <span className="block text-sm font-medium text-neutral-100">{s.name}</span>
                  <span className="block text-xs text-neutral-500">{s.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!starting && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" icon={<FileDown />} onClick={saveChartFile}>
                Save as file
              </Button>
              <Button size="sm" icon={<FileUp />} onClick={() => fileRef.current?.click()}>
                Open a chart file
              </Button>
            </div>
            <HiddenFileInput
              ref={fileRef}
              accept=".json,application/json"
              onFiles={([file]) => {
                if (file) void openChartFile(file);
              }}
            />
            <p className="text-xs text-neutral-500">
              Every chart is kept in this browser. Save one as a file to open it on another device,
              send it to someone, or keep a backup.
            </p>
          </>
        )}
      </div>
    </PanelSection>
  );
}
