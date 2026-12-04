import { FileAudio, Mic, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { X_MAX_VIDEO_SECONDS } from '@/constants/editor';
import { useEditorStore } from '@/store/useEditorStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import { ACCEPTED_AUDIO, decodeAudioFile } from '@/utils/audio';
import { createId } from '@/utils/id';
import { formatTime } from '@/utils/timeline';

/** Recording formats to try, best first (WebM on Android Chrome, MP4 on Safari). */
const RECORD_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];

const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

const extensionFor = (mime: string) =>
  mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';

interface Recording {
  recorder: MediaRecorder;
  startedAt: number;
}

/**
 * Sound for the whole video: record a voice note or pick a sound file. With one, the
 * design exports as an MP4 of the picture with that sound, as long as the sound.
 */
export function VoiceNoteSection() {
  const note = useEditorStore((s) => s.voiceNote);
  const setVoiceNote = useEditorStore((s) => s.setVoiceNote);
  const showToast = useUiStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);

  /** Reads the sound's length and makes it the voice note. */
  const addSound = async (file: File) => {
    setLoading(true);
    try {
      const buffer = await decodeAudioFile(file);
      if (buffer.duration < 0.2) {
        showToast('That sound is too short', 'error');
        return;
      }
      usePlaybackStore.getState().pause();
      setVoiceNote({
        id: createId(),
        file,
        src: URL.createObjectURL(file),
        name: file.name,
        duration: buffer.duration,
      });
      usePlaybackStore.getState().seek(0);
      showToast('Voice note added. Export as MP4 to post it', 'success');
    } catch {
      showToast("Couldn't read that sound file. Try MP3, M4A or WAV", 'error');
    } finally {
      setLoading(false);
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
      void addSound(new File([blob], `Voice note.${extensionFor(type)}`, { type }));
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
      const seconds = (performance.now() - recording.startedAt) / 1000;
      setElapsed(seconds);
      if (seconds >= X_MAX_VIDEO_SECONDS && recording.recorder.state === 'recording') {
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

  const play = () => {
    const playback = usePlaybackStore.getState();
    playback.seek(0);
    playback.play();
  };

  return (
    <PanelSection title="Voice note">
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
      ) : note ? (
        <div className="space-y-2">
          <p className="truncate text-sm text-neutral-200" title={note.name}>
            {note.name}
            <span className="text-neutral-500"> · {formatTime(note.duration)}</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" icon={<Play />} onClick={play}>
              Listen
            </Button>
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setVoiceNote(null)}>
              Remove
            </Button>
          </div>
          <p className="text-xs text-neutral-500">
            Download as MP4: the video lasts as long as the voice note. On X, people tap the video
            to hear it.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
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
            <Button
              size="sm"
              icon={<FileAudio />}
              loading={loading}
              className={canRecord() ? undefined : 'col-span-2'}
              onClick={() => fileRef.current?.click()}
            >
              Sound file
            </Button>
          </div>
          <p className="text-xs text-neutral-500">
            Turns your picture into a video with your voice.
          </p>
        </div>
      )}
      <HiddenFileInput
        ref={fileRef}
        accept={ACCEPTED_AUDIO}
        onFiles={([file]) => file && void addSound(file)}
      />
    </PanelSection>
  );
}
