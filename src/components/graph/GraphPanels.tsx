import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Earth,
  Hourglass,
  Spline,
  Scale,
  ChartBar,
  ChartBarDecreasing,
  ChartColumn,
  ChartLine,
  ChartPie,
  Circle,
  ClipboardPaste,
  Sparkles,
  Download,
  FileDown,
  FileSpreadsheet,
  RefreshCw,
  TrendingUp,
  Hash,
  Link,
  ListOrdered,
  ImagePlus,
  LayoutDashboard,
  Star,
  Save,
  Swords,
  Target,
  Wand2,
  Palette,
  Plus,
  Table2,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FontPicker } from '@/components/panels/FontPicker';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { useGraphStore } from '@/store/useGraphStore';
import { GraphChartList } from './GraphChartList';
import { GraphPictureDialog } from './GraphPictureDialog';
import { GraphCaptions } from './GraphCaptions';
import { GraphPins } from './GraphPins';
import { GraphTableChoice } from './GraphTableChoice';
import { GraphDayTotals } from './GraphDayTotals';
import {
  applyChoice,
  choiceFits,
  needsChoice,
  splitGrid,
  unitsOf,
  type TableChoice,
} from '@/utils/tableChoice';
import type { WikiTable } from '@/utils/tableImport';
import { GrowControls } from './GrowControls';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import {
  categoriesOf,
  chartSuggestion,
  unplacedNames,
  MAX_COLUMNS,
  MAX_ROWS,
  MAX_SERIES,
  parsePasted,
  parseValue,
  stillAcross,
  isShare,
  isSingle,
  isTimeline,
  readsAsIs,
  THEMES,
  type GraphLook,
  type GraphType,
  type NumberStyle,
} from '@/utils/graph';
import { downloadBlob, sanitizeFileName } from '@/utils/download';

const TYPES: ReadonlyArray<{ value: GraphType; label: string; icon: LucideIcon }> = [
  { value: 'bar', label: 'Bars', icon: ChartBar },
  { value: 'column', label: 'Columns', icon: ChartColumn },
  { value: 'line', label: 'Line', icon: ChartLine },
  { value: 'pie', label: 'Pie', icon: ChartPie },
  { value: 'donut', label: 'Donut', icon: Circle },
  { value: 'race', label: 'Race video', icon: ChartBarDecreasing },
  { value: 'linerace', label: 'Line race', icon: TrendingUp },
  { value: 'counter', label: 'Counter', icon: Hash },
  { value: 'table', label: 'Top table', icon: ListOrdered },
  { value: 'versus', label: 'Head to head', icon: Swords },
  { value: 'ring', label: 'Progress ring', icon: Target },
  { value: 'score', label: 'Score card', icon: Star },
  { value: 'treemap', label: 'Share blocks', icon: LayoutDashboard },
  { value: 'verdict', label: 'Budget vs hit', icon: Scale },
  { value: 'calendar', label: 'Calendar', icon: CalendarDays },
  { value: 'rank', label: 'Rank chart', icon: Spline },
  { value: 'map', label: 'World map', icon: Earth },
  { value: 'countdown', label: 'Countdown', icon: Hourglass },
];

const TYPE_HINT: Record<GraphType, string> = {
  bar: 'Best for rankings and long names, like top movies by collection.',
  column: 'Good for a few items or days side by side.',
  line: 'Shows change over time: days, weeks, episodes.',
  pie: 'Parts of a whole, from the first number column. Up to 8 slices; the rest become "Other".',
  donut: 'Parts of a whole with the total in the middle. Up to 8 slices.',
  linerace:
    'A video of lines growing moment by moment, each with its name and number at its head. Same table as the bar race: rows are lines, number columns are moments.',
  counter:
    'One big number counting up, with its name and picture: a milestone like ₹1,000 Cr. Uses the first row; its numbers are added up.',
  race: 'A video of bars overtaking each other as the numbers grow. Each row is a bar; each number column is a moment (Day 1, Day 2…).',
  table:
    'A ranked list with pictures, like a weekly top 10. Ranked by the first number column; a second one (last week) gives the place changes.',
  versus:
    'Two sides face each other, bars growing out from the middle: Film A vs Film B, day by day. Uses the first two rows (or number columns).',
  score:
    'A review card: each row is a score (Story 8.5, Music 9) as a bar or stars, with a picture and the overall score. Uses the first number column.',
  treemap:
    'Shares as blocks sized by their number, like each film’s part of a month’s box office. Reads better than a pie past 8 items. Up to 20 blocks.',
  verdict:
    'Each film placed by its budget (across) and collection (up), with a break-even line and a rough verdict: Flop under 1×, Average to 1.5×, Hit to 2.5×, Blockbuster past it. First number column: budget; second: collection.',
  calendar:
    'A month of daily numbers as calendar squares, stronger on bigger days, the best day ringed. Row names can be dates (1 Dec, 2026-12-01); otherwise set the first day below.',
  rank: 'Places over time as crossing lines: who climbed, who fell. Rows are items, number columns are moments (Week 1, Week 2…). Type places (1, 2, 3) or the numbers themselves: they are ranked, biggest first.',
  map: 'A world map shaded by each country’s number, darker for more, with the top ones numbered and listed. Rows are countries (USA, UK, UAE, GCC…), from the first number column.',
  countdown:
    'Days to a release in big numbers, with the poster: counts down in the video. Set the date below; the first row gives the name and picture.',
  ring: 'A ring filling up toward a target, like ₹780 Cr of the ₹1,000 Cr club. Uses the first row (its numbers added up) and the target below.',
};

const BARS_SHOWN = [5, 8, 10, 12, 15].map((n) => ({ value: n, label: String(n) }));

const SCORE_MAX = [5, 10, 100].map((n) => ({ value: n, label: `Out of ${n}` }));
const SCORE_STYLES = [
  { value: 'bars', label: 'Bars' },
  { value: 'stars', label: 'Stars' },
] as const;

const SPEEDS = [
  { value: 0.5, label: 'Fast', hint: '0.5 s' },
  { value: 1, label: 'Normal', hint: '1 s' },
  { value: 1.5, label: 'Slow', hint: '1.5 s' },
  { value: 2.5, label: 'Slower', hint: '2.5 s' },
] as const;

const STYLES = [
  { value: 'full', label: '1,234,567' },
  { value: 'short', label: '1.2M' },
  { value: 'indian', label: '12.3 L' },
] as const satisfies ReadonlyArray<{ value: NumberStyle; label: string }>;

