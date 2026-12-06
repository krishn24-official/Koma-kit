import { Aperture, Check, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { CUTOUT_MODEL_BYTES, deleteCutoutModel, isCutoutModelSaved } from '@/constants/cutoutModel';
import { useUiStore } from '@/store/useUiStore';
import { blurBackground, type BlurSettings } from '@/utils/backgroundBlur';
import { canvasToBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import { putBack, usePictureTarget } from './pictureTarget';

/** Longest side worked on while previewing (fast on phones) and when applying. */
const PREVIEW_SIDE = 1024;
const FULL_SIDE = 4096;
const MODEL_MB = Math.round(CUTOUT_MODEL_BYTES / 1e6);

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** `source` drawn at most `maxSide` on its longest side. */
function scaled(source: CanvasImageSource, w: number, h: number, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** How much of the picture the found character covers (0–1). */
function characterShare(character: HTMLCanvasElement): number {
  const side = 64;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(character, 0, 0, side, side);
  const data = ctx.getImageData(0, 0, side, side).data;
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) solid++;
  return solid / (side * side);
}

/**
 * Blur background ("portrait mode") for a picture on the canvas or in a box: the anime
 * cut-out model finds the character (downloaded once, runs on the device), which stays
 * sharp while the background is blurred and, if wanted, darkened. The preview is the
 * same steps on a smaller copy, with the blur scaled to match. Apply replaces the
 * picture (Undo brings the original back).
 */
export function BlurBackgroundDialog() {
  const target = useUiStore((s) => s.bgBlur);
  const close = () => useUiStore.getState().setBgBlur(null);
  const picture = usePictureTarget(target);
  const src = picture?.src ?? null;

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  /** The character alone (full size), once found. */
  const [character, setCharacter] = useState<HTMLCanvasElement | null>(null);
  const [settings, setSettings] = useState<BlurSettings>({ blur: 0.5, darken: 0 });
  const [state, setState] = useState<
    { step: 'download'; progress: number } | { step: 'run' } | { step: 'save' } | null
  >(null);
  const [modelSaved, setModelSaved] = useState<boolean | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const small = useRef<{ picture: HTMLCanvasElement; character: HTMLCanvasElement } | null>(null);
  const busy = state !== null;

  useEffect(() => {
    setImage(null);
    setCharacter(null);
    small.current = null;
    if (!src) return;
    void isCutoutModelSaved().then(setModelSaved);
    let cancelled = false;
    loadImage(src)
      .then((img) => {
        if (!cancelled) setImage(img);
      })
      .catch(() => useUiStore.getState().showToast("Couldn't open the picture", 'error'));
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setBgBlur(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, busy]);

  // The preview: the picture as it is until the character is found, then the result.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    if (character && !small.current) {
      small.current = {
        picture: scaled(image, w, h, PREVIEW_SIDE),
        character: scaled(character, character.width, character.height, PREVIEW_SIDE),
      };
    }
    const frame = requestAnimationFrame(() => {
      const shown = small.current
        ? blurBackground(
            small.current.picture,
            small.current.character,
            small.current.picture.width,
            small.current.picture.height,
            settings,
          )
        : scaled(image, w, h, PREVIEW_SIDE);
      canvas.width = shown.width;
      canvas.height = shown.height;
      canvas.getContext('2d')!.drawImage(shown, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [image, character, settings]);

  if (!target || !picture || !src) return null;

  const findCharacter = async () => {
    if (!image) return;
    if (
      !modelSaved &&
      !window.confirm(
        `This downloads the anime cut-out model (${MODEL_MB} MB) once and keeps it on this device. Best on Wi-Fi. Continue?`,
      )
    ) {
      return;
    }
    setState({ step: 'download', progress: 0 });
    try {
      // The runtime is loaded only now, the first time it's used.
      const { cutOutCharacter } = await import('@/utils/animeCutout');
      let running = false;
      const found = await cutOutCharacter(image, FULL_SIDE, (progress) => {
        if (progress >= 1 && !running) {
          running = true;
          setState({ step: 'run' });
        } else if (!running) {
          setState({ step: 'download', progress });
        }
      });
      setModelSaved(await isCutoutModelSaved());
      if (characterShare(found) < 0.01) {
        useUiStore.getState().showToast("Couldn't find a character in this picture", 'error');
        return;
      }
      small.current = null;
      setCharacter(found);
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && /download/i.test(error.message)
            ? error.message
            : "Couldn't find the character on this device",
          'error',
        );
    } finally {
      setState(null);
    }
  };

  const apply = async () => {
    if (!image || !character) return;
    setState({ step: 'save' });
    try {
      const result = blurBackground(image, character, character.width, character.height, settings);
      const original = picture.file;
      const jpeg = original?.type === 'image/jpeg';
      const blob = await canvasToBlob(result, jpeg ? 'image/jpeg' : 'image/png', 0.92);
      const base = (original?.name ?? 'picture').replace(/\.[^.]+$/, '');
      const file = new File([blob], `${base}-blurred.${jpeg ? 'jpg' : 'png'}`, {
        type: jpeg ? 'image/jpeg' : 'image/png',
      });
      putBack(target, picture, file, result.width, result.height);
      useUiStore.getState().showToast('Background blurred', 'success');
      close();
    } catch {
      useUiStore.getState().showToast("Couldn't save the picture", 'error');
    } finally {
      setState(null);
    }
  };

  const deleteModel = async () => {
    await deleteCutoutModel();
    const { unloadModel } = await import('@/utils/animeCutout');
    unloadModel();
    setModelSaved(false);
    useUiStore.getState().showToast(`Freed ${MODEL_MB} MB`, 'info');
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
        aria-labelledby="bg-blur-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="bg-blur-title" className="font-semibold">
            Blur background
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-sm text-neutral-300">
            Keeps the character sharp and blurs everything behind it, so it stands out. Made for
            anime characters.
          </p>
          <div className="flex justify-center rounded-lg bg-neutral-950 p-2">
            {image ? (
              <canvas
                ref={canvasRef}
                aria-label="Preview"
                className="max-h-[40dvh] max-w-full object-contain"
              />
            ) : (
              <p className="py-16 text-sm text-neutral-600">Opening the picture…</p>
            )}
          </div>

          {character ? (
            <>
              <Slider
                label="Blur"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.blur}
                onChange={(blur) => setSettings((s) => ({ ...s, blur }))}
                formatValue={percent}
              />
              <Slider
                label="Darken background"
                min={0}
                max={0.7}
                step={0.05}
                value={settings.darken}
                onChange={(darken) => setSettings((s) => ({ ...s, darken }))}
                formatValue={percent}
              />
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Check />}
                loading={state?.step === 'save'}
                onClick={() => void apply()}
              >
                Apply
              </Button>
            </>
          ) : (
            <div className="space-y-2">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Aperture />}
                disabled={!image}
                loading={busy}
                onClick={() => void findCharacter()}
              >
                {state?.step === 'download'
                  ? `Downloading model… ${Math.round(state.progress * 100)}%`
                  : state?.step === 'run'
                    ? 'Finding the character…'
                    : modelSaved === false
                      ? `Blur background (${MODEL_MB} MB download)`
                      : 'Blur background'}
              </Button>
              {state?.step === 'download' && (
                <div className="h-1.5 overflow-hidden rounded-full bg-neutral-700">
                  <div
                    className="h-full bg-brand-500 transition-[width]"
                    style={{ width: `${state.progress * 100}%` }}
                  />
                </div>
              )}
              {modelSaved === false && !busy && (
                <p className="text-xs text-neutral-400">
                  Uses the same model as Remove background, so it's downloaded only once for both.
                </p>
              )}
            </div>
          )}
          <p className="text-xs text-neutral-500">
            Runs on this device; the picture is never uploaded.
          </p>
          {modelSaved && !busy && (
            <button
              type="button"
              onClick={() => void deleteModel()}
              className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete the downloaded model ({MODEL_MB} MB)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
