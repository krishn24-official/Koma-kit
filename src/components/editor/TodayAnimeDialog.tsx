import { Check, RefreshCw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { isUpscaleModelSaved } from '@/constants/upscaleModel';
import { posterInfo } from '@/store/posterPieces';
import { MAX_GRID, MAX_PICKS, makeTodayPoster, makeTodayPosts } from '@/store/todayPoster';
import { askModel } from '@/store/modelAsk';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import {
  addDays,
  daysOf,
  fetchDays,
  savedDays,
  rangeLabel,
  shortDay,
  subLine,
  utcDay,
  type DayRange,
  type TodayItem,
  type TodayTab,
} from '@/utils/animeToday';
import { cn } from '@/utils/cn';

const SHARP_KEY = 'koma-today-sharp';
/** "Make small pictures sharper": on unless turned off (kept in this browser). */
const readSharp = () => {
  try {
    return localStorage.getItem(SHARP_KEY) !== '0';
  } catch {
    return true;
  }
};
const saveSharp = (on: boolean) => {
  try {
    localStorage.setItem(SHARP_KEY, on ? '1' : '0');
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
};

const TABS: ReadonlyArray<{ value: TodayTab; label: string }> = [
  { value: 'birthdays', label: 'Birthdays' },
  { value: 'released', label: 'On this day' },
  { value: 'new', label: 'New out' },
];

/** The days to choose from: today, the next six, and the whole week. */
function dayChoices(today: string): Array<{ label: string; range: DayRange }> {
  return [
    { label: 'Today', range: { start: today, days: 1 } },
    { label: 'Tomorrow', range: { start: addDays(today, 1), days: 1 } },
    ...[2, 3, 4, 5, 6].map((n) => ({
      label: shortDay(addDays(today, n)),
      range: { start: addDays(today, n), days: 1 },
    })),
    { label: 'Next 7 days', range: { start: today, days: 7 } },
  ];
}

const sameRange = (a: DayRange, b: DayRange) => a.start === b.start && a.days === b.days;

type Status =
  { kind: 'loading'; slow: boolean } | { kind: 'error'; message: string } | { kind: 'ready' };

/**
 * Today in anime: birthdays and releases from the anime-ai server, for today, another
 * day or the week ahead (to plan posts). Picking one makes a single poster, several a
 * grid with a name on each picture, or one post each. Picks can come from different
 * days: each poster is dated for its own day.
 */
export function TodayAnimeDialog() {
  const open = useUiStore((s) => s.todayAnime);
  const close = () => useUiStore.getState().setTodayAnime(false);
  const [items, setItems] = useState<TodayItem[]>([]);
  const [status, setStatus] = useState<Status>({ kind: 'loading', slow: false });
  const [tab, setTab] = useState<TodayTab>('birthdays');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState<DayRange>(() => ({ start: utcDay(), days: 1 }));
  /** Picked items, in order (they can be from different days). */
  const [picks, setPicks] = useState<TodayItem[]>([]);
  /** What's happening while a poster is being made (null = idle). */
  const [making, setMaking] = useState<string | null>(null);
  const [sharp, setSharp] = useState(readSharp);
  const [attempt, setAttempt] = useState(0);
  /** Editing the poster already in the design (rather than making a new one). */
  const [editing, setEditing] = useState(false);

  // Opened on a Today in anime poster: start from its picks.
  useEffect(() => {
    if (!open) return;
    const info = posterInfo(useEditorStore.getState().elements, 'today');
    setEditing(info !== null);
    if (info) setPicks(info.picks.slice(0, MAX_PICKS));
  }, [open]);

  // A day that has gone by since the last visit: back to today.
  useEffect(() => {
    if (open && range.start < utcDay()) setRange({ start: utcDay(), days: 1 });
  }, [open, range.start]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const remembered = savedDays(range);
    if (remembered) {
      setItems(remembered);
      setStatus({ kind: 'ready' });
    } else {
      setStatus({ kind: 'loading', slow: false });
    }
    // The free server sleeps when unused: say so if it takes a while and nothing is saved.
    const slow = window.setTimeout(
      () => setStatus((s) => (s.kind === 'loading' ? { kind: 'loading', slow: true } : s)),
      4000,
    );
    // Give up after two minutes (a sleeping server usually wakes within one).
    const giveUp = window.setTimeout(() => controller.abort(), 120_000);
    fetchDays(range, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setItems(list);
        setStatus({ kind: 'ready' });
      })
      .catch((error: unknown) => {
        if (remembered) return;
        const message = controller.signal.aborted
          ? "The anime-ai server didn't wake up in time. Try again"
          : error instanceof Error
            ? error.message
            : "Couldn't load the list";
        setStatus({ kind: 'error', message });
      })
      .finally(() => {
        window.clearTimeout(slow);
        window.clearTimeout(giveUp);
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setTodayAnime(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      controller.abort();
      window.clearTimeout(slow);
      window.clearTimeout(giveUp);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `range` is rebuilt each time
  }, [open, attempt, range.start, range.days]);

  const counts = useMemo(() => {
    const c: Record<TodayTab, number> = { birthdays: 0, released: 0, new: 0 };
    items.forEach((i) => (c[i.tab] += 1));
    return c;
  }, [items]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        i.tab === tab &&
        (!q || i.name.toLowerCase().includes(q) || i.detail?.toLowerCase().includes(q)),
    );
  }, [items, tab, search]);

  if (!open) return null;

  const today = utcDay();
  const days = daysOf(range);
  const week = range.days > 1;
  const label = rangeLabel(days[0]!, days[days.length - 1]!);
  const tooManyForGrid = picks.length > MAX_GRID;

  const toggle = (item: TodayItem) =>
    setPicks((p) => {
      if (p.some((x) => x.key === item.key)) return p.filter((x) => x.key !== item.key);
      if (p.length >= MAX_PICKS) {
        useUiStore.getState().showToast(`Up to ${MAX_PICKS} picks at once`, 'info');
        return p;
      }
      return [...p, item];
    });

  /** `each`: one post per pick (a post set) instead of one poster. */
  const make = async (each: boolean) => {
    const chosen = picks;
    if (chosen.length === 0 || making || (!each && tooManyForGrid)) return;
    const s = useEditorStore.getState();
    const hasWork = Object.keys(s.cells).length > 0 || s.elements.length > 0;
    if (
      each &&
      hasWork &&
      !window.confirm("Make the posts? Your current design is replaced (Undo can't bring it back).")
    ) {
      return;
    }
    // The sharpening model is a one-time download: ask first.
    let sharpen = sharp;
    if (sharpen && !(await isUpscaleModelSaved())) {
      sharpen = await askModel('upscale', { decline: 'Make it without sharpening' });
      if (!sharpen) {
        setSharp(false);
        saveSharp(false);
      }
    }
    setMaking('Getting the pictures…');
    const ui = useUiStore.getState();
    try {
      const update = editing && !each;
      const options = { sharpen, onStatus: setMaking, update };
      const { failed, sharpened, sharpenFailed } = each
        ? await makeTodayPosts(chosen, options)
        : await makeTodayPoster(chosen, options);
      const made = chosen.length - failed.length;
      if (made === 0) {
        ui.showToast("Couldn't load the pictures. Check your connection", 'error');
        return;
      }
      const plural = (n: number) => `${n} picture${n === 1 ? '' : 's'}`;
      const missing =
        (failed.length > 0 ? ` ${plural(failed.length)} couldn't load.` : '') +
        (sharpenFailed > 0 ? ` ${plural(sharpenFailed)} couldn't be sharpened.` : '') +
        (sharpened > 0 && failed.length + sharpenFailed === 0
          ? ` ${plural(sharpened)} made sharper.`
          : '');
      ui.showToast(
        each
          ? `${made} posts made: tap a number above the picture to edit each.${missing}`
          : update
            ? `Poster updated.${missing}`
            : `Poster made.${missing || ' Undo brings your design back'}`,
        failed.length + sharpenFailed > 0 ? 'info' : 'success',
      );
      setPicks([]);
      close();
    } finally {
      setMaking(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="today-title"
        className="flex h-[85dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:h-[80dvh] sm:max-w-2xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="today-title" className="font-semibold">
            Today in anime · {label}
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>

        <div
          role="radiogroup"
          aria-label="Which day"
          className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3 [scrollbar-width:none]"
        >
          {dayChoices(today).map((choice) => {
            const active = sameRange(choice.range, range);
            return (
              <button
                key={choice.label}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setRange(choice.range)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-brand-500 bg-brand-500 text-white'
                    : 'border-neutral-700 text-neutral-300 hover:border-neutral-500',
                )}
              >
                {choice.label}
              </button>
            );
          })}
          <input
            type="date"
            aria-label="Another day"
            value={
              range.days === 1 && !dayChoices(today).some((c) => sameRange(c.range, range))
                ? range.start
                : ''
            }
            onChange={(e) => {
              if (e.target.value) setRange({ start: e.target.value, days: 1 });
            }}
            className="shrink-0 rounded-full border border-neutral-700 bg-transparent px-3 py-1 text-xs text-neutral-300 [color-scheme:dark]"
          />
        </div>

        {status.kind === 'loading' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <RefreshCw className="size-6 animate-spin text-neutral-400" aria-hidden />
            <p className="text-sm text-neutral-300">
              {status.slow
                ? 'Waking up the anime-ai server. This can take up to a minute the first time…'
                : 'Getting the list…'}
            </p>
          </div>
        )}

        {status.kind === 'error' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-neutral-300">{status.message}</p>
            <Button icon={<RefreshCw />} onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </div>
        )}

        {status.kind === 'ready' && (
          <>
            <div className="shrink-0 space-y-2 px-4 pt-3">
              <SegmentedControl
                ariaLabel="What to show"
                options={TABS.map((t) => ({ ...t, hint: String(counts[t.value]) }))}
                value={tab}
                onChange={setTab}
              />
              <TextInput
                value={search}
                placeholder="Search names and titles"
                aria-label="Search names and titles"
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              {tab === 'released' && !days.includes(today) && (
                <p className="mb-3 text-xs text-neutral-500">
                  Anime, manga, movie and TV anniversaries are only listed for today. Episodes and
                  chapters are listed for every day.
                </p>
              )}
              {shown.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500">
                  {search
                    ? 'Nothing matches your search'
                    : `Nothing here for ${week ? 'these days' : 'this day'}`}
                </p>
              ) : (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {shown.map((item) => {
                    const at = picks.findIndex((p) => p.key === item.key);
                    const sub = subLine(item, week);
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          aria-pressed={at >= 0}
                          aria-label={`${item.name}${item.detail ? `, ${item.detail}` : ''}${sub ? `, ${sub}` : ''}`}
                          onClick={() => toggle(item)}
                          className={cn(
                            'relative flex w-full flex-col overflow-hidden rounded-lg border text-left transition-colors',
                            at >= 0
                              ? 'border-brand-500 bg-brand-500/10'
                              : 'border-neutral-800 hover:border-neutral-600',
                          )}
                        >
                          <img
                            src={item.thumb}
                            alt=""
                            crossOrigin="anonymous"
                            loading="lazy"
                            className="aspect-[2/3] w-full bg-neutral-800 object-cover"
                          />
                          <span className="line-clamp-2 px-1.5 pt-1 text-xs font-medium text-neutral-100">
                            {item.name}
                          </span>
                          <span className="truncate px-1.5 pb-1.5 text-[11px] text-neutral-400">
                            {sub || ' '}
                          </span>
                          {at >= 0 && (
                            <span className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-white">
                              {picks.length > 1 ? at + 1 : <Check className="size-4" />}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-neutral-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="w-full">
                <Toggle
                  label="Make small pictures sharper (on this device)"
                  checked={sharp}
                  onChange={(on) => {
                    setSharp(on);
                    saveSharp(on);
                  }}
                />
              </div>
              <p className="flex-1 text-xs text-neutral-400" aria-live="polite">
                {making ??
                  (picks.length === 0
                    ? 'Pick 1 for a poster, several for a grid or one post each'
                    : tooManyForGrid
                      ? `${picks.length} picked: up to ${MAX_GRID} fit in one grid`
                      : `${picks.length} picked`)}
              </p>
              {picks.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={making !== null}
                  onClick={() => setPicks([])}
                >
                  Clear
                </Button>
              )}
              <div className="flex w-full gap-2 sm:w-auto">
                {picks.length > 1 && (
                  <Button
                    className="flex-1"
                    disabled={making !== null}
                    onClick={() => void make(true)}
                  >
                    One post each
                  </Button>
                )}
                <Button
                  className="flex-1"
                  variant="primary"
                  disabled={picks.length === 0 || tooManyForGrid || making !== null}
                  onClick={() => void make(false)}
                >
                  {making
                    ? 'Making…'
                    : editing
                      ? 'Update poster'
                      : picks.length > 1
                        ? 'One grid poster'
                        : 'Make poster'}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
