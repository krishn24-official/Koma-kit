import { Newspaper, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { makeNewsBanner, type BannerShape } from '@/store/newsBanner';
import { posterInfo } from '@/store/posterPieces';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import {
  fetchNews,
  listPicture,
  shortSummary,
  sourceName,
  timeAgo,
  type NewsArticle,
  type NewsCategory,
} from '@/utils/animeNews';
import { cn } from '@/utils/cn';

const CATEGORIES: ReadonlyArray<{ value: NewsCategory; label: string }> = [
  { value: 'Anime', label: 'Anime' },
  { value: 'Games', label: 'Games' },
  { value: 'Movies', label: 'Movies' },
  { value: 'TV Series', label: 'TV' },
];

const SHAPES: ReadonlyArray<{ value: BannerShape; label: string; hint: string }> = [
  { value: 'wide', label: 'Wide', hint: '16:9' },
  { value: 'post', label: 'Post', hint: '4:5' },
  { value: 'story', label: 'Story', hint: '9:16' },
];

const PAGE = 20;

type Status =
  { kind: 'loading'; slow: boolean } | { kind: 'error'; message: string } | { kind: 'ready' };

/**
 * Anime news: the latest articles from the anime-ai server. Pick one to make a news
 * banner from it (its picture, a badge, the headline, a short summary, source and date),
 * in the editor, ready to change.
 */
export function AnimeNewsDialog() {
  const open = useUiStore((s) => s.animeNews);
  const close = () => useUiStore.getState().setAnimeNews(false);
  const [category, setCategory] = useState<NewsCategory>('Anime');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<Status>({ kind: 'loading', slow: false });
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<NewsArticle | null>(null);
  const [shape, setShape] = useState<BannerShape>('post');
  const [withSummary, setWithSummary] = useState(true);
  const [making, setMaking] = useState(false);
  /** The story of the banner already in the design, when the dialog was opened on one. */
  const [editingId, setEditingId] = useState<string | null>(null);

  // Opened on a news banner: start from it (same story, size and summary).
  useEffect(() => {
    if (!open) return;
    const info = posterInfo(useEditorStore.getState().elements, 'news');
    setEditingId(info?.article.id ?? null);
    if (!info) return;
    setPicked(info.article);
    setShape(info.shape);
    setWithSummary(info.summary);
  }, [open]);

  // Searching waits until typing stops. A new search starts a new list.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() === query) return;
      setQuery(search.trim());
      setPage(1);
      setPicked(null);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [search, query]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let cancelled = false;
    setStatus({ kind: 'loading', slow: false });
    // The free server sleeps when unused: say so if it takes a while.
    const slow = window.setTimeout(() => setStatus({ kind: 'loading', slow: true }), 4000);
    const giveUp = window.setTimeout(() => controller.abort(), 120_000);
    fetchNews({ category, search: query, page, limit: PAGE }, controller.signal)
      .then((result) => {
        if (cancelled) return;
        setArticles((before) => (page === 1 ? result.articles : [...before, ...result.articles]));
        setTotal(result.total);
        setStatus({ kind: 'ready' });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus({
          kind: 'error',
          message: controller.signal.aborted
            ? "The anime-ai server didn't wake up in time. Try again"
            : error instanceof Error
              ? error.message
              : "Couldn't load the news",
        });
      })
      .finally(() => {
        window.clearTimeout(slow);
        window.clearTimeout(giveUp);
      });
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(slow);
      window.clearTimeout(giveUp);
    };
  }, [open, category, query, page, attempt]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !making) useUiStore.getState().setAnimeNews(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, making]);

  if (!open) return null;

  /** Changing the banner already in the design (its story is still the one picked). */
  const updating = picked !== null && picked.id === editingId;

  const make = async () => {
    if (!picked) return;
    const { showToast } = useUiStore.getState();
    setMaking(true);
    try {
      const result = await makeNewsBanner(picked, shape, withSummary, { update: updating });
      close();
      showToast(
        updating
          ? 'News banner updated'
          : result.noPicture
            ? 'No picture with this news: tap the box to add one'
            : result.fromAniList
              ? 'Used the anime’s art from AniList. Tap the box to change it'
              : 'News banner ready. Tap any text to edit it',
        result.noPicture ? 'info' : 'success',
      );
    } catch (error) {
      console.error(error);
      showToast("Couldn't make the banner", 'error');
    } finally {
      setMaking(false);
    }
  };

  const hasSummary = picked ? shortSummary(picked) !== '' : false;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !making) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="anime-news-title"
        className="flex h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:h-[86dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="anime-news-title" className="flex items-center gap-2 font-semibold">
            <Newspaper className="size-5 text-brand-400" aria-hidden />
            Anime news
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} disabled={making} />
        </div>

        <div className="shrink-0 space-y-2 border-b border-neutral-800 p-3">
          <SegmentedControl
            ariaLabel="Kind of news"
            options={CATEGORIES}
            value={category}
            onChange={(value) => {
              setCategory(value);
              setPage(1);
              setPicked(null);
            }}
          />
          <TextInput
            type="search"
            aria-label="Search the news"
            placeholder="Search, e.g. Frieren or One Piece"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {status.kind === 'error' && articles.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-neutral-400">
              <p>{status.message}</p>
              <Button icon={<RefreshCw />} onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </Button>
            </div>
          ) : status.kind === 'loading' && page === 1 ? (
            <p className="p-8 text-center text-sm text-neutral-400">
              {status.slow
                ? 'Waking up the news server… this can take up to a minute the first time.'
                : 'Loading the latest news…'}
            </p>
          ) : articles.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-400">No news found.</p>
          ) : (
            <ul className="space-y-1">
              {articles.map((article) => {
                const thumb = listPicture(article);
                const active = picked?.id === article.id;
                return (
                  <li key={article.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPicked(active ? null : article)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors',
                        active
                          ? 'border-brand-500 bg-brand-500/10'
                          : 'border-transparent hover:bg-neutral-800',
                      )}
                    >
                      <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-neutral-800">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            loading="lazy"
                            className="size-full object-cover"
                          />
                        ) : (
                          <Newspaper className="size-5 text-neutral-500" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-medium text-neutral-100">
                          {article.title}
                        </span>
                        <span className="text-xs text-neutral-500">
                          {sourceName(article.source)} · {timeAgo(article.published)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {articles.length < total && (
                <li className="p-2">
                  <Button
                    fullWidth
                    loading={status.kind === 'loading'}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Load more
                  </Button>
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="shrink-0 space-y-3 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <SegmentedControl
            ariaLabel="Banner size"
            options={SHAPES}
            value={shape}
            onChange={setShape}
          />
          {picked && hasSummary && (
            <Toggle label="Short summary" checked={withSummary} onChange={setWithSummary} />
          )}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Newspaper />}
            disabled={!picked || making}
            loading={making}
            onClick={() => void make()}
          >
            {updating ? 'Update news banner' : picked ? 'Make news banner' : 'Pick a news story'}
          </Button>
          <p className="text-center text-xs text-neutral-500">
            {updating
              ? 'Keeps the picture and anything you added. Pick another story for a new banner.'
              : 'Replaces the current design. Undo brings it back.'}
          </p>
        </div>
      </div>
    </div>
  );
}
