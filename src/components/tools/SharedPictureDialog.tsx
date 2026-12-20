import { Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { TOOLS, type Tool } from '@/constants/tools';
import { useT } from '@/i18n';
import { addPicturesToDesign, closeScreens, startNewDesign } from '@/store/navigation';
import { useToolNavStore } from '@/store/useToolNavStore';
import { useUiStore, type PictureTool } from '@/store/useUiStore';

/** The picture tools that start from their own "choose a picture" step. */
const PICTURE_TOOLS: Record<string, PictureTool> = {
  'remove-bg': 'bgRemove',
  upscale: 'upscale',
  'manga-filter': 'manga',
  'line-art': 'lineArt',
  'blur-bg': 'bgBlur',
  'poster-looks': 'posterLook',
  'remove-object': 'objectRemove',
  'character-front': 'charFront',
};

/** What can be made from shared pictures, in this order (ids from constants/tools.ts). */
const CHOICES = [
  'wallpaper',
  'from-pictures',
  'sticker',
  'remove-bg',
  'upscale',
  'manga-filter',
  'line-art',
  'blur-bg',
  'poster-looks',
  'remove-object',
  'character-front',
  'compress',
] as const;

/** Opens the tool `id` with the shared pictures (the first, or all where it takes many). */
function startWith(id: string, files: File[]): void {
  const [first] = files;
  if (!first) return;
  const ui = useUiStore.getState();
  const nav = useToolNavStore.getState();
  nav.setDrawerOpen(false);
  nav.setSearchOpen(false);
  closeScreens();
  ui.setHome(false);

  if (id === 'wallpaper') ui.setWallpaper(true, first);
  else if (id === 'sticker') ui.setStickerMaker(true, first);
  else if (id === 'compress') ui.setCompressImage(true, files);
  else if (id === 'from-pictures') startNewDesign(() => addPicturesToDesign(files));
  else if (PICTURE_TOOLS[id]) ui.setPictureToolStart(PICTURE_TOOLS[id], first);
}

/** Tools that use every shared picture; the rest use the first. */
const TAKES_MANY = new Set(['from-pictures', 'compress']);

/**
 * Asked when pictures are shared to the app (Share → Koma Kit in the gallery): what to
 * make with them. Each choice opens that tool with the picture already in it.
 */
export function SharedPictureDialog() {
  const t = useT();
  const files = useUiStore((s) => s.sharedPictures);
  const close = () => useUiStore.getState().setSharedPictures(null);

  const thumb = useMemo(() => (files?.[0] ? URL.createObjectURL(files[0]) : ''), [files]);
  useEffect(() => () => URL.revokeObjectURL(thumb), [thumb]);
  const [failed, setFailed] = useState(false);

  const tools = CHOICES.map((id) => TOOLS.find((tool) => tool.id === id)).filter(
    (tool): tool is Tool => !!tool,
  );

  if (!files || files.length === 0) return null;
  const many = files.length > 1;

  return (
    <ToolDialog
      id="shared-picture"
      title={t('What do you want to make?')}
      icon={<Share2 />}
      busy={false}
      onClose={close}
    >
      <div className="flex items-center gap-3">
        {thumb && !failed ? (
          <img
            src={thumb}
            alt=""
            onError={() => setFailed(true)}
            className="size-16 shrink-0 rounded-lg border border-neutral-800 object-cover"
          />
        ) : null}
        <p className="text-sm text-neutral-300">
          {many
            ? t('{n} pictures shared. Tools that take one picture use the first.', {
                n: files.length,
              })
            : t('1 picture shared. Pick what to make with it.')}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <li key={tool.id}>
              <button
                type="button"
                onClick={() => {
                  close();
                  startWith(tool.id, files);
                }}
                className="flex h-full w-full flex-col items-start gap-1.5 rounded-xl border border-neutral-800 bg-neutral-800/30 p-3 text-left hover:border-neutral-600 hover:bg-neutral-800/70 focus-visible:border-brand-500 focus-visible:outline-none"
              >
                <Icon className="size-5 text-brand-400" aria-hidden />
                <span className="text-sm font-medium text-neutral-100">{t(tool.title)}</span>
                {many && TAKES_MANY.has(tool.id) && (
                  <span className="text-xs text-neutral-400">
                    {t('All {n} pictures', { n: files.length })}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </ToolDialog>
  );
}
