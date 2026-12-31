import { ArrowLeftRight, ImagePlus, Loader2, MonitorPlay, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import {
  cutoutModelMb,
  lastCutoutKind,
  rememberCutoutKind,
  type CutoutKind,
} from '@/constants/cutoutModel';
import { useT } from '@/i18n';
import { askModel, cutoutModelId } from '@/store/modelAsk';
import { makeThumbnail } from '@/store/thumbnailMaker';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import {
  THUMBNAIL_LOOKS,
  type ThumbnailArrangement,
  type ThumbnailLookId,
  type ThumbnailShape,
} from '@/utils/thumbnail';

/** How many picture slots each arrangement shows, and how many must be filled. */
const SLOTS: Record<ThumbnailArrangement, { shown: number; needed: number }> = {
  single: { shown: 1, needed: 1 },
  backdrop: { shown: 2, needed: 2 },
  people: { shown: 3, needed: 2 },
  compare: { shown: 2, needed: 2 },
};

/** The first pictures already in the design (up to 3), to start from. */
function designPictures(): (File | null)[] {
  const { cells } = useEditorStore.getState();
  const found = Object.values(cells).flatMap(
    (items) => items.find((item) => item.kind === 'image')?.file ?? [],
  );
  return [0, 1, 2].map((i) => found[i] ?? null);
}

/** A picture to pick, change, swap with the one before it, or take out. */
function PictureSlot({
  file,
  label,
  large,
  onPick,
  onClear,
  onSwap,
}: {
  file: File | null;
  label: string;
  large: boolean;
  onPick: () => void;
  onClear?: () => void;
  onSwap?: () => void;
}) {
  const t = useT();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={onPick}
        aria-label={preview ? `${label}: ${t('Change picture')}` : label}
        className={cn(
          'relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-700 bg-neutral-800/50 text-neutral-300',
          large ? 'aspect-video text-sm' : 'aspect-[3/4] text-xs',
          preview && 'border-solid',
        )}
      >
        {preview ? (
          <>
            <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="absolute bottom-2 right-2 rounded-lg bg-black/70 px-2 py-1 text-xs">
              {large ? t('Change picture') : label}
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 px-2 text-center">
            <ImagePlus className="size-6" aria-hidden />
            {label}
          </span>
        )}
      </button>
      {onSwap && (
        <IconButton
          label={t('Swap with the picture before')}
          className="absolute left-1 top-1 bg-black/70"
          onClick={onSwap}
          icon={<ArrowLeftRight />}
        />
      )}
      {file && onClear && (
        <IconButton
          label={t('Take this picture out')}
          className="absolute right-1 top-1 bg-black/70"
          onClick={onClear}
          icon={<X />}
        />
      )}
    </div>
  );
}

/**
 * Thumbnail maker: one to three pictures and a title become a YouTube thumbnail or a
 * Reels cover, with the people or characters cut out in front. Starts afresh each time it opens.
 */
export function ThumbnailDialog() {
  const open = useUiStore((s) => s.thumbnail);
  return open ? <ThumbnailForm /> : null;
}

