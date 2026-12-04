import { BookmarkMinus, BookmarkPlus, Pipette } from 'lucide-react';
import { useId } from 'react';
import { useBrandColorsStore } from '@/store/useBrandColorsStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';

interface ColorPickerProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
  swatches?: string[];
}

const SWATCH =
  'size-7 shrink-0 rounded-full border border-white/15 transition-transform hover:scale-110';
const ACTIVE = 'ring-2 ring-brand-500 ring-offset-2 ring-offset-neutral-900';

const TOOL =
  'flex size-7 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-white [&_svg]:size-4';

export function ColorPicker({ label, value, onChange, swatches = [] }: ColorPickerProps) {
  const id = useId();
  const brandColors = useBrandColorsStore((s) => s.colors);
  const saved = brandColors.includes(value.toLowerCase());
  // The eyedropper reads the design in the editor (not the card sheet or mosaic).
  const sheetOpen = useSheetStore((s) => s.active);
  const mosaicOpen = useMosaicStore((s) => s.active);
  const canPick = !sheetOpen && !mosaicOpen;
  const isCustom = ![...swatches, ...brandColors].some(
    (c) => c.toLowerCase() === value.toLowerCase(),
  );

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <span className="text-neutral-300">{label}</span>
        <span className="flex items-center gap-1">
          <span className="mr-1 font-mono text-xs uppercase text-neutral-400">{value}</span>
          {canPick && (
            <button
              type="button"
              className={TOOL}
              title="Pick a color from the design"
              aria-label={`${label}: pick from the design`}
              onClick={() => useUiStore.getState().startColorPick(label, onChange)}
            >
              <Pipette />
            </button>
          )}
          <button
            type="button"
            className={TOOL}
            title={saved ? 'Remove from my colors' : 'Save to my colors'}
            aria-label={saved ? `Remove ${value} from my colors` : `Save ${value} to my colors`}
            onClick={() =>
              saved
                ? useBrandColorsStore.getState().remove(value)
                : useBrandColorsStore.getState().add(value)
            }
          >
            {saved ? <BookmarkMinus /> : <BookmarkPlus />}
          </button>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {swatches.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`${label}: ${color}`}
            title={color}
            onClick={() => onChange(color)}
            className={cn(SWATCH, value.toLowerCase() === color.toLowerCase() && ACTIVE)}
            style={{ backgroundColor: color }}
          />
        ))}
        <label
          htmlFor={id}
          title="Custom color"
          className={cn(SWATCH, 'relative cursor-pointer overflow-hidden', isCustom && ACTIVE)}
          style={{
            background:
              'conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e)',
          }}
        >
          <span className="sr-only">{`${label}: custom color`}</span>
          <input
            id={id}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      {brandColors.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-500">Mine</span>
          {brandColors.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`${label}: my color ${color}`}
              title={color}
              onClick={() => onChange(color)}
              className={cn(SWATCH, value.toLowerCase() === color && ACTIVE)}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
