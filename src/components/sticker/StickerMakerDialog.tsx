import {
  Brush,
  Clapperboard,
  Download,
  ImagePlus,
  Layers,
  Scissors,
  Share2,
  Smile,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { CUTOUT_MODELS, cutoutModelMb, type CutoutKind } from '@/constants/cutoutModel';
import { canShareFiles } from '@/hooks/useExport';
import { useCutoutKind } from '@/hooks/useCutoutKind';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { downloadBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import {
  CAPTION_FONT,
  drawStickerFrame,
  MOTIONS,
  MOTION_SECONDS,
  START_LOOK,
  STICKER_SIDE,
  trimPicture,
  type StickerLook,
} from '@/utils/sticker';
import type { StickerArt } from '@/utils/stickerExport';
import { StickerPack } from './StickerPack';
import { StickerSound, type StickerSoundPick } from './StickerSound';
import { StickerTouchUp } from './StickerTouchUp';

type Kind = 'still' | 'moving' | 'sound';
type View = 'single' | 'pack' | 'touchup';

const KINDS: ReadonlyArray<{ value: Kind; label: string }> = [
  { value: 'still', label: 'Still' },
  { value: 'moving', label: 'Moving' },
  { value: 'sound', label: 'With sound' },
];

const OUTLINES = [
  { value: 0, label: 'None' },
  { value: 0.015, label: 'Thin' },
  { value: 0.025, label: 'Medium' },
  { value: 0.04, label: 'Thick' },
];

const CUT_KINDS: ReadonlyArray<{ value: CutoutKind; label: string }> = [
  { value: 'anime', label: CUTOUT_MODELS.anime.label },
  { value: 'general', label: CUTOUT_MODELS.general.label },
];

const SWATCHES = ['#ffffff', '#111111', '#facc15', '#22c55e', '#38bdf8', '#f472b6', '#ef4444'];

/** Longest side of the picture worked on (cut-out, touch up). */
const WORK_SIDE = 1600;

/** A video a moment is taken from. `art` is null until that part is read. */
interface VideoPick {
  file: File;
  duration: number;
  from: number;
  length: number;
  art: StickerArt | null;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

const copyCanvas = (source: HTMLCanvasElement | HTMLImageElement, k = 1) => {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(width * k));
  out.height = Math.max(1, Math.round(height * k));
  out.getContext('2d')!.drawImage(source, 0, 0, out.width, out.height);
  return out;
};

/** Makes WhatsApp stickers: still or moving WebP, a clip with sound, or a whole pack. */
export function StickerMakerDialog() {
  const open = useUiStore((s) => s.stickerMaker);
  const [view, setView] = useState<View>('single');
  /** The picture as chosen, at the working size. */
  const [base, setBase] = useState<HTMLCanvasElement | null>(null);
  /** The picture being made into a sticker (background removed, touched up). */
  const [working, setWorking] = useState<HTMLCanvasElement | null>(null);
  const [removed, setRemoved] = useState(false);
  const [video, setVideo] = useState<VideoPick | null>(null);
  const [look, setLook] = useState<StickerLook>(START_LOOK);
  const [kind, setKind] = useState<Kind>('still');
  const [sound, setSound] = useState<StickerSoundPick | null>(null);
  const [background, setBackground] = useState('#ffffff');
  const [busy, setBusy] = useState('');
  const [fontReady, setFontReady] = useState(0);
  const cut = useCutoutKind();
  const [canShare] = useState(canShareFiles);
  const pictureRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef(new AbortController());

  const update = (change: Partial<StickerLook>) => setLook((l) => ({ ...l, ...change }));

  // The caption font, so the preview and the files use it from the first frame.
  useEffect(() => {
    if (!open) return;
    void document.fonts
      ?.load(`64px ${CAPTION_FONT}`)
      .then(() => setFontReady((n) => n + 1))
      .catch(() => undefined);
  }, [open]);

  const art = useMemo<StickerArt | null>(() => {
    if (video) return video.art;
    if (!working) return null;
    const trimmed = trimPicture(working);
    return { pictures: [trimmed], ratio: trimmed.width / trimmed.height, fps: 1 };
  }, [video, working]);

  // Outlined pictures for the preview (redone only when the picture's look changes).
  const [outlined, setOutlined] = useState<HTMLCanvasElement[] | null>(null);
  const hasCaption = look.caption.trim() !== '';
  useEffect(() => {
    if (!art) {
      setOutlined(null);
      return;
    }
    let cancelled = false;
    void import('@/utils/stickerExport').then(({ artFor }) => {
      if (!cancelled) setOutlined(artFor(art, look, STICKER_SIDE));
    });
    return () => {
      cancelled = true;
    };
    // Only what changes the outlined pictures' size or colour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, look.outline, look.outlineColor, hasCaption, look.captionAt]);

  // The preview plays the movement or the video moment.
  const isVideo = (art?.pictures.length ?? 0) > 1;
  const moving = kind !== 'still' && (look.motion !== 'none' || isVideo);
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !outlined || !art) return;
    canvas.width = canvas.height = STICKER_SIDE;
    const ctx = canvas.getContext('2d')!;
    const fill = kind === 'sound' ? background : null;
    const shown = kind === 'still' ? { ...look, motion: 'none' as const } : look;
    const at = (t: number) =>
      outlined[Math.floor(t * art.fps + 1e-6) % outlined.length] ?? outlined[0]!;
    if (!moving) {
      drawStickerFrame(ctx, STICKER_SIDE, outlined[0]!, art.ratio, shown, 0, fill);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      drawStickerFrame(ctx, STICKER_SIDE, at(t), art.ratio, shown, t, fill);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [outlined, art, look, kind, background, moving, fontReady, view]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setStickerMaker(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!open) return null;

  const { showToast, setVideoExport, setReadyToShare } = useUiStore.getState();
  const close = () => {
    if (!busy) useUiStore.getState().setStickerMaker(false);
  };

  const loadPicture = async (file: File) => {
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url).finally(() => URL.revokeObjectURL(url));
      const k = Math.min(1, WORK_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
      const picture = copyCanvas(image, k);
      setBase(picture);
      setWorking(copyCanvas(picture));
      setRemoved(false);
      setVideo(null);
      setView('single');
    } catch {
      showToast("Couldn't open that picture. Try a JPG or PNG", 'error');
    }
  };

  const loadVideo = async (file: File) => {
    setBusy('Opening the video…');
    try {
      const { videoLength } = await import('@/utils/stickerExport');
      const duration = await videoLength(file);
      if (!(duration > 0.2)) throw new Error('too short');
      setVideo({ file, duration, from: 0, length: Math.min(2, duration), art: null });
      setBase(null);
      setWorking(null);
      setView('single');
      if (kind === 'still') setKind('moving');
      if (look.motion !== 'none') update({ motion: 'none' });
    } catch (error) {
      console.error(error);
      showToast("Couldn't open that video. Try an MP4", 'error');
    } finally {
      setBusy('');
    }
  };

  const takeMoment = async () => {
    if (!video) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    const cancel = () => controller.abort();
    setBusy('Reading that part of the video…');
    setVideoExport({ progress: 0, cancel });
    try {
      const { videoMoment } = await import('@/utils/stickerExport');
      const moment = await videoMoment(
        video.file,
        video.from,
        video.length,
        (progress) => setVideoExport({ progress, cancel }),
        controller.signal,
      );
      setVideo((v) => (v ? { ...v, art: moment } : v));
    } catch (error) {
      if (!isAbort(error)) {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't read the video", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy('');
    }
  };

  const removeBackground = async () => {
    if (!base) return;
    if (
      !cut.saved &&
      !window.confirm(
        `Removing the background needs a ${cutoutModelMb(cut.kind)} MB model. It's downloaded once and kept on this device. Download it now?`,
      )
    ) {
      return;
    }
    setBusy('Removing the background…');
    try {
      const { cutOut, keptShare } = await import('@/utils/autoCutout');
      const image = await loadImage(base.toDataURL('image/png'));
      const result = await cutOut(cut.kind, image, WORK_SIDE, (f) =>
        setBusy(`Downloading the background remover… ${Math.round(f * 100)}%`),
      );
      void cut.recheck();
      if (keptShare(result) < 0.01) {
        showToast(
          cut.kind === 'anime'
            ? 'No character found. Try "Photo" for real photos'
            : 'Nothing found to keep. Try "Anime" for drawings',
          'info',
        );
        return;
      }
      setWorking(copyCanvas(result, base.width / result.width));
      setRemoved(true);
    } catch (error) {
      console.error(error);
      showToast("Couldn't remove the background", 'error');
    } finally {
      setBusy('');
    }
  };

  const clipLength = sound ? Math.min(sound.length, sound.buffer.duration - sound.from) : 0;

  /** Makes the file for the chosen kind. */
  const make = async (signal: AbortSignal): Promise<{ file: File; note: string | null }> => {
    const exporter = await import('@/utils/stickerExport');
    const cancel = () => controllerRef.current.abort();
    if (kind === 'still') {
      const blob = await exporter.stillSticker(art!, look);
      return { file: new File([blob], 'sticker.webp', { type: 'image/webp' }), note: null };
    }
    if (kind === 'moving') {
      const blob = await exporter.movingSticker(
        art!,
        look,
        (progress) => setVideoExport({ progress, cancel }),
        signal,
      );
      return { file: new File([blob], 'sticker.webp', { type: 'image/webp' }), note: null };
    }
    const { blob, warning } = await exporter.soundStickerVideo(
      art!,
      look,
      { buffer: sound!.buffer, from: sound!.from, length: clipLength },
      background,
      (progress) => setVideoExport({ progress, cancel }),
      signal,
    );
    return { file: new File([blob], 'sound-sticker.mp4', { type: 'video/mp4' }), note: warning };
  };

  const run = async (action: 'download' | 'share') => {
    if (!art) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(kind === 'still' ? 'Making the sticker…' : 'Making it… this can take a moment');
    try {
      const { file, note } = await make(controller.signal);
      setVideoExport(null);
      if (note) showToast(note, 'info');
      if (action === 'download') {
        downloadBlob(file, file.name);
        showToast(
          kind === 'sound'
            ? 'Clip saved. In WhatsApp: Stickers → Create sticker → pick this video'
            : `Sticker saved (${Math.ceil(file.size / 1024)} KB)`,
          'success',
          file,
        );
      } else {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (isAbort(error)) return;
          // Making it outlasted the tap's permission to open the share sheet.
          setReadyToShare(file);
        }
      }
    } catch (error) {
      if (isAbort(error)) showToast('Canceled', 'info');
      else {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't make the sticker", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy('');
    }
  };

  const needsMotion = kind === 'moving' && look.motion === 'none' && !isVideo;
  const needsSound = kind === 'sound' && !sound;
  const ready = !!art && !busy && !needsMotion && !needsSound && view === 'single';
  const started = !!base || !!video;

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
        aria-labelledby="sticker-maker-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="sticker-maker-title" className="flex items-center gap-2 font-semibold">
            <Smile className="size-5 text-brand-400" aria-hidden />
            {view === 'pack' ? 'Sticker pack' : 'Sticker maker'}
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} disabled={!!busy} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {view === 'pack' ? (
            <StickerPack look={look} canShare={canShare} onBack={() => setView('single')} />
          ) : view === 'touchup' && working && base ? (
            <StickerTouchUp
              working={working}
              base={base}
              onCancel={() => setView('single')}
              onDone={(edited) => {
                setWorking(edited);
                setView('single');
              }}
            />
          ) : !started ? (
            <div className="space-y-2">
              <Button
                fullWidth
                size="lg"
                icon={<ImagePlus />}
                onClick={() => pictureRef.current?.click()}
              >
                Choose a picture
              </Button>
              <p className="pb-2 text-center text-xs text-neutral-500">
                A character, a face, a pet… The background can be removed next.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  icon={<Clapperboard />}
                  disabled={!!busy}
                  onClick={() => videoRef.current?.click()}
                >
                  From a video
                </Button>
                <Button icon={<Layers />} disabled={!!busy} onClick={() => setView('pack')}>
                  Make a pack
                </Button>
              </div>
              <p className="text-center text-xs text-neutral-500">
                A video gives a moving sticker from a few seconds of it. A pack makes up to 30
                stickers at once.
              </p>
            </div>
          ) : (
            <>
              <SegmentedControl
                ariaLabel="Sticker kind"
                options={KINDS}
                value={kind}
                onChange={(next) => {
                  setKind(next);
                  if (next === 'moving' && look.motion === 'none' && !video) {
                    update({ motion: 'bounce' });
                  }
                }}
              />
              {art ? (
                <div
                  className={cn(
                    'mx-auto w-full max-w-64 overflow-hidden rounded-xl border border-neutral-800',
                    kind !== 'sound' &&
                      'bg-[repeating-conic-gradient(#3f3f46_0_25%,#27272a_0_50%)] bg-[length:24px_24px]',
                  )}
                >
                  <canvas
                    ref={previewRef}
                    aria-label="Sticker preview"
                    className="block aspect-square w-full"
                  />
                </div>
              ) : null}

              {video ? (
                <VideoMoment
                  video={video}
                  busy={!!busy}
                  onChange={(change) => setVideo((v) => (v ? { ...v, ...change, art: null } : v))}
                  onTake={() => void takeMoment()}
                  onOther={() => videoRef.current?.click()}
                />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      icon={<ImagePlus />}
                      disabled={!!busy}
                      onClick={() => pictureRef.current?.click()}
                    >
                      Another picture
                    </Button>
                    {removed ? (
                      <Button
                        size="sm"
                        icon={<Undo2 />}
                        disabled={!!busy}
                        onClick={() => {
                          setWorking(copyCanvas(base!));
                          setRemoved(false);
                        }}
                      >
                        Keep background
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Scissors />}
                        disabled={!!busy}
                        onClick={() => void removeBackground()}
                      >
                        Remove background
                      </Button>
                    )}
                  </div>
                  {!removed && (
                    <SegmentedControl
                      ariaLabel="Kind of picture"
                      options={CUT_KINDS}
                      value={cut.kind}
                      onChange={cut.setKind}
                    />
                  )}
                  <Button
                    size="sm"
                    fullWidth
                    icon={<Brush />}
                    disabled={!!busy}
                    onClick={() => setView('touchup')}
                  >
                    Touch up by hand (erase or bring back)
                  </Button>
                </>
              )}

              <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
                <p className="text-sm font-medium text-neutral-200">Outline</p>
                <SegmentedControl
                  ariaLabel="Outline"
                  options={OUTLINES}
                  value={look.outline}
                  onChange={(outline) => update({ outline })}
                />
                {look.outline > 0 && (
                  <ColorPicker
                    label="Outline colour"
                    value={look.outlineColor}
                    onChange={(outlineColor) => update({ outlineColor })}
                    swatches={SWATCHES}
                  />
                )}
              </div>

              <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
                <Field label="Caption">
                  {(id) => (
                    <TextInput
                      id={id}
                      value={look.caption}
                      maxLength={40}
                      placeholder="e.g. NANI?! 😱"
                      onChange={(e) => update({ caption: e.target.value })}
                    />
                  )}
                </Field>
                {hasCaption && (
                  <>
                    <SegmentedControl
                      ariaLabel="Caption place"
                      options={[
                        { value: 'top', label: 'Top' },
                        { value: 'bottom', label: 'Bottom' },
                      ]}
                      value={look.captionAt}
                      onChange={(captionAt) => update({ captionAt })}
                    />
                    <ColorPicker
                      label="Caption colour"
                      value={look.captionColor}
                      onChange={(captionColor) => update({ captionColor })}
                      swatches={SWATCHES}
                    />
                  </>
                )}
              </div>

              {kind !== 'still' && (
                <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
                  <p className="text-sm font-medium text-neutral-200">Movement</p>
                  <div className="grid grid-cols-3 gap-2">
                    {MOTIONS.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        aria-pressed={look.motion === m.value}
                        onClick={() => update({ motion: m.value })}
                        className={cn(
                          'rounded-lg border px-2 py-1.5 text-sm',
                          look.motion === m.value
                            ? 'border-brand-500 bg-brand-500/10 text-neutral-100'
                            : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800',
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {kind === 'moving' && look.motion !== 'none' && !isVideo && (
                    <p className="text-xs text-neutral-500">
                      Plays every {MOTION_SECONDS[look.motion]} s, over and over.
                    </p>
                  )}
                </div>
              )}

              {kind === 'sound' && (
                <StickerSound
                  sound={sound}
                  onChange={setSound}
                  background={background}
                  onBackground={setBackground}
                  video={video ? { file: video.file, from: video.from, length: video.length } : null}
                  busy={!!busy}
                  setBusy={setBusy}
                  swatches={SWATCHES}
                />
              )}
            </>
          )}
          <HiddenFileInput
            ref={pictureRef}
            accept="image/*"
            onFiles={(files) => {
              if (files[0]) void loadPicture(files[0]);
            }}
          />
          <HiddenFileInput
            ref={videoRef}
            accept="video/*"
            onFiles={(files) => {
              if (files[0]) void loadVideo(files[0]);
            }}
          />
        </div>

        {started && view === 'single' && (
          <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {busy && (
              <p className="text-center text-sm text-neutral-400" aria-live="polite">
                {busy}
              </p>
            )}
            {!busy && (needsMotion || needsSound || !art) && (
              <p className="text-center text-sm text-neutral-400">
                {!art ? 'Pick the part of the video' : needsMotion ? 'Pick a movement' : 'Add a sound'}
              </p>
            )}
            <div className="flex gap-2">
              {canShare && (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Share2 />}
                  disabled={!ready}
                  onClick={() => void run('share')}
                >
                  Share
                </Button>
              )}
              <Button
                variant={canShare ? 'secondary' : 'primary'}
                size="lg"
                fullWidth
                icon={<Download />}
                disabled={!ready}
                onClick={() => void run('download')}
              >
                {kind === 'sound' ? 'Save clip' : 'Save sticker'}
              </Button>
            </div>
            <p className="text-center text-xs text-neutral-500">
              {kind === 'sound'
                ? `512 × 512 MP4 · ${clipLength ? clipLength.toFixed(1) : '–'} s with sound`
                : `512 × 512 WebP · under ${kind === 'still' ? '100' : '500'} KB, as WhatsApp needs`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Which few seconds of the video become the sticker. */
function VideoMoment({
  video,
  busy,
  onChange,
  onTake,
  onOther,
}: {
  video: VideoPick;
  busy: boolean;
  onChange: (change: Partial<Pick<VideoPick, 'from' | 'length'>>) => void;
  onTake: () => void;
  onOther: () => void;
}) {
  const maxLength = Math.min(4, video.duration - video.from);
  return (
    <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
      <p className="text-sm font-medium text-neutral-200">Part of the video</p>
      {video.duration > 0.6 && (
        <Slider
          label="Starts at"
          value={video.from}
          min={0}
          max={Math.max(0, video.duration - 0.3)}
          step={0.1}
          formatValue={(v) => `${v.toFixed(1)} s`}
          onChange={(from) =>
            onChange({ from, length: Math.max(0.3, Math.min(video.length, video.duration - from)) })
          }
        />
      )}
      {maxLength > 0.3 && (
        <Slider
          label="Length"
          value={Math.min(video.length, maxLength)}
          min={0.3}
          max={maxLength}
          step={0.1}
          formatValue={(v) => `${v.toFixed(1)} s`}
          onChange={(length) => onChange({ length })}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" icon={<Clapperboard />} disabled={busy} onClick={onOther}>
          Another video
        </Button>
        <Button
          size="sm"
          variant={video.art ? 'secondary' : 'primary'}
          disabled={busy || !!video.art}
          onClick={onTake}
        >
          {video.art ? 'Using this part' : 'Use this part'}
        </Button>
      </div>
    </div>
  );
}
