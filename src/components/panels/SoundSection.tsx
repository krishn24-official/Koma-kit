import {
  ChevronDown,
  FileAudio,
  Film,
  Mic,
  Music,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { TimeInput } from '@/components/ui/TimeInput';
import { Toggle } from '@/components/ui/Toggle';
import { X_MAX_VIDEO_SECONDS } from '@/constants/editor';
import { useCurrentLayout, useTimelineDuration } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { getCurrentDuration, usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import type { PostElement, Sound } from '@/types';
import { ACCEPTED_AUDIO, decodeAudioFile } from '@/utils/audio';
import { cn } from '@/utils/cn';
import { createId } from '@/utils/id';
import { clipVolume, createSound, MAX_FADE, soundEnd } from '@/utils/sound';
import { formatTime } from '@/utils/timeline';

/** Recording formats to try, best first (WebM on Android Chrome, MP4 on Safari). */
const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];

/** Shortest part of a sound file that can be kept (seconds). */
const MIN_PART = 0.2;

const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

const extensionFor = (mime: string) =>
  mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';

const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => (v === 0 ? 'Off' : `${v.toFixed(1)} s`);

interface Recording {
  recorder: MediaRecorder;
  startedAt: number;
}

/**
 * Sounds for the video: record voice notes, add music or sound files, and set how loud
 * each one and each clip is. Everything is mixed into the MP4.
 */
export function SoundSection() {
  const sounds = useEditorStore((s) => s.sounds);
  const addSound = useEditorStore((s) => s.addSound);
  const showToast = useUiStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickKind = useRef<Sound['kind']>('voice');
  const [recording, setRecording] = useState<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  /** Reads the sound's length and puts it on the timeline. */
  const add = async (file: File, kind: Sound['kind']) => {
    setLoading(true);
    try {
      const buffer = await decodeAudioFile(file);
      if (buffer.duration < MIN_PART) {
        showToast('That sound is too short', 'error');
        return;
      }
      const playback = usePlaybackStore.getState();
      playback.pause();
      // Music runs under the whole video. A voice starts at the playhead: after playing
      // to the end, the next voice note goes after the last one.
      const start = kind === 'music' ? 0 : Math.min(playback.currentTime, getCurrentDuration());
      const sound = createSound(
        {
          id: createId(),
          file,
          src: URL.createObjectURL(file),
          name: file.name,
          duration: buffer.duration,
        },
        kind,
        start,
      );
      addSound(sound);
      setOpen(sound.id);
      playback.seek(start);
      showToast(
        kind === 'music'
          ? 'Music added. It repeats to the end of the video'
          : `Sound added at ${formatTime(start)}. Download as MP4 to post it`,
        'success',
      );
    } catch {
      showToast("Couldn't read that sound file. Try MP3, M4A or WAV", 'error');
    } finally {
      setLoading(false);
    }
  };

  const pickFile = (kind: Sound['kind']) => {
    pickKind.current = kind;
    fileRef.current?.click();
  };

  const startRecording = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      showToast('Microphone blocked. Allow it in the browser settings', 'error');
      return;
    }
    const mimeType = RECORD_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(null);
      const type = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunks, { type });
      if (blob.size === 0) return;
      const number = useEditorStore.getState().sounds.filter((s) => s.kind === 'voice').length + 1;
      const name = number > 1 ? `Voice note ${number}` : 'Voice note';
      void add(new File([blob], `${name}.${extensionFor(type)}`, { type }), 'voice');
    };
    usePlaybackStore.getState().pause();
    recorder.start();
    setElapsed(0);
    setRecording({ recorder, startedAt: performance.now() });
  };

  const stopRecording = () => {
    if (recording?.recorder.state === 'recording') recording.recorder.stop();
  };

  // Recording clock; stops by itself at X's longest video.
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const secs = (performance.now() - recording.startedAt) / 1000;
      setElapsed(secs);
      if (secs >= X_MAX_VIDEO_SECONDS && recording.recorder.state === 'recording') {
        recording.recorder.stop();
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [recording]);

  // Leaving the panel mid-recording stops the microphone.
  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  useEffect(
    () => () => {
      const recorder = recordingRef.current?.recorder;
      if (recorder?.state === 'recording') recorder.stop();
    },
    [],
  );

  return (
    <PanelSection title="Sound" section="sound">
      <div className="space-y-3">
        {recording ? (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm text-neutral-200">
              <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />
              Recording {formatTime(elapsed)}
            </p>
            <Button variant="primary" fullWidth icon={<Square />} onClick={stopRecording}>
              Stop
            </Button>
          </div>
        ) : (
          <div className={cn('grid gap-2', canRecord() ? 'grid-cols-3' : 'grid-cols-2')}>
            {canRecord() && (
              <Button
                size="sm"
                icon={<Mic />}
                disabled={loading}
                onClick={() => void startRecording()}
              >
                Record
              </Button>
            )}
            <Button size="sm" icon={<Music />} loading={loading} onClick={() => pickFile('music')}>
              Music
            </Button>
            <Button
              size="sm"
              icon={<FileAudio />}
              disabled={loading}
              onClick={() => pickFile('voice')}
            >
              Sound
            </Button>
          </div>
        )}

        {sounds.length === 0 ? (
          <p className="text-xs text-neutral-500">
            Add your voice, music or sound files. They play together with the sound of your clips,
            each at its own volume, and go into the MP4.
          </p>
        ) : (
          <ul className="space-y-2">
            {sounds.map((sound) => (
              <SoundRow
                key={sound.id}
                sound={sound}
                open={open === sound.id}
                onToggle={() => setOpen(open === sound.id ? null : sound.id)}
              />
            ))}
          </ul>
        )}

        <ClipVolumes />
      </div>
      <HiddenFileInput
        ref={fileRef}
        accept={ACCEPTED_AUDIO}
        onFiles={([file]) => file && void add(file, pickKind.current)}
      />
    </PanelSection>
  );
}

