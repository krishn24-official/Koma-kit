import { Hourglass, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import {
  makeCountdownPoster,
  makeCountdownPosts,
  MAX_COUNTDOWN_POSTS,
} from '@/store/countdownPoster';
import { posterInfo } from '@/store/posterPieces';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { downloadBlob, sanitizeFileName } from '@/utils/download';
import {
  comingLabel,
  countdownWords,
  findUpcoming,
  savedUpcoming,
  icsEvent,
  parseLocalInput,
  shortWhen,
  toLocalInput,
  withinWeek,
  type Upcoming,
} from '@/utils/countdown';

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

/** A week from now at 6 PM: a starting point when typing a date by hand. */
function nextWeek(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  d.setHours(18, 0, 0, 0);
  return d;
}

/**
 * Release countdown: pick a show (AniList knows when its next episode airs) or type
 * your own, and get a poster saying how long is left ("Episode 12 · 3 DAYS TO GO").
 */
export function CountdownDialog() {
  const open = useUiStore((s) => s.countdown);
  const close = useCallback(() => useUiStore.getState().setCountdown(false), []);
  const [search, setSearch] = useState('');
  const [list, setList] = useState<Upcoming[]>([]);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<Upcoming | null>(null);
  const [title, setTitle] = useState('');
  const [label, setLabel] = useState('');
  const [when, setWhen] = useState(() => toLocalInput(nextWeek()));
  const [useCover, setUseCover] = useState(true);
  const [busy, setBusy] = useState(false);
  /** Editing the countdown poster already in the design (rather than making a new one). */
  const [editing, setEditing] = useState(false);

  // Opened on a countdown poster: start from it (its cover stays unless a show is picked).
  useEffect(() => {
    if (!open) return;
    const info = posterInfo(useEditorStore.getState().elements, 'countdown');
    setEditing(info !== null);
    if (!info) return;
    setPicked(null);
    setTitle(info.title);
    setLabel(info.label);
    const date = new Date(info.when);
    if (!Number.isNaN(date.getTime())) setWhen(toLocalInput(date));
  }, [open]);

  // The list: shows airing soon, or ones matching the search (after a short pause).
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const remembered = savedUpcoming(search);
    if (remembered) {
      setList(remembered);
      setStatus({ kind: 'ready' });
    } else {
      setStatus({ kind: 'loading' });
    }
    const timer = window.setTimeout(
      () => {
        findUpcoming(search, controller.signal)
          .then((found) => {
            if (controller.signal.aborted) return;
            setList(found);
            setStatus({ kind: 'ready' });
          })
          .catch((error: unknown) => {
            if (controller.signal.aborted || remembered) return;
            setStatus({
              kind: 'error',
              message: error instanceof Error ? error.message : "Couldn't get the list",
            });
          });
      },
      search.trim() ? 400 : 0,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, search, attempt]);

  const pick = (u: Upcoming) => {
    setPicked(u);
    setTitle(u.title);
    setLabel(comingLabel(u));
    if (u.airingAt) setWhen(toLocalInput(u.airingAt));
    setUseCover(Boolean(u.image));
  };

  const date = when ? parseLocalInput(when) : null;
  const valid = date !== null;
  const words = valid ? countdownWords(date) : null;

  const make = async () => {
    if (!date || busy) return;
    setBusy(true);
    const ui = useUiStore.getState();
    try {
      const image = useCover && picked?.image ? picked.image : null;
      const ok = await makeCountdownPoster(
        { title, label, when: date, image },
        { update: editing },
      );
      ui.showToast(
        ok
          ? editing
            ? 'Countdown poster updated'
            : 'Countdown poster made. Undo brings your design back'
          : "Couldn't load the cover: the texts are on your own pictures",
        ok ? 'success' : 'info',
      );
      close();
    } finally {
      setBusy(false);
    }
  };

  const saveCalendar = () => {
    if (!date) return;
    const name = title.trim() || 'Release';
    const file = new File([icsEvent(name, date, label)], `${sanitizeFileName(name)}.ics`, {
      type: 'text/calendar',
    });
    downloadBlob(file, file.name);
  };

  const week = list.filter((u) => u.airingAt && withinWeek(u.airingAt));

  const makeWeek = async () => {
    if (busy || week.length === 0) return;
    setBusy(true);
    const ui = useUiStore.getState();
    try {
      const made = await makeCountdownPosts(
        week.slice(0, MAX_COUNTDOWN_POSTS).map((u) => ({
          title: u.title,
          label: comingLabel(u),
          when: u.airingAt!,
          image: u.image,
        })),
      );
      ui.showToast(
        made > 1
          ? `${made} countdown posts. Switch them in the bar above the canvas`
          : 'Countdown poster made. Undo brings your design back',
        'success',
      );
      if (week.length > MAX_COUNTDOWN_POSTS) {
        ui.showToast(`The first ${MAX_COUNTDOWN_POSTS} shows were used`, 'info');
      }
      close();
    } catch (error) {
      console.error(error);
      ui.showToast("Couldn't make the posts. Please try again", 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <ToolDialog
      id="countdown"
      title="Release countdown"
      icon={<Hourglass />}
      busy={busy}
      onClose={close}
      footer={
        <>
          <p className="text-xs text-neutral-400" aria-live="polite">
            {words
              ? `The poster says: ${[words.number, words.word].filter(Boolean).join(' ')}`
              : 'Pick a day and time'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!valid || busy} onClick={saveCalendar}>
              Add to calendar
            </Button>
            <Button variant="primary" disabled={!valid} loading={busy} onClick={() => void make()}>
              {editing ? 'Update poster' : 'Make poster'}
            </Button>
          </div>
        </>
      }
    >
      <TextInput
        value={search}
        placeholder="Search a show (or leave empty for what's airing soon)"
        aria-label="Search a show"
        onChange={(e) => setSearch(e.target.value)}
      />

      {status.kind === 'loading' && (
        <p className="flex items-center gap-2 text-sm text-neutral-400">
          <RefreshCw className="size-4 animate-spin" aria-hidden /> Getting the list…
        </p>
      )}
      {status.kind === 'error' && (
        <div className="flex items-center gap-3">
          <p className="flex-1 text-sm text-neutral-300">{status.message}</p>
          <Button size="sm" icon={<RefreshCw />} onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </div>
      )}
      {status.kind === 'ready' &&
        (list.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing found. Fill in the details below.</p>
        ) : (
          <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {list.map((u) => {
              const on = picked?.id === u.id;
              return (
                <li key={u.id} className="w-24 shrink-0">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(u)}
                    className={cn(
                      'flex w-full flex-col overflow-hidden rounded-lg border text-left transition-colors',
                      on
                        ? 'border-brand-500 bg-brand-500/10'
                        : 'border-neutral-800 hover:border-neutral-600',
                    )}
                  >
                    {u.thumb ? (
                      <img
                        src={u.thumb}
                        alt=""
                        loading="lazy"
                        className="aspect-[2/3] w-full bg-neutral-800 object-cover"
                      />
                    ) : (
                      <span className="aspect-[2/3] w-full bg-neutral-800" />
                    )}
                    <span className="line-clamp-2 px-1.5 pt-1 text-xs font-medium text-neutral-100">
                      {u.title}
                    </span>
                    <span className="truncate px-1.5 pb-1.5 text-[11px] text-neutral-400">
                      {u.airingAt
                        ? `${u.episode ? `Ep ${u.episode} · ` : ''}${shortWhen(u.airingAt)}`
                        : 'No date yet'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ))}

      {picked && !picked.airingAt && (
        <p className="text-xs text-amber-300">
          AniList has no date for this one yet: set the day and time yourself.
        </p>
      )}

      <Field label="Title">
        {(id) => <TextInput id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label="What's coming">
        {(id) => (
          <TextInput
            id={id}
            value={label}
            placeholder="Episode 12, Season 2, Movie…"
            onChange={(e) => setLabel(e.target.value)}
          />
        )}
      </Field>
      {!search.trim() && week.length > 0 && (
        <Button fullWidth disabled={busy} onClick={() => void makeWeek()}>
          A post for each show airing this week ({Math.min(week.length, MAX_COUNTDOWN_POSTS)})
        </Button>
      )}
      <Field label="Day and time (your time zone)">
        {(id) => (
          <input
            id={id}
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm text-neutral-100 [color-scheme:dark]"
          />
        )}
      </Field>
      {picked?.image && (
        <Toggle
          label="Use the show's cover as the picture"
          checked={useCover}
          onChange={setUseCover}
        />
      )}
      <p className="text-xs text-neutral-500">
        Times from AniList. The count is from today: make the poster on the day you post it.
      </p>
    </ToolDialog>
  );
}
