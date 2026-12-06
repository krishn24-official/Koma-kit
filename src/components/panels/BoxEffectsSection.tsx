import { createEffects } from '@/constants/elements';
import { applyColorsToAll } from '@/store/colorActions';
import { useEditorStore } from '@/store/useEditorStore';
import { EffectsSections } from './EffectsSections';

/** Fade edges, glow, shadow and colors for the selected box's picture or clip. */
export function BoxEffectsSection() {
  const index = useEditorStore((s) => (s.selection?.kind === 'cell' ? s.selection.index : null));
  const stored = useEditorStore((s) => (index === null ? undefined : s.boxEffects[index]));
  const setBoxEffects = useEditorStore((s) => s.setBoxEffects);
  /** The box's (first) picture, for Auto enhance. */
  const pictureSrc = useEditorStore((s) =>
    index === null ? undefined : s.cells[index]?.find((item) => item.kind === 'image')?.src,
  );

  if (index === null) return null;
  const effects = stored ?? createEffects();

  return (
    <EffectsSections
      effects={effects}
      update={(patch) => setBoxEffects(index, { ...effects, ...patch })}
      prefix={`Box ${index + 1}`}
      onApplyColorsToAll={() => applyColorsToAll(effects.adjust)}
      autoSource={pictureSrc}
    />
  );
}