function ThumbnailForm() {
  const t = useT();
  const close = () => useUiStore.getState().setThumbnail(false);
  const fileRef = useRef<HTMLInputElement>(null);
  /** The slot the file picker fills. */
  const slotRef = useRef(0);
  const [files, setFiles] = useState<(File | null)[]>(designPictures);
  const [arrangement, setArrangement] = useState<ThumbnailArrangement>('single');
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('');
  const [labels, setLabels] = useState<[string, string]>(() => [t('Before'), t('After')]);
  const [shape, setShape] = useState<ThumbnailShape>('wide');
  const [look, setLook] = useState<ThumbnailLookId>('yellow');
  const [cutout, setCutout] = useState(true);
  const [kind, setKind] = useState<CutoutKind>(lastCutoutKind);
  const [busy, setBusy] = useState<{ fraction: number; index: number } | null>(null);

  const { shown, needed } = SLOTS[arrangement];
  const picked = files.slice(0, shown).filter((f): f is File => f !== null);
  const ready = picked.length >= needed;
  /** The before and the after stay whole. */
  const cuts = cutout && arrangement !== 'compare';

  const pick = (slot: number) => {
    slotRef.current = slot;
    fileRef.current?.click();
  };
  /** Several pictures picked at once fill the slots from the tapped one on. */
  const fill = (chosen: File[]) =>
    setFiles((now) => now.map((f, i) => (i < shown && chosen[i - slotRef.current]) || f));
  const swap = (slot: number) =>
    setFiles((now) => {
      const next = [...now];
      [next[slot - 1], next[slot]] = [now[slot]!, now[slot - 1]!];
      return next;
    });
  const slotLabel = (slot: number) => {
    if (arrangement === 'single') return t('Pick a picture of you or a character');
    if (arrangement === 'backdrop') return slot === 0 ? t('In front') : t('Background');
    if (arrangement === 'compare') return slot === 0 ? t('Before') : t('After');
    return slot === 2 && !files[2]
      ? t('Person 3 (optional)')
      : t('Person {number}', { number: slot + 1 });
  };

  const make = async () => {
    if (!ready) return;
    const toast = useUiStore.getState().showToast;
    if (cuts && !(await askModel(cutoutModelId(kind)))) return;
    if (cuts) rememberCutoutKind(kind);
    setBusy({ fraction: 0, index: 0 });
    try {
      const missed = await makeThumbnail({
        arrangement,
        files: picked,
        title,
        tag,
        labels,
        look,
        shape,
        cutout: cuts ? kind : null,
        onProgress: (fraction, index) => setBusy({ fraction, index }),
      });
      if (missed > 0 && arrangement !== 'single') {
        toast(t('Nothing found to cut out of {count}, used whole.', { count: missed }), 'info');
      } else if (missed > 0) {
        toast(
          kind === 'anime'
            ? t('No character found, so the whole picture is used. For photos, pick Photo.')
            : t('Nothing found to cut out, so the whole picture is used.'),
          'info',
        );
      } else {
        toast(t('Thumbnail made. Tap any part to change it.'), 'success');
      }
      close();
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : String(error);
      toast(t("Couldn't make the thumbnail: {message}", { message }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const busyLabel =
    busy === null
      ? ''
      : busy.fraction < 1 && cuts
        ? t('Downloading the cut-out model… {percent}%', {
            percent: Math.round(busy.fraction * 100),
          })
        : cuts && arrangement === 'people'
          ? t('Cutting out picture {number} of {count}…', {
              number: busy.index + 1,
              count: picked.length,
            })
          : cuts
            ? t('Cutting out and laying out…')
            : t('Laying out…');

  return (
    <ToolDialog
      id="thumbnail"
      title={t('Thumbnail maker')}
      icon={<MonitorPlay />}
      busy={busy !== null}
      onClose={close}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!ready || busy !== null}
          icon={busy !== null ? <Loader2 className="animate-spin" /> : <MonitorPlay />}
          onClick={() => void make()}
        >
          {busy !== null ? busyLabel : t('Make thumbnail')}
        </Button>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('Pictures')}</p>
          <SegmentedControl
            ariaLabel={t('Arrangement')}
            columns={2}
            value={arrangement}
            onChange={setArrangement}
            options={[
              { value: 'single', label: t('One picture') },
              { value: 'backdrop', label: t('Main and background') },
              { value: 'people', label: t('2 or 3 people') },
              { value: 'compare', label: t('Before and after') },
            ]}
          />
        </div>
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${shown}, minmax(0, 1fr))` }}
        >
          {files.slice(0, shown).map((file, i) => (
            <PictureSlot
              key={i}
              file={file}
              label={slotLabel(i)}
              large={shown === 1}
              onPick={() => pick(i)}
              onClear={
                shown > 1
                  ? () => setFiles((now) => now.map((f, k) => (k === i ? null : f)))
                  : undefined
              }
              onSwap={i > 0 && file && files[i - 1] ? () => swap(i) : undefined}
            />
          ))}
        </div>
        <HiddenFileInput ref={fileRef} accept="image/*" multiple={shown > 1} onFiles={fill} />

        {arrangement === 'compare' && (
          <div className="grid grid-cols-2 gap-2">
            {([0, 1] as const).map((i) => (
              <Field key={i} label={i === 0 ? t('First label') : t('Second label')}>
                {(id) => (
                  <TextInput
                    id={id}
                    value={labels[i]}
                    maxLength={14}
                    placeholder={i === 0 ? t('Day 1') : t('Day 30')}
                    onChange={(e) => {
                      const text = e.target.value;
                      setLabels((now) => (i === 0 ? [text, now[1]] : [now[0], text]));
                    }}
                  />
                )}
              </Field>
            ))}
          </div>
        )}

        <Field label={t('Title (big words)')}>
          {(id) => (
            <TextInput
              id={id}
              value={title}
              maxLength={60}
              placeholder={t('I tried it for 30 days')}
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
        </Field>
        <Field label={t('Small tag (optional)')}>
          {(id) => (
            <TextInput
              id={id}
              value={tag}
              maxLength={20}
              placeholder={t('NEW · EP 12 · SHOCKING')}
              onChange={(e) => setTag(e.target.value)}
            />
          )}
        </Field>

        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('For')}</p>
          <SegmentedControl
            ariaLabel={t('Thumbnail size')}
            value={shape}
            onChange={setShape}
            options={[
              { value: 'wide', label: t('YouTube'), hint: '16:9' },
              { value: 'tall', label: t('Reels / Shorts cover'), hint: '9:16' },
            ]}
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('Look')}</p>
          <SegmentedControl
            ariaLabel={t('Thumbnail look')}
            value={look}
            onChange={setLook}
            options={THUMBNAIL_LOOKS.map((l) => ({ value: l.id, label: t(l.label) }))}
          />
        </div>

        {arrangement !== 'compare' && (
          <div className="space-y-2">
            <Toggle
              label={
                arrangement === 'people'
                  ? t('Cut out the people or characters')
                  : t('Cut out the person or character')
              }
              checked={cutout}
              onChange={setCutout}
            />
            {cutout && (
              <SegmentedControl
                ariaLabel={t('Kind of picture')}
                value={kind}
                onChange={setKind}
                options={(['anime', 'general'] as const).map((k) => ({
                  value: k,
                  label: k === 'anime' ? t('Anime / drawn') : t('Photo'),
                  hint: `${cutoutModelMb(k)} MB`,
                }))}
              />
            )}
          </div>
        )}
      </div>
    </ToolDialog>
  );
}
