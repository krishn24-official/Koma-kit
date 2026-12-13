import {
  HardDrive,
  Languages,
  History,
  ArrowRight,
  FilePlus2,
  ImagePlus,
  LayoutTemplate,
  Search,
  Star,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { CATEGORIES, TOOLS, toolById, toolsIn, type Tool } from '@/constants/tools';
import { lastDesignRestored, listVersions } from '@/store/autosave';
import { restorePostSet } from '@/store/usePostSetStore';
import { droppedKind, openChartFile } from '@/store/fileOpening';
import { openEditor, pickPicturesForNewDesign, startNewDesign } from '@/store/navigation';
import { useEditorStore } from '@/store/useEditorStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { useGraphStore } from '@/store/useGraphStore';
import { openTool, showHomeView, useToolNavStore } from '@/store/useToolNavStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { LANGUAGES, t as tNow, useLangStore, useT } from '@/i18n';
import { NavSidebar } from './NavSidebar';
import { findTools } from '@/utils/findTools';

const hasContent = (): boolean => {
  const s = useEditorStore.getState();
  return Object.keys(s.cells).length > 0 || s.elements.length > 0;
};

/** Someone coming back to a design they were making goes straight to it, not to Home. */
export function useSkipHomeForLastDesign(): void {
  useEffect(() => {
    void lastDesignRestored.then(async () => {
      await restorePostSet();
      if (hasContent()) useUiStore.getState().setHome(false);
    });
  }, []);
}

/** The three ways to start a design are shown big at the top of Home, not again below. */
const START_IDS = ['from-pictures', 'from-template', 'blank'];

/**
 * The start page: the side menu (computers) beside Home, All tools, Recent or Favorites.
 * Home: carry on with the design, start a new one, or open one of the tools.
 */
export function HomeScreen() {
  const t = useT();
  const view = useToolNavStore((s) => s.view);

  // Files dropped on Home: a template file, a chart file, or pictures and clips.
  const [dragging, setDragging] = useState(false);
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
  const { uploadMany } = useMediaUpload();
  const onDrop = async (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    const of = (kind: ReturnType<typeof droppedKind>) =>
      files.filter((f) => droppedKind(f) === kind);
    const [templates, charts, media] = [of('template'), of('chart'), of('media')];
    if (templates.length > 0) {
      for (const file of templates) await useTemplatesStore.getState().importFile(file);
      openEditor('templates');
    } else if (charts.length > 0) {
      useUiStore.getState().setHome(false);
      // The kept charts are read first, so the opened one goes on top of them.
      await useGraphStore.getState().open();
      for (const file of charts) await openChartFile(file);
    } else if (media.length > 0) {
      startNewDesign(() => {
        openEditor('layout');
        void uploadMany(media);
      });
    } else {
      useUiStore
        .getState()
        .showToast(tNow('Drop pictures, clips, a .komakit template or a chart file'), 'info');
    }
  };

  return (
    <>
      <aside className="hidden w-72 shrink-0 overflow-y-auto overscroll-contain border-r border-neutral-800 lg:block">
        <NavSidebar />
      </aside>
      <main
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setDragging(true);
        }}
        onDragLeave={(e) => {
          // Only when leaving Home itself, not when moving between its parts.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => void onDrop(e)}
      >
        {dragging && (
          <div className="pointer-events-none fixed inset-0 z-30 m-3 flex items-center justify-center rounded-3xl border-2 border-dashed border-brand-500 bg-neutral-950/85">
            <p className="max-w-xs text-center text-sm text-white">
              <span className="block text-base font-semibold">{t('Drop to open')}</span>
              {t(
                'Pictures and clips start a design; .komakit templates and chart files open where they belong.',
              )}
            </p>
          </div>
        )}
        <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10">
          {view === 'all' ? (
            <AllToolsView />
          ) : view === 'recent' ? (
            <RecentView />
          ) : view === 'favorites' ? (
            <FavoritesView />
          ) : (
            <HomeView />
          )}
        </div>
      </main>
    </>
  );
}

function HomeView() {
  const t = useT();
  const started = useEditorStore((s) => Object.keys(s.cells).length > 0 || s.elements.length > 0);
  const favorites = useToolNavStore((s) => s.favorites);
  const recent = useToolNavStore((s) => s.recent);
  const favoriteTools = favorites.map(toolById).filter((tool): tool is Tool => Boolean(tool));
  const recentTools = recent
    .map(toolById)
    .filter((tool): tool is Tool => Boolean(tool))
    .slice(0, 4);

  // Earlier versions of the design (a link shows once there are some).
  const [hasVersions, setHasVersions] = useState(false);
  useEffect(() => {
    void listVersions()
      .then((list) => setHasVersions(list.length > 0))
      .catch(() => undefined);
  }, []);

  return (
    <>
      <h1 className="text-2xl leading-tight font-bold text-white sm:text-3xl">
        {t('What are you making?')}
      </h1>
      <p className="mt-1 text-sm text-neutral-400">
        {t('Free, no sign-up, no watermark. Your pictures never leave your device.')}
      </p>
      <SearchBar />

      <SectionTitle>{t('Post design')}</SectionTitle>
      {started && (
        <button
          type="button"
          onClick={() => openEditor()}
          className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-brand-500 p-4 text-left text-white shadow-lg shadow-brand-500/20 transition-colors hover:bg-brand-400"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('Continue my design')}</span>
            <span className="block text-sm text-white/80">{t('Right where you left it')}</span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden />
        </button>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <StartCard
          icon={ImagePlus}
          title={t('From my pictures')}
          text={t('Pick pictures or videos, they fill the boxes')}
          primary={!started}
          onClick={() => startNewDesign(pickPicturesForNewDesign)}
        />
        <StartCard
          icon={LayoutTemplate}
          title={t('From a template')}
          text={t('Ready-made layouts, add your pictures')}
          onClick={() => startNewDesign(() => openEditor('templates'))}
        />
        <StartCard
          icon={FilePlus2}
          title={t('Blank')}
          text={t('An empty 2×2 grid to build on')}
          onClick={() => startNewDesign(() => openEditor('layout'))}
        />
      </div>
      {hasVersions && (
        <button
          type="button"
          onClick={() => useUiStore.getState().setVersions(true)}
          className="mt-3 flex items-center gap-2 text-sm text-neutral-400 underline-offset-4 hover:text-white hover:underline"
        >
          <History className="size-4" aria-hidden />
          {t('Earlier versions of my design')}
        </button>
      )}

      {favoriteTools.length > 0 && (
        <>
          <SectionTitle>{t('Favorites')}</SectionTitle>
          <ToolGrid tools={favoriteTools} />
        </>
      )}
      {recentTools.length > 0 && (
        <>
          <SectionTitle more={{ label: t('See all'), onClick: () => showHomeView('recent') }}>
            {t('Recently used')}
          </SectionTitle>
          <ToolGrid tools={recentTools} />
        </>
      )}

      {CATEGORIES.map((category) => {
        const tools = toolsIn(category.id).filter((tool) => !START_IDS.includes(tool.id));
        if (tools.length === 0) return null;
        return (
          <section key={category.id}>
            <CategoryTitle id={category.id} />
            <ToolGrid tools={tools} />
          </section>
        );
      })}

      <button
        type="button"
        onClick={() => useUiStore.getState().setStorage(true)}
        className="mt-8 flex items-center gap-2 text-sm text-neutral-400 underline-offset-4 hover:text-white hover:underline"
      >
        <HardDrive className="size-4" aria-hidden />
        {t('Storage on this device')}
      </button>
      <LanguageSwitch />
    </>
  );
}

/** Every tool by category, with a box to narrow them down. */
function AllToolsView() {
  const t = useT();
  const [query, setQuery] = useState('');
  const found = useMemo(() => (query.trim() ? findTools(query) : null), [query]);
  return (
    <>
      <h1 className="text-2xl leading-tight font-bold text-white sm:text-3xl">{t('All tools')}</h1>
      <p className="mt-1 text-sm text-neutral-400">
        {t('{count} tools, all free and on your device', { count: TOOLS.length })}
      </p>
      <label className="mt-5 flex items-center gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 px-3 focus-within:border-brand-500">
        <Search className="size-4 shrink-0 text-neutral-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Search tools, e.g. GIF, sticker, PDF')}
          aria-label={t('Search tools')}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none"
        />
      </label>
      {found ? (
        found.length > 0 ? (
          <div className="mt-5">
            <ToolGrid tools={found} />
          </div>
        ) : (
          <p className="mt-8 text-center text-sm text-neutral-400">
            {t('No tool matches "{query}"', { query })}
          </p>
        )
      ) : (
        CATEGORIES.map((category) => (
          <section key={category.id}>
            <CategoryTitle id={category.id} />
            <ToolGrid tools={toolsIn(category.id)} />
          </section>
        ))
      )}
    </>
  );
}

function RecentView() {
  const t = useT();
  const recent = useToolNavStore((s) => s.recent);
  const tools = recent.map(toolById).filter((tool): tool is Tool => Boolean(tool));
  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl leading-tight font-bold text-white sm:text-3xl">{t('Recent')}</h1>
        {tools.length > 0 && (
          <button
            type="button"
            onClick={() => useToolNavStore.getState().clearRecent()}
            className="text-sm text-neutral-400 underline-offset-4 hover:text-white hover:underline"
          >
            {t('Clear')}
          </button>
        )}
      </div>
      <p className="mt-1 mb-5 text-sm text-neutral-400">
        {t('The tools you opened last, on this device')}
      </p>
      {tools.length > 0 ? (
        <ToolGrid tools={tools} />
      ) : (
        <EmptyState text={t('Tools you open show up here, so you can get back to them quickly.')} />
      )}
    </>
  );
}

function FavoritesView() {
  const t = useT();
  const favorites = useToolNavStore((s) => s.favorites);
  const tools = favorites.map(toolById).filter((tool): tool is Tool => Boolean(tool));
  return (
    <>
      <h1 className="text-2xl leading-tight font-bold text-white sm:text-3xl">{t('Favorites')}</h1>
      <p className="mt-1 mb-5 text-sm text-neutral-400">
        {t('Your starred tools, on this device')}
      </p>
      {tools.length > 0 ? (
        <ToolGrid tools={tools} />
      ) : (
        <EmptyState text={t('Tap the star on any tool to keep it here.')} />
      )}
    </>
  );
}

function EmptyState({ text }: { text: string }) {
  const t = useT();
  return (
    <div className="rounded-2xl border border-dashed border-neutral-800 px-4 py-10 text-center">
      <p className="text-sm text-neutral-400">{text}</p>
      <button
        type="button"
        onClick={() => showHomeView('all')}
        className="mt-3 text-sm font-medium text-brand-400 underline-offset-4 hover:underline"
      >
        {t('See all tools')}
      </button>
    </div>
  );
}

/** Opens "Search everything" (the same as Ctrl K). */
function SearchBar() {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => useToolNavStore.getState().setSearchOpen(true)}
      className="mt-5 flex w-full items-center gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-left text-sm text-neutral-500 transition-colors hover:border-neutral-700 lg:hidden"
    >
      <Search className="size-4 shrink-0" aria-hidden />
      {t('Search tools, e.g. GIF, sticker, PDF')}
    </button>
  );
}

