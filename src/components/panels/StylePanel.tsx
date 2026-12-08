import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { STYLE_LIMITS } from '@/constants/editor';
import { useEditorStore } from '@/store/useEditorStore';
import { BackgroundSection } from './BackgroundSection';
import { BoxEffectsSection } from './BoxEffectsSection';
import { BoxFadeSection } from './BoxFadeSection';
import { StyleKitSection } from './StyleKitSection';

export function StylePanel() {
  const style = useEditorStore((s) => s.style);
  const updateStyle = useEditorStore((s) => s.updateStyle);

  return (
    <div className="space-y-6">
      {/* The picked box's colors and effects first: that's what its Colors button opens. */}
      <BoxEffectsSection />

      <StyleKitSection />

      <PanelSection title="Spacing">
        <div className="space-y-4">
          <Slider
            label="Gap between images"
            {...STYLE_LIMITS.gap}
            value={style.gap}
            onChange={(gap) => updateStyle({ gap })}
          />
          <Slider
            label="Outer border"
            {...STYLE_LIMITS.padding}
            value={style.padding}
            onChange={(padding) => updateStyle({ padding })}
          />
          <Slider
            label="Corner radius"
            {...STYLE_LIMITS.radius}
            value={style.radius}
            onChange={(radius) => updateStyle({ radius })}
          />
        </div>
      </PanelSection>

      <PanelSection title="Background">
        <BackgroundSection />
      </PanelSection>

      <PanelSection title="Finish (whole design)">
        <div className="space-y-4">
          <Slider
            label="Vignette"
            min={0}
            max={1}
            step={0.05}
            value={style.vignette ?? 0}
            onChange={(vignette) => updateStyle({ vignette })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Grain"
            min={0}
            max={1}
            step={0.05}
            value={style.grain ?? 0}
            onChange={(grain) => updateStyle({ grain })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </PanelSection>

      <BoxFadeSection />
    </div>
  );
}
