import {
  ChevronRight,
  Clock,
  House,
  LayoutGrid,
  PenLine,
  Search,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORIES, toolsIn, type CategoryId } from '@/constants/tools';
import { Logo } from '@/components/layout/Logo';
import { openEditor, closeScreens } from '@/store/navigation';
import { useEditorStore } from '@/store/useEditorStore';
import { openTool, showHomeView, useToolNavStore, type HomeView } from '@/store/useToolNavStore';
import { useT } from '@/i18n';
import { cn } from '@/utils/cn';
import { useScreen } from '@/hooks/useScreen';

/**
 * The side menu: search, Home, All tools, Recent, Favorites, then every tool by category
 * (tap a category to see its tools). Always beside Home on computers; a drawer otherwise.
 */
export function NavSidebar() {
  const t = useT();
  const view = useToolNavStore((s) => s.view);
  const recentCount = useToolNavStore((s) => s.recent.length);
  const favoriteCount = useToolNavStore((s) => s.favorites.length);
  const screen = useScreen();
  const atHome = screen === 'home';
  const started = useEditorStore((s) => Object.keys(s.cells).length > 0 || s.elements.length > 0);
  const [open, setOpen] = useState<ReadonlySet<CategoryId>>(new Set());

  const toggle = (id: CategoryId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const item = (id: HomeView, icon: LucideIcon, label: string, count?: number) => (
    <NavItem
      key={id}
      icon={icon}
      label={label}
      count={count}
      active={atHome && view === id}
      onClick={() => showHomeView(id)}
    />
  );

  return (
    <nav aria-label={t('Menu')} className="flex flex-col gap-1 p-3">
      <button
        type="button"
        onClick={() => {
          useToolNavStore.getState().setDrawerOpen(false);
          useToolNavStore.getState().setSearchOpen(true);
        }}
        className="mb-2 flex items-center gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-left text-sm text-neutral-400 transition-colors hover:border-neutral-700 hover:text-white"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{t('Search everything')}</span>
        <kbd className="hidden rounded-md border border-neutral-700 bg-neutral-800 px-1.5 font-mono text-[10px] text-neutral-300 sm:inline">
          Ctrl K
        </kbd>
      </button>

      {item('home', House, t('Home'))}
      {started && (
        <NavItem
          icon={PenLine}
          label={t('My design')}
          active={screen === 'editor'}
          onClick={() => {
            useToolNavStore.getState().setDrawerOpen(false);
            closeScreens();
            openEditor();
          }}
        />
      )}
      {item('all', LayoutGrid, t('All tools'))}
      {item('recent', Clock, t('Recent'), recentCount || undefined)}
      {item('favorites', Star, t('Favorites'), favoriteCount || undefined)}

      <h2 className="mt-5 mb-1 px-3 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        {t('Tools')}
      </h2>
      {CATEGORIES.map((category) => {
        const tools = toolsIn(category.id);
        const expanded = open.has(category.id);
        return (
          <div key={category.id}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => toggle(category.id)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-800/70 hover:text-white"
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-lg',
                  category.color,
                )}
              >
                <category.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 truncate">{t(category.title)}</span>
              <span className="font-mono text-xs text-neutral-500">{tools.length}</span>
              <ChevronRight
                className={cn(
                  'size-4 shrink-0 text-neutral-500 transition-transform',
                  expanded && 'rotate-90',
                )}
                aria-hidden
              />
            </button>
            {expanded && (
              <ul className="mt-0.5 mb-1.5 ml-[1.375rem] border-l border-neutral-800 pl-2">
                {tools.map((tool) => (
                  <li key={tool.id}>
                    <button
                      type="button"
                      onClick={() => openTool(tool)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-neutral-400 transition-colors hover:bg-neutral-800/70 hover:text-white"
                    >
                      <tool.icon className="size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 truncate">{t(tool.title)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function NavItem({
  icon: Icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors',
        active
          ? 'bg-neutral-100 text-neutral-950'
          : 'text-neutral-200 hover:bg-neutral-800/70 hover:text-white',
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className={cn('font-mono text-xs', active ? 'text-neutral-600' : 'text-neutral-500')}>
          {count}
        </span>
      )}
    </button>
  );
}

/** The side menu sliding in from the left (phones, and on every screen but Home). */
export function NavDrawer() {
  const t = useT();
  const open = useToolNavStore((s) => s.drawerOpen);
  const close = () => useToolNavStore.getState().setDrawerOpen(false);
  // Moving to another screen (e.g. a tool opened by a link) closes it.
  const screen = useScreen();
  useEffect(() => close(), [screen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t('Menu')}>
      <button
        type="button"
        aria-label={t('Close menu')}
        className="absolute inset-0 bg-black/60"
        onClick={close}
      />
      <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-neutral-800 bg-neutral-950 shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 px-3">
          <Logo />
          <button
            type="button"
            onClick={close}
            aria-label={t('Close menu')}
            className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          <NavSidebar />
        </div>
      </div>
    </div>
  );
}
