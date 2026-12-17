import { ImagePlus, Plus, Swords, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import {
  currentVersus,
  LEFT_COLOR,
  makeVersusPoster,
  MAX_STATS,
  RIGHT_COLOR,
  type Fighter,
  type Stat,
} from '@/store/versusPoster';
import { savedSearch, searchAniList, type SearchResult } from '@/utils/anilistSearch';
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

/** Lets go of a device preview once another picture replaces it. Closing the dialog keeps it. */
export function releaseReplacedPreview(previous: Side, next: Side): void {
  if (
    previous.picture instanceof File &&
    previous.preview?.startsWith('blob:') &&
    previous.preview !== next.preview
  ) {
    URL.revokeObjectURL(previous.preview);
  }
}

const MEMORY_KEY = 'koma-versus-options';

interface VersusMemory {
  withStats: boolean;
  animate: boolean;
  three: boolean;
  stats: Stat[];
}

function readMemory(): VersusMemory {
  const fallback: VersusMemory = {
    withStats: false,
    animate: false,
    three: false,
    stats: START_STATS,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? 'null') as Partial<VersusMemory>;
    const stats = Array.isArray(saved.stats)
      ? saved.stats
          .filter((s) => s && typeof s.label === 'string')
          .slice(0, MAX_STATS)
          .map((s) => ({
            label: s.label,
            left: Math.max(0, Math.min(100, Number(s.left) || 0)),
            right: Math.max(0, Math.min(100, Number(s.right) || 0)),
          }))
      : fallback.stats;
    return {
      withStats: Boolean(saved.withStats),
      animate: Boolean(saved.animate),
      three: Boolean(saved.three),
      stats: stats.length ? stats : fallback.stats,
    };
  } catch {
    return fallback;
  }
}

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
    const remembered = savedSearch(q, 'character');
    if (remembered) {
      setHits(remembered.slice(0, 12));
      setError(null);
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchAniList(q, 'character', controller.signal)
        .then((found) => {
          if (controller.signal.aborted) return;
          setHits(found.slice(0, 12));
          setError(found.length ? null : 'No characters found');
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted || remembered) return;
          setError(e instanceof Error ? e.message : 'Search failed');
        });
    }, 400);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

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
          aria-label={`${title}: ${side.preview ? 'change the picture' : 'add a picture'} from this device`}
          className="relative flex aspect-[3/4] w-20 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-neutral-700 bg-neutral-950 text-neutral-400 hover:border-neutral-500"
        >
          {side.preview ? (
            <>
              <img src={side.preview} alt="" className="size-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[11px] font-medium text-white">
                Change
              </span>
            </>
          ) : (
            <>
              <ImagePlus className="size-6" aria-hidden />
              <span className="px-1 text-center text-[11px] leading-tight">Add picture</span>
            </>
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
  const remembered = useState(readMemory)[0];
  const [left, setLeft] = useState<Side>(EMPTY);
  const [right, setRight] = useState<Side>(EMPTY);
  const [middle, setMiddle] = useState<Side>(EMPTY);
  const [withStats, setWithStats] = useState(remembered.withStats);
  const [animate, setAnimate] = useState(remembered.animate);
  const [three, setThree] = useState(remembered.three);
  const [stats, setStats] = useState<Stat[]>(remembered.stats);
  const [busy, setBusy] = useState(false);
  /** Editing the versus poster already in the design (rather than making a new one). */
  const [editing, setEditing] = useState(false);

  // Opened on a design that is a versus poster: start from that poster.
  useEffect(() => {
    if (!open) return;
    const found = currentVersus(useEditorStore.getState());
    setEditing(found !== null);
    if (!found) {
      // Box pictures shown from an earlier poster aren't in this design.
      const forget = (previous: Side) =>
        previous.picture === null && previous.preview ? { ...previous, preview: null } : previous;
      setLeft(forget);
      setRight(forget);
      setMiddle(forget);
      return;
    }
    const { info, pictures } = found;
    const side = (name: string, preview: string | null) => (previous: Side) => {
      const next: Side = { name, picture: null, preview };
      releaseReplacedPreview(previous, next);
      return next;
    };
    setLeft(side(info.left, pictures[0] ?? null));
    setRight(side(info.right, pictures.at(-1) ?? null));
    setMiddle(info.middle !== null ? side(info.middle, pictures[1] ?? null) : side('', null));
    setThree(info.middle !== null);
    setAnimate(info.animate);
    setWithStats(info.stats.length > 0);
    if (info.stats.length > 0) setStats(info.stats.map((st) => ({ ...st })));
  }, [open]);

  useEffect(() => {
    try {
      localStorage.setItem(MEMORY_KEY, JSON.stringify({ withStats, animate, three, stats }));
    } catch {
      // Private mode: kept for this visit.
    }
  }, [withStats, animate, three, stats]);

  const changeSide = (current: Side, set: (side: Side) => void) => (next: Side) => {
    releaseReplacedPreview(current, next);
    set(next);
  };

  const setStat = (i: number, patch: Partial<Stat>) =>
    setStats((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const make = async () => {
    if (busy) return;
    setBusy(true);
    const ui = useUiStore.getState();
    try {
      const fighter = (s: Side): Fighter => ({ name: s.name, picture: s.picture });
      const failed = await makeVersusPoster(fighter(left), fighter(right), withStats ? stats : [], {
        middle: three ? fighter(middle) : null,
        animate,
        update: editing,
      });
      ui.showToast(
        failed.length
          ? `Couldn't load the ${failed.join(' and ')} picture. Tap the box to add one`
          : editing
            ? 'Versus poster updated'
            : animate
              ? 'Versus poster made, and it plays. Undo brings your design back'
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
          {editing ? 'Update poster' : 'Make poster'}
        </Button>
      }
    >
      <SidePicker
        title="Left side"
        color={LEFT_COLOR}
        side={left}
        onChange={changeSide(left, setLeft)}
      />
      {three && (
        <SidePicker
          title="Middle"
          color="#facc15"
          side={middle}
          onChange={changeSide(middle, setMiddle)}
        />
      )}
      <SidePicker
        title="Right side"
        color={RIGHT_COLOR}
        side={right}
        onChange={changeSide(right, setRight)}
      />
      <p className="text-xs text-neutral-500">
        {editing
          ? 'Change the names, pictures or stats, then update. Things you added to the poster stay.'
          : 'A side without a picture keeps the one already in that box (or tap the box later).'}
      </p>

      <Toggle label="Add a third fighter" checked={three} onChange={setThree} />
      <Toggle label="Play the slash, then VS" checked={animate} onChange={setAnimate} />
      {!three && (
        <Toggle label="Compare stats (bars, 0–100)" checked={withStats} onChange={setWithStats} />
      )}
      {withStats && !three && (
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
