import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n';
import { canShareFiles } from '@/hooks/useExport';
import { forgetSticker, keptFile, listStickers, type KeptSticker } from '@/store/stickerHistory';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';

/** The last stickers made: tap one to share (or save) it again. */
export function StickerRecent({ refresh }: { refresh: number }) {
  const t = useT();
  const [list, setList] = useState<KeptSticker[]>([]);
  const [canShare] = useState(canShareFiles);

  useEffect(() => {
    let cancelled = false;
    void listStickers()
      .then((kept) => {
        if (!cancelled) setList(kept);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  if (list.length === 0) return null;

  const use = async (sticker: KeptSticker) => {
    const file = keptFile(sticker);
    if (canShare && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        useUiStore.getState().setReadyToShare(file);
      }
      return;
    }
    downloadBlob(file, file.name);
    useUiStore.getState().showToast(t('Sticker saved again'), 'success');
  };

  const forget = async (id: string) => {
    await forgetSticker(id);
    setList((l) => l.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-2 pt-2">
      <p className="text-xs font-semibold tracking-wider text-neutral-400 uppercase">
        {t('Recent stickers')}
      </p>
      <ul className="grid grid-cols-4 gap-2" aria-label={t('Recent stickers')}>
        {list.map((sticker) => (
          <li key={sticker.id} className="relative">
            <button
              type="button"
              onClick={() => void use(sticker)}
              aria-label={canShare ? t('Share this sticker') : t('Save this sticker')}
              className="block aspect-square w-full overflow-hidden rounded-lg border border-neutral-800 bg-[repeating-conic-gradient(#3f3f46_0_25%,#27272a_0_50%)] bg-[length:16px_16px]"
            >
              <Thumb sticker={sticker} />
            </button>
            <button
              type="button"
              aria-label={t('Remove from recent')}
              onClick={() => void forget(sticker.id)}
              className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full border border-neutral-700 bg-neutral-900 text-neutral-300 hover:text-white [&_svg]:size-3.5"
            >
              <X aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Thumb({ sticker }: { sticker: KeptSticker }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const link = URL.createObjectURL(sticker.file);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [sticker.file]);
  if (!url) return null;
  return sticker.type.startsWith('video/') ? (
    <video src={url} muted playsInline preload="metadata" className="size-full object-cover" />
  ) : (
    <img src={url} alt="" className="size-full object-contain" />
  );
}
