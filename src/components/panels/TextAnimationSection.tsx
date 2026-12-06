import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import type { TextAnimation, TextElement } from '@/types';
import { cn } from '@/utils/cn';
import { hasAnimation, NO_ANIMATION, TEXT_LOOPS, TEXT_REVEALS } from '@/utils/textMotion';

function Choices<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ id: V; label: string }>;
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm text-neutral-300">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              'min-h-10 rounded-lg border px-1 text-xs transition-colors',
              value === o.id
                ? 'border-brand-500 bg-brand-500/15 text-white'
                : 'border-neutral-700 text-neutral-300',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Text animation: how the letters arrive (typewriter, word by word, pop, drop) and a
 * motion while shown (wave, bounce, shake, pulse). Plays in videos and GIFs, and in the
 * preview when played; at the start of the timeline the text rests, readable.
 */
export function TextAnimationSection({
  text,
  update,
}: {
  text: TextElement;
  update: (patch: Partial<TextElement>) => void;
}) {
  const animation = text.animation ?? NO_ANIMATION;
  const set = (patch: Partial<TextAnimation>) => {
    const next = { ...animation, ...patch };
    update({ animation: next.reveal === 'none' && next.loop === 'none' ? undefined : next });
    // Show it right away: play from the text's start.
    if (next.reveal !== 'none' || next.loop !== 'none') {
      const playback = usePlaybackStore.getState();
      playback.seek(text.timing?.from ?? 0);
      playback.play();
    }
  };

  return (
    <PanelSection title="Animation">
      <div className="space-y-4">
        <Choices
          label="Appear"
          options={TEXT_REVEALS}
          value={animation.reveal}
          onChange={(reveal) => set({ reveal })}
        />
        <Choices
          label="While shown"
          options={TEXT_LOOPS}
          value={animation.loop}
          onChange={(loop) => set({ loop })}
        />
        {hasAnimation(text) && (
          <Slider
            label="Speed"
            min={0.5}
            max={2}
            step={0.1}
            value={animation.speed}
            onChange={(speed) => update({ animation: { ...animation, speed } })}
            formatValue={(v) => `${v.toFixed(1)}×`}
          />
        )}
        <p className="text-xs text-neutral-500">
          Plays in video and GIF downloads, and when you press play. Picture downloads show the
          finished text.
        </p>
      </div>
    </PanelSection>
  );
}
