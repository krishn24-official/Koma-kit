import { ArrowLeft, CalendarDays, Download, ListChecks, Palette } from 'lucide-react';
import { useState } from 'react';
import { FontPicker } from '@/components/panels/FontPicker';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { useChartModel } from '@/hooks/useChartModel';
import { useChartStore } from '@/store/useChartStore';
import { useUiStore } from '@/store/useUiStore';
import { airingTime, airingWeekday, SEASONS, showTitle, type ShowKind } from '@/utils/animeSeason';
import { cn } from '@/utils/cn';
import { CHART_THEMES, chartHeading, chartSubheading, WEEKDAYS } from '@/utils/seasonChart';

const KINDS: ReadonlyArray<{ value: ShowKind; label: string }> = [
  { value: 'tv', label: 'TV' },
  { value: 'ona', label: 'Web (ONA)' },
  { value: 'short', label: 'Shorts' },
  { value: 'movie', label: 'Movies' },
  { value: 'special', label: 'Specials' },
];

const LIMITS = [
  { value: 20, label: 'Top 20' },
  { value: 30, label: 'Top 30' },
  { value: 50, label: 'Top 50' },
  { value: 0, label: 'All' },
] as const;

const VIEWS = [
  { value: 'weekday', label: 'By weekday' },
  { value: 'grid', label: 'Grid' },
] as const;

const ZONES = [
  { value: 'japan', label: 'Japan time' },
  { value: 'local', label: 'My time' },
] as const;

const SORTS = [
  { value: 'popularity', label: 'Popular' },
  { value: 'date', label: 'Start date' },
  { value: 'title', label: 'A–Z' },
] as const;

const LANGUAGES = [
  { value: 'english', label: 'English' },
  { value: 'romaji', label: 'Romaji' },
  { value: 'native', label: '日本語' },
] as const;

const THIS_YEAR = new Date().getFullYear();

/** Back to the editor, the season, and which shows go on the chart. */
export function ChartSeasonPanel() {
  const season = useChartStore((s) => s.season);
  const year = useChartStore((s) => s.year);
  const status = useChartStore((s) => s.status);
  const options = useChartStore((s) => s.options);
  const update = useChartStore((s) => s.update);
  const setSeason = useChartStore((s) => s.setSeason);

  const toggleKind = (kind: ShowKind) => {
    const kinds = options.kinds.includes(kind)
      ? options.kinds.filter((k) => k !== kind)
      : [...options.kinds, kind];
    update({ kinds });
  };

  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => useChartStore.getState().close()}>
        Back to single design
      </Button>
      <PanelSection title="Season">
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Season"
            options={SEASONS}
            value={season}
            onChange={(s) => setSeason(s, year)}
          />
          <NumberStepper
            label="Year"
            value={year}
            min={1990}
            max={THIS_YEAR + 2}
            onChange={(y) => setSeason(season, y)}
          />
          {status === 'loading' && (
            <p className="text-xs text-neutral-500">Loading from AniList…</p>
          )}
        </div>
      </PanelSection>
      <PanelSection title="Shows">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Kinds of show">
            {KINDS.map((kind) => {
              const on = options.kinds.includes(kind.value);
              return (
                <button
                  key={kind.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleKind(kind.value)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-sm transition-colors',
                    on
                      ? 'border-brand-500 bg-brand-500/15 text-white'
                      : 'border-neutral-700 text-neutral-400 hover:text-neutral-200',
                  )}
                >
                  {kind.label}
                </button>
              );
            })}
          </div>
          <SegmentedControl
            ariaLabel="How many shows"
            options={LIMITS}
            value={options.limit as (typeof LIMITS)[number]['value']}
            onChange={(limit) => update({ limit })}
          />
          <p className="text-xs text-neutral-500">The most popular on AniList go first.</p>
        </div>
      </PanelSection>
      <Button
        variant="primary"
        fullWidth
        icon={<Download />}
        disabled={status !== 'ready'}
        onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
      >
        Download chart
      </Button>
    </div>
  );
}

