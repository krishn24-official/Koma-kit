import { CopyCheck, RotateCcw, Sparkles, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import {
  DEFAULT_GLOW,
  DEFAULT_SHADOW,
  NO_ADJUST,
  NO_BORDER,
  NO_FADE,
  NO_STROKE,
} from '@/constants/elements';
import type {
  PictureEffects,
  StickerAdjust,
  StickerFade,
  StickerGlow,
  StickerShadow,
} from '@/types';
import { COLOR_KEYS, LOOKS } from '@/constants/looks';
import { autoEnhanceAll } from '@/store/colorActions';
import { PictureColorsSection } from './PictureColorsSection';
import { useUiStore } from '@/store/useUiStore';
import type { AutoSettings } from '@/utils/autoEnhance';
import { cn } from '@/utils/cn';
import { fullAdjust, hasAdjust, hasFade } from '@/utils/pictureEffects';

const BORDER_SWATCHES = [
  '#ffffff',
  '#000000',
  '#f5f0e6',
  '#e11d48',
  '#f59e0b',
  '#38bdf8',
  '#a855f7',
];

const percent = (v: number) => `${Math.round(v * 100)}%`;

const GLOW_SWATCHES = ['#a855f7', '#f97316', '#facc15', '#38bdf8', '#ef4444', '#22c55e', '#ffffff'];

function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={onClick}>
      Reset
    </Button>
  );
}

const FADE_SIDES = [
  { key: 'bottom', label: 'Bottom' },
  { key: 'top', label: 'Top' },
  { key: 'left', label: 'Left' },
  { key: 'right', label: 'Right' },
] as const satisfies ReadonlyArray<{ key: keyof StickerFade; label: string }>;

const round = (v: number) => String(Math.round(v));
const signed = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : String(n);
};

/** Same colors (a look doesn't touch blur and sharpness). */
const sameColors = (a: Required<StickerAdjust>, b: Required<StickerAdjust>) =>
  COLOR_KEYS.every((key) => Math.abs(a[key] - b[key]) < 1e-6);

interface EffectsSectionsProps {
  effects: PictureEffects;
  update: (patch: Partial<PictureEffects>) => void;
  /** Section title prefix, e.g. "Box 2". */
  prefix?: string;
  /** Copies this picture's colors to every picture and box. */
  onApplyColorsToAll?: () => void;
  /** The picture, for Auto enhance (left out for clips and empty frames). */
  autoSource?: string;
}

/**
 * Effects that blend a picture into the design: fading edges, glow, shadow and color.
 * Used for pictures on the canvas and for grid boxes.
 */
