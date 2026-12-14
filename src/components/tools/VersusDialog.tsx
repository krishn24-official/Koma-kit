import { ImagePlus, Plus, Swords, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { useUiStore } from '@/store/useUiStore';
import {
  LEFT_COLOR,
  makeVersusPoster,
  MAX_STATS,
  RIGHT_COLOR,
  type Fighter,
  type Stat,
} from '@/store/versusPoster';
import { searchAniList, type SearchResult } from '@/utils/anilistSearch';
import { cn } from '@/utils/cn';

const START_STATS: Stat[] = [
  { label: 'Power', left: 80, right: 70 },
  { label: 'Speed', left: 65, right: 85 },
  { label: 'Smarts', left: 70, right: 75 },
];

interface Side {
  name: string;
  picture: string | File | null;
  /** What to show in the slot. */
  preview: string | null;
}

const EMPTY: Side = { name: '', picture: null, preview: null };

/** One side: a name, and a picture from AniList (search characters) or the device. */
function SidePicker({
  title,
  color,
  side,
  onChange,
}: {
  title: string;
  color: string;
  side: Side;
  onChange: (side: Side) => void;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchAniList(q, 'character', controller.signal)
        .then((found) => {
          setHits(found.slice(0, 12));
          setError(found.length ? null : 'No characters found');
        })
        .catch((e: unknown) => {
          if (!controller.signal.aborted)
            setError(e instanceof Error ? e.message : 'Search failed');
        });
    }, 400);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  // The device picture's preview link goes when it's replaced.
  useEffect(() => {
    const url = side.picture instanceof File ? side.preview : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [side.picture, side.preview]);

  return (
    <section className="space-y-2 rounded-xl border border-neutral-800 p-3">
      <h3 className="flex items-center gap-2 text-sm font-medium" style={{ color }}>
        <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden />
        {title}
      </h3>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={`${title}: picture from this device`}
          className="flex aspect-[3/4] w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-neutral-700 bg-neutral-950 text-neutral-500 hover:border-neutral-500"
        >
          {side.preview ? (
            <img src={side.preview} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-6" aria-hidden />
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            onChange({
              name: side.name || file.name.replace(/\.[^.]+$/, ''),
              picture: file,
              preview: URL.createObjectURL(file),
            });
          }}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <TextInput
            value={side.name}
            placeholder="Name"
            aria-label={`${title}: name`}
            onChange={(e) => onChange({ ...side, name: e.target.value })}
          />
          <TextInput
            value={query}
            placeholder="Find a character on AniList"
            aria-label={`${title}: find a character`}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      {error && query.trim() && <p className="text-xs text-neutral-500">{error}</p>}
      {hits.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {hits.map((hit) => (
            <li key={hit.key} className="w-16 shrink-0">
              <button
                type="button"
                aria-pressed={side.picture === hit.image}
                onClick={() => {
                  onChange({ name: hit.name, picture: hit.image, preview: hit.image });
                  setQuery('');
                }}
                className={cn(
                  'flex w-full flex-col overflow-hidden rounded-md border text-left',
                  side.picture === hit.image
                    ? 'border-brand-500'
                    : 'border-neutral-800 hover:border-neutral-600',
                )}
              >
                <img
                  src={hit.image}
                  alt=""
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover"
                />
                <span className="line-clamp-2 px-1 py-0.5 text-[10px] leading-tight text-neutral-200">
                  {hit.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A 0–100 number field. */
function ValueInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      max={100}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
      className="h-10 w-16 shrink-0 rounded-lg border border-neutral-700 bg-neutral-950 px-2 text-center text-sm text-neutral-100"
    />
  );
}

/** Versus poster: two characters split by a slash, "VS" on the cut, and stats if wanted. */
export function VersusDialog() {
  const open = useUiStore((s) => s.versus);
  const close = useCallback(() => useUiStore.getState().setVersus(false), []);
  const [left, setLeft] = useState<Side>(EMPTY);
  const [right, setRight] = useState<Side>(EMPTY);
  const [withStats, setWithStats] = useState(false);
  const [stats, setStats] = useState<Stat[]>(START_STATS);
  const [busy, setBusy] = useState(false);

  const setStat = (i: number, patch: Partial<Stat>) =>
    setStats((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const make = async () => {
    if (busy) return;
    setBusy(true);
    const ui = useUiStore.getState();
    try {
      const fighter = (s: Side): Fighter => ({ name: s.name, picture: s.picture });
      const failed = await makeVersusPoster(fighter(left), fighter(right), withStats ? stats : []);
      ui.showToast(
        failed.length
          ? `Couldn't load the ${failed.join(' and ')} picture. Tap the box to add one`
          : 'Versus poster made. Undo brings your design back',
        failed.length ? 'info' : 'success',
      );
      close();
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <ToolDialog
      id="versus"
      title="Versus poster"
      icon={<Swords />}
      busy={busy}
      onClose={close}
      footer={
        <Button fullWidth variant="primary" loading={busy} onClick={() => void make()}>
          Make poster
        </Button>
      }
    >
      <SidePicker title="Left side" color={LEFT_COLOR} side={left} onChange={setLeft} />
      <SidePicker title="Right side" color={RIGHT_COLOR} side={right} onChange={setRight} />
      <p className="text-xs text-neutral-500">
        A side without a picture keeps the one already in that box (or tap the box later).
      </p>

      <Toggle label="Compare stats (bars, 0–100)" checked={withStats} onChange={setWithStats} />
      {withStats && (
        <div className="space-y-2">
          {stats.map((stat, i) => (
            <div key={i} className="flex items-center gap-2">
              <ValueInput
                label={`${stat.label || 'Stat'}: left`}
                value={stat.left}
                onChange={(left) => setStat(i, { left })}
              />
              <TextInput
                value={stat.label}
                placeholder="Stat"
                aria-label={`Stat ${i + 1} name`}
                className="min-w-0 flex-1 text-center"
                onChange={(e) => setStat(i, { label: e.target.value })}
              />
              <ValueInput
                label={`${stat.label || 'Stat'}: right`}
                value={stat.right}
                onChange={(right) => setStat(i, { right })}
              />
              <IconButton
                label={`Remove ${stat.label || 'stat'}`}
                icon={<Trash2 />}
                onClick={() => setStats((list) => list.filter((_, j) => j !== i))}
              />
            </div>
          ))}
          {stats.length < MAX_STATS && (
            <Button
              size="sm"
              icon={<Plus />}
              onClick={() => setStats((list) => [...list, { label: '', left: 50, right: 50 }])}
            >
              Add a stat
            </Button>
          )}
        </div>
      )}
    </ToolDialog>
  );
}
