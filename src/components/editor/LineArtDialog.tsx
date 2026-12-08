import { Slider } from '@/components/ui/Slider';
import { useUiStore } from '@/store/useUiStore';
import { DEFAULT_LINE_ART, lineArt, type SketchStyle } from '@/utils/lineArt';
import { ChoiceButtons, PictureLookDialog } from './PictureLookDialog';

const STYLES: { id: SketchStyle; label: string }[] = [
  { id: 'ink', label: 'Ink lines' },
  { id: 'pencil', label: 'Pencil' },
];

const percent = (v: number) => `${Math.round(v * 100)}%`;

const close = () => useUiStore.getState().setLineArt(null);

/** Line art / sketch: turns a picture into ink lines or a pencil drawing. */
export function LineArtDialog() {
  const target = useUiStore((s) => s.lineArt);
  return (
    <PictureLookDialog
      target={target}
      onClose={close}
      title="Line art"
      initial={DEFAULT_LINE_ART}
      render={lineArt}
      fileSuffix="lineart"
      doneMessage="Line art applied"
      controls={(settings, set) => (
        <>
          <ChoiceButtons
            label="Style"
            options={STYLES}
            value={settings.style}
            onChange={(style) => set({ style })}
          />
          <Slider
            label="Line width"
            min={0.0005}
            max={0.004}
            step={0.0001}
            value={settings.detail}
            onChange={(detail) => set({ detail })}
            formatValue={(v) => String(Math.round(v * 10000))}
          />
          <Slider
            label={settings.style === 'ink' ? 'More lines' : 'Darkness'}
            min={0}
            max={1}
            step={0.05}
            value={settings.strength}
            onChange={(strength) => set({ strength })}
            formatValue={percent}
          />
          <Slider
            label="Color"
            min={0}
            max={1}
            step={0.05}
            value={settings.color}
            onChange={(color) => set({ color })}
            formatValue={(v) => (v === 0 ? 'Black and white' : percent(v))}
          />
        </>
      )}
    />
  );
}
