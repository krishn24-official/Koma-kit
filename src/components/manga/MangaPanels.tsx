import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Clapperboard,
  Download,
  Files,
  Play,
  Plus,
  ScanSearch,
  SquareDashed,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { useMangaStore, type MangaShape } from '@/store/useMangaStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { buildShots, shotsDuration, videoPages } from '@/utils/mangaVideo';
import { formatTime } from '@/utils/timeline';
import { MANGA_ACCEPT } from './MangaWorkspace';

const DIRECTIONS = [
  { value: 'rtl', label: 'Right to left', hint: 'Manga' },
  { value: 'ltr', label: 'Left to right', hint: 'Comics, webtoons' },
] as const;

export const MANGA_SHAPES = [
  { value: '9:16', label: '9:16', hint: 'Reels, TikTok' },
  { value: '4:5', label: '4:5', hint: 'Feed' },
  { value: '1:1', label: '1:1' },
  { value: '16:9', label: '16:9', hint: 'YouTube, X' },
] as const satisfies ReadonlyArray<{ value: MangaShape; label: string; hint?: string }>;

/** Add pages, pick which go in, change their order. */
export function MangaPagesPanel() {
  const pages = useMangaStore((s) => s.pages);
  const currentId = useMangaStore((s) => s.currentId);
  const inputRef = useRef<HTMLInputElement>(null);
  const store = useMangaStore.getState();
  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={store.close}>
        Back to single design
      </Button>
      <div className="space-y-2">
        <Button
          variant="primary"
          fullWidth
          icon={<Plus />}
          onClick={() => inputRef.current?.click()}
        >
          Add pages or a PDF
        </Button>
        <p className="text-xs text-neutral-500">
          Pictures are put in file-name order (page 01, 02…). Up to 60 pages per PDF.
        </p>
        <HiddenFileInput
          ref={inputRef}
          accept={MANGA_ACCEPT}
          multiple
          onFiles={(f) => void store.addFiles(f)}
        />
      </div>
      {pages.length > 0 && (
        <PanelSection title={`Pages (${pages.length})`}>
          <ul className="space-y-1.5">
            {pages.map((page, i) => (
              <li
                key={page.id}
                className={cn(
                  'flex items-center gap-2 rounded-lg p-1.5',
                  page.id === currentId ? 'bg-neutral-800' : 'hover:bg-neutral-800/50',
                )}
              >
                <button
                  type="button"
                  onClick={() => store.setCurrent(page.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <img
                    src={page.url}
                    alt=""
                    className={cn(
                      'h-12 w-9 shrink-0 rounded-sm bg-white object-cover',
                      !page.include && 'opacity-30',
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">
                      {i + 1}. {page.name}
                    </span>
                    <span className="text-xs text-neutral-500">
                      {page.detecting
                        ? 'Finding panels…'
                        : `${page.panels.length} ${page.panels.length === 1 ? 'panel' : 'panels'}`}
                    </span>
                  </span>
                </button>
                <input
                  type="checkbox"
                  checked={page.include}
                  onChange={(e) => store.updatePage(page.id, { include: e.target.checked })}
                  aria-label={`Use page ${i + 1}`}
                  title="Use this page"
                  className="size-4 accent-brand-500"
                />
                <button
                  type="button"
                  aria-label={`Move page ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => store.movePage(page.id, -1)}
                  className="rounded p-1 text-neutral-400 hover:text-white disabled:opacity-30"
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Move page ${i + 1} down`}
                  disabled={i === pages.length - 1}
                  onClick={() => store.movePage(page.id, 1)}
                  className="rounded p-1 text-neutral-400 hover:text-white disabled:opacity-30"
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove page ${i + 1}`}
                  onClick={() => store.removePage(page.id)}
                  className="rounded p-1 text-neutral-400 hover:text-red-400"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="danger"
            fullWidth
            className="mt-3"
            onClick={() => {
              if (window.confirm('Remove all pages?')) store.clearPages();
            }}
          >
            Remove all pages
          </Button>
        </PanelSection>
      )}
    </div>
  );
}

/** Reading order, finding panels again, adding and deleting boxes. */
export function MangaBoxesPanel() {
  const direction = useMangaStore((s) => s.direction);
  const selected = useMangaStore((s) => s.selected);
  const hasPages = useMangaStore((s) => s.pages.length > 0);
  const store = useMangaStore.getState();
  return (
    <div className="space-y-6">
      <PanelSection title="Reading order">
        <SegmentedControl
          ariaLabel="Reading order"
          options={DIRECTIONS}
          value={direction}
          onChange={store.setDirection}
        />
      </PanelSection>
      <PanelSection title="Panel boxes">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              icon={<ScanSearch />}
              disabled={!hasPages}
              onClick={() => void store.detect('current')}
            >
              Find again
            </Button>
            <Button
              size="sm"
              icon={<Files />}
              disabled={!hasPages}
              onClick={() => {
                if (
                  window.confirm('Find the panels again on every page? Your box changes are lost.')
                )
                  void store.detect('all');
              }}
            >
              All pages
            </Button>
          </div>
          <Button
            size="sm"
            fullWidth
            icon={<SquareDashed />}
            disabled={!hasPages}
            onClick={store.addPanel}
          >
            Add a box
          </Button>
          <Button
            size="sm"
            fullWidth
            variant="danger"
            icon={<Trash2 />}
            disabled={selected === null}
            onClick={store.removeSelectedPanel}
          >
            Delete the picked box
          </Button>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-4 text-xs leading-relaxed text-neutral-400">
          <li>Drag a box to move it; drag its corners to resize.</li>
          <li>Drag across an empty part of the page to draw a new box.</li>
          <li>Numbers show the order; it follows the reading order by itself.</li>
          <li>
            A speech bubble crossing the gap between two panels can join them: draw the two boxes
            yourself.
          </li>
        </ul>
      </PanelSection>
    </div>
  );
}

/** Video shape and timing, preview, download. */
export function MangaVideoPanel() {
  const options = useMangaStore((s) => s.options);
  const pages = useMangaStore((s) => s.pages);
  const store = useMangaStore.getState();
  const included = videoPages(pages);
  const duration = shotsDuration(buildShots(included, options));
  const panels = included.reduce((n, p) => n + p.panels.length, 0);
  return (
    <div className="space-y-6">
      <PanelSection title="Video shape">
        <SegmentedControl
          ariaLabel="Video shape"
          options={MANGA_SHAPES}
          value={options.shape}
          onChange={(shape) => store.updateOptions({ shape })}
        />
      </PanelSection>
      <PanelSection title="Timing">
        <div className="space-y-3">
          <Slider
            label="Seconds on each panel"
            min={0.8}
            max={4}
            step={0.1}
            value={options.hold}
            formatValue={(v) => `${v.toFixed(1)} s`}
            onChange={(hold) => store.updateOptions({ hold })}
          />
          <Toggle
            label="Show the whole page first"
            checked={options.showPage}
            onChange={(showPage) => store.updateOptions({ showPage })}
          />
          <Toggle
            label="Darken around the panel"
            checked={options.dim}
            onChange={(dim) => store.updateOptions({ dim })}
          />
          <p className="text-xs text-neutral-400">
            {included.length} {included.length === 1 ? 'page' : 'pages'} · {panels}{' '}
            {panels === 1 ? 'panel' : 'panels'} · {formatTime(duration)} long
          </p>
        </div>
      </PanelSection>
      <div className="space-y-2">
        <Button
          fullWidth
          icon={<Play />}
          disabled={included.length === 0}
          onClick={() => store.setPreviewing(true)}
        >
          Preview
        </Button>
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          disabled={included.length === 0}
          onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
        >
          Download video or panels
        </Button>
      </div>
    </div>
  );
}

const TABS = [
  { id: 'pages', label: 'Pages', icon: BookOpen },
  { id: 'boxes', label: 'Panels', icon: SquareDashed },
  { id: 'video', label: 'Video', icon: Clapperboard },
] as const;
type Tab = (typeof TABS)[number]['id'];

function TabContent({ tab }: { tab: Tab }) {
  if (tab === 'pages') return <MangaPagesPanel />;
  if (tab === 'boxes') return <MangaBoxesPanel />;
  return <MangaVideoPanel />;
}

/** Sidebar (tablet/desktop) while the manga tool is open. */
export function MangaSidebar() {
  const [tab, setTab] = useState<Tab>('pages');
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

/** Phone: three tabs that open the panels under the page. */
export function MangaMobilePanel() {
  const open = useUiStore((s) => s.mobilePanelOpen);
  const [tab, setTab] = useState<Tab>('pages');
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
export function MangaEntrySection() {
  return (
    <PanelSection title="Manga pages">
      <Button fullWidth icon={<BookOpen />} onClick={() => useMangaStore.getState().open()}>
        Manga page to video
      </Button>
      <p className="mt-2 text-xs text-neutral-500">
        Finds the panels on a page (or PDF) and moves through them like a reader. Or cut a page into
        its panels.
      </p>
    </PanelSection>
  );
}