/** Quick units: sets the prefix, suffix and number style together. */
const UNITS: ReadonlyArray<{ label: string; patch: Partial<GraphLook> }> = [
  { label: 'Plain', patch: { prefix: '', suffix: '', numberStyle: 'full' } },
  { label: 'Views', patch: { prefix: '', suffix: '', numberStyle: 'short' } },
  { label: '₹ Cr', patch: { prefix: '₹', suffix: ' Cr', numberStyle: 'full' } },
  { label: '$', patch: { prefix: '$', suffix: '', numberStyle: 'short' } },
  { label: '%', patch: { prefix: '', suffix: '%', numberStyle: 'full' } },
];

const MULTI = [
  { value: 'grouped', label: 'Side by side' },
  { value: 'stacked', label: 'Stacked' },
  { value: 'behind', label: 'Behind', hint: 'Compare' },
] as const;

const SORTS = [
  { value: 'none', label: 'As typed' },
  { value: 'desc', label: 'High → low' },
  { value: 'asc', label: 'Low → high' },
] as const;

const SHAPES = [
  { value: 'square', label: 'Square', hint: '1:1' },
  { value: 'portrait', label: 'Tall', hint: '4:5' },
  { value: 'wide', label: 'Wide', hint: '16:9' },
  { value: 'story', label: 'Story', hint: '9:16' },
] as const;

const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'gold', label: 'Gold' },
  { value: 'neon', label: 'Neon' },
  { value: 'paper', label: 'Paper' },
] as const;

const COUNT_STYLES = [
  { value: 'count', label: 'Count' },
  { value: 'roll', label: 'Roll', hint: 'Odometer' },
  { value: 'flip', label: 'Flip', hint: 'Cards' },
] as const;

const ICON_BTN =
  'rounded p-1.5 text-neutral-400 hover:text-white disabled:opacity-30 [&_svg]:size-4';

