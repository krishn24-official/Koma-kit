import {
  ArrowLeft,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Layers,
  Music,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { IconButton } from '@/components/ui/IconButton';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { flipDuration } from '@/utils/flipbook';
import { formatTime } from '@/utils/timeline';
import { MAX_PAGES, useFlipbookStore } from '@/store/useFlipbookStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { FlipbookSoundPanel } from './FlipbookSoundPanel';
import { FlipbookSources } from './FlipbookWorkspace';

const PAPERS = [
  { value: 'white', label: 'White' },
  { value: 'cream', label: 'Cream' },
] as const;

const SHAPES = [
  { value: 'fit', label: 'Fit' },
  { value: '9:16', label: '9:16' },
  { value: '1:1', label: '1:1' },
  { value: '4:5', label: '4:5' },
  { value: '16:9', label: '16:9' },
] as const;

const DESKS = ['#3b2f2a', '#1f2937', '#0a0a0a', '#7c5a3a', '#e7e1d6', '#14532d', '#1e3a8a'];

/** Back to the editor, where the pages come from, and the pages in order. */
export function FlipbookPagesPanel() {
  const pages = useFlipbookStore((s) => s.pages);
  const selectedId = useFlipbookStore((s) => s.selectedId);
  const video = useFlipbookStore((s) => s.video);
  const view = useFlipbookStore((s) => s.view);
  const { select, movePage, removePage, clearPages, setView } = useFlipbookStore.getState();
  const selected = pages.findIndex((p) => p.id === selectedId);

  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => useFlipbookStore.getState().close()}>
        Back to single design
      </Button>
      <PanelSection title="Pages from">
        <div className="space-y-2">
          <FlipbookSources compact />
          {video && view === 'book' && (
            <Button fullWidth icon={<Film />} onClick={() => setView('video')}>
              Use more of the video
            </Button>
          )}
        </div>
      </PanelSection>
      {pages.length > 0 && (
        <PanelSection
          title={`Pages (${pages.length}${pages.length >= MAX_PAGES ? ', most' : ''})`}
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (window.confirm('Remove every page from the flipbook?')) clearPages();
              }}
            >
              Remove all
            </Button>
          }
        >
          {selected >= 0 ? (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-neutral-800/60 p-2">
              <span className="min-w-0 flex-1 text-sm text-neutral-300">Page {selected + 1}</span>
              <IconButton
                label="Move earlier"
                icon={<ChevronLeft />}
                disabled={selected === 0}
                onClick={() => movePage(selectedId!, -1)}
              />
              <IconButton
                label="Move later"
                icon={<ChevronRight />}
                disabled={selected === pages.length - 1}
                onClick={() => movePage(selectedId!, 1)}
              />
              <IconButton
                label="Delete page"
                icon={<Trash2 />}
                onClick={() => removePage(selectedId!)}
              />
            </div>
          ) : (
            <p className="mb-3 text-xs text-neutral-500">Tap a page to move or delete it.</p>
          )}
          <ul className="grid max-h-80 grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain pr-1">
            {pages.map((page, i) => (
              <li key={page.id}>
                <button
                  type="button"
                  aria-pressed={page.id === selectedId}
                  aria-label={`Page ${i + 1}`}
                  onClick={() => select(page.id === selectedId ? null : page.id)}
                  className={cn(
                    'relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-neutral-800',
                    page.id === selectedId ? 'border-brand-500' : 'border-transparent',
                  )}
                >
                  <img src={page.url} alt="" loading="lazy" className="size-full object-cover" />
                  <span className="absolute right-0.5 bottom-0.5 rounded bg-black/70 px-1 text-[10px] text-white">
                    {i + 1}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </PanelSection>
      )}
      {pages.length > 0 && (
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
        >
          Make flipbook video
        </Button>
      )}
    </div>
  );
}

/** How the book flips and looks. */
export function FlipbookLookPanel() {
  const options = useFlipbookStore((s) => s.options);
  const update = useFlipbookStore((s) => s.updateOptions);
  const pages = useFlipbookStore((s) => s.pages.length);
  return (
    <PanelSection title="Flip">
      <div className="space-y-4">
        <div>
          <Slider
            label="Flip speed"
            min={2}
            max={30}
            step={1}
            value={options.speed}
            onChange={(speed) => update({ speed })}
            formatValue={(v) => `${v} pages/s`}
          />
          <p className="mt-1.5 text-xs text-neutral-500">
            {pages > 0
              ? `${pages} pages flip in ${formatTime(flipDuration(pages, options.speed))}. `
              : ''}
            {options.speed === options.perSecond
              ? 'Same pace as the video.'
              : options.speed < options.perSecond
                ? 'Slower than the video.'
                : 'Faster than the video.'}{' '}
            {options.speed !== options.perSecond && (
              <button
                type="button"
                className="text-brand-400 underline-offset-2 hover:underline"
                onClick={() => update({ speed: options.perSecond })}
              >
                Match the video
              </button>
            )}
          </p>
        </div>
        <div>
          <p className="mb-2 text-sm text-neutral-300">Paper</p>
          <SegmentedControl
            ariaLabel="Paper"
            options={PAPERS}
            value={options.paper}
            onChange={(paper) => update({ paper })}
          />
        </div>
        <Toggle
          label="Page numbers"
          checked={options.numbers}
          onChange={(numbers) => update({ numbers })}
        />
        <ColorPicker
          label="Desk"
          value={options.desk}
          swatches={DESKS}
          onChange={(desk) => update({ desk })}
        />
        <div>
          <p className="mb-2 text-sm text-neutral-300">Video shape</p>
          <SegmentedControl
            ariaLabel="Video shape"
            options={SHAPES}
            value={options.shape}
            onChange={(shape) => update({ shape })}
          />
        </div>
      </div>
    </PanelSection>
  );
}

/** Sidebar (tablet/desktop) while the flipbook maker is open. */
export function FlipbookSidebar() {
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900/40 md:flex xl:w-96">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        <FlipbookPagesPanel />
        <FlipbookLookPanel />
        <FlipbookSoundPanel />
      </div>
    </aside>
  );
}

type Tab = 'pages' | 'look' | 'sound';
const TABS = [
  { id: 'pages', label: 'Pages', icon: Layers },
  { id: 'look', label: 'Flip', icon: BookOpenText },
  { id: 'sound', label: 'Sound', icon: Music },
] as const;

/** Phone: two tabs that open the panels under the preview. */
export function FlipbookMobilePanel() {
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
        <div className="max-h-[45dvh] overflow-y-auto overscroll-contain border-t border-neutral-800 bg-neutral-900 p-4">
          {tab === 'pages' ? (
            <FlipbookPagesPanel />
          ) : tab === 'look' ? (
            <FlipbookLookPanel />
          ) : (
            <FlipbookSoundPanel />
          )}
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
