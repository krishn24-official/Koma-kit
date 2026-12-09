import { Film, Music, X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { ACCEPTED_AUDIO } from '@/utils/audio';
import { formatTime } from '@/utils/timeline';

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Music or the video's own sound under the book, and a page-flip sound. */
export function FlipbookSoundPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const sound = useFlipbookStore((s) => s.sound);
  const loading = useFlipbookStore((s) => s.soundLoading);
  const canTakeVideoSound = useFlipbookStore((s) => s.video !== null && s.firstCut !== null);
  const options = useFlipbookStore((s) => s.options);
  const { updateSound, updateOptions, takeVideoSound, setSoundFile, removeSound } =
    useFlipbookStore.getState();
  const length = sound?.buffer.duration ?? 0;
  const outOfStep = sound?.fromVideo && sound.pace !== null && sound.pace !== options.speed;

  return (
    <PanelSection title="Sound">
      <div className="space-y-4">
        {sound && (
          <div className="flex items-center gap-2 rounded-lg bg-neutral-800/60 p-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-500/15 text-brand-400">
              {sound.fromVideo ? <Film className="size-4" /> : <Music className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-neutral-200">{sound.name}</span>
              <span className="text-xs text-neutral-500">{formatTime(length)}</span>
            </span>
            <IconButton label="Remove sound" icon={<X />} onClick={removeSound} />
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            icon={<Music />}
            loading={loading}
            onClick={() => fileRef.current?.click()}
          >
            {sound ? 'Choose other music' : 'Add music'}
          </Button>
          {canTakeVideoSound && !sound?.fromVideo && (
            <Button
              fullWidth
              icon={<Film />}
              disabled={loading}
              onClick={() => void takeVideoSound()}
            >
              Use the video's sound
            </Button>
          )}
          <HiddenFileInput
            ref={fileRef}
            accept={ACCEPTED_AUDIO}
            onFiles={(files) => files[0] && void setSoundFile(files[0])}
          />
        </div>

        {sound && (
          <>
            <Slider
              label="Start from"
              min={0}
              max={Math.max(0, Math.floor((length - 0.5) * 10) / 10)}
              step={0.1}
              value={Math.min(sound.offset, length)}
              onChange={(offset) => updateSound({ offset })}
              formatValue={formatTime}
            />
            <Slider
              label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={sound.volume}
              onChange={(volume) => updateSound({ volume })}
              formatValue={percent}
            />
            <Toggle
              label="Fade in"
              checked={sound.fadeIn}
              onChange={(fadeIn) => updateSound({ fadeIn })}
            />
            <Toggle
              label="Fade out"
              checked={sound.fadeOut}
              onChange={(fadeOut) => updateSound({ fadeOut })}
            />
            {outOfStep && (
              <p className="text-xs text-amber-300/90">
                The book flips at a different speed from the video, so the sound won't line up.{' '}
                <button
                  type="button"
                  className="text-brand-400 underline-offset-2 hover:underline"
                  onClick={() => updateOptions({ speed: sound.pace! })}
                >
                  Match the video
                </button>
              </p>
            )}
          </>
        )}

        <Toggle
          label="Page flip sound"
          checked={options.rustle}
          onChange={(rustle) => updateOptions({ rustle })}
        />
        {options.rustle && (
          <Slider
            label="Page flip volume"
            min={0.05}
            max={1}
            step={0.05}
            value={options.rustleVolume}
            onChange={(rustleVolume) => updateOptions({ rustleVolume })}
            formatValue={percent}
          />
        )}
        <p className="text-xs text-neutral-500">Sound goes into the MP4. GIFs have no sound.</p>
      </div>
    </PanelSection>
  );
}
