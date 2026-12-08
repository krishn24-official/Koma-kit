import { Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Slider } from '@/components/ui/Slider';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { DEFAULT_POSTER, DUOTONE_PRESETS, posterLook, type PosterLook } from '@/utils/posterLooks';
import { ChoiceButtons, PictureLookDialog } from './PictureLookDialog';

const LOOKS: { id: PosterLook; label: string }[] = [
  { id: 'duotone', label: 'Duotone' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'pixel', label: 'Pixel' },
];

const close = () => useUiStore.getState().setPosterLook(null);
const percent = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : String(n);
};

/** Poster looks: duotone, glitch or pixel art, as a new picture. */
export function PosterLooksDialog() {
  const target = useUiStore((s) => s.posterLook);
  return (
    <PictureLookDialog
      target={target}
      onClose={close}
      title="Poster looks"
      initial={DEFAULT_POSTER}
      render={posterLook}
      fileSuffix="poster"
      doneMessage="Look applied"
      controls={(s, set) => (
        <>
          <ChoiceButtons
            label="Look"
            options={LOOKS}
            value={s.look}
            onChange={(look) => set({ look })}
          />
          {s.look === 'duotone' && (
            <>
              <div className="grid grid-cols-6 gap-2" role="group" aria-label="Color pairs">
                {DUOTONE_PRESETS.map((p) => {
                  const on = p.dark === s.dark && p.light === s.light;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      aria-label={p.label}
                      aria-pressed={on}
                      title={p.label}
                      onClick={() => set({ dark: p.dark, light: p.light })}
                      className={cn(
                        'aspect-square rounded-lg border-2',
                        on ? 'border-brand-500' : 'border-neutral-700',
                      )}
                      style={{
                        background: `linear-gradient(135deg, ${p.dark} 50%, ${p.light} 50%)`,
                      }}
                    />
                  );
                })}
              </div>
              <ColorPicker label="Darks" value={s.dark} onChange={(dark) => set({ dark })} />
              <ColorPicker label="Lights" value={s.light} onChange={(light) => set({ light })} />
              <Slider
                label="Contrast"
                min={-0.5}
                max={0.5}
                step={0.05}
                value={s.contrast}
                onChange={(contrast) => set({ contrast })}
                formatValue={signed}
              />
            </>
          )}
          {s.look === 'glitch' && (
            <>
              <Slider
                label="Strength"
                min={0.1}
                max={1}
                step={0.05}
                value={s.strength}
                onChange={(strength) => set({ strength })}
                formatValue={percent}
              />
              <Button fullWidth icon={<Shuffle />} onClick={() => set({ seed: s.seed + 1 })}>
                Shuffle the slices
              </Button>
            </>
          )}
          {s.look === 'pixel' && (
            <>
              <Slider
                label="Pixel size"
                min={0.005}
                max={0.05}
                step={0.001}
                value={s.block}
                onChange={(block) => set({ block })}
                formatValue={(v) => String(Math.round(v * 1000))}
              />
              <Slider
                label="Colors"
                min={2}
                max={16}
                step={1}
                value={s.levels}
                onChange={(levels) => set({ levels })}
                formatValue={(v) => (v >= 16 ? 'All' : String(v))}
              />
            </>
          )}
        </>
      )}
    />
  );
}
