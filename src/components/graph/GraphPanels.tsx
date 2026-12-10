import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChartBar,
  ChartColumn,
  ChartLine,
  ChartPie,
  Circle,
  ClipboardPaste,
  Download,
  Palette,
  Plus,
  Table2,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { FontPicker } from '@/components/panels/FontPicker';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import {
  MAX_ROWS,
  MAX_SERIES,
  parsePasted,
  parseValue,
  THEMES,
  type GraphLook,
  type GraphType,
  type NumberStyle,
} from '@/utils/graph';

const TYPES: ReadonlyArray<{ value: GraphType; label: string; icon: LucideIcon }> = [
  { value: 'bar', label: 'Bars', icon: ChartBar },
  { value: 'column', label: 'Columns', icon: ChartColumn },
  { value: 'line', label: 'Line', icon: ChartLine },
  { value: 'pie', label: 'Pie', icon: ChartPie },
  { value: 'donut', label: 'Donut', icon: Circle },
];

const TYPE_HINT: Record<GraphType, string> = {
  bar: 'Best for rankings and long names, like top movies by collection.',
  column: 'Good for a few items or days side by side.',
  line: 'Shows change over time: days, weeks, episodes.',
  pie: 'Parts of a whole, from the first number column. Up to 8 slices; the rest become "Other".',
  donut: 'Parts of a whole with the total in the middle. Up to 8 slices.',
};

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

const SORTS = [
  { value: 'none', label: 'As typed' },
  { value: 'desc', label: 'High → low' },
  { value: 'asc', label: 'Low → high' },
] as const;

const SHAPES = [
  { value: 'square', label: 'Square', hint: '1:1' },
  { value: 'portrait', label: 'Tall', hint: '4:5' },
  { value: 'wide', label: 'Wide', hint: '16:9' },
] as const;

const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
] as const;

const ICON_BTN =
  'rounded p-1.5 text-neutral-400 hover:text-white disabled:opacity-30 [&_svg]:size-4';

/** Names and numbers: typed row by row, or pasted from a spreadsheet. */
export function GraphDataPanel() {
  const data = useGraphStore((s) => s.data);
  const store = useGraphStore.getState();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const k = data.series.length;
  const bad = (text: string) => text.trim() !== '' && parseValue(text) === null;

  const applyPasted = () => {
    const { rows, series } = parsePasted(pasted);
    if (rows.length === 0) {
      useUiStore
        .getState()
        .showToast('Nothing to use: paste one name and number per line', 'error');
      return;
    }
    store.replaceRows(rows, series);
    setPasted('');
    setPasteOpen(false);
    useUiStore.getState().showToast(`Added ${rows.length} rows`, 'success');
  };

  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => store.close()}>
        Back to single design
      </Button>

      <PanelSection title={k > 1 ? 'Number columns' : 'What the numbers are'}>
        <ul className="space-y-2">
          {data.series.map((name, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {k > 1 && (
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
                  placeholder="e.g. Views"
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
        {k < MAX_SERIES && (
          <Button fullWidth size="sm" icon={<Plus />} className="mt-2" onClick={store.addSeries}>
            Add a number column (compare)
          </Button>
        )}
        {k > 1 && (
          <p className="mt-2 text-xs text-neutral-500">
            Each column is a colored bar or line, e.g. two movies day by day.
          </p>
        )}
      </PanelSection>

      <PanelSection title={`Rows (${data.rows.length})`}>
        <ul className="space-y-2">
          {data.rows.map((row, i) => (
            <li key={row.id} className={cn(k > 1 && 'rounded-lg border border-neutral-800 p-2')}>
              <div className="flex items-center gap-1.5">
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
                  style={{ gridTemplateColumns: `repeat(${k}, minmax(0, 1fr))` }}
                >
                  {data.series.map((name, j) => (
                    <TextInput
                      key={j}
                      aria-label={`${name} for row ${i + 1}`}
                      value={row.values[j] ?? ''}
                      placeholder={name || `Column ${j + 1}`}
                      onChange={(e) => store.setValue(row.id, j, e.target.value)}
                      className={cn(bad(row.values[j] ?? '') && 'border-red-500')}
                    />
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
        </p>
      </PanelSection>

      <PanelSection title="Paste from a spreadsheet">
        {pasteOpen ? (
          <div className="space-y-2">
            <TextArea
              aria-label="Pasted rows"
              rows={6}
              value={pasted}
              placeholder={'Day 1\t52.5\nDay 2\t48.1\n\nor one per line:\nEpisode 1 1.2M'}
              onChange={(e) => setPasted(e.target.value)}
            />
            <p className="text-xs text-neutral-500">
              Copy cells from Google Sheets or Excel, or type a name and a number on each line. A
              first line without numbers names the columns. This replaces the rows above.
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
            <Button size="sm" icon={<ClipboardPaste />} onClick={() => setPasteOpen(true)}>
              Paste rows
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
          </div>
        )}
      </PanelSection>

      <Button
        variant="primary"
        fullWidth
        icon={<Download />}
        onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
      >
        Download chart
      </Button>
    </div>
  );
}

/** Chart type, titles, number format, order and value labels. */
export function GraphChartPanel() {
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  const pie = look.type === 'pie' || look.type === 'donut';
  return (
    <div className="space-y-6">
      <PanelSection title="Chart type">
        <div role="radiogroup" aria-label="Chart type" className="grid grid-cols-5 gap-1.5">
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
      </PanelSection>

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
            label={pie ? 'Shares on slices' : 'Numbers on the chart'}
            checked={look.showValues}
            onChange={(showValues) => update({ showValues })}
          />
        </div>
      </PanelSection>

      {look.type !== 'line' && !pie && (
        <PanelSection title="Order">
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

/** Size, theme, color and title font. */
export function GraphLookPanel() {
  const look = useGraphStore((s) => s.look);
  const k = useGraphStore((s) => s.data.series.length);
  const update = useGraphStore((s) => s.updateLook);
  const pie = look.type === 'pie' || look.type === 'donut';
  const colors = THEMES[look.theme].series;
  return (
    <div className="space-y-6">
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
        {k === 1 && !pie ? (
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
        ) : (
          <p className="text-xs text-neutral-500">
            {pie ? 'Slices' : 'Columns'} take colors in a fixed order chosen so they stay apart,
            also for color-blind readers.
          </p>
        )}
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
