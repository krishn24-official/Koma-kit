import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { CutoutKind } from '@/constants/cutoutModel';

const OPTIONS = [
  { value: 'anime', label: 'Anime', hint: 'Drawn characters' },
  { value: 'general', label: 'Photo', hint: 'People, pets, things' },
] as const;

/** Anime or photo: picks the model that finds what to keep. */
export function CutoutKindPicker({
  value,
  onChange,
}: {
  value: CutoutKind;
  onChange: (kind: CutoutKind) => void;
}) {
  return (
    <SegmentedControl
      ariaLabel="Kind of picture"
      options={OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}
