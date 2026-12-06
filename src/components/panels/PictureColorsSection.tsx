import { Check, Palette, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { useBrandColorsStore } from '@/store/useBrandColorsStore';
import { useStyleKitStore } from '@/store/useStyleKitStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { kitColorsFrom, pictureColors, type PictureColor } from '@/utils/pictureColors';

interface PictureColorsSectionProps {
  src: string;
  title: string;
}

/**
 * The picture's main colors: tap one to save it to My colors (then it's in every color
 * picker), save them all, or give the style kit an accent and outline that match.
 */
export function PictureColorsSection({ src, title }: PictureColorsSectionProps) {
  const [found, setFound] = useState<{ src: string; colors: PictureColor[] } | null>(null);
  const saved = useBrandColorsStore((s) => s.colors);
  const add = useBrandColorsStore((s) => s.add);
  const remove = useBrandColorsStore((s) => s.remove);
  const hasKit = useStyleKitStore((s) => s.kit !== null);

  useEffect(() => {
    let live = true;
    pictureColors(src)
      .then((colors) => live && setFound({ src, colors }))
      .catch(() => live && setFound({ src, colors: [] }));
    return () => {
      live = false;
    };
  }, [src]);

  const colors = found?.src === src ? found.colors : null;
  if (colors?.length === 0) return null;
  const allSaved = colors?.every((c) => saved.includes(c.hex)) ?? false;
  const toast = useUiStore.getState().showToast;

  return (
    <PanelSection title={title}>
      <div className="grid grid-cols-6 gap-2" aria-busy={colors === null}>
        {(colors ?? Array.from({ length: 6 }, () => null)).map((c, i) => {
          if (!c) {
            return (
              <div key={i} className="aspect-square animate-pulse rounded-lg bg-neutral-800" />
            );
          }
          const on = saved.includes(c.hex);
          return (
            <button
              key={c.hex}
              type="button"
              aria-pressed={on}
              aria-label={`${c.hex.toUpperCase()}, ${on ? 'in My colors (tap to take out)' : 'tap to save to My colors'}`}
              title={c.hex.toUpperCase()}
              onClick={() => (on ? remove(c.hex) : add(c.hex))}
              className={cn(
                'relative aspect-square rounded-lg border-2 transition-colors',
                on ? 'border-brand-500' : 'border-neutral-700',
              )}
              style={{ backgroundColor: c.hex }}
            >
              {on && (
                <Check
                  aria-hidden
                  className="absolute top-0.5 right-0.5 size-3.5 rounded-full bg-brand-500 p-0.5 text-white"
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-neutral-500">Tap a color to save it to My colors.</p>
      {colors && (
        <div className="mt-3 space-y-2">
          {!allSaved && (
            <Button
              fullWidth
              size="sm"
              icon={<Plus />}
              onClick={() => {
                // Least important first, so the main color ends up first in My colors.
                [...colors].reverse().forEach((c) => add(c.hex));
                toast(`Saved ${colors.length} colors to My colors`, 'success');
              }}
            >
              Save all to My colors
            </Button>
          )}
          {hasKit && (
            <Button
              fullWidth
              size="sm"
              icon={<Palette />}
              onClick={() => {
                const patch = kitColorsFrom(colors);
                if (Object.keys(patch).length === 0) {
                  toast('This picture has no strong colors for your kit', 'info');
                  return;
                }
                useStyleKitStore.getState().update(patch);
                toast('Your kit now matches this picture (Style tab)', 'success');
              }}
            >
              Match my kit to this picture
            </Button>
          )}
        </div>
      )}
    </PanelSection>
  );
}