function SectionTitle({
  children,
  more,
}: {
  children: ReactNode;
  more?: { label: string; onClick: () => void };
}) {
  return (
    <div className="mt-8 mb-3 flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold tracking-wider text-neutral-400 uppercase">
        {children}
      </h2>
      {more && (
        <button
          type="button"
          onClick={more.onClick}
          className="text-xs text-neutral-400 underline-offset-4 hover:text-white hover:underline"
        >
          {more.label}
        </button>
      )}
    </div>
  );
}

function CategoryTitle({ id }: { id: Tool['category'] }) {
  const t = useT();
  const category = CATEGORIES.find((c) => c.id === id);
  if (!category) return null;
  return (
    <h2 className="mt-8 mb-3 flex items-center gap-2.5 text-sm font-semibold text-white">
      <span className={cn('flex size-7 items-center justify-center rounded-lg', category.color)}>
        <category.icon className="size-4" aria-hidden />
      </span>
      {t(category.title)}
    </h2>
  );
}

function ToolGrid({ tools }: { tools: readonly Tool[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {tools.map((tool) => (
        <ToolCard key={tool.id} tool={tool} />
      ))}
    </div>
  );
}

/** A tool: tap to open it; the star keeps it in Favorites. */
function ToolCard({ tool }: { tool: Tool }) {
  const t = useT();
  const starred = useToolNavStore((s) => s.favorites.includes(tool.id));
  const category = CATEGORIES.find((c) => c.id === tool.category);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => openTool(tool)}
        className="flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-3.5 text-left transition-colors hover:border-brand-500 active:bg-neutral-800"
      >
        <span
          className={cn('flex size-10 items-center justify-center rounded-xl', category?.color)}
        >
          <tool.icon className="size-5" aria-hidden />
        </span>
        <span className="block pr-6 text-sm font-semibold text-white">{t(tool.title)}</span>
        <span className="block text-xs leading-snug text-neutral-400">{t(tool.text)}</span>
      </button>
      <button
        type="button"
        onClick={() => useToolNavStore.getState().toggleFavorite(tool.id)}
        aria-pressed={starred}
        aria-label={t(starred ? 'Remove from favorites' : 'Add to favorites')}
        className={cn(
          'absolute top-1.5 right-1.5 rounded-lg p-2 transition-colors',
          starred ? 'text-amber-300' : 'text-neutral-600 hover:text-neutral-300',
        )}
      >
        <Star className={cn('size-4', starred && 'fill-current')} aria-hidden />
      </button>
    </div>
  );
}

function StartCard({
  icon: Icon,
  title,
  text,
  primary = false,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors sm:flex-col sm:items-start',
        primary
          ? 'border-brand-500 bg-brand-500/10 hover:bg-brand-500/15'
          : 'border-neutral-800 bg-neutral-900 hover:border-brand-500 active:bg-neutral-800',
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="block text-xs leading-snug text-neutral-400">{text}</span>
      </span>
    </button>
  );
}

/** English or Hindi (kept on this device). */
function LanguageSwitch() {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  return (
    <div className="mt-4 flex items-center gap-2 text-sm text-neutral-400">
      <Languages className="size-4" aria-hidden />
      <span className="sr-only">Language / भाषा</span>
      {LANGUAGES.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.value}
          aria-pressed={lang === option.value}
          onClick={() => setLang(option.value)}
          className={cn(
            'rounded-full border px-3 py-1',
            lang === option.value
              ? 'border-brand-500 text-white'
              : 'border-neutral-700 hover:text-white',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