/** Names and numbers: typed row by row, or pasted from a spreadsheet. */
export function GraphDataPanel() {
  const data = useGraphStore((s) => s.data);
  // A rank chart's number columns are moments too.
  const race = useGraphStore((s) => isTimeline(s.look.type) || s.look.type === 'rank');
  const sheetLink = useGraphStore((s) => s.look.sheetLink);
  const across = useGraphStore((s) =>
    readsAsIs(s.look.type) ? 'rows' : stillAcross(s.data, s.look),
  );
  const type = useGraphStore((s) => s.look.type);
  const look = useGraphStore((s) => s.look);
  const store = useGraphStore.getState();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [pictureFor, setPictureFor] = useState<string | null>(null);
  const pictureRow = data.rows.find((r) => r.id === pictureFor);
  const k = data.series.length;
  // A race's number columns are its moments; other charts compare up to 4.
  const maxColumns = race ? MAX_COLUMNS : MAX_SERIES;
  const bad = (text: string) => text.trim() !== '' && parseValue(text) === null;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetInput, setSheetInput] = useState('');
  const [importing, setImporting] = useState<'file' | 'sheet' | 'wiki' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiInput, setWikiInput] = useState('');
  const [wikiTables, setWikiTables] = useState<WikiTable[] | null>(null);
  /** A table with more columns than names and numbers, waiting for its columns to be chosen. */
  const [choosing, setChoosing] = useState<{
    grid: string[][];
    from: string;
    done?: (choice: TableChoice | null) => void;
  } | null>(null);
  const hasRows = data.rows.some((r) => r.label.trim() || r.values.some((v) => v.trim()));

  /** Puts a table's rows in (as pasting text); false when there was nothing in it. */
  const takeRows = (text: string, from: string) => {
    const { rows, series } = parsePasted(text);
    if (rows.length === 0) {
      useUiStore
        .getState()
        .showToast(`Nothing to use in ${from}: one name and number per line`, 'error');
      return false;
    }
    store.replaceRows(rows, series);
    // Numbers written with their units (₹6.00 Cr): the chart takes them, if it has none.
    const now = useGraphStore.getState().look;
    if (!now.prefix && !now.suffix) {
      const units = unitsOf(rows.flatMap((r) => r.values));
      if (units) store.updateLook(units);
    }
    useUiStore.getState().showToast(`Added ${rows.length} rows from ${from}`, 'success');
    return true;
  };

  /**
   * Uses a table: as it is when it's names and numbers, or after its columns are chosen
   * (a table from a web page). `done` runs once its rows are in, with the columns chosen.
   */
  const applyTable = (
    text: string,
    from: string,
    done?: (choice: TableChoice | null) => void,
    always = false,
  ) => {
    const grid = text.includes('\t') ? splitGrid(text) : null;
    if (grid && (always || needsChoice(grid))) {
      setChoosing({ grid, from, done });
      return;
    }
    if (takeRows(text, from)) done?.(null);
  };

  const applyPasted = () =>
    applyTable(pasted, 'the pasted text', () => {
      setPasted('');
      setPasteOpen(false);
    });

  const importFrom = async (
    kind: 'file' | 'sheet',
    read: () => Promise<string>,
    from: string,
    link = '',
    ask = true,
  ) => {
    if (ask && hasRows) {
      if (!window.confirm(`Replace your rows with ${from}?`)) return;
    }
    setImporting(kind);
    try {
      const text = await read();
      const saved = !ask ? look.sheetColumns : null;
      const grid = splitGrid(text);
      if (kind === 'sheet' && saved && choiceFits(grid, saved)) {
        // Refreshing: the columns chosen the first time.
        takeRows(applyChoice(grid, saved), from);
      } else {
        applyTable(text, from, (choice) => {
          if (kind !== 'sheet') return;
          setSheetOpen(false);
          store.updateLook({ sheetLink: link, sheetColumns: choice });
        });
      }
    } catch (error) {
      useUiStore
        .getState()
        .showToast(error instanceof Error ? error.message : "Couldn't read that table", 'error');
    } finally {
      setImporting(null);
    }
  };

  const openFile = (file: File) =>
    void importFrom(
      'file',
      async () => (await import('@/utils/tableImport')).readTableFile(file),
      file.name,
    );

  const openSheet = () =>
    void importFrom(
      'sheet',
      async () => (await import('@/utils/tableImport')).fetchGoogleSheet(sheetInput.trim()),
      'the sheet',
      sheetInput.trim(),
    );

  const findWikiTables = async () => {
    setImporting('wiki');
    setWikiTables(null);
    try {
      const { fetchWikipediaTables } = await import('@/utils/tableImport');
      setWikiTables(await fetchWikipediaTables(wikiInput.trim()));
    } catch (error) {
      useUiStore
        .getState()
        .showToast(error instanceof Error ? error.message : "Couldn't read that page", 'error');
    } finally {
      setImporting(null);
    }
  };

  const pickWikiTable = (table: WikiTable) => {
    if (hasRows && !window.confirm('Replace your rows with this table?')) return;
    setChoosing({
      grid: table.cells,
      from: 'Wikipedia',
      done: () => {
        setWikiOpen(false);
        setWikiTables(null);
        // Wikipedia's text is shared on the condition that it's credited.
        if (!useGraphStore.getState().look.source.trim()) {
          store.updateLook({ source: 'Source: Wikipedia' });
        }
      },
    });
  };

  /** The rows as a CSV file (opens in Excel or Sheets; Open a file reads it back). */
  const saveCsv = async () => {
    const { toCsv } = await import('@/utils/tableImport');
    const { data: d, look: l } = useGraphStore.getState();
    const cells = [['Name', ...d.series], ...d.rows.map((r) => [r.label, ...r.values])];
    const name = l.title.trim() ? sanitizeFileName(l.title) : 'chart';
    downloadBlob(new Blob([toCsv(cells)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
  };

  /** The same sheet again, after it changed (no question: it's where the rows came from). */
  const refreshSheet = () =>
    void importFrom(
      'sheet',
      async () => (await import('@/utils/tableImport')).fetchGoogleSheet(sheetLink),
      'the sheet',
      sheetLink,
      false,
    );

  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => store.close()}>
        Back to single design
      </Button>

      <GraphChartList />

      <PanelSection
        title={race ? `Moments (${k})` : k > 1 ? 'Number columns' : 'What the numbers are'}
      >
        <ul className={race && k > 1 ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
          {data.series.map((name, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {k > 1 && !race && (
                <span
                  className="size-4 shrink-0 rounded"
                  style={{ background: THEMES.dark.series[i] }}
                  aria-hidden
                />
              )}
              <div className="min-w-0 flex-1">
                <TextInput
                  aria-label={`Name of number column ${i + 1}`}
                  value={name}
                  placeholder={race ? `e.g. Day ${i + 1}` : 'e.g. Views'}
                  onChange={(e) => store.setSeriesName(i, e.target.value)}
                />
              </div>
              {k > 1 && (
                <button
                  type="button"
                  aria-label={`Remove column ${name}`}
                  onClick={() => store.removeSeries(i)}
                  className={ICON_BTN}
                >
                  <X />
                </button>
              )}
            </li>
          ))}
        </ul>
        {k < maxColumns && (
          <Button fullWidth size="sm" icon={<Plus />} className="mt-2" onClick={store.addSeries}>
            {race ? 'Add a moment' : 'Add a number column (compare)'}
          </Button>
        )}
        <p className="mt-2 text-xs text-neutral-500">
          {type === 'rank'
            ? 'Each moment is a number column (Week 1, Week 2…), with places or numbers.'
            : race
              ? 'Each moment is a number column: the bars race from the first to the last.'
              : type === 'map'
                ? 'One row a country, with its number. USA, UK, UAE and GCC (the Gulf) are understood; totals and “Others” are left off the map.'
                : type === 'countdown'
                  ? 'The first row gives the name and picture. The date is in the Chart tab.'
                  : type === 'verdict'
                    ? 'Two number columns: the budget, then the collection. Pictures show as the dots.'
                    : type === 'calendar'
                      ? 'One row a day, in order, with its number. Names can be dates (1 Dec).'
                      : type === 'score'
                        ? 'Each row is a score, e.g. Story 8.5. The card picture is under Chart → Score card.'
                        : type === 'table'
                          ? 'Ranked by the first number column. A second one (e.g. Last week) gives the place changes.'
                          : k > 1 && across === 'columns'
                            ? `${data.series[0] || 'Column 1'}, ${data.series[1] || 'Column 2'}… go along the bottom${
                                data.rows.length > 1 ? '; each row is a color' : ''
                              }${data.rows.length > MAX_SERIES ? ` (the first ${MAX_SERIES} rows)` : ''}. Change it in the Chart tab.`
                            : k > MAX_SERIES
                              ? `This chart draws the first ${MAX_SERIES} columns as colors. To show them all, put the columns along the bottom in the Chart tab.`
                              : k > 1
                                ? 'Each column is a colored bar or line, e.g. two movies day by day.'
                                : null}
        </p>
      </PanelSection>

      <PanelSection title={`Rows (${data.rows.length})`}>
        <ul className="space-y-2">
          {data.rows.map((row, i) => (
            <li key={row.id} className={cn(k > 1 && 'rounded-lg border border-neutral-800 p-2')}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={
                    row.picture
                      ? `Change the picture of row ${i + 1}`
                      : `Add a picture to row ${i + 1}`
                  }
                  title={row.picture ? 'Change picture' : 'Add a picture (poster, face)'}
                  onClick={() => setPictureFor(row.id)}
                  className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed border-neutral-700 text-neutral-500 hover:border-brand-500 hover:text-white [&_svg]:size-4"
                >
                  {row.picture ? (
                    <img src={row.picture} alt="" className="size-full object-cover" />
                  ) : (
                    <ImagePlus />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <TextInput
                    aria-label={`Name of row ${i + 1}`}
                    value={row.label}
                    placeholder="Name"
                    onChange={(e) => store.setLabel(row.id, e.target.value)}
                  />
                </div>
                {k === 1 && (
                  <div className="w-24 shrink-0">
                    <TextInput
                      aria-label={`Number of row ${i + 1}`}
                      value={row.values[0] ?? ''}
                      placeholder="0"
                      onChange={(e) => store.setValue(row.id, 0, e.target.value)}
                      className={cn(bad(row.values[0] ?? '') && 'border-red-500')}
                    />
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`Move row ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => store.moveRow(row.id, -1)}
                  className={ICON_BTN}
                >
                  <ArrowUp />
                </button>
                <button
                  type="button"
                  aria-label={`Move row ${i + 1} down`}
                  disabled={i === data.rows.length - 1}
                  onClick={() => store.moveRow(row.id, 1)}
                  className={ICON_BTN}
                >
                  <ArrowDown />
                </button>
                <button
                  type="button"
                  aria-label={`Remove row ${i + 1}`}
                  onClick={() => store.removeRow(row.id)}
                  className={cn(ICON_BTN, 'hover:text-red-400')}
                >
                  <Trash2 />
                </button>
              </div>
              {k > 1 && (
                <div
                  className="mt-1.5 grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${Math.min(k, 4)}, minmax(0, 1fr))` }}
                >
                  {data.series.map((name, j) => (
                    <label key={j} className="min-w-0">
                      <span className="block truncate text-[10px] text-neutral-500">
                        {name || `Column ${j + 1}`}
                      </span>
                      <TextInput
                        aria-label={`${name || `Column ${j + 1}`} for row ${i + 1}`}
                        value={row.values[j] ?? ''}
                        placeholder="0"
                        onChange={(e) => store.setValue(row.id, j, e.target.value)}
                        className={cn('h-9', bad(row.values[j] ?? '') && 'border-red-500')}
                      />
                    </label>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
        <Button
          fullWidth
          size="sm"
          icon={<Plus />}
          className="mt-3"
          disabled={data.rows.length >= MAX_ROWS}
          onClick={store.addRow}
        >
          Add row
        </Button>
        <p className="mt-2 text-xs text-neutral-500">
          Numbers can be written like 1,234 · 1.2M · 850K · 80 L · 1.5 Cr. A red box isn&apos;t read
          as a number.
          {data.rows.some((r) => r.picture) &&
            !race &&
            across === 'columns' &&
            (data.rows.length === 1
              ? ' The picture shows beside the title.'
              : type === 'versus'
                ? ' Pictures show on top, by the names.'
                : ' Pictures show in the color key.')}
        </p>
        {pictureRow && (
          <GraphPictureDialog
            heading={`Picture for ${pictureRow.label.trim() || 'this row'}`}
            hasPicture={!!pictureRow.picture}
            onPick={(picture) => store.setPicture(pictureRow.id, picture)}
            onRemove={() => store.setPicture(pictureRow.id, undefined)}
            onClose={() => setPictureFor(null)}
          />
        )}
      </PanelSection>

      <GraphDayTotals />

      <PanelSection title="Paste or import">
        {pasteOpen ? (
          <div className="space-y-2">
            <TextArea
              aria-label="Pasted rows"
              rows={6}
              value={pasted}
              placeholder={
                race
                  ? 'Movie\tDay 1\tDay 2\tDay 3\nFilm A\t50\t90\t120\nFilm B\t20\t48\t83'
                  : 'Day 1\t52.5\nDay 2\t48.1\n\nor one per line:\nEpisode 1 1.2M'
              }
              onChange={(e) => setPasted(e.target.value)}
            />
            <p className="text-xs text-neutral-500">
              Copy cells from Google Sheets or Excel, or a table on a web page (select it, copy,
              paste here), or type a name and a number on each line. A first line without numbers
              names the columns. This replaces the rows above.
              {race && ' For a race, the first line holds the moments (Day 1, Day 2…).'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" onClick={() => setPasteOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" disabled={!pasted.trim()} onClick={applyPasted}>
                Use these rows
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {sheetLink && (
              <div className="col-span-2 flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<RefreshCw />}
                  className="min-w-0 flex-1"
                  loading={importing === 'sheet'}
                  disabled={importing !== null}
                  onClick={refreshSheet}
                >
                  Refresh from the sheet
                </Button>
                <button
                  type="button"
                  aria-label="Forget the sheet link"
                  title="Forget the sheet link"
                  onClick={() => store.updateLook({ sheetLink: '' })}
                  className={ICON_BTN}
                >
                  <X />
                </button>
              </div>
            )}
            <Button size="sm" icon={<ClipboardPaste />} onClick={() => setPasteOpen(true)}>
              Paste rows
            </Button>
            <Button
              size="sm"
              icon={<FileSpreadsheet />}
              loading={importing === 'file'}
              disabled={importing !== null}
              onClick={() => fileRef.current?.click()}
            >
              Open a file
            </Button>
            <Button
              size="sm"
              icon={<Link />}
              variant={sheetOpen ? 'primary' : undefined}
              onClick={() => setSheetOpen((v) => !v)}
            >
              Sheets link
            </Button>
            {sheetOpen && (
              <div className="col-span-2 space-y-2 rounded-lg border border-neutral-800 p-2">
                <TextInput
                  aria-label="Google Sheets link"
                  value={sheetInput}
                  placeholder="https://docs.google.com/spreadsheets/d/…"
                  onChange={(e) => setSheetInput(e.target.value)}
                />
                <Button
                  size="sm"
                  fullWidth
                  variant="primary"
                  loading={importing === 'sheet'}
                  disabled={!sheetInput.trim() || importing !== null}
                  onClick={openSheet}
                >
                  Use this sheet
                </Button>
                <p className="text-xs text-neutral-500">
                  The sheet must be shared as &quot;Anyone with the link can view&quot;. The first
                  tab is used, or the tab open in the link.
                </p>
              </div>
            )}
            <Button
              size="sm"
              icon={<BookOpen />}
              variant={wikiOpen ? 'primary' : undefined}
              className="col-span-2"
              onClick={() => setWikiOpen((v) => !v)}
            >
              Wikipedia link
            </Button>
            {wikiOpen && (
              <div className="col-span-2 space-y-2 rounded-lg border border-neutral-800 p-2">
                <TextInput
                  aria-label="Wikipedia link"
                  value={wikiInput}
                  placeholder="https://en.wikipedia.org/wiki/…"
                  onChange={(e) => setWikiInput(e.target.value)}
                />
                <Button
                  size="sm"
                  fullWidth
                  variant="primary"
                  loading={importing === 'wiki'}
                  disabled={!wikiInput.trim() || importing !== null}
                  onClick={() => void findWikiTables()}
                >
                  Find tables
                </Button>
                {wikiTables && (
                  <ul
                    className="max-h-64 space-y-1 overflow-y-auto"
                    aria-label="Tables on the page"
                  >
                    {wikiTables.map((table, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => pickWikiTable(table)}
                          className="w-full rounded-lg border border-neutral-800 px-3 py-2 text-left hover:border-brand-500 hover:bg-brand-500/10"
                        >
                          <span className="block truncate text-sm text-neutral-100">
                            {table.name}
                          </span>
                          <span className="block text-xs text-neutral-500">
                            {table.cells.length - 1} rows ·{' '}
                            {Math.max(...table.cells.map((r) => r.length))} columns
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-neutral-500">
                  Paste the link of any Wikipedia page with a table, like a list of the
                  highest-grossing films, then pick the table. &quot;Source: Wikipedia&quot; is
                  added at the bottom.
                </p>
              </div>
            )}
            <Button
              size="sm"
              icon={<FileDown />}
              disabled={data.rows.length === 0}
              onClick={() => void saveCsv()}
            >
              Save as CSV
            </Button>
            <Button
              size="sm"
              icon={<ArrowLeftRight />}
              disabled={data.rows.length === 0}
              onClick={store.swapRowsColumns}
            >
              Swap rows/cols
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                if (window.confirm('Remove every row?')) store.clearRows();
              }}
            >
              Clear rows
            </Button>
            <HiddenFileInput
              ref={fileRef}
              accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain"
              onFiles={([file]) => {
                if (file) openFile(file);
              }}
            />
          </div>
        )}
      </PanelSection>

      <Button
        variant="primary"
        fullWidth
        icon={<Download />}
        onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
      >
        {race ? 'Download race video' : 'Download chart'}
      </Button>
      {choosing && (
        <GraphTableChoice
          grid={choosing.grid}
          from={choosing.from}
          onClose={() => setChoosing(null)}
          onApply={(text, choice) => {
            const { from, done } = choosing;
            setChoosing(null);
            if (takeRows(text, from)) done?.(choice);
          }}
        />
      )}
    </div>
  );
}

/** Chart type, titles, number format, order and value labels. */
export function GraphChartPanel() {
  const look = useGraphStore((s) => s.look);
  const data = useGraphStore((s) => s.data);
  const moments = data.series.length;
  const update = useGraphStore((s) => s.updateLook);
  const across = stillAcross(data, look);
  const rowNames = data.rows
    .slice(0, 2)
    .map((r, i) => r.label.trim() || `Row ${i + 1}`)
    .join(', ');
  const columnNames = data.series
    .slice(0, 2)
    .map((n, i) => n.trim() || `Column ${i + 1}`)
    .join(', ');
  const pie = isShare(look.type);
  const treemap = look.type === 'treemap';
  const race = isTimeline(look.type);
  const counter = isSingle(look.type);
  const ring = look.type === 'ring';
  const score = look.type === 'score';
  const verdict = look.type === 'verdict';
  const calendar = look.type === 'calendar';
  const table = look.type === 'table';
  const versus = look.type === 'versus';
  const rank = look.type === 'rank';
  const map = look.type === 'map';
  const countdown = look.type === 'countdown';
  const suggestion = chartSuggestion(data, look);
  const categories = categoriesOf(data, look);
  // Colors a still chart shows: the number columns, or the rows when they're turned.
  const colorsShown = Math.min(
    MAX_SERIES,
    across === 'columns' ? data.rows.length : data.series.length,
  );
  return (
    <div className="space-y-6">
      <PanelSection title="Chart type">
        <div role="radiogroup" aria-label="Chart type" className="grid grid-cols-3 gap-1.5">
          {TYPES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={look.type === value}
              onClick={() => update({ type: value })}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg border py-2 text-xs font-medium transition-colors',
                look.type === value
                  ? 'border-brand-500 bg-brand-500/10 text-white'
                  : 'border-neutral-800 text-neutral-400 hover:text-neutral-100',
              )}
            >
              <Icon className="size-5" strokeWidth={value === 'donut' ? 4 : 2} aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-500">{TYPE_HINT[look.type]}</p>
        {suggestion && (
          <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
            <p className="text-xs text-amber-200">{suggestion.why}</p>
            <Button
              size="sm"
              className="mt-2"
              icon={<Wand2 />}
              onClick={() => update({ type: suggestion.type })}
            >
              Switch to {suggestion.label}
            </Button>
          </div>
        )}
        {race && (
          <Button
            fullWidth
            size="sm"
            icon={<Sparkles />}
            className="mt-2"
            onClick={() => useGraphStore.getState().fillRaceExample()}
          >
            Try an example race (as a new chart)
          </Button>
        )}
      </PanelSection>

      {race && (
        <PanelSection title="Race">
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-sm text-neutral-300">
                {look.type === 'linerace' ? 'Names shown' : 'Bars on screen'}
              </p>
              <SegmentedControl
                ariaLabel="Bars on screen"
                options={BARS_SHOWN}
                value={look.barsShown}
                onChange={(barsShown) => update({ barsShown })}
              />
            </div>
            <div>
              <p className="mb-1.5 text-sm text-neutral-300">Time for each moment</p>
              <SegmentedControl
                ariaLabel="Time for each moment"
                options={SPEEDS}
                value={look.stepSeconds as (typeof SPEEDS)[number]['value']}
                onChange={(stepSeconds) => update({ stepSeconds })}
              />
            </div>
            {moments < 2 && (
              <p className="text-xs text-amber-400">
                A race needs at least two moments: add number columns in the Data tab, or paste a
                table.
              </p>
            )}
          </div>
        </PanelSection>
      )}

      {rank && (
        <PanelSection title="Rank chart">
          <p className="mb-1.5 text-sm text-neutral-300">Places shown</p>
          <SegmentedControl
            ariaLabel="Places shown"
            options={BARS_SHOWN}
            value={look.barsShown}
            onChange={(barsShown) => update({ barsShown })}
          />
          {moments < 2 && (
            <p className="mt-2 text-xs text-amber-400">
              Add two or more number columns (Week 1, Week 2…) in the Data tab.
            </p>
          )}
        </PanelSection>
      )}

      {map && (
        <PanelSection title="World map">
          <MapNames />
        </PanelSection>
      )}

      {countdown && (
        <PanelSection title="Countdown">
          <Field label="Release date">
            {(id) => (
              <TextInput
                id={id}
                type="date"
                value={look.releaseDate}
                onChange={(e) => update({ releaseDate: e.target.value })}
              />
            )}
          </Field>
          <p className="mt-2 text-xs text-neutral-500">
            Days are counted from the day you download, so make it on the day you post.
          </p>
        </PanelSection>
      )}

      <PanelSection title="Text">
        <div className="space-y-3">
          <Field label="Title">
            {(id) => (
              <TextInput
                id={id}
                value={look.title}
                placeholder="No title"
                onChange={(e) => update({ title: e.target.value })}
              />
            )}
          </Field>
          <Field label="Under the title">
            {(id) => (
              <TextInput
                id={id}
                value={look.subtitle}
                placeholder="e.g. Worldwide gross, in crore"
                onChange={(e) => update({ subtitle: e.target.value })}
              />
            )}
          </Field>
          <Field label="Source (at the bottom)">
            {(id) => (
              <TextInput
                id={id}
                value={look.source}
                placeholder="e.g. Source: YouTube, 10 Dec"
                onChange={(e) => update({ source: e.target.value })}
              />
            )}
          </Field>
        </div>
      </PanelSection>

      <PanelSection title="Numbers">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {UNITS.map((u) => {
              const active =
                u.patch.prefix === look.prefix &&
                u.patch.suffix === look.suffix &&
                u.patch.numberStyle === look.numberStyle;
              return (
                <Button
                  key={u.label}
                  size="sm"
                  variant={active ? 'primary' : undefined}
                  onClick={() => update(u.patch)}
                >
                  {u.label}
                </Button>
              );
            })}
          </div>
          <SegmentedControl
            ariaLabel="Number style"
            options={STYLES}
            value={look.numberStyle}
            onChange={(numberStyle) => update({ numberStyle })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Before">
              {(id) => (
                <TextInput
                  id={id}
                  value={look.prefix}
                  placeholder="₹, $"
                  onChange={(e) => update({ prefix: e.target.value })}
                />
              )}
            </Field>
            <Field label="After">
              {(id) => (
                <TextInput
                  id={id}
                  value={look.suffix}
                  placeholder=" Cr, %"
                  onChange={(e) => update({ suffix: e.target.value })}
                />
              )}
            </Field>
          </div>
          <Toggle
            label={
              treemap
                ? 'Numbers in the blocks'
                : pie
                  ? 'Shares on slices'
                  : score
                    ? 'Scores'
                    : 'Numbers on the chart'
            }
            checked={look.showValues}
            onChange={(showValues) => update({ showValues })}
          />
          {!pie && !counter && !table && !score && !verdict && !calendar && !rank && !map && (
            <Toggle
              label="Add up as it goes"
              checked={look.cumulative}
              onChange={(cumulative) => update({ cumulative })}
            />
          )}
          {!pie && look.cumulative && (
            <p className="text-xs text-neutral-500">
              Type each day&apos;s number: the chart shows the total so far (Day 2 = Day 1 + Day
              2…). With a movie per row, its days are added up along the row.
            </p>
          )}
          {!counter && !table && !verdict && !rank && (
            <Toggle
              label={
                race
                  ? 'Total in the corner'
                  : score
                    ? 'Overall score (the average)'
                    : 'Total under the title'
              }
              checked={look.showTotal}
              onChange={(showTotal) => update({ showTotal })}
            />
          )}
          {look.showTotal &&
            !pie &&
            !race &&
            !counter &&
            !table &&
            !verdict &&
            !rank &&
            !score &&
            colorsShown > 1 && (
              <div>
                <p className="mb-1.5 text-sm text-neutral-300">Totals for</p>
                <SegmentedControl
                  ariaLabel="Totals for"
                  options={[
                    {
                      value: 'colors',
                      label: 'Each color',
                      hint: across === 'columns' ? rowNames : columnNames,
                    },
                    {
                      value: 'items',
                      label: 'Each item',
                      hint: across === 'columns' ? columnNames : rowNames,
                    },
                  ]}
                  value={look.totalBy}
                  onChange={(totalBy) => update({ totalBy })}
                />
              </div>
            )}
          {(counter || (look.showTotal && !race && !table && !verdict && !rank)) && (
            <div>
              <p className="mb-1.5 text-sm text-neutral-300">
                {counter ? 'Digits in the video' : 'Total in the video'}
              </p>
              <SegmentedControl
                ariaLabel="Digits in the video"
                options={COUNT_STYLES}
                value={look.countStyle}
                onChange={(countStyle) => update({ countStyle })}
              />
              {!counter && look.countStyle === 'flip' && (
                <p className="mt-1 text-xs text-neutral-500">
                  The total is small, so it rolls; cards are for the counter and countdown.
                </p>
              )}
            </div>
          )}
          {look.type === 'race' && (
            <Toggle
              label="Place changes after each bar (▲2)"
              checked={look.showChange}
              onChange={(showChange) => update({ showChange })}
            />
          )}
          {table && (
            <>
              <Toggle
                label="Place changes (▲2, NEW)"
                checked={look.showChange}
                onChange={(showChange) => update({ showChange })}
              />
              {look.showChange && moments < 2 && (
                <p className="text-xs text-amber-400">
                  Add a second number column with last time&apos;s numbers (e.g. Last week) to
                  compare places.
                </p>
              )}
            </>
          )}
          {(look.type === 'bar' || look.type === 'column') && (
            <>
              <Toggle
                label="Change from the one before (▲ 12%)"
                checked={look.showChange}
                onChange={(showChange) => update({ showChange })}
              />
              {look.showChange && colorsShown > 1 && (
                <p className="text-xs text-amber-400">
                  Change shows when the chart has one color. Put the columns along the bottom, or
                  keep one number column.
                </p>
              )}
              {look.showChange && colorsShown === 1 && look.sort !== 'none' && (
                <p className="text-xs text-neutral-500">
                  Each is compared with the one before it in the order shown.
                </p>
              )}
            </>
          )}
        </div>
      </PanelSection>

      {!pie &&
        (!counter || ring) &&
        !table &&
        !versus &&
        !score &&
        !verdict &&
        !calendar &&
        !rank &&
        !map && (
          <PanelSection title={ring ? 'Target' : 'Target line'}>
            <div className="grid grid-cols-2 gap-2">
              <Field label="At">
                {(id) => (
                  <TextInput
                    id={id}
                    value={look.target}
                    placeholder="e.g. 100"
                    onChange={(e) => update({ target: e.target.value })}
                    className={cn(
                      look.target.trim() && parseValue(look.target) === null && 'border-red-500',
                    )}
                  />
                )}
              </Field>
              <Field label="Name">
                {(id) => (
                  <TextInput
                    id={id}
                    value={look.targetLabel}
                    maxLength={40}
                    placeholder="e.g. ₹100 Cr club"
                    onChange={(e) => update({ targetLabel: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <p className="mt-2 text-xs text-neutral-500">
              {ring
                ? 'The ring is full at this number. The name shows in the middle ("of ₹1,000 Cr club").'
                : 'A dashed line to compare with: a record, a club, a goal.'}
              {race && ' In a race it appears once the leader reaches it.'}
            </p>
          </PanelSection>
        )}

      {!counter && !versus && !score && !verdict && !calendar && !map && (
        <PanelSection title="Highlight">
          <div className="space-y-3">
            <select
              aria-label="Highlight one"
              value={categories.includes(look.highlight) ? look.highlight : ''}
              onChange={(e) => update({ highlight: e.target.value })}
              className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800/60 px-2 text-sm text-neutral-100 focus:border-brand-500 focus:outline-none"
            >
              <option value="">Nothing highlighted</option>
              {categories.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Field label="Note">
              {(id) => (
                <TextInput
                  id={id}
                  value={look.note}
                  maxLength={60}
                  placeholder="e.g. Biggest opening day"
                  onChange={(e) => update({ note: e.target.value })}
                />
              )}
            </Field>
            <p className="text-xs text-neutral-500">
              {look.highlight && categories.includes(look.highlight)
                ? look.type === 'line'
                  ? 'A line marks it, with the note on top.'
                  : pie || race || table
                    ? 'The rest turn gray; the note goes under the title.'
                    : 'The rest turn gray; the note sits by it.'
                : 'Pick one to keep in color and gray out the rest. A note without one goes under the title.'}
            </p>
          </div>
        </PanelSection>
      )}

      {!readsAsIs(look.type) && data.rows.length > 1 && moments > 1 && (
        <PanelSection title={treemap ? 'Blocks' : pie ? 'Slices' : 'Along the bottom'}>
          <SegmentedControl
            ariaLabel={treemap ? 'Blocks' : pie ? 'Slices' : 'Along the bottom'}
            options={[
              { value: 'rows', label: 'Rows', hint: rowNames },
              { value: 'columns', label: 'Columns', hint: columnNames },
            ]}
            value={across}
            onChange={(value) => update({ across: value })}
          />
          <p className="mt-2 text-xs text-neutral-500">
            {across === 'columns'
              ? `Each row is a color${data.rows.length > MAX_SERIES ? ` (the first ${MAX_SERIES})` : ''}.`
              : `Each number column is a color${moments > MAX_SERIES ? ` (the first ${MAX_SERIES})` : ''}.`}
            {pie &&
              (treemap
                ? ' Blocks use the first color only.'
                : ' A pie shows the first color only.')}
          </p>
        </PanelSection>
      )}

      {calendar && (
        <PanelSection title="Calendar">
          <Field label="First day (when the row names aren't dates)">
            {(id) => (
              <TextInput
                id={id}
                type="date"
                value={look.calendarStart}
                onChange={(e) => update({ calendarStart: e.target.value })}
              />
            )}
          </Field>
          <p className="mt-2 text-xs text-neutral-500">
            Each row is a day, in order. Empty: the first of this month.
          </p>
        </PanelSection>
      )}

      {score && (
        <PanelSection title="Score card">
          <ScoreControls />
        </PanelSection>
      )}

      {table && (
        <PanelSection title="Table">
          <p className="mb-1.5 text-sm text-neutral-300">Rows shown</p>
          <SegmentedControl
            ariaLabel="Rows shown"
            options={BARS_SHOWN}
            value={look.barsShown}
            onChange={(barsShown) => update({ barsShown })}
          />
        </PanelSection>
      )}

      {(look.type === 'column' || look.type === 'line') && (
        <PanelSection title="Notes on the chart">
          <GraphPins />
        </PanelSection>
      )}

      <PanelSection title="Video animation">
        <GrowControls />
      </PanelSection>

      <PanelSection title="Video captions">
        <GraphCaptions />
      </PanelSection>

      {(look.type === 'bar' || look.type === 'column') && colorsShown > 1 && (
        <PanelSection title="Several colors">
          <SegmentedControl
            ariaLabel="Several colors"
            options={MULTI}
            value={look.multi}
            onChange={(multi) => update({ multi })}
          />
          <p className="mt-2 text-xs text-neutral-500">
            {look.multi === 'stacked'
              ? 'Each color is a piece of one bar, e.g. India + Overseas = Worldwide. The number is the total.'
              : look.multi === 'behind'
                ? 'The first color in front, the second as a faint bar behind it to compare, e.g. this week vs last week.'
                : 'Each color is its own bar, next to the others.'}
          </p>
        </PanelSection>
      )}

      {look.type !== 'line' &&
        !pie &&
        !race &&
        !counter &&
        !score &&
        !verdict &&
        !calendar &&
        !rank &&
        !map && (
          <PanelSection title={table ? 'Ranking' : 'Order'}>
            <SegmentedControl
              ariaLabel="Order"
              options={SORTS}
              value={look.sort}
              onChange={(sort) => update({ sort })}
            />
          </PanelSection>
        )}
    </div>
  );
}

/** Score card: the best score, bars or stars, and the card's picture. */
function ScoreControls() {
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <SegmentedControl
        ariaLabel="Best score"
        options={SCORE_MAX}
        value={look.scoreMax}
        onChange={(scoreMax) => update({ scoreMax })}
      />
      <SegmentedControl
        ariaLabel="Scores as"
        options={SCORE_STYLES}
        value={look.scoreStyle}
        onChange={(scoreStyle) => update({ scoreStyle })}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={look.poster ? 'Change the card picture' : 'Add a card picture'}
          className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed border-neutral-700 text-neutral-500 hover:border-brand-500 hover:text-white [&_svg]:size-5"
        >
          {look.poster ? (
            <img src={look.poster} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus />
          )}
        </button>
        <p className="text-xs text-neutral-500">
          The card&apos;s picture, beside the overall score: a poster or a cover.
        </p>
      </div>
      {open && (
        <GraphPictureDialog
          heading="Card picture"
          hasPicture={!!look.poster}
          onPick={(poster) => update({ poster })}
          onRemove={() => update({ poster: '' })}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

/** A blurred, dimmed picture behind the chart (a poster), and how much of it shows. */
function BackgroundPicker() {
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={
            look.background ? 'Change the background picture' : 'Add a background picture'
          }
          className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed border-neutral-700 text-neutral-500 hover:border-brand-500 hover:text-white [&_svg]:size-5"
        >
          {look.background ? (
            <img src={look.background} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus />
          )}
        </button>
        <p className="text-xs text-neutral-500">
          {look.background
            ? 'Blurred and dimmed behind the chart, so the numbers stay easy to read.'
            : 'A poster behind the whole chart, blurred and dimmed. Search AniList or upload one.'}
        </p>
      </div>
      {look.background && (
        <Slider
          label="Picture shows through"
          value={Math.round(look.backgroundStrength * 100)}
          min={10}
          max={60}
          step={5}
          formatValue={(v) => `${v}%`}
          onChange={(v) => update({ backgroundStrength: v / 100 })}
        />
      )}
      {open && (
        <GraphPictureDialog
          heading="Background picture"
          hasPicture={!!look.background}
          onPick={(background) => update({ background })}
          onRemove={() => update({ background: '' })}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

/** "My style": keep this chart's look, or put the kept one on this chart. */
function MyStyle() {
  const look = useGraphStore((s) => s.look);
  const style = useGraphStore((s) => s.style);
  const same =
    !!style && (Object.keys(style) as Array<keyof typeof style>).every((k) => style[k] === look[k]);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          icon={<Save />}
          onClick={() => {
            useGraphStore.getState().saveStyle();
            useUiStore.getState().showToast('Kept as your style', 'success');
          }}
        >
          {style ? 'Keep this instead' : 'Keep this style'}
        </Button>
        <Button
          size="sm"
          variant="primary"
          icon={<Wand2 />}
          disabled={!style || same}
          onClick={() => useGraphStore.getState().applyStyle()}
        >
          Use my style
        </Button>
      </div>
      <p className="text-xs text-neutral-500">
        {same
          ? 'This chart already has your style.'
          : 'Keeps the size, dark or light, color, title font, background picture, sounds and source line, to put on any chart in one tap.'}
      </p>
    </div>
  );
}

/** Size, theme, color and title font. */
export function GraphLookPanel() {
  const look = useGraphStore((s) => s.look);
  const k = useGraphStore((s) => s.data.series.length);
  const update = useGraphStore((s) => s.updateLook);
  const pie = isShare(look.type);
  // Rank lines, like race bars, can each take a color or all share one.
  const race = isTimeline(look.type) || look.type === 'rank';
  const colors = THEMES[look.theme].series;
  const data = useGraphStore((s) => s.data);
  const hasPictures = data.rows.some((r) => r.picture) || !!look.poster;
  // One row whose picture is drawn beside the title (see drawChart).
  const titlePoster =
    !readsAsIs(look.type) &&
    stillAcross(data, look) === 'columns' &&
    data.rows.length === 1 &&
    !!data.rows[0]?.picture;
  const oneColor = race
    ? !look.colorEach
    : isSingle(look.type) ||
      look.type === 'table' ||
      look.type === 'score' ||
      look.type === 'calendar' ||
      look.type === 'map' ||
      (k === 1 && !pie && look.type !== 'versus');
  return (
    <div className="space-y-6">
      <PanelSection title="My style">
        <MyStyle />
      </PanelSection>
      <PanelSection title="Size">
        <SegmentedControl
          ariaLabel="Size"
          options={SHAPES}
          value={look.shape}
          onChange={(shape) => update({ shape })}
        />
      </PanelSection>
      <PanelSection title="Background">
        <SegmentedControl
          ariaLabel="Background"
          options={THEME_OPTIONS}
          value={look.theme}
          onChange={(theme) => update({ theme })}
        />
      </PanelSection>
      <PanelSection title="Color">
        {race && (
          <div className="mb-3">
            <Toggle
              label={look.type === 'rank' ? 'Each line its own color' : 'Each bar its own color'}
              checked={look.colorEach}
              onChange={(colorEach) => update({ colorEach })}
            />
            {look.colorEach && (
              <p className="text-xs text-neutral-500">
                The first 8 rows get colors that stay apart, also for color-blind readers; the rest
                are gray. Every bar has its name beside it.
              </p>
            )}
          </div>
        )}
        {oneColor ? (
          <div role="radiogroup" aria-label="Bar color" className="flex flex-wrap gap-2">
            {colors.map((c, i) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={look.color === i}
                aria-label={`Color ${i + 1}`}
                onClick={() => update({ color: i })}
                className={cn(
                  'size-8 rounded-full border border-white/15 transition-transform hover:scale-110',
                  look.color === i && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-neutral-900',
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        ) : race ? null : look.type === 'verdict' ? (
          <p className="text-xs text-neutral-500">
            Dots are green above break-even and red below it, each with its verdict written beside
            it.
          </p>
        ) : (
          <p className="text-xs text-neutral-500">
            {look.type === 'treemap' ? 'Blocks' : pie ? 'Slices' : 'Columns'} take colors in a fixed
            order chosen so they stay apart, also for color-blind readers.
          </p>
        )}
        {titlePoster && (
          <div className="mt-3">
            <Slider
              label="Poster size"
              value={look.posterSize}
              min={0.5}
              max={1.8}
              step={0.05}
              formatValue={(v) => `${Math.round(v * 100)}%`}
              onChange={(posterSize) => update({ posterSize })}
            />
            <p className="text-xs text-neutral-500">The picture beside the title.</p>
          </div>
        )}
        {hasPictures && (
          <div className="mt-3">
            <Toggle
              label="Colors from the pictures"
              checked={look.posterColors}
              onChange={(posterColors) => update({ posterColors })}
            />
            <p className="text-xs text-neutral-500">
              {look.posterColors
                ? 'Each one with a picture takes its main color, made bright enough to read. The rest keep the colors above. Two posters with the same color look alike: turn this off if that happens.'
                : 'Each bar, line, slice or block with a picture takes its color from it, so the chart matches the movies.'}
            </p>
          </div>
        )}
      </PanelSection>
      <PanelSection title="Background picture">
        <BackgroundPicker />
      </PanelSection>
      <PanelSection title="Title font">
        <FontPicker value={look.fontId} onChange={(fontId) => update({ fontId })} />
      </PanelSection>
    </div>
  );
}

const TABS = [
  { id: 'data', label: 'Data', icon: Table2 },
  { id: 'chart', label: 'Chart', icon: ChartColumn },
  { id: 'look', label: 'Look', icon: Palette },
] as const;
type Tab = (typeof TABS)[number]['id'];

function TabContent({ tab }: { tab: Tab }) {
  if (tab === 'data') return <GraphDataPanel />;
  if (tab === 'chart') return <GraphChartPanel />;
  return <GraphLookPanel />;
}

/** Sidebar (tablet/desktop) while the chart maker is open. */
export function GraphSidebar() {
  const [tab, setTab] = useState<Tab>('data');
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900/40 md:flex xl:w-96">
      <nav className="grid shrink-0 grid-cols-3 border-b border-neutral-800 p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium transition-colors',
              tab === id ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-neutral-200',
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <TabContent tab={tab} />
      </div>
    </aside>
  );
}

/** Phone: three tabs that open the panels under the chart. */
export function GraphMobilePanel() {
  const open = useUiStore((s) => s.mobilePanelOpen);
  const [tab, setTab] = useState<Tab>('data');
  const toggle = (id: Tab) => {
    if (open && tab === id) useUiStore.getState().closeMobilePanel();
    else {
      setTab(id);
      useUiStore.setState({ mobilePanelOpen: true });
    }
  };
  return (
    <div className="shrink-0 md:hidden">
      {open && (
        <div className="max-h-[50dvh] overflow-y-auto overscroll-contain border-t border-neutral-800 bg-neutral-900 p-4">
          <TabContent tab={tab} />
        </div>
      )}
      <nav className="grid grid-cols-3 border-t border-neutral-800 bg-neutral-950 px-1 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = open && tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(id)}
              className={cn(
                'flex flex-col items-center gap-1 py-2 text-xs font-medium transition-colors',
                active ? 'text-brand-400' : 'text-neutral-400 hover:text-neutral-200',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/** Row names the world map can't place, to fix in the Data tab. */
function MapNames() {
  const data = useGraphStore((s) => s.data);
  const [unplaced, setUnplaced] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    void unplacedNames(data).then((names) => alive && setUnplaced(names));
    return () => {
      alive = false;
    };
  }, [data]);
  return (
    <div className="space-y-2 text-xs">
      {unplaced.length > 0 ? (
        <p className="text-amber-400">
          Not found on the map: {unplaced.slice(0, 8).join(', ')}
          {unplaced.length > 8 ? ` and ${unplaced.length - 8} more` : ''}. They stay in the list;
          write the country name (e.g. Germany, not DE) to shade it.
        </p>
      ) : (
        <p className="text-neutral-500">Every name was found on the map.</p>
      )}
      <p className="text-neutral-500">
        One color, darker for bigger numbers. Small places (Singapore, Hong Kong, Bahrain) show as
        dots. Pick the color in the Look tab.
      </p>
    </div>
  );
}