/** Layout, titles, heading, font and colors. */
export function ChartLookPanel() {
  const options = useChartStore((s) => s.options);
  const update = useChartStore((s) => s.update);
  const season = useChartStore((s) => s.season);
  const year = useChartStore((s) => s.year);
  const model = useChartModel();
  const count = model.sections.reduce((n, s) => n + s.shows.length, 0);

  return (
    <div className="space-y-6">
      <PanelSection title="Layout">
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Layout"
            options={VIEWS}
            value={options.view}
            onChange={(view) => update({ view })}
          />
          {options.view === 'weekday' ? (
            <SegmentedControl
              ariaLabel="Time zone"
              options={ZONES}
              value={options.zone}
              onChange={(zone) => update({ zone })}
            />
          ) : (
            <SegmentedControl
              ariaLabel="Order"
              options={SORTS}
              value={options.sort}
              onChange={(sort) => update({ sort })}
            />
          )}
          <Slider
            label="Covers per row"
            min={3}
            max={8}
            step={1}
            value={options.columns}
            onChange={(columns) => update({ columns })}
          />
        </div>
      </PanelSection>
      <PanelSection title="Text">
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Title language"
            options={LANGUAGES}
            value={options.language}
            onChange={(language) => update({ language })}
          />
          <Field label="Heading">
            {(id) => (
              <TextInput
                id={id}
                value={chartHeading(options, season, year)}
                onChange={(e) => update({ heading: e.target.value })}
              />
            )}
          </Field>
          <Field label="Line under it">
            {(id) => (
              <TextInput
                id={id}
                value={chartSubheading(options, count)}
                onChange={(e) => update({ subheading: e.target.value })}
              />
            )}
          </Field>
          <Toggle
            label="Studio under titles"
            checked={options.showStudio}
            onChange={(showStudio) => update({ showStudio })}
          />
          <Toggle
            label='"Data: AniList" at the bottom'
            checked={options.showCredit}
            onChange={(showCredit) => update({ showCredit })}
          />
        </div>
      </PanelSection>
      <PanelSection title="Heading font">
        <FontPicker value={options.fontId} onChange={(fontId) => update({ fontId })} />
      </PanelSection>
      <PanelSection title="Colors">
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2">
            {CHART_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() =>
                  update({ background: theme.background, text: theme.text, accent: theme.accent })
                }
                className="rounded-lg border border-neutral-700 p-2 text-xs hover:border-neutral-500"
                style={{ background: theme.background, color: theme.text }}
              >
                <span
                  className="mx-auto mb-1 block h-1.5 w-6 rounded-full"
                  style={{ background: theme.accent }}
                />
                {theme.label}
              </button>
            ))}
          </div>
          <ColorPicker
            label="Background"
            value={options.background}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(background) => update({ background })}
          />
          <ColorPicker
            label="Text"
            value={options.text}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(text) => update({ text })}
          />
          <ColorPicker
            label="Accent"
            value={options.accent}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(accent) => update({ accent })}
          />
        </div>
      </PanelSection>
    </div>
  );
}

/** Every show of the season (of the chosen kinds): untick one to take it off the chart. */
export function ChartShowsPanel() {
  const shows = useChartStore((s) => s.shows);
  const hidden = useChartStore((s) => s.hidden);
  const options = useChartStore((s) => s.options);
  const toggleHidden = useChartStore((s) => s.toggleHidden);
  const list = shows.filter((s) => options.kinds.includes(s.kind));
  const hide = new Set(hidden);
  // Which ones make the cut (the top N of those not hidden).
  const onChart = new Set(
    list
      .filter((s) => !hide.has(s.id))
      .slice(0, options.limit > 0 ? options.limit : undefined)
      .map((s) => s.id),
  );

  return (
    <PanelSection
      title={`Shows (${onChart.size} on the chart)`}
      action={
        hidden.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => useChartStore.getState().showAll()}>
            Show all
          </Button>
        )
      }
    >
      {list.length === 0 ? (
        <p className="text-sm text-neutral-500">No shows of the chosen kinds.</p>
      ) : (
        <ul className="space-y-1">
          {list.map((show) => {
            const day = airingWeekday(show, options.zone);
            const time = airingTime(show, options.zone);
            const isHidden = hide.has(show.id);
            return (
              <li key={show.id}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg p-1.5 hover:bg-neutral-800/60',
                    !onChart.has(show.id) && 'opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={!isHidden}
                    onChange={() => toggleHidden(show.id)}
                    className="size-4 shrink-0 accent-brand-500"
                  />
                  {show.coverSmall ? (
                    <img
                      src={show.coverSmall}
                      alt=""
                      // Same request as the chart's, so the cached copy can be drawn too.
                      crossOrigin="anonymous"
                      loading="lazy"
                      className="h-12 w-8 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <span className="h-12 w-8 shrink-0 rounded bg-neutral-800" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">
                      {showTitle(show, options.language)}
                    </span>
                    <span className="block text-xs text-neutral-500">
                      #{show.rank}
                      {day !== null && day >= 0 ? ` · ${WEEKDAYS[day]!.slice(0, 3)} ${time}` : ''}
                      {!isHidden && !onChart.has(show.id) ? ' · past the limit' : ''}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </PanelSection>
  );
}

/** Sidebar (tablet/desktop) while the chart is open. */
export function ChartSidebar() {
  const [tab, setTab] = useState<'season' | 'look' | 'shows'>('season');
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

const TABS = [
  { id: 'season', label: 'Season', icon: CalendarDays },
  { id: 'look', label: 'Look', icon: Palette },
  { id: 'shows', label: 'Shows', icon: ListChecks },
] as const;

function TabContent({ tab }: { tab: (typeof TABS)[number]['id'] }) {
  if (tab === 'season') return <ChartSeasonPanel />;
  if (tab === 'look') return <ChartLookPanel />;
  return <ChartShowsPanel />;
}

/** Phone: three tabs that open the panels under the preview. */
export function ChartMobilePanel() {
  const open = useUiStore((s) => s.mobilePanelOpen);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('season');
  const toggle = (id: typeof tab) => {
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

/** Entry point in the Templates tab. */
export function ChartEntrySection() {
  return (
    <PanelSection title="Season chart">
      <Button fullWidth icon={<CalendarDays />} onClick={() => useChartStore.getState().open()}>
        Make a season anime chart
      </Button>
    </PanelSection>
  );
}
