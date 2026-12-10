import { ImagePlus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useUiStore } from '@/store/useUiStore';
import { searchAniList, type SearchKind, type SearchResult } from '@/utils/anilistSearch';
import { shrinkPicture } from '@/utils/tierList';

const KINDS = [
  { value: 'anime', label: 'Anime' },
  { value: 'character', label: 'Characters' },
  { value: 'manga', label: 'Manga' },
] as const satisfies ReadonlyArray<{ value: SearchKind; label: string }>;

/** Pictures are kept small: they're drawn at most about 120 px tall. */
const PICTURE_SIDE = 260;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Couldn't read that picture"));
    reader.readAsDataURL(blob);
  });

/** A small copy of a picture as a data URL, so it's kept with the chart and works offline. */
async function smallPicture(source: Blob): Promise<string> {
  const file = source instanceof File ? source : new File([source], 'picture');
  return toDataUrl(await shrinkPicture(file, PICTURE_SIDE));
}

interface GraphPictureDialogProps {
  /** The row's name: searched for to start with. */
  name: string;
  hasPicture: boolean;
  onPick: (dataUrl: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

/** A picture for one row: an AniList cover or character, or one of your own. */
export function GraphPictureDialog({
  name,
  hasPicture,
  onPick,
  onRemove,
  onClose,
}: GraphPictureDialogProps) {
  const [kind, setKind] = useState<SearchKind>('anime');
  const [text, setText] = useState(name);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [busy, setBusy] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Searches a moment after typing stops.
  useEffect(() => {
    if (!text.trim()) {
      setResults(null);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus('loading');
      searchAniList(text, kind, controller.signal)
        .then((found) => {
          setResults(found);
          setStatus('idle');
        })
        .catch(() => {
          if (!controller.signal.aborted) setStatus('error');
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, kind]);

  const takePicture = async (key: string, get: () => Promise<Blob>) => {
    setBusy(key);
    try {
      onPick(await smallPicture(await get()));
      onClose();
    } catch {
      useUiStore.getState().showToast("Couldn't use that picture. Try another", 'error');
    } finally {
      setBusy(null);
    }
  };

  const pickResult = (r: SearchResult) =>
    void takePicture(r.key, async () => {
      const res = await fetch(r.image);
      if (!res.ok) throw new Error('Not found');
      return res.blob();
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="graph-picture-title"
        className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="graph-picture-title" className="truncate font-semibold">
            Picture for {name.trim() || 'this row'}
          </h2>
          <IconButton label="Close" icon={<X />} onClick={onClose} />
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              icon={<ImagePlus />}
              loading={busy === 'upload'}
              onClick={() => inputRef.current?.click()}
            >
              Upload a picture
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 />}
              disabled={!hasPicture}
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              No picture
            </Button>
          </div>
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            onFiles={([file]) => {
              if (file) void takePicture('upload', () => Promise.resolve(file));
            }}
          />
          <SegmentedControl
            ariaLabel="Search for"
            options={KINDS}
            value={kind}
            onChange={setKind}
          />
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-500" />
            <TextInput
              aria-label="Search AniList"
              value={text}
              placeholder="Search AniList, e.g. Frieren"
              onChange={(e) => setText(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {status === 'loading' && <p className="text-xs text-neutral-500">Searching…</p>}
          {status === 'error' && (
            <p className="text-xs text-red-400">Search didn&apos;t work. Check your connection.</p>
          )}
          {results && results.length === 0 && status === 'idle' && (
            <p className="text-xs text-neutral-500">
              Nothing found. Movies that aren&apos;t anime: upload a poster instead.
            </p>
          )}
          {results && results.length > 0 && (
            <ul className="grid grid-cols-4 gap-1.5" aria-label="Search results">
              {results.map((r) => (
                <li key={r.key}>
                  <button
                    type="button"
                    onClick={() => pickResult(r)}
                    disabled={busy !== null}
                    title={r.name}
                    aria-label={`Use ${r.name}`}
                    className="relative block aspect-[3/4] w-full overflow-hidden rounded bg-neutral-800 disabled:opacity-60"
                  >
                    <img
                      src={r.image}
                      alt=""
                      loading="lazy"
                      crossOrigin="anonymous"
                      className="size-full object-cover"
                    />
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/75 px-1 text-[10px] text-white">
                      {busy === r.key ? 'Adding…' : r.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
