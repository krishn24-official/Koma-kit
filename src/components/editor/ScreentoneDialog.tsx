import { Slider } from '@/components/ui/Slider';
import { useUiStore } from '@/store/useUiStore';
import { DEFAULT_SCREENTONE, screentone, type ToneStyle } from '@/utils/screentone';
import { ChoiceButtons, PictureLookDialog } from './PictureLookDialog';

const STYLES: { id: ToneStyle; label: string }[] = [
  { id: 'dots', label: 'Dots' },
  { id: 'lines', label: 'Lines' },
];

const signed = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : String(n);
};

const close = () => useUiStore.getState().setScreentone(null);

/** Manga filter: black-and-white manga print with ink outlines and dot or line tones. */
export function ScreentoneDialog() {
  const target = useUiStore((s) => s.screentone);
  return (
    <PictureLookDialog
      target={target}
      onClose={close}
      title="Manga filter"
      initial={DEFAULT_SCREENTONE}
      render={screentone}
      fileSuffix="manga"
      doneMessage="Manga look applied"
      controls={(settings, set) => (
        <>
          <ChoiceButtons
            label="Tone"
            options={STYLES}
            value={settings.style}
            onChange={(style) => set({ style })}
          />
          <Slider
            label={settings.style === 'dots' ? 'Dot size' : 'Line spacing'}
            min={0.004}
            max={0.02}
            step={0.001}
            value={settings.size}
            onChange={(size) => set({ size })}
            formatValue={(v) => String(Math.round(v * 1000))}
          />
          <Slider
            label="Brightness"
            min={-0.5}
            max={0.5}
            step={0.05}
            value={settings.brightness}
            onChange={(brightness) => set({ brightness })}
            formatValue={signed}
          />
          <Slider
            label="Ink outlines"
            min={0}
            max={1}
            step={0.05}
            value={settings.outline ?? 0}
            onChange={(outline) => set({ outline })}
            formatValue={(v) => (v === 0 ? 'None' : `${Math.round(v * 100)}%`)}
          />
          <Slider
            label="Solid blacks"
            min={0}
            max={0.5}
            step={0.02}
            value={settings.blacks}
            onChange={(blacks) => set({ blacks })}
            formatValue={(v) => `${Math.round(v * 200)}%`}
          />
        </>
      )}
    />
  );
}
