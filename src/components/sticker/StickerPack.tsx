import { ArrowLeft, Download, ImagePlus, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { CUTOUT_MODELS, cutoutModelMb, type CutoutKind } from '@/constants/cutoutModel';
import { useCutoutKind } from '@/hooks/useCutoutKind';
import { useUiStore } from '@/store/useUiStore';
import { useT } from '@/i18n';
import { downloadBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { trimPicture, type StickerLook } from '@/utils/sticker';

/** WhatsApp sticker packs hold 3 to 30 stickers. */
export const PACK_MIN = 3;
export const PACK_MAX = 30;

const CUT_KINDS: ReadonlyArray<{ value: CutoutKind; label: string }> = [
  { value: 'anime', label: CUTOUT_MODELS.anime.label },
  { value: 'general', label: CUTOUT_MODELS.general.label },
];

interface Props {
  /** Outline from the single sticker's settings (captions aren't used in a pack). */
  look: StickerLook;
  canShare: boolean;
  onBack: () => void;
}

/** Many pictures at once, each a still sticker with the same outline, saved as one .zip. */
export function StickerPack({ look, canShare, onBack }: Props) {
  const t = useT();
  const [files, setFiles] = useState<File[]>([]);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [busy, setBusy] = useState('');
  const cut = useCutoutKind();
  const inputRef = useRef<HTMLInputElement>(null);
  const { showToast, setReadyToShare } = useUiStore.getState();

  const pick = (picked: File[]) => {
    const images = picked.filter((f) => f.type.startsWith('image/'));
    if (images.length > PACK_MAX) {
      showToast(
        t('A pack holds up to {n} stickers; the first {n} are used', { n: PACK_MAX }),
        'info',
      );
    }
    setFiles(images.slice(0, PACK_MAX));
  };

  const make = async (action: 'download' | 'share') => {
    if (
      removeBackground &&
      !cut.saved &&
      !window.confirm(
        t(
          "Removing backgrounds needs a {mb} MB model. It's downloaded once and kept on this device. Download it now?",
          { mb: cutoutModelMb(cut.kind) },
        ),
      )
    ) {
      return;
    }
    const plain = { ...look, caption: '', motion: 'none' as const };
    const made: { name: string; blob: Blob }[] = [];
    let icon: Blob | null = null;
    try {
      const exporter = await import('@/utils/stickerExport');
      const cutter = removeBackground ? await import('@/utils/autoCutout') : null;
      for (const [i, file] of files.entries()) {
        setBusy(t('Making sticker {n} of {total}…', { n: i + 1, total: files.length }));
        const url = URL.createObjectURL(file);
        let image: HTMLImageElement;
        try {
          image = await loadImage(url).finally(() => URL.revokeObjectURL(url));
        } catch {
          showToast(t("Skipped {name}: couldn't open it", { name: file.name }), 'info');
          continue;
        }
        let source: HTMLCanvasElement | HTMLImageElement = image;
        if (cutter) {
          const cutout = await cutter.cutOut(cut.kind, image, 1200, (f) =>
            setBusy(t('Downloading the background remover… {n}%', { n: Math.round(f * 100) })),
          );
          if (cutter.keptShare(cutout) >= 0.01) source = cutout;
        }
        const picture = trimPicture(source);
        const art = { pictures: [picture], ratio: picture.width / picture.height, fps: 1 };
        made.push({
          name: `sticker-${String(made.length + 1).padStart(2, '0')}.webp`,
          blob: await exporter.stillSticker(art, plain),
        });
        icon ??= await exporter.trayIcon(art, plain);
      }
      void cut.recheck();
      if (made.length === 0) throw new Error(t('No stickers were made'));

      if (action === 'share') {
        const shared = made.map((m) => new File([m.blob], m.name, { type: 'image/webp' }));
        try {
          await navigator.share({ files: shared });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setReadyToShare(shared);
        }
        return;
      }
      const { makeZip } = await import('@/utils/zipWrite');
      const entries = await Promise.all(
        made.map(async (m) => ({ name: m.name, data: new Uint8Array(await m.blob.arrayBuffer()) })),
      );
      if (icon) entries.push({ name: 'tray.png', data: new Uint8Array(await icon.arrayBuffer()) });
      const zip = makeZip(entries);
      downloadBlob(new Blob([zip], { type: 'application/zip' }), 'sticker-pack.zip');
      showToast(t('Pack saved: {n} stickers and a tray icon', { n: made.length }), 'success');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : t("Couldn't make the pack"), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4">
      <Button size="sm" variant="ghost" icon={<ArrowLeft />} disabled={!!busy} onClick={onBack}>
        {t('One sticker')}
      </Button>
      <div className="space-y-2">
        <Button
          fullWidth
          size="lg"
          icon={<ImagePlus />}
          disabled={!!busy}
          onClick={() => inputRef.current?.click()}
        >
          {files.length
            ? t('{n} pictures · choose again', { n: files.length })
            : t('Choose pictures')}
        </Button>
        <p className="text-center text-xs text-neutral-500">
          {PACK_MIN} to {PACK_MAX} pictures. Each becomes a still sticker with the outline you
          picked.
        </p>
      </div>
      {files.length > 0 && (
        <ul className="grid grid-cols-5 gap-1.5" aria-label={t('Chosen pictures')}>
          {files.map((file) => (
            <li key={file.name + file.size} className="truncate text-[10px] text-neutral-500">
              <PackThumb file={file} />
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
        <Toggle
          label={t('Remove the backgrounds')}
          checked={removeBackground}
          onChange={setRemoveBackground}
        />
        {removeBackground && (
          <SegmentedControl
            ariaLabel={t('Kind of pictures')}
            options={CUT_KINDS.map((o) => ({ ...o, label: t(o.label) }))}
            value={cut.kind}
            onChange={cut.setKind}
          />
        )}
      </div>
      {busy && (
        <p className="text-center text-sm text-neutral-400" aria-live="polite">
          {busy}
        </p>
      )}
      {files.length > 0 && files.length < PACK_MIN && (
        <p className="text-center text-sm text-neutral-400">
          WhatsApp packs need at least {PACK_MIN} stickers.
        </p>
      )}
      <div className="flex gap-2">
        {canShare && (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Share2 />}
            disabled={files.length === 0 || !!busy}
            onClick={() => void make('share')}
          >
            {t('Share all')}
          </Button>
        )}
        <Button
          variant={canShare ? 'secondary' : 'primary'}
          size="lg"
          fullWidth
          icon={<Download />}
          disabled={files.length === 0 || !!busy}
          onClick={() => void make('download')}
        >
          {t('Save .zip')}
        </Button>
      </div>
      <p className="text-center text-xs text-neutral-500">
        {t(
          'The .zip has 512 × 512 WebP stickers and a 96 × 96 tray icon, ready for a sticker app.',
        )}
      </p>
      <HiddenFileInput
        ref={inputRef}
        accept="image/*"
        multiple
        onFiles={(picked) => pick(Array.from(picked))}
      />
    </div>
  );
}

function PackThumb({ file }: { file: File }) {
  const [url] = useState(() => URL.createObjectURL(file));
  return (
    <img
      src={url}
      alt={file.name}
      onLoad={() => URL.revokeObjectURL(url)}
      className="aspect-square w-full rounded-md bg-neutral-800 object-cover"
    />
  );
}
