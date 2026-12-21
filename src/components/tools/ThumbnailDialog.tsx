import { ImagePlus, Loader2, MonitorPlay } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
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
import { THUMBNAIL_LOOKS, type ThumbnailLookId, type ThumbnailShape } from '@/utils/thumbnail';

/** The first picture already in the design, to start from. */
function designPicture(): File | null {
  const { cells } = useEditorStore.getState();
  for (const items of Object.values(cells)) {
    const picture = items.find((item) => item.kind === 'image');
    if (picture) return picture.file;
  }
  return null;
}

/**
 * Thumbnail maker: a picture and a title become a YouTube thumbnail or a Reels cover,
 * with the person or character cut out in front. Starts afresh each time it opens.
 */
export function ThumbnailDialog() {
  const open = useUiStore((s) => s.thumbnail);
  return open ? <ThumbnailForm /> : null;
}

function ThumbnailForm() {
  const t = useT();
  const close = () => useUiStore.getState().setThumbnail(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(designPicture);
  const [preview, setPreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('');
  const [shape, setShape] = useState<ThumbnailShape>('wide');
  const [look, setLook] = useState<ThumbnailLookId>('yellow');
  const [cutout, setCutout] = useState(true);
  const [kind, setKind] = useState<CutoutKind>(lastCutoutKind);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const make = async () => {
    if (!file) return;
    const toast = useUiStore.getState().showToast;
    if (cutout && !(await askModel(cutoutModelId(kind)))) return;
    if (cutout) rememberCutoutKind(kind);
    setBusy(0);
    try {
      const found = await makeThumbnail({
        file,
        title,
        tag,
        look,
        shape,
        cutout: cutout ? kind : null,
        onProgress: setBusy,
      });
      if (!found) {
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
      : busy < 1 && cutout
        ? t('Downloading the cut-out model… {percent}%', { percent: Math.round(busy * 100) })
        : t('Cutting out and laying out…');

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
          disabled={!file || busy !== null}
          icon={busy !== null ? <Loader2 className="animate-spin" /> : <MonitorPlay />}
          onClick={() => void make()}
        >
          {busy !== null ? busyLabel : t('Make thumbnail')}
        </Button>
      }
    >
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cn(
            'relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-700 bg-neutral-800/50 text-sm text-neutral-300',
            preview && 'border-solid',
          )}
        >
          {preview ? (
            <>
              <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute bottom-2 right-2 rounded-lg bg-black/70 px-2 py-1 text-xs">
                {t('Change picture')}
              </span>
            </>
          ) : (
            <span className="flex flex-col items-center gap-2">
              <ImagePlus className="size-6" aria-hidden />
              {t('Pick a picture of you or a character')}
            </span>
          )}
        </button>
        <HiddenFileInput
          ref={fileRef}
          accept="image/*"
          onFiles={(files) => setFile(files[0] ?? null)}
        />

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

        <div className="space-y-2">
          <Toggle
            label={t('Cut out the person or character')}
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
      </div>
    </ToolDialog>
  );
}
