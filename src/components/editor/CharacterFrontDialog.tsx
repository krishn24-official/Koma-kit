import { PersonStanding, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { cutoutModelMb } from '@/constants/cutoutModel';
import { useCutoutKind } from '@/hooks/useCutoutKind';
import {
  addCharacterInFront,
  characterTop,
  followerOf,
  removeCharacterInFront,
} from '@/store/characterFront';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { CutoutKindPicker } from './CutoutKindPicker';
import { usePictureTarget } from './pictureTarget';

/** Longest side of the cut-out copy. */
const FULL_SIDE = 4096;

/**
 * Character in front of text (the thumbnail look): finds the character with a cut-out
 * model (anime or photo; downloaded once, runs on the device) and puts a cut-out copy
 * exactly over the picture, above the texts, so the texts show behind the character.
 */
export function CharacterFrontDialog() {
  const target = useUiStore((s) => s.charFront);
  const close = () => useUiStore.getState().setCharFront(null);
  const picture = usePictureTarget(target);
  const hasCopy = useEditorStore((s) => (target ? followerOf(s.elements, target) !== null : false));
  const { kind, setKind, saved: modelSaved, recheck } = useCutoutKind();
  const modelMb = cutoutModelMb(kind);
  const [state, setState] = useState<
    { step: 'download'; progress: number } | { step: 'run' } | null
  >(null);
  const busy = state !== null;

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setCharFront(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, busy]);

  if (!target || !picture) return null;
  const toast = useUiStore.getState().showToast;

  const run = async () => {
    if (
      !modelSaved &&
      !window.confirm(
        `This downloads the ${kind === 'anime' ? 'anime' : 'photo'} cut-out model (${modelMb} MB) once and keeps it on this device. Best on Wi-Fi. Continue?`,
      )
    ) {
      return;
    }
    setState({ step: 'download', progress: 0 });
    try {
      const { cutOut, keptShare } = await import('@/utils/autoCutout');
      const image = await loadImage(picture.src!);
      let running = false;
      const found = await cutOut(kind, image, FULL_SIDE, (progress) => {
        if (progress >= 1 && !running) {
          running = true;
          setState({ step: 'run' });
        } else if (!running) {
          setState({ step: 'download', progress });
        }
      });
      await recheck();
      if (keptShare(found) < 0.01) {
        toast(
          kind === 'anime'
            ? 'No character found. For photos, pick Photo'
            : 'Nothing found to bring to the front',
          'error',
        );
        return;
      }
      const blob = await canvasToBlob(found, 'image/png');
      const file = new File([blob], 'character.png', { type: 'image/png' });
      const hadText = useEditorStore.getState().elements.some((e) => e.type === 'text');
      if (!addCharacterInFront(target, file, found.width, found.height, characterTop(found))) {
        toast("Couldn't place the character", 'error');
        return;
      }
      toast(
        hadText
          ? 'Character in front: your texts now show behind it'
          : 'Character in front: edit the title behind it',
        'success',
      );
      close();
    } catch (error) {
      console.error(error);
      toast(
        error instanceof Error && /download/i.test(error.message)
          ? error.message
          : "Couldn't find the character on this device",
        'error',
      );
    } finally {
      setState(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="char-front-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="char-front-title" className="font-semibold">
            Character in front of text
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">
            Finds the character (or person, pet or thing) and keeps it in front, so your title shows
            behind it, like on thumbnails. It moves with the picture.
          </p>
          <CutoutKindPicker value={kind} onChange={(k) => !busy && setKind(k)} />
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<PersonStanding />}
            loading={busy}
            onClick={() => void run()}
          >
            {state?.step === 'download'
              ? `Downloading model… ${Math.round(state.progress * 100)}%`
              : state?.step === 'run'
                ? 'Finding the character…'
                : `${hasCopy ? 'Find the character again' : 'Bring the character to the front'}${
                    modelSaved === false ? ` (${modelMb} MB download)` : ''
                  }`}
          </Button>
          {state?.step === 'download' && (
            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
              <div
                className="h-full bg-brand-500 transition-[width]"
                style={{ width: `${state.progress * 100}%` }}
              />
            </div>
          )}
          {hasCopy && !busy && (
            <Button
              fullWidth
              icon={<Trash2 />}
              onClick={() => {
                removeCharacterInFront(target);
                toast('The character is no longer in front', 'info');
                close();
              }}
            >
              Stop keeping it in front
            </Button>
          )}
          <p className="text-xs text-neutral-500">
            Runs on this device; the picture is never uploaded. Uses the same model as Remove
            background.
          </p>
        </div>
      </div>
    </div>
  );
}