export function EffectsSections({
  effects,
  update,
  prefix,
  onApplyColorsToAll,
  autoSource,
}: EffectsSectionsProps) {
  const { border, fade, glow, shadow, adjust } = effects;
  const stroke = effects.stroke ?? NO_STROKE;
  const title = (name: string) => (prefix ? `${prefix} ${name.toLowerCase()}` : name);
  const setFade = (patch: Partial<StickerFade>) => update({ fade: { ...fade, ...patch } });
  const setGlow = (patch: Partial<StickerGlow>) => update({ glow: { ...glow, ...patch } });
  const setShadow = (patch: Partial<StickerShadow>) => update({ shadow: { ...shadow, ...patch } });
  const full = fullAdjust(adjust);
  const setAdjust = (patch: Partial<StickerAdjust>) => update({ adjust: { ...full, ...patch } });
  const [auto, setAuto] = useState<{ src: string; settings: AutoSettings } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingAll, setAnalyzingAll] = useState(false);

  const runAutoAll = async () => {
    setAnalyzingAll(true);
    try {
      const count = await autoEnhanceAll();
      useUiStore
        .getState()
        .showToast(
          count > 0
            ? `Auto enhanced ${count} ${count === 1 ? 'picture' : 'pictures'}`
            : 'No pictures to enhance',
          count > 0 ? 'success' : 'info',
        );
    } catch {
      useUiStore.getState().showToast("Couldn't look at the pictures", 'error');
    } finally {
      setAnalyzingAll(false);
    }
  };
  const autoOn =
    auto !== null &&
    auto.src === autoSource &&
    sameColors(full, { ...auto.settings, blur: full.blur }) &&
    Math.abs(full.sharpen - auto.settings.sharpen) < 1e-6;

  const runAuto = async () => {
    if (!autoSource) return;
    setAnalyzing(true);
    try {
      const { autoEnhance } = await import('@/utils/autoEnhance');
      const settings = await autoEnhance(autoSource);
      setAuto({ src: autoSource, settings });
      update({ adjust: { ...settings, blur: full.blur } });
    } catch {
      useUiStore.getState().showToast("Couldn't look at the picture", 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <>
      <PanelSection
        title={title('Colors & detail')}
        action={
          hasAdjust(adjust) && <ResetButton onClick={() => update({ adjust: { ...NO_ADJUST } })} />
        }
      >
        <div className="space-y-4">
          {autoSource && (
            <Button
              fullWidth
              variant={autoOn ? 'primary' : 'secondary'}
              icon={<Sparkles />}
              loading={analyzing}
              aria-pressed={autoOn}
              onClick={() => void runAuto()}
            >
              {autoOn ? 'Auto enhanced' : 'Auto enhance'}
            </Button>
          )}
          <div>
            <p className="mb-2 text-sm text-neutral-300">Looks</p>
            <div className="grid grid-cols-3 gap-2">
              {LOOKS.map((look) => {
                const active = sameColors(full, look.adjust);
                return (
                  <button
                    key={look.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      update({
                        adjust: { ...look.adjust, blur: full.blur, sharpen: full.sharpen },
                      })
                    }
                    className={cn(
                      'rounded-lg border px-2 py-2 text-xs font-medium transition-colors',
                      active
                        ? 'border-brand-500 bg-brand-500/15 text-white'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-neutral-600',
                    )}
                  >
                    {look.label}
                  </button>
                );
              })}
            </div>
          </div>
          <Slider
            label="Brightness"
            min={0.2}
            max={1.8}
            step={0.05}
            value={full.brightness}
            onChange={(brightness) => setAdjust({ brightness })}
            formatValue={percent}
          />
          <Slider
            label="Contrast"
            min={0.5}
            max={1.8}
            step={0.05}
            value={full.contrast}
            onChange={(contrast) => setAdjust({ contrast })}
            formatValue={percent}
          />
          <Slider
            label="Saturation"
            min={0}
            max={2}
            step={0.05}
            value={full.saturation}
            onChange={(saturation) => setAdjust({ saturation })}
            formatValue={percent}
          />
          <Slider
            label="Temperature"
            min={-1}
            max={1}
            step={0.05}
            value={full.temperature}
            onChange={(temperature) => setAdjust({ temperature })}
            formatValue={signed}
          />
          <Slider
            label="Tint"
            min={-1}
            max={1}
            step={0.05}
            value={full.tint}
            onChange={(tint) => setAdjust({ tint })}
            formatValue={signed}
          />
          <Slider
            label="Fade"
            min={0}
            max={1}
            step={0.05}
            value={full.fade}
            onChange={(fade) => setAdjust({ fade })}
            formatValue={percent}
          />
          <Slider
            label="Sharpness"
            min={0}
            max={1}
            step={0.05}
            value={full.sharpen}
            onChange={(sharpen) => setAdjust({ sharpen })}
            formatValue={percent}
          />
          <Slider
            label="Blur"
            min={0}
            max={30}
            step={0.5}
            value={full.blur}
            onChange={(blur) => setAdjust({ blur })}
            formatValue={round}
          />
          {onApplyColorsToAll && (
            <div className="space-y-2">
              <Button
                size="sm"
                fullWidth
                icon={<WandSparkles />}
                loading={analyzingAll}
                onClick={() => void runAutoAll()}
              >
                Auto enhance every picture
              </Button>
              <Button size="sm" fullWidth icon={<CopyCheck />} onClick={onApplyColorsToAll}>
                Use these colors on every picture
              </Button>
            </div>
          )}
        </div>
      </PanelSection>

      {autoSource && (
        <PictureColorsSection src={autoSource} title={title('Colors in the picture')} />
      )}

      <PanelSection
        title={title('Sticker outline')}
        action={
          stroke.width > 0 && (
            <ResetButton
              onClick={() => update({ stroke: { ...NO_STROKE, color: stroke.color } })}
            />
          )
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-400">
            A solid edge that follows the picture's shape. Looks best on a cut-out character (remove
            the background first).
          </p>
          <Slider
            label="Thickness"
            min={0}
            max={30}
            step={0.5}
            value={stroke.width}
            onChange={(width) => update({ stroke: { ...stroke, width } })}
            formatValue={(v) => String(Math.round(v * 10) / 10)}
          />
          {stroke.width > 0 && (
            <ColorPicker
              label="Outline color"
              value={stroke.color}
              swatches={BORDER_SWATCHES}
              onChange={(color) => update({ stroke: { ...stroke, color } })}
            />
          )}
        </div>
      </PanelSection>

      <PanelSection
        title={title('Border')}
        action={
          border.width > 0 && (
            <ResetButton
              onClick={() => update({ border: { ...NO_BORDER, color: border.color } })}
            />
          )
        }
      >
        <div className="space-y-4">
          <Slider
            label="Width"
            min={0}
            max={40}
            step={0.5}
            value={border.width}
            onChange={(width) => update({ border: { ...border, width } })}
            formatValue={(v) => String(Math.round(v * 10) / 10)}
          />
          {border.width > 0 && (
            <ColorPicker
              label="Border color"
              value={border.color}
              swatches={BORDER_SWATCHES}
              onChange={(color) => update({ border: { ...border, color } })}
            />
          )}
        </div>
      </PanelSection>

      <PanelSection
        title={title('Fade edges')}
        action={hasFade(fade) && <ResetButton onClick={() => update({ fade: { ...NO_FADE } })} />}
      >
        <div className="space-y-4">
          {FADE_SIDES.map(({ key, label }) => (
            <Slider
              key={key}
              label={label}
              min={0}
              max={0.9}
              step={0.05}
              value={fade[key]}
              onChange={(v) => setFade({ [key]: v })}
              formatValue={percent}
            />
          ))}
        </div>
      </PanelSection>

      <PanelSection
        title={title('Glow')}
        action={
          glow.strength > 0 && (
            <ResetButton onClick={() => update({ glow: { ...DEFAULT_GLOW, color: glow.color } })} />
          )
        }
      >
        <div className="space-y-4">
          <Slider
            label="Strength"
            min={0}
            max={1}
            step={0.05}
            value={glow.strength}
            onChange={(strength) => setGlow({ strength })}
            formatValue={percent}
          />
          {glow.strength > 0 && (
            <>
              <Slider
                label="Size"
                min={4}
                max={150}
                value={glow.size}
                onChange={(size) => setGlow({ size })}
                formatValue={round}
              />
              <ColorPicker
                label="Glow color"
                value={glow.color}
                swatches={GLOW_SWATCHES}
                onChange={(color) => setGlow({ color })}
              />
            </>
          )}
        </div>
      </PanelSection>

      <PanelSection
        title={title('Shadow')}
        action={
          shadow.strength > 0 && (
            <ResetButton onClick={() => update({ shadow: { ...DEFAULT_SHADOW } })} />
          )
        }
      >
        <div className="space-y-4">
          <Slider
            label="Strength"
            min={0}
            max={1}
            step={0.05}
            value={shadow.strength}
            onChange={(strength) => setShadow({ strength })}
            formatValue={percent}
          />
          {shadow.strength > 0 && (
            <>
              <Slider
                label="Softness"
                min={0}
                max={100}
                value={shadow.blur}
                onChange={(blur) => setShadow({ blur })}
                formatValue={round}
              />
              <Slider
                label="Distance"
                min={0}
                max={60}
                value={shadow.distance}
                onChange={(distance) => setShadow({ distance })}
                formatValue={round}
              />
            </>
          )}
        </div>
      </PanelSection>
    </>
  );
}
