import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  ImagePlus,
  ListOrdered,
  Palette,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FontPicker } from '@/components/panels/FontPicker';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { TIER_COLORS, TIER_PRESETS, useTierStore } from '@/store/useTierStore';
import { useUiStore } from '@/store/useUiStore';
import { searchAniList, type SearchKind, type SearchResult } from '@/utils/anilistSearch';
import { chartSeasonFor, fetchSeason, SEASONS } from '@/utils/animeSeason';
import { cn } from '@/utils/cn';
import { shrinkPicture } from '@/utils/tierList';

const KINDS = [
  { value: 'anime', label: 'Anime' },
  { value: 'character', label: 'Characters' },
  { value: 'manga', label: 'Manga' },
] as const satisfies ReadonlyArray<{ value: SearchKind; label: string }>;

const SHAPES = [
  { value: 'cover', label: 'Tall' },
  { value: 'square', label: 'Square' },
] as const;

/** Search AniList, add this season, or upload your own pictures. */
export function TierAddPanel() {
  const items = useTierStore((s) => s.items);
  const [kind, setKind] = useState<SearchKind>('anime');
  const [text, setText] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');
  const [seasonBusy, setSeasonBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const added = new Set(Object.values(items).flatMap((i) => (i.key ? [i.key] : [])));
  const season = chartSeasonFor();

  // Searches a moment after typing stops.
  useEffect(() => {
    if (!text.trim()) {
      setResults(null);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus('loading');
      searchAniList(text, kind, controller.signal)
        .then((found) => {
          setResults(found);
          setStatus('idle');
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setError(e instanceof Error ? e.message : 'Search failed');
          setStatus('error');
        });
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, kind]);

  const add = (r: SearchResult) =>
    useTierStore.getState().addItems([{ name: r.name, image: r.image, key: r.key }]);

  const addSeason = async () => {
    setSeasonBusy(true);
    try {
      const shows = await fetchSeason(season.season, season.year);
      const count = useTierStore.getState().addItems(
        shows
          .filter((s) => s.kind === 'tv' || s.kind === 'ona')
          .slice(0, 20)
          .flatMap((s) =>
            s.coverSmall
              ? [
                  {
                    name: s.title.english ?? s.title.romaji,
                    image: s.coverSmall,
                    key: `anime-${s.id}`,
                  },
                ]
              : [],
          ),
      );
      useUiStore.getState().showToast(`Added ${count} shows to Unranked`, 'success');
    } catch (e) {
      useUiStore
        .getState()
        .showToast(e instanceof Error ? e.message : "Couldn't load the season", 'error');
    } finally {
      setSeasonBusy(false);
    }
  };

  const upload = async (files: File[]) => {
    const pictures = files.filter((f) => f.type.startsWith('image/'));
    const made = await Promise.all(
      pictures.map(async (file) => {
        try {
          const blob = await shrinkPicture(file);
          return {
            name: file.name.replace(/\.[^.]+$/, ''),
            image: URL.createObjectURL(blob),
            blob,
          };
        } catch {
          return null;
        }
      }),
    );
    const ok = made.filter((m): m is NonNullable<typeof m> => m !== null);
    useTierStore.getState().addItems(ok);
    if (ok.length < files.length) {
      useUiStore.getState().showToast("Some files couldn't be opened as pictures", 'error');
    }
  };

  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => useTierStore.getState().close()}>
        Back to single design
      </Button>
      <PanelSection title="Search AniList">
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Search for"
            options={KINDS}
            value={kind}
            onChange={setKind}
          />
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-500" />
            <TextInput
              aria-label="Search"
              value={text}
              placeholder={kind === 'character' ? 'e.g. Frieren' : 'e.g. Frieren'}
              onChange={(e) => setText(e.target.value)}
              className="pl-9"
            />
          </div>
          {status === 'loading' && <p className="text-xs text-neutral-500">Searching…</p>}
          {status === 'error' && <p className="text-xs text-red-400">{error}</p>}
          {results && results.length === 0 && status === 'idle' && (
            <p className="text-xs text-neutral-500">Nothing found.</p>
          )}
          {results && results.length > 0 && (
            <ul className="grid grid-cols-4 gap-1.5" aria-label="Search results">
              {results.map((r) => {
                const isAdded = added.has(r.key);
                return (
                  <li key={r.key}>
                    <button
                      type="button"
                      onClick={() => add(r)}
                      disabled={isAdded}
                      title={r.name}
                      aria-label={`Add ${r.name}`}
                      className="group relative block aspect-[2/3] w-full overflow-hidden rounded bg-neutral-800"
                    >
                      <img
                        src={r.image}
                        alt=""
                        loading="lazy"
                        crossOrigin="anonymous"
                        className={cn('size-full object-cover', isAdded && 'opacity-40')}
                      />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-black/75 px-1 text-[10px] text-white">
                        {r.name}
                      </span>
                      <span
                        className={cn(
                          'absolute top-1 right-1 flex size-5 items-center justify-center rounded-full',
                          isAdded ? 'bg-emerald-500 text-white' : 'bg-black/70 text-white',
                        )}
                      >
                        {isAdded ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PanelSection>
      <PanelSection title="Quick start">
        <div className="space-y-2">
          <Button
            fullWidth
            icon={<Sparkles />}
            loading={seasonBusy}
            onClick={() => void addSeason()}
          >
            Add {SEASONS.find((s) => s.value === season.season)?.label} {season.year}&apos;s top 20
          </Button>
          <Button fullWidth icon={<ImagePlus />} onClick={() => inputRef.current?.click()}>
            Upload your own pictures
          </Button>
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            multiple
            onFiles={(f) => void upload(f)}
          />
        </div>
      </PanelSection>
      <Button
        variant="primary"
        fullWidth
        icon={<Download />}
        onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
      >
        Download tier list
      </Button>
    </div>
  );
}

/** Title, rows (labels, colors, order) and presets. */
export function TierRowsPanel() {
  const rows = useTierStore((s) => s.rows);
  const look = useTierStore((s) => s.look);
  const store = useTierStore.getState();
  return (
    <div className="space-y-6">
      <Field label="Title">
        {(id) => (
          <TextInput
            id={id}
            value={look.title}
            placeholder="No title"
            onChange={(e) => store.updateLook({ title: e.target.value })}
          />
        )}
      </Field>
      <PanelSection title="Rows">
        <ul className="space-y-2">
          {rows.map((row, i) => (
            <li key={row.id} className="flex items-center gap-1.5">
              <label
                className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border border-neutral-700"
                style={{ background: row.color }}
                title="Row color"
              >
                <input
                  type="color"
                  value={row.color}
                  onChange={(e) => store.updateRow(row.id, { color: e.target.value })}
                  aria-label={`Color of row ${row.label}`}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
              <TextInput
                aria-label={`Label of row ${i + 1}`}
                value={row.label}
                onChange={(e) => store.updateRow(row.id, { label: e.target.value })}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                aria-label={`Move ${row.label} up`}
                disabled={i === 0}
                onClick={() => store.moveRow(row.id, -1)}
                className="rounded p-1.5 text-neutral-400 hover:text-white disabled:opacity-30"
              >
                <ArrowUp className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`Move ${row.label} down`}
                disabled={i === rows.length - 1}
                onClick={() => store.moveRow(row.id, 1)}
                className="rounded p-1.5 text-neutral-400 hover:text-white disabled:opacity-30"
              >
                <ArrowDown className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`Remove row ${row.label}`}
                disabled={rows.length <= 1}
                onClick={() => store.removeRow(row.id)}
                className="rounded p-1.5 text-neutral-400 hover:text-red-400 disabled:opacity-30"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <Button fullWidth size="sm" icon={<Plus />} className="mt-3" onClick={store.addRow}>
          Add row
        </Button>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {TIER_COLORS.map((color) => (
            <span
              key={color}
              className="size-4 rounded-sm"
              style={{ background: color }}
              aria-hidden
            />
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Ready-made rows">
        <div className="grid grid-cols-3 gap-2">
          {TIER_PRESETS.map((p) => (
            <Button key={p.id} size="sm" onClick={() => store.applyPreset(p.id)}>
              {p.label}
            </Button>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-500">Pictures keep their row number.</p>
      </PanelSection>
      <PanelSection title="Start over">
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={store.unrankAll}>
            Unrank all
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              if (window.confirm('Remove every picture from the tier list?')) store.clearAll();
            }}
          >
            Remove all
          </Button>
        </div>
      </PanelSection>
    </div>
  );
}

/** Picture shape and size, names, colors and font. */
export function TierLookPanel() {
  const look = useTierStore((s) => s.look);
  const update = useTierStore((s) => s.updateLook);
  return (
    <div className="space-y-6">
      <PanelSection title="Pictures">
        <div className="space-y-3">
          <SegmentedControl
            ariaLabel="Picture shape"
            options={SHAPES}
            value={look.shape}
            onChange={(shape) => update({ shape })}
          />
          <Slider
            label="Pictures per row"
            min={4}
            max={12}
            step={1}
            value={look.perRow}
            onChange={(perRow) => update({ perRow })}
          />
          <Toggle
            label="Names on pictures"
            checked={look.showNames}
            onChange={(showNames) => update({ showNames })}
          />
        </div>
      </PanelSection>
      <PanelSection title="Label font">
        <FontPicker value={look.fontId} onChange={(fontId) => update({ fontId })} />
      </PanelSection>
      <PanelSection title="Colors">
        <div className="space-y-3">
          <ColorPicker
            label="Background"
            value={look.background}
            swatches={['#1a1a1d', '#000000', '#ffffff', '#0b1d33', '#2b1a33', '#f6f1e7']}
            onChange={(background) => update({ background })}
          />
          <ColorPicker
            label="Title"
            value={look.text}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(text) => update({ text })}
          />
        </div>
      </PanelSection>
    </div>
  );
}

const TABS = [
  { id: 'add', label: 'Add', icon: Plus },
  { id: 'rows', label: 'Rows', icon: ListOrdered },
  { id: 'look', label: 'Look', icon: Palette },
] as const;
type Tab = (typeof TABS)[number]['id'];

function TabContent({ tab }: { tab: Tab }) {
  if (tab === 'add') return <TierAddPanel />;
  if (tab === 'rows') return <TierRowsPanel />;
  return <TierLookPanel />;
}

/** Sidebar (tablet/desktop) while the tier list is open. */
export function TierSidebar() {
  const [tab, setTab] = useState<Tab>('add');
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

/** Phone: three tabs that open the panels under the board. */
export function TierMobilePanel() {
  const open = useUiStore((s) => s.mobilePanelOpen);
  const [tab, setTab] = useState<Tab>('add');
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

/** Entry point in the Templates tab. */
export function TierEntrySection() {
  return (
    <PanelSection title="Tier list">
      <Button fullWidth icon={<ListOrdered />} onClick={() => useTierStore.getState().open()}>
        Make a tier list
      </Button>
    </PanelSection>
  );
}
