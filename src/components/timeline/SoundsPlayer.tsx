import { useEffect, useRef } from 'react';
import { useEditorStore } from '@/store/useEditorStore';
import {
  getCurrentDuration,
  registerClock,
  usePlaybackStore,
  type PlaybackState,
} from '@/store/usePlaybackStore';
import type { Sound } from '@/types';
import { soundGainAt, soundTiming } from '@/utils/sound';
import { getTimelineTimeOf, getVideoLocalTime, isVideoRunning } from '@/utils/timeline';

/** Further than this from the timeline (seconds), the sound is re-seeked. */
const MAX_DRIFT = 0.3;

/** Plays every sound of the design with the timeline. */
export function SoundsPlayer() {
  const sounds = useEditorStore((s) => s.sounds);
  return (
    <>
      {sounds.map((sound) => (
        <SoundPlayer key={sound.id} sound={sound} />
      ))}
    </>
  );
}

/**
 * One sound: it starts at its start time, follows play, pause and seeks, repeats if it
 * loops, and follows its volume and fades the way the export mixes them. While it plays
 * it is a timeline clock, so pictures stay in step with the voice.
 */
function SoundPlayer({ sound }: { sound: Sound }) {
  const ref = useRef<HTMLAudioElement>(null);
  // Volume and fades are read on every update: changing them doesn't restart the sound.
  const latest = useRef(sound);
  latest.current = sound;
  const { id, src, start, trimStart, trimEnd, loop, duration } = sound;

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    const timing = soundTiming({ ...latest.current, start, trimStart, trimEnd, loop });
    // An untrimmed repeating sound can loop by itself (no gap); a trimmed one jumps back.
    audio.loop = loop && trimStart < 0.01 && trimEnd > duration - 0.01;
    const onTimeUpdate = () => {
      if (loop && !audio.loop && audio.currentTime >= trimEnd - 0.06) {
        audio.currentTime = trimStart;
      }
    };
    audio.addEventListener('timeupdate', onTimeUpdate);

    const sync = ({ currentTime, isPlaying }: PlaybackState) => {
      const length = getCurrentDuration();
      const running = isVideoRunning(timing, currentTime) && currentTime < length;
      const target = getVideoLocalTime(timing, currentTime);
      audio.volume = soundGainAt(latest.current, currentTime, length);
      if (isPlaying && running) {
        if (audio.paused) {
          audio.currentTime = target;
          audio.play().catch(() => undefined);
        } else if (Math.abs(audio.currentTime - target) > MAX_DRIFT) {
          audio.currentTime = target;
        }
        return;
      }
      if (!audio.paused) audio.pause();
      if (running) audio.currentTime = target;
    };

    sync(usePlaybackStore.getState());
    const unsubscribe = usePlaybackStore.subscribe(sync);
    const unregister = registerClock({
      id,
      audible: true,
      read: () =>
        !audio.paused && !audio.ended && audio.readyState >= 2
          ? getTimelineTimeOf(timing, audio.currentTime, usePlaybackStore.getState().currentTime)
          : null,
    });

    return () => {
      unsubscribe();
      unregister();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.pause();
    };
  }, [id, src, start, trimStart, trimEnd, loop, duration]);

  return <audio ref={ref} src={src} preload="auto" hidden />;
}