/** One sound: its name and when it plays; tap to set volume, start, part, fades. */
function SoundRow({
  sound,
  open,
  onToggle,
}: {
  sound: Sound;
  open: boolean;
  onToggle: () => void;
}) {
  const update = useEditorStore((s) => s.updateSound);
  const remove = useEditorStore((s) => s.removeSound);
  const duration = useTimelineDuration();
  const set = (patch: Partial<Sound>) => update(sound.id, patch);
  const Icon = sound.kind === 'music' ? Music : Mic;
  const end = soundEnd(sound, duration);

  const listen = () => {
    const playback = usePlaybackStore.getState();
    playback.seek(sound.start);
    playback.play();
  };

  /** Moves the start (and keeps the end) of the part of the file that plays. */
  const setFrom = (from: number) => set({ trimStart: Math.min(from, sound.trimEnd - MIN_PART) });
  const setTo = (to: number) => set({ trimEnd: Math.max(to, sound.trimStart + MIN_PART) });

  return (
    <li className="rounded-lg border border-neutral-800 bg-neutral-900/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
      >
        <Icon
          className={cn(
            'size-4 shrink-0',
            sound.kind === 'music' ? 'text-violet-300' : 'text-emerald-300',
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-neutral-200" title={sound.name}>
            {sound.name}
          </span>
          <span className="block text-xs text-neutral-500 tabular-nums">
            {formatTime(sound.start)}–{sound.loop ? 'end' : formatTime(end)} ·{' '}
            {percent(sound.volume)}
            {sound.loop && ' · repeats'}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-neutral-500 transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {open && (
        <div className="space-y-3 border-t border-neutral-800 px-2.5 pt-2.5 pb-3">
          <Slider
            label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={sound.volume}
            onChange={(volume) => set({ volume })}
            formatValue={percent}
          />
          <div className="flex items-center justify-between gap-2">
            <TimeInput
              label="Starts at"
              value={sound.start}
              onChange={(start) => set({ start: Math.max(0, start ?? 0) })}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => set({ start: usePlaybackStore.getState().currentTime })}
            >
              At playhead
            </Button>
          </div>
          <Slider
            label="Play the file from"
            min={0}
            max={sound.duration}
            step={0.1}
            value={sound.trimStart}
            onChange={setFrom}
            formatValue={formatTime}
          />
          <Slider
            label="To"
            min={0}
            max={sound.duration}
            step={0.1}
            value={sound.trimEnd}
            onChange={setTo}
            formatValue={formatTime}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label="Fade in"
              min={0}
              max={MAX_FADE}
              step={0.5}
              value={sound.fadeIn}
              onChange={(fadeIn) => set({ fadeIn })}
              formatValue={seconds}
            />
            <Slider
              label="Fade out"
              min={0}
              max={MAX_FADE}
              step={0.5}
              value={sound.fadeOut}
              onChange={(fadeOut) => set({ fadeOut })}
              formatValue={seconds}
            />
          </div>
          <Toggle
            label="Repeat to the end of the video"
            checked={sound.loop}
            onChange={(loop) => set({ loop })}
          />
          <p className="text-xs text-neutral-500">
            {sound.loop
              ? "Repeats under everything and doesn't make the video longer."
              : 'Plays once. The video lasts at least until it ends.'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" icon={<Play />} onClick={listen}>
              Listen
            </Button>
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => remove(sound.id)}>
              Remove
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Volume and sound on/off for every clip in a box or a post card. */
function ClipVolumes() {
  const cells = useEditorStore((s) => s.cells);
  const elements = useEditorStore((s) => s.elements);
  const setItemVolume = useEditorStore((s) => s.setItemVolume);
  const setItemMuted = useEditorStore((s) => s.setItemMuted);
  const updateElement = useEditorStore((s) => s.updateElement);
  const cellCount = useCurrentLayout().cells.length;

  const clips: Array<{
    key: string;
    name: string;
    muted: boolean;
    volume: number;
    setVolume: (volume: number) => void;
    setMuted: (muted: boolean) => void;
  }> = [];
  for (let index = 0; index < cellCount; index++) {
    for (const item of cells[index] ?? []) {
      if (item.kind !== 'video') continue;
      clips.push({
        key: item.id,
        name: `Box ${index + 1} · ${item.fileName}`,
        muted: item.muted,
        volume: clipVolume(item),
        setVolume: (volume) => {
          setItemVolume(index, item.id, volume);
          if (item.muted && volume > 0) setItemMuted(index, item.id, false);
        },
        setMuted: (muted) => setItemMuted(index, item.id, muted),
      });
    }
  }
  for (const el of elements) {
    if (el.type !== 'post' || !el.clip || el.hidden) continue;
    const post: PostElement = el;
    const clip = el.clip;
    clips.push({
      key: post.id,
      name: `Post card · ${post.name || 'clip'}`,
      muted: clip.muted,
      volume: clipVolume(clip),
      setVolume: (volume) =>
        updateElement(post.id, { clip: { ...clip, volume, muted: clip.muted && volume <= 0 } }),
      setMuted: (muted) => updateElement(post.id, { clip: { ...clip, muted } }),
    });
  }
  for (const el of elements) {
    if (el.type !== 'screen' || el.media?.kind !== 'video' || el.hidden) continue;
    const id = el.id;
    const media = el.media;
    clips.push({
      key: id,
      name: `Screen · ${media.file instanceof File ? media.file.name : 'clip'}`,
      muted: media.muted,
      volume: clipVolume(media),
      setVolume: (volume) =>
        updateElement(id, { media: { ...media, volume, muted: media.muted && volume <= 0 } }),
      setMuted: (muted) => updateElement(id, { media: { ...media, muted } }),
    });
  }
  if (clips.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-neutral-400">
        <Film className="size-3.5" aria-hidden />
        Sound of your clips
      </p>
      {clips.map((clip) => (
        <div key={clip.key} className="flex items-center gap-2">
          <IconButton
            label={clip.muted ? 'Turn sound on' : 'Mute this clip'}
            variant={clip.muted ? 'ghost' : 'secondary'}
            icon={clip.muted ? <VolumeX /> : <Volume2 />}
            onClick={() => clip.setMuted(!clip.muted)}
          />
          <Slider
            label={clip.name}
            min={0}
            max={1}
            step={0.05}
            value={clip.muted ? 0 : clip.volume}
            onChange={clip.setVolume}
            formatValue={percent}
            className="min-w-0 flex-1"
          />
        </div>
      ))}
    </div>
  );
}
