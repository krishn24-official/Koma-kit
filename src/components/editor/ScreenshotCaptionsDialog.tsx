import { ArrowDown, ArrowUp, Captions, ImagePlus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  CAPTION_COLORS,
  makeCaptionPicture,
  mostShots,
  type CaptionColor,
  type CaptionLayout,
  type CaptionShot,
} from '@/store/screenshotCaptions';
import { useUiStore } from '@/store/useUiStore';
import { readMediaFile } from '@/utils/media';

const LAYOUTS: ReadonlyArray<{ value: CaptionLayout; label: string; hint: string }> = [
  { value: 'strips', label: 'Subtitle strips', hint: 'First whole, then subtitles' },
  { value: 'full', label: 'Full screenshots', hint: 'Every one whole' },
];

const COLORS: ReadonlyArray<{ value: CaptionColor; label: string }> = [
  { value: 'white', label: 'White' },
  { value: 'yellow', label: 'Yellow' },
];

/**
 * Anime screenshot captions: add screenshots, type what's said in each, and get one
 * picture with subtitles, in the editor, ready to change.
 */
export function ScreenshotCaptionsDialog() {
  const open = useUiStore((s) => s.screenshotCaptions);
  const [shots, setShots] = useState<CaptionShot[]>([]);
  const [layout, setLayout] = useState<CaptionLayout>('strips');
  const [color, setColor] = useState<CaptionColor>('white');
  const [reading, setReading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = (used = false) => {
    // Screenshots that weren't used aren't needed any more.
    if (!used) shots.forEach((s) => URL.revokeObjectURL(s.media.src));
    setShots([]);
    useUiStore.getState().setScreenshotCaptions(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        shots.forEach((s) => URL.revokeObjectURL(s.media.src));
        setShots([]);
        useUiStore.getState().setScreenshotCaptions(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, shots]);

  if (!open) return null;

  const add = async (files: File[]) => {
    const pictures = files.filter((f) => f.type.startsWith('image/'));
    if (pictures.length < files.length) {
      useUiStore.getState().showToast('Only pictures can be used here', 'info');
    }
    if (pictures.length === 0) return;
    setReading(true);
    try {
      const added: CaptionShot[] = [];
      for (const file of pictures) {
        try {
          const media = await readMediaFile(file);
          if (media.kind === 'image') added.push({ media, caption: '' });
        } catch {
          // Skip pictures that can't be opened.
        }
      }
      setShots((before) => [...before, ...added]);
    } finally {
      setReading(false);
    }
  };

  const update = (index: number, caption: string) =>
    setShots((list) => list.map((s, i) => (i === index ? { ...s, caption } : s)));
  const move = (index: number, by: number) =>
    setShots((list) => {
      const to = index + by;
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[index], next[to]] = [next[to]!, next[index]!];
      return next;
    });
  const remove = (index: number) =>
    setShots((list) => {
      URL.revokeObjectURL(list[index]!.media.src);
      return list.filter((_, i) => i !== index);
    });

  const most = mostShots(shots, layout);
  const tooMany = shots.length > most;

  const make = () => {
    if (shots.length === 0) return;
    // Screenshots past the limit aren't used.
    shots.slice(most).forEach((s) => URL.revokeObjectURL(s.media.src));
    makeCaptionPicture(shots, layout, color);
    close(true);
    useUiStore
      .getState()
      .showToast(
        'Captions ready. Tap any caption to edit it, or a box to swap its screenshot',
        'success',
      );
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
        aria-labelledby="screenshot-captions-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[86dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="screenshot-captions-title" className="flex items-center gap-2 font-semibold">
            <Captions className="size-5 text-brand-400" aria-hidden />
            Anime screenshot captions
          </h2>
          <IconButton label="Close" icon={<X />} onClick={() => close()} />
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
          {shots.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-neutral-400">
              Add anime screenshots in the order they happen, then type what's said in each.
            </p>
          ) : (
            <ol className="space-y-2">
              {shots.map((shot, i) => (
                <li
                  key={shot.media.id}
                  className={
                    i >= most
                      ? 'flex items-center gap-2 rounded-lg bg-neutral-800/40 p-2 opacity-50'
                      : 'flex items-center gap-2 rounded-lg bg-neutral-800/40 p-2'
                  }
                >
                  <img
                    src={shot.media.src}
                    alt={`Screenshot ${i + 1}`}
                    className="h-12 w-20 shrink-0 rounded object-cover"
                  />
                  <TextInput
                    aria-label={`Caption ${i + 1}`}
                    placeholder={i === 0 ? 'e.g. I’ll become the Pirate King!' : 'Caption'}
                    value={shot.caption}
                    onChange={(e) => update(i, e.target.value)}
                    className="min-w-0 flex-1"
                  />
                  <div className="flex shrink-0 flex-col">
                    <IconButton
                      label="Move up"
                      className="size-7"
                      icon={<ArrowUp />}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    />
                    <IconButton
                      label="Move down"
                      className="size-7"
                      icon={<ArrowDown />}
                      disabled={i === shots.length - 1}
                      onClick={() => move(i, 1)}
                    />
                  </div>
                  <IconButton label="Remove" icon={<Trash2 />} onClick={() => remove(i)} />
                </li>
              ))}
            </ol>
          )}
          <Button
            fullWidth
            icon={<ImagePlus />}
            loading={reading}
            onClick={() => inputRef.current?.click()}
          >
            {shots.length === 0 ? 'Add screenshots' : 'Add more'}
          </Button>
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            multiple
            onFiles={(files) => void add(files)}
          />
          {tooMany && (
            <p className="text-center text-xs text-amber-400">
              Only the first {most} fit in one picture this way. The rest are left out.
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-3 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <SegmentedControl
            ariaLabel="Layout"
            options={LAYOUTS}
            value={layout}
            onChange={setLayout}
          />
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-400">Caption color</span>
            <div className="flex-1">
              <SegmentedControl
                ariaLabel="Caption color"
                options={COLORS}
                value={color}
                onChange={setColor}
              />
            </div>
            <span
              className="size-6 shrink-0 rounded-full border border-neutral-600"
              style={{ background: CAPTION_COLORS[color] }}
              aria-hidden
            />
          </div>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Captions />}
            disabled={shots.length === 0 || reading}
            onClick={make}
          >
            {shots.length === 0 ? 'Add screenshots first' : 'Make captioned picture'}
          </Button>
          <p className="text-center text-xs text-neutral-500">
            Replaces the current design. Undo brings it back.
          </p>
        </div>
      </div>
    </div>
  );
}
