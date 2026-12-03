import { useEffect, useRef } from 'react';
import { useEditorStore } from '@/store/useEditorStore';
import { registerClock, usePlaybackStore, type PlaybackState } from '@/store/usePlaybackStore';

/** Further than this from the timeline (seconds), the sound is re-seeked. */
const MAX_DRIFT = 0.3;

/**
 * Plays the voice note with the timeline: it starts at 0, follows play, pause and seeks,
 * and is silent after its end. While it plays it is the timeline's clock, so pictures
 * stay in step with the voice.
 */
export function VoiceNotePlayer() {
  const note = useEditorStore((s) => s.voiceNote);
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = ref.current;
    if (!audio || !note) return;

    const sync = ({ currentTime, isPlaying }: PlaybackState) => {
      const inside = currentTime < note.duration - 0.05;
      if (isPlaying && inside) {
        if (audio.paused) {
          audio.currentTime = currentTime;
          audio.play().catch(() => undefined);
        } else if (Math.abs(audio.currentTime - currentTime) > MAX_DRIFT) {
          audio.currentTime = currentTime;
        }
        return;
      }
      if (!audio.paused) audio.pause();
      if (inside) audio.currentTime = currentTime;
    };

    sync(usePlaybackStore.getState());
    const unsubscribe = usePlaybackStore.subscribe(sync);
    const unregister = registerClock({
      id: note.id,
      audible: true,
      read: () =>
        !audio.paused && !audio.ended && audio.readyState >= 2 ? audio.currentTime : null,
    });

    return () => {
      unsubscribe();
      unregister();
      audio.pause();
    };
  }, [note]);

  if (!note) return null;
  return <audio ref={ref} src={note.src} preload="auto" hidden />;
}
