import type { CSSProperties } from 'react';
import { PanelSection } from '@/components/ui/PanelSection';
import { getFont } from '@/constants/fonts';
import { hasLook, TEXT_LOOKS, type TextLook } from '@/constants/textLooks';
import { useStyleKitStore } from '@/store/useStyleKitStore';
import type { TextElement } from '@/types';
import { cn } from '@/utils/cn';

/** Preview size of the sample letters, in px. */
const SAMPLE = 26;

/** "Aa" in a look: an outline layer (with the shadow) under the fill. */
function Sample({ look }: { look: TextLook }) {
  const font = getFont(look.fontId);
  const base: CSSProperties = {
    gridArea: '1 / 1',
    fontFamily: `"${font.family}"`,
    fontWeight: font.weight,
    fontSize: SAMPLE,
    lineHeight: 1.1,
    letterSpacing: `${(look.letterSpacing / 100) * SAMPLE}px`,
  };
  // The text's outline width is a share of the font size, all of it outside the letters.
  const stroke = (look.strokeWidth / 100) * SAMPLE * 2;
  const fill: CSSProperties = look.gradient
    ? {
        backgroundImage: `linear-gradient(${look.gradient.angle}deg, ${look.gradient.from}, ${look.gradient.to})`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
      }
    : { color: look.color };
  return (
    <span
      className="inline-grid rounded-md px-1.5"
      style={
        look.box
          ? {
              background: `color-mix(in srgb, ${look.box.color} ${look.box.opacity * 100}%, transparent)`,
            }
          : undefined
      }
    >
      <span
        aria-hidden
        style={{
          ...base,
          color: look.strokeColor,
          WebkitTextStroke: stroke > 0 ? `${stroke}px ${look.strokeColor}` : undefined,
          textShadow: look.shadow ? '0 2px 4px rgba(0,0,0,0.6)' : undefined,
          visibility: stroke > 0 || look.shadow ? 'visible' : 'hidden',
        }}
      >
        Aa
      </span>
      <span aria-hidden style={{ ...base, ...fill }}>
        Aa
      </span>
    </span>
  );
}

interface TextLookPickerProps {
  text: TextElement;
  onPick: (look: TextLook) => void;
}

/**
 * One-tap looks for a text (font, colors, outline, shadow, box, gradient, spacing),
 * keeping its words, size, curve and place. Your style kit is first, if you have one.
 */
export function TextLookPicker({ text, onPick }: TextLookPickerProps) {
  const kit = useStyleKitStore((s) => s.kit);
  const looks = [
    ...(kit
      ? [
          {
            id: 'kit',
            label: 'My kit',
            look: {
              fontId: kit.fontId,
              color: kit.textColor,
              strokeColor: kit.outlineColor,
              strokeWidth: text.strokeWidth > 0 ? text.strokeWidth : 6,
              shadow: text.shadow,
              letterSpacing: text.letterSpacing,
              box: text.box ? { ...text.box, color: kit.accent } : null,
              gradient: null,
            } satisfies TextLook,
          },
        ]
      : []),
    ...TEXT_LOOKS,
  ];

  return (
    <PanelSection title="Quick looks">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Quick looks">
        {looks.map(({ id, label, look }) => {
          const on = hasLook(text, look);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(look)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg border px-1 py-2 transition-colors',
                on ? 'border-brand-500 bg-brand-500/10' : 'border-neutral-700 bg-neutral-800/60',
              )}
            >
              <span className="flex h-10 items-center justify-center rounded bg-[#5b6b8a] px-2">
                <Sample look={look} />
              </span>
              <span className="text-xs text-neutral-300">{label}</span>
            </button>
          );
        })}
      </div>
    </PanelSection>
  );
}
