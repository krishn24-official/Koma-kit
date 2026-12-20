import {
  Aperture,
  BookImage,
  Eraser,
  ImagePlus,
  ImageUpscale,
  Layers2,
  PenLine,
  Palette,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { useStickerUpload } from '@/hooks/useStickerUpload';
import { afterPicturesAdded } from '@/store/faceActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore, type ObjectRemoveTarget, type PictureTool } from '@/store/useUiStore';
import { readMediaFile, revokeMedia } from '@/utils/media';
import { listDesignPictures, type DesignPicture } from './pictureTarget';

const TOOLS: Record<PictureTool, { title: string; text: string; icon: React.ReactNode }> = {
  bgRemove: {
    title: 'Remove background',
    text: 'Choose a picture to cut out of its background.',
    icon: <Eraser />,
  },
  objectRemove: {
    title: 'Remove object',
    text: 'Choose a picture, then paint over what to remove.',
    icon: <Wand2 />,
  },
  upscale: {
    title: 'Upscale',
    text: 'Choose a picture to make larger and sharper.',
    icon: <ImageUpscale />,
  },
  manga: {
    title: 'Manga filter',
    text: 'Choose a photo to turn into black-and-white manga art.',
    icon: <BookImage />,
  },
  bgBlur: {
    title: 'Blur background',
    text: 'Choose a picture: the person or character stays sharp and what is behind gets blurred.',
    icon: <Aperture />,
  },
  lineArt: {
    title: 'Line art',
    text: 'Choose a picture to turn into ink lines or a pencil drawing.',
    icon: <PenLine />,
  },
  posterLook: {
    title: 'Poster looks',
    text: 'Choose a picture for a duotone, glitch or pixel-art look.',
    icon: <Palette />,
  },
  charFront: {
    title: 'Character in front of text',
    text: 'Choose a picture: a cut-out of the character goes over your text, like a thumbnail.',
    icon: <Layers2 />,
  },
};

/** Opens `tool` on the picture at `target`. */
function openTool(tool: PictureTool, target: ObjectRemoveTarget) {
  const ui = useUiStore.getState();
  ui.setPictureToolStart(null);
  if (tool === 'bgRemove') ui.setBgRemove(target);
  else if (tool === 'objectRemove') ui.setObjectRemove(target);
  else if (tool === 'manga') ui.setScreentone(target);
  else if (tool === 'bgBlur') ui.setBgBlur(target);
  else if (tool === 'lineArt') ui.setLineArt(target);
  else if (tool === 'posterLook') ui.setPosterLook(target);
  else if (tool === 'charFront') ui.setCharFront(target);
  else ui.setUpscale(target);
}

const keyOf = (p: DesignPicture) =>
  p.target.kind === 'element' ? p.target.id : `${p.target.index}:${p.target.itemId}`;

/**
 * The first step of a picture tool opened from Home, the side menu, search or a link
 * (?open=remove-bg, remove-object, upscale, manga-filter, blur-bg, line-art, poster-looks,
 * character-front): pick a new picture, or one already in the design. A new picture goes into
 * the first empty box, or onto the canvas when every box is full, so the design that
 * was there is kept. A browser only opens its file picker after a tap, so the link
 * can't open it by itself.
 */
export function PictureToolStartDialog() {
  const tool = useUiStore((s) => s.pictureToolStart);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadSticker = useStickerUpload();
  const [loading, setLoading] = useState(false);
  // A picture shared to the app goes straight in, instead of asking for one.
  const startFile = useUiStore((s) => s.pictureToolStartFile);
  const addRef = useRef<((files: File[]) => Promise<void>) | null>(null);
  useEffect(() => {
    if (!tool || !startFile) return;
    useUiStore.setState({ pictureToolStartFile: null });
    void addRef.current?.([startFile]);
  }, [tool, startFile]);
  if (!tool) return null;

  const info = TOOLS[tool];
  const pictures = listDesignPictures();
  const close = () => useUiStore.getState().setPictureToolStart(null);

  const addPicture = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const showToast = useUiStore.getState().showToast;
    setLoading(true);
    try {
      const media = await readMediaFile(file).catch(() => null);
      if (!media) {
        showToast(`Couldn't open "${file.name}"`, 'error');
        return;
      }
      if (media.kind !== 'image') {
        revokeMedia(media);
        showToast('Please choose a picture, not a video', 'error');
        return;
      }
      const store = useEditorStore.getState();
      if (store.fillEmptyCells([media]) > 0) {
        void afterPicturesAdded([media.id]);
        const cells = useEditorStore.getState().cells;
        const index = Object.keys(cells)
          .map(Number)
          .find((i) => cells[i]?.some((item) => item.id === media.id));
        if (index !== undefined) {
          openTool(tool, { kind: 'cell', index, itemId: media.id });
          return;
        }
      }
      // Every box is taken: put it on the canvas instead.
      revokeMedia(media);
      const before = new Set(useEditorStore.getState().elements.map((e) => e.id));
      await uploadSticker(null, [file]);
      const added = useEditorStore
        .getState()
        .elements.find((e) => !before.has(e.id) && e.type === 'sticker');
      if (added) openTool(tool, { kind: 'element', id: added.id });
    } finally {
      setLoading(false);
    }
  };
  addRef.current = addPicture;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !loading) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picture-tool-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="picture-tool-title" className="flex items-center gap-2 font-semibold">
            <span className="text-brand-400 [&>svg]:size-5" aria-hidden>
              {info.icon}
            </span>
            {info.title}
          </h2>
          <IconButton label="Close" icon={<X />} disabled={loading} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">{info.text}</p>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<ImagePlus />}
            loading={loading}
            onClick={() => inputRef.current?.click()}
          >
            Choose a picture
          </Button>
          <HiddenFileInput
            ref={inputRef}
            accept="image/*"
            onFiles={(files) => void addPicture(files)}
          />
          {pictures.length > 0 && (
            <>
              <p className="text-sm text-neutral-400">Or use one in your design</p>
              <ul className="grid grid-cols-3 gap-2">
                {pictures.map((p) => (
                  <li key={keyOf(p)}>
                    <button
                      type="button"
                      aria-label={`${p.label}${p.fileName ? `, ${p.fileName}` : ''}`}
                      disabled={loading}
                      onClick={() => openTool(tool, p.target)}
                      className="relative block aspect-square w-full overflow-hidden rounded-lg border-2 border-transparent bg-neutral-800 transition-colors hover:border-brand-500 focus-visible:border-brand-500"
                    >
                      <img src={p.src} alt="" className="size-full object-contain" />
                      <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                        {p.label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-xs text-neutral-500">
            Runs on this device; the picture is never uploaded.
          </p>
        </div>
      </div>
    </div>
  );
}
