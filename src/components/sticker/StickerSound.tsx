import { Clapperboard, FileAudio, Mic, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { useUiStore } from '@/store/useUiStore';
import { ACCEPTED_AUDIO } from '@/utils/audio';
import { useT } from '@/i18n';
import { cn } from '@/utils/cn';
import { SOUND_MAX_SECONDS, SOUND_START_SECONDS } from '@/utils/sticker';
import { presetSound, PRESET_SOUNDS, type PresetSound } from '@/utils/stickerSounds';
import { formatTime } from '@/utils/timeline';

/** Recording formats to try, best first (WebM on Android Chrome, MP4 on Safari). */
const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

export interface StickerSoundPick {
  buffer: AudioBuffer;
  name: string;
  /** Seconds into the sound where the clip starts. */
  from: number;
  /** Clip length in seconds. */
  length: number;
}

interface Props {
  sound: StickerSoundPick | null;
  onChange: (sound: StickerSoundPick | null) => void;
  background: string;
  onBackground: (color: string) => void;
  /** The video a moment was taken from, to offer its own sound. */
  video: { file: File; from: number; length: number } | null;
  busy: boolean;
  setBusy: (message: string) => void;
  swatches: string[];
}

/** The sound of a sound sticker: a ready-made one, your voice, a sound file or a video's. */
export function StickerSound({
  sound,
  onChange,
  background,
  onBackground,
  video,
  busy,
  setBusy,
  swatches,
}: Props) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState<{ recorder: MediaRecorder; at: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [preset, setPreset] = useState<PresetSound | null>(null);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<{ context: AudioContext; node: AudioBufferSourceNode } | null>(null);
  const showToast = useUiStore((s) => s.showToast);

  const stop = () => {
    const now = audio.current;
    audio.current = null;
    setPlaying(false);
    if (!now) return;
    try {
      now.node.stop();
    } catch {
      // Already ended.
    }
    void now.context.close().catch(() => undefined);
  };

  const play = (pick: StickerSoundPick) => {
    stop();
    const context = new AudioContext();
    const node = context.createBufferSource();
    node.buffer = pick.buffer;
    node.connect(context.destination);
    node.onended = () => {
      if (audio.current?.node === node) stop();
    };
    node.start(0, pick.from, Math.min(pick.length, pick.buffer.duration - pick.from));
    audio.current = { context, node };
    setPlaying(true);
  };

  /** Uses a whole sound (the first few seconds of it). */
  const take = (buffer: AudioBuffer, name: string, from = 0, length = SOUND_START_SECONDS) => {
    if (buffer.duration < 0.2) {
      showToast('That sound is too short', 'error');
      return null;
    }
    stop();
    const pick = {
      buffer,
      name,
      from: Math.min(from, Math.max(0, buffer.duration - 0.2)),
      length: Math.min(length, SOUND_MAX_SECONDS, buffer.duration - from),
    };
    onChange(pick);
    return pick;
  };

  // Leaving (or closing) stops the microphone and the sound.
  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  useEffect(
    () => () => {
      const recorder = recordingRef.current?.recorder;
      if (recorder?.state === 'recording') recorder.stop();
      stop();
    },
    [],
  );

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

  const record = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      showToast('Microphone blocked. Allow it in the browser settings', 'error');
      return;
    }
    stop();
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
        .then((buffer) => {
          setPreset(null);
          take(buffer, t('My voice'), 0, SOUND_MAX_SECONDS);
        })
        .catch(() => showToast("Couldn't read the recording", 'error'));
    };
    recorder.start();
    setElapsed(0);
    setRecording({ recorder, at: performance.now() });
  };

  const fromFile = async (file: File, from = 0, length = SOUND_START_SECONDS) => {
    setBusy(t('Reading the sound…'));
    try {
      const { readSoundFile } = await import('@/utils/stickerExport');
      setPreset(null);
      take(await readSoundFile(file), file.name, from, length);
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

  const fromPreset = async (value: PresetSound) => {
    const buffer = await presetSound(value);
    setPreset(value);
    const label = t(PRESET_SOUNDS.find((p) => p.value === value)!.label);
    const pick = take(buffer, label, 0, buffer.duration);
    if (pick) play(pick);
  };

  return (
    <div className="space-y-3 rounded-lg border border-neutral-800 p-3">
      <p className="text-sm font-medium text-neutral-200">{t('Sound')}</p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('Ready-made sounds')}>
        {PRESET_SOUNDS.map((p) => (
          <button
            key={p.value}
            type="button"
            aria-pressed={preset === p.value}
            disabled={busy || !!recording}
            onClick={() => void fromPreset(p.value)}
            className={cn(
              'rounded-lg border px-2 py-1.5 text-sm disabled:opacity-50',
              preset === p.value
                ? 'border-brand-500 bg-brand-500/10 text-neutral-100'
                : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800',
            )}
          >
            {t(p.label)}
          </button>
        ))}
      </div>
      {recording ? (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm text-neutral-200">
            <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />
            Recording {formatTime(elapsed)} (up to {SOUND_MAX_SECONDS} s)
          </p>
          <Button
            variant="primary"
            fullWidth
            icon={<Square />}
            onClick={() => recording.recorder.stop()}
          >
            {t('Stop')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {canRecord() && (
            <Button size="sm" icon={<Mic />} disabled={busy} onClick={() => void record()}>
              {t('Record my voice')}
            </Button>
          )}
          <Button
            size="sm"
            icon={<FileAudio />}
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {t('Sound or video')}
          </Button>
          {video && (
            <Button
              size="sm"
              icon={<Clapperboard />}
              disabled={busy}
              className="col-span-2"
              onClick={() => void fromFile(video.file, video.from, video.length)}
            >
              The video&apos;s own sound
            </Button>
          )}
        </div>
      )}
      {sound && !recording && (
        <>
          <div className="flex items-center gap-2">
            <IconButton
              label={playing ? t('Stop the sound') : t('Play the sound')}
              icon={playing ? <Pause /> : <Play />}
              onClick={playing ? stop : () => play(sound)}
            />
            <span className="min-w-0 flex-1 truncate text-sm text-neutral-300">
              {sound.name} · {formatTime(sound.buffer.duration)}
            </span>
            <IconButton
              label={t('Remove the sound')}
              icon={<Trash2 />}
              onClick={() => {
                stop();
                setPreset(null);
                onChange(null);
              }}
            />
          </div>
          {sound.buffer.duration > 0.6 && (
            <Slider
              label={t('Starts at')}
              value={sound.from}
              min={0}
              max={Math.max(0, sound.buffer.duration - 0.5)}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)} s`}
              onChange={(from) => {
                stop();
                onChange({
                  ...sound,
                  from,
                  length: Math.max(0.5, Math.min(sound.length, sound.buffer.duration - from)),
                });
              }}
            />
          )}
          {sound.buffer.duration - sound.from > 0.5 && (
            <Slider
              label={t('Length')}
              value={sound.length}
              min={0.5}
              max={Math.min(SOUND_MAX_SECONDS, sound.buffer.duration - sound.from)}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)} s`}
              onChange={(length) => {
                stop();
                onChange({ ...sound, length });
              }}
            />
          )}
        </>
      )}
      <ColorPicker
        label={t('Background')}
        value={background}
        onChange={onBackground}
        swatches={swatches}
      />
      <div className="rounded-lg bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-400">
        <p className="mb-1 font-medium text-neutral-200">{t('Making it a sound sticker')}</p>
        {t(
          'WhatsApp makes sound stickers in its own sticker editor, from a video. Save or share this clip, then in WhatsApp open a chat → emoji → Stickers → Create sticker → pick the clip → keep its sound. Sound stickers are still reaching phones, so your WhatsApp may not have them yet.',
        )}
      </div>
      <HiddenFileInput
        ref={fileRef}
        accept={`${ACCEPTED_AUDIO},video/*`}
        onFiles={(files) => {
          if (files[0]) void fromFile(files[0]);
        }}
      />
    </div>
  );
}
