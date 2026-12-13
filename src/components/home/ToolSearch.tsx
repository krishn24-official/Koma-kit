import { CornerDownLeft, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '@/constants/tools';
import { findTools } from '@/utils/findTools';
import { openTool, useToolNavStore } from '@/store/useToolNavStore';
import { useT } from '@/i18n';
import { cn } from '@/utils/cn';

/** "Search everything": find any tool by name or what it does. Ctrl K (⌘K) opens it. */
export function ToolSearch() {
  const t = useT();
  const open = useToolNavStore((s) => s.searchOpen);
  const setOpen = useToolNavStore((s) => s.setSearchOpen);

  // Ctrl K / ⌘K anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useToolNavStore.getState().searchOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  if (!open) return null;
  return <SearchDialog onClose={() => setOpen(false)} label={t('Search everything')} />;
}

function SearchDialog({ onClose, label }: { onClose: () => void; label: string }) {
  const t = useT();
  const recent = useToolNavStore((s) => s.recent);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const results = useMemo(() => findTools(query, recent), [query, recent]);
  const current = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((current + 1) % Math.max(1, results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((current - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === 'Enter') {
      const tool = results[current];
      if (tool) {
        e.preventDefault();
        openTool(tool);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-3 pt-[10vh]"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="flex max-h-[75vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950 shadow-2xl"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-neutral-800 px-3">
          <Search className="size-5 shrink-0 text-neutral-500" aria-hidden />
          <input
            autoFocus
            type="text"
            enterKeyHint="go"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder={t('Search tools, e.g. GIF, sticker, PDF')}
            aria-label={label}
            aria-controls="tool-search-results"
            aria-activedescendant={results[current] ? `tool-${results[current].id}` : undefined}
            className="min-w-0 flex-1 bg-transparent py-3.5 text-base text-white placeholder:text-neutral-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {results.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-neutral-400">
            {t('No tool matches "{query}"', { query })}
          </p>
        ) : (
          <ul
            ref={listRef}
            id="tool-search-results"
            role="listbox"
            aria-label={t('Tools')}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
          >
            {results.map((tool, i) => {
              const category = CATEGORIES.find((c) => c.id === tool.category);
              return (
                <li
                  key={tool.id}
                  id={`tool-${tool.id}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === current}
                  onPointerMove={() => setActive(i)}
                  onClick={() => openTool(tool)}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5',
                    i === current ? 'bg-neutral-800' : 'hover:bg-neutral-900',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      category?.color,
                    )}
                  >
                    <tool.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">
                      {t(tool.title)}
                    </span>
                    <span className="block truncate text-xs text-neutral-400">{t(tool.text)}</span>
                  </span>
                  {i === current && (
                    <CornerDownLeft className="size-4 shrink-0 text-neutral-500" aria-hidden />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
