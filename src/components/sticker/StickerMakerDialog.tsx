import {
  Download,
  FileAudio,
  ImagePlus,
  Mic,
  Pause,
  Play,
  Scissors,
  Share2,
  Smile,
  Square,
  Trash2,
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
import { ACCEPTED_AUDIO } from '@/utils/audio';
import { cn } from '@/utils/cn';
import { downloadBlob } from '@/utils/download';
import { loadImage } from '@/utils/media';
import {
  CAPTION_FONT,
  drawStickerFrame,
  MOTIONS,
  MOTION_SECONDS,
  SOUND_MAX_SECONDS,
  SOUND_START_SECONDS,
  START_LOOK,
  STICKER_SIDE,
  trimPicture,
  type StickerLook,
} from '@/utils/sticker';
import type { StickerArt } from '@/utils/stickerExport';
import { formatTime } from '@/utils/timeline';

type Kind = 'still' | 'moving' | 'sound';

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

/** Recording formats to try, best first (WebM on Android Chrome, MP4 on Safari). */
const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

interface Sound {
  buffer: AudioBuffer;
  name: string;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** Makes WhatsApp stickers: still or moving WebP, or a short clip with sound. */
export function StickerMakerDialog() {
  const open = useUiStore((s) => s.stickerMaker);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null);
  const [look, setLook] = useState<StickerLook>(START_LOOK);
  const [kind, setKind] = useState<Kind>('still');
  const [sound, setSound] = useState<Sound | null>(null);
  const [from, setFrom] = useState(0);
  const [length, setLength] = useState(SOUND_START_SECONDS);
  const [background, setBackground] = useState('#ffffff');
  const [recording, setRecording] = useState<{ recorder: MediaRecorder; at: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState('');
  const [fontReady, setFontReady] = useState(0);
  const cut = useCutoutKind();
  const [canShare] = useState(canShareFiles);
  const pictureRef = useRef<HTMLInputElement>(null);
  const soundRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef(new AbortController());
  const audioRef = useRef<{ context: AudioContext; node: AudioBufferSourceNode } | null>(null);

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
    const source = cutout ?? picture;
    if (!source) return null;
    const trimmed = cutout ? trimPicture(cutout) : trimPicture(source);
    return { picture: trimmed, ratio: trimmed.width / trimmed.height };
  }, [picture, cutout]);

  // Outlined picture for the preview (redone only when the look of the picture changes).
  const [outlined, setOutlined] = useState<HTMLCanvasElement | null>(null);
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
    // Only what changes the outlined picture's size or colour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, look.outline, look.outlineColor, look.caption.trim() === '', look.captionAt]);

  // The preview plays the movement (and, with sound, as long as the clip).
  const moving = kind !== 'still' && look.motion !== 'none';
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !outlined || !art) return;
    canvas.width = canvas.height = STICKER_SIDE;
    const ctx = canvas.getContext('2d')!;
    const fill = kind === 'sound' ? background : null;
    const shown = kind === 'still' ? { ...look, motion: 'none' as const } : look;
    if (!moving) {
      drawStickerFrame(ctx, STICKER_SIDE, outlined, art.ratio, shown, 0, fill);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      drawStickerFrame(ctx, STICKER_SIDE, outlined, art.ratio, shown, (now - start) / 1000, fill);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [outlined, art, look, kind, background, moving, fontReady]);

  // Recording clock; stops by itself at the longest clip.
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const seconds = (performance.now() - recording.at) / 1000;
      setElapsed(seconds);
      if (seconds >= SOUND_MAX_SECONDS && recording.recorder.state === 'recording') {
        recording.recorder.stop();
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [recording]);

  const stopSound = () => {
    const playingNow = audioRef.current;
    audioRef.current = null;
    setPlaying(false);
    if (!playingNow) return;
    try {
      playingNow.node.stop();
    } catch {
      // Already ended.
    }
    void playingNow.context.close().catch(() => undefined);
  };

  // Closing stops the microphone and the sound.
  useEffect(() => {
    if (open) return;
    if (recording?.recorder.state === 'recording') recording.recorder.stop();
    stopSound();
  }, [open, recording]);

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
      setPicture(image);
      setCutout(null);
    } catch {
      showToast("Couldn't open that picture. Try a JPG or PNG", 'error');
    }
  };

  const removeBackground = async () => {
    if (!picture) return;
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
      const result = await cutOut(cut.kind, picture, 1600, (f) =>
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
      setCutout(result);
    } catch (error) {
      console.error(error);
      showToast("Couldn't remove the background", 'error');
    } finally {
      setBusy('');
    }
  };

  const takeSound = (buffer: AudioBuffer, name: string) => {
    if (buffer.duration < 0.2) {
      showToast('That sound is too short', 'error');
      return;
    }
    stopSound();
    setSound({ buffer, name });
    setFrom(0);
    setLength(Math.min(SOUND_START_SECONDS, buffer.duration));
  };

  const loadSound = async (file: File) => {
    setBusy('Reading the sound…');
    try {
      const { readSoundFile } = await import('@/utils/stickerExport');
      takeSound(await readSoundFile(file), file.name);
    } catch (error) {
      console.error(error);
      showToast(
        error instanceof Error && error.message === 'This video has no sound'
          ? error.message
          : "Couldn't read that sound. Try MP3, M4A, WAV or an MP4 video",
        'error',
      );
    } finally {
      setBusy('');
    }
  };

  const startRecording = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      showToast('Microphone blocked. Allow it in the browser settings', 'error');
      return;
    }
    stopSound();
    const mimeType = RECORD_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(null);
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (blob.size === 0) return;
      void import('@/utils/audio')
        .then(({ decodeAudioFile }) => decodeAudioFile(blob))
        .then((buffer) => takeSound(buffer, 'My voice'))
        .catch(() => showToast("Couldn't read the recording", 'error'));
    };
    recorder.start();
    setElapsed(0);
    setRecording({ recorder, at: performance.now() });
  };

  const clipLength = sound ? Math.min(length, sound.buffer.duration - from) : 0;

  const playSound = () => {
    if (!sound) return;
    stopSound();
    const context = new AudioContext();
    const node = context.createBufferSource();
    node.buffer = sound.buffer;
    node.connect(context.destination);
    node.onended = () => {
      if (audioRef.current?.node === node) stopSound();
    };
    node.start(0, from, clipLength);
    audioRef.current = { context, node };
    setPlaying(true);
  };

  /** Makes the file for the chosen kind. */
  const make = async (signal: AbortSignal): Promise<{ file: File; note: string | null }> => {
    const exporter = await import('@/utils/stickerExport');
    if (kind === 'still') {
      const blob = await exporter.stillSticker(art!, look);
      return { file: new File([blob], 'sticker.webp', { type: 'image/webp' }), note: null };
    }
    const cancel = () => controllerRef.current.abort();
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
      { buffer: sound!.buffer, from, length: clipLength },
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
    stopSound();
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

  const needsMotion = kind === 'moving' && look.motion === 'none';
  const needsSound = kind === 'sound' && !sound;
  const ready = !!art && !busy && !recording && !needsMotion && !needsSound;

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
            Sticker maker
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} disabled={!!busy} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {!picture ? (
            <div className="space-y-2">
              <Button
                fullWidth
                size="lg"
                icon={<ImagePlus />}
                onClick={() => pictureRef.current?.click()}
              >
                Choose a picture
              </Button>
              <p className="text-center text-xs text-neutral-500">
                A character, a face, a pet… The background can be removed next.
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
                  if (next === 'moving' && look.motion === 'none') update({ motion: 'bounce' });
                }}
              />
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

              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  icon={<ImagePlus />}
                  disabled={!!busy}
                  onClick={() => pictureRef.current?.click()}
                >
                  Another picture
                </Button>
                {cutout ? (
                  <Button
                    size="sm"
                    icon={<Undo2 />}
                    disabled={!!busy}
                    onClick={() => setCutout(null)}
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
              {!cutout && (
                <SegmentedControl
                  ariaLabel="Kind of picture"
                  options={CUT_KINDS}
                  value={cut.kind}
                  onChange={cut.setKind}
                />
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
                {look.caption.trim() && (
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
                  {kind === 'moving' && look.motion !== 'none' && (
                    <p className="text-xs text-neutral-500">
                      Plays every {MOTION_SECONDS[look.motion]} s, over and over.
                    </p>
                  )}
                </div>
              )}

              {kind === 'sound' && (
                <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
                  <p className="text-sm font-medium text-neutral-200">Sound</p>
                  {recording ? (
                    <div className="space-y-2">
                      <p className="flex items-center gap-2 text-sm text-neutral-200">
                        <span
                          className="size-2.5 animate-pulse rounded-full bg-red-500"
                          aria-hidden
                        />
                        Recording {formatTime(elapsed)} (up to {SOUND_MAX_SECONDS} s)
                      </p>
                      <Button
                        variant="primary"
                        fullWidth
                        icon={<Square />}
                        onClick={() => recording.recorder.stop()}
                      >
                        Stop
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {canRecord() && (
                        <Button
                          size="sm"
                          icon={<Mic />}
                          disabled={!!busy}
                          onClick={() => void startRecording()}
                        >
                          Record my voice
                        </Button>
                      )}
                      <Button
                        size="sm"
                        icon={<FileAudio />}
                        disabled={!!busy}
                        onClick={() => soundRef.current?.click()}
                      >
                        Sound or video
                      </Button>
                    </div>
                  )}
                  {sound && !recording && (
                    <>
                      <div className="flex items-center gap-2">
                        <IconButton
                          label={playing ? 'Stop the sound' : 'Play the sound'}
                          icon={playing ? <Pause /> : <Play />}
                          onClick={playing ? stopSound : playSound}
                        />
                        <span className="min-w-0 flex-1 truncate text-sm text-neutral-300">
                          {sound.name} · {formatTime(sound.buffer.duration)}
                        </span>
                        <IconButton
                          label="Remove the sound"
                          icon={<Trash2 />}
                          onClick={() => {
                            stopSound();
                            setSound(null);
                          }}
                        />
                      </div>
                      {sound.buffer.duration > 0.6 && (
                        <Slider
                          label="Starts at"
                          value={from}
                          min={0}
                          max={Math.max(0, sound.buffer.duration - 0.5)}
                          step={0.1}
                          formatValue={(v) => `${v.toFixed(1)} s`}
                          onChange={(v) => {
                            stopSound();
                            setFrom(v);
                          }}
                        />
                      )}
                      <Slider
                        label="Length"
                        value={Math.min(length, Math.max(0.5, sound.buffer.duration - from))}
                        min={0.5}
                        max={Math.max(0.5, Math.min(SOUND_MAX_SECONDS, sound.buffer.duration - from))}
                        step={0.1}
                        formatValue={(v) => `${v.toFixed(1)} s`}
                        onChange={(v) => {
                          stopSound();
                          setLength(v);
                        }}
                      />
                    </>
                  )}
                  <ColorPicker
                    label="Background"
                    value={background}
                    onChange={setBackground}
                    swatches={SWATCHES}
                  />
                  <div className="rounded-lg bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-400">
                    <p className="mb-1 font-medium text-neutral-200">Making it a sound sticker</p>
                    WhatsApp makes sound stickers in its own sticker editor, from a video. Save or
                    share this clip, then in WhatsApp open a chat → emoji → Stickers →{' '}
                    <b>Create sticker</b> → pick the clip → keep its sound. Sound stickers are
                    still reaching phones, so your WhatsApp may not have them yet.
                  </div>
                </div>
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
            ref={soundRef}
            accept={`${ACCEPTED_AUDIO},video/*`}
            onFiles={(files) => {
              if (files[0]) void loadSound(files[0]);
            }}
          />
        </div>

        {picture && (
          <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {busy && (
              <p className="text-center text-sm text-neutral-400" aria-live="polite">
                {busy}
              </p>
            )}
            {(needsMotion || needsSound) && !busy && (
              <p className="text-center text-sm text-neutral-400">
                {needsMotion ? 'Pick a movement' : 'Add a sound'}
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
