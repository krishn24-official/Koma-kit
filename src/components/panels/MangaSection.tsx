import { Shuffle } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextArea } from '@/components/ui/Field';
import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { MangaIcon } from '@/components/editor/MangaView';
import { toDesignSize } from '@/constants/canvasSizes';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { createManga, ELEMENT_LIMITS } from '@/constants/elements';
import { useEditorStore } from '@/store/useEditorStore';
import type { MangaElement, MangaKind } from '@/types';
import { cn } from '@/utils/cn';
import { hasTail, isBubble, MANGA_KINDS, newSeed } from '@/utils/manga';
import { FontPicker } from './FontPicker';

/** "Manga" buttons in the Add section: one per bubble or effect, each showing its shape. */
export function MangaAddButtons() {
  const addElement = useEditorStore((s) => s.addElement);
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const icons = useMemo(() => MANGA_KINDS.map(({ id }) => createManga(id)), []);

  const add = (kind: MangaKind) => {
    const el = createManga(kind, toDesignSize(canvasSize).height);
    // Bubbles start a little above the middle; effects cover their area.
    addElement(isBubble(kind) ? { ...el, y: 0.35 } : el);
  };

  return (
    <div className="grid grid-cols-3 gap-2">
      {MANGA_KINDS.map(({ id, label }, i) => (
        <button
          key={id}
          type="button"
          onClick={() => add(id)}
          className="flex flex-col items-center gap-1 rounded-lg border border-neutral-800 py-2 text-xs text-neutral-300 transition-colors hover:border-neutral-600 hover:text-white"
        >
          <span className="text-neutral-200">
            <MangaIcon manga={icons[i]!} />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}

type Update = (patch: Partial<MangaElement>) => void;

/** Settings of a selected bubble or effect. */
export function MangaFields({ manga, update }: { manga: MangaElement; update: Update }) {
  const bubble = isBubble(manga.kind);
  const random = manga.kind !== 'speech' && manga.kind !== 'caption';
  return (
    <>
      <PanelSection title="Type">
        <div className="grid grid-cols-3 gap-2">
          {MANGA_KINDS.filter((k) => isBubble(k.id) === bubble).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={manga.kind === id}
              onClick={() =>
                update({
                  kind: id,
                  // Switching to a bubble that can point gets a tail if it had none.
                  tail: hasTail(id) ? (manga.tail ?? { x: -0.2, y: 0.75 }) : manga.tail,
                })
              }
              className={cn(
                'rounded-lg border py-2 text-xs transition-colors',
                manga.kind === id
                  ? 'border-brand-500 bg-brand-500/10 text-white'
                  : 'border-neutral-800 text-neutral-300 hover:border-neutral-600',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </PanelSection>

      {bubble && (
        <PanelSection title="Text">
          <div className="space-y-4">
            <Field label="Text">
              {(id) => (
                <TextArea
                  id={id}
                  rows={2}
                  value={manga.text}
                  placeholder="Type something…"
                  onChange={(e) => update({ text: e.target.value })}
                />
              )}
            </Field>
            <Slider
              label="Text size"
              {...ELEMENT_LIMITS.fontSize}
              value={manga.fontSize}
              onChange={(fontSize) => update({ fontSize })}
              formatValue={(v) => String(Math.round(v))}
            />
            <ColorPicker
              label="Text color"
              value={manga.textColor}
              swatches={TEXT_COLOR_SWATCHES}
              onChange={(textColor) => update({ textColor })}
            />
            <FontPicker value={manga.fontId} onChange={(fontId) => update({ fontId })} />
          </div>
        </PanelSection>
      )}

      <PanelSection title="Look">
        <div className="space-y-4">
          <ColorPicker
            label={bubble ? 'Bubble color' : 'Line color'}
            value={manga.fill}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(fill) => update({ fill })}
          />
          {bubble && (
            <>
              <Slider
                label="Outline width"
                min={0}
                max={20}
                value={manga.strokeWidth}
                onChange={(strokeWidth) => update({ strokeWidth })}
              />
              {manga.strokeWidth > 0 && (
                <ColorPicker
                  label="Outline color"
                  value={manga.strokeColor}
                  swatches={TEXT_COLOR_SWATCHES}
                  onChange={(strokeColor) => update({ strokeColor })}
                />
              )}
            </>
          )}
          {hasTail(manga.kind) && (
            <Toggle
              label="Tail (drag its blue dot)"
              checked={Boolean(manga.tail)}
              onChange={(on) => update({ tail: on ? { x: -0.2, y: 0.75 } : null })}
            />
          )}
          {(manga.kind === 'shout' || !bubble) && (
            <Slider
              label={manga.kind === 'shout' ? 'Spikes' : 'Lines'}
              min={manga.kind === 'shout' ? 8 : manga.kind === 'speed' ? 4 : 12}
              max={manga.kind === 'shout' ? 40 : manga.kind === 'speed' ? 120 : 240}
              value={manga.density}
              onChange={(density) => update({ density })}
            />
          )}
          {manga.kind === 'focus' && (
            <Slider
              label="Clear middle"
              min={0.1}
              max={0.95}
              step={0.05}
              value={manga.inner}
              onChange={(inner) => update({ inner })}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
          )}
          {random && (
            <Button fullWidth icon={<Shuffle />} onClick={() => update({ seed: newSeed() })}>
              Shuffle {bubble ? 'shape' : 'lines'}
            </Button>
          )}
        </div>
      </PanelSection>

      <PanelSection title="Size">
        <div className="space-y-4">
          <Slider
            label="Width"
            min={60}
            max={2160}
            value={manga.width}
            onChange={(width) => update({ width })}
            formatValue={(v) => String(Math.round(v))}
          />
          <Slider
            label="Height"
            min={40}
            max={2700}
            value={manga.height}
            onChange={(height) => update({ height })}
            formatValue={(v) => String(Math.round(v))}
          />
        </div>
      </PanelSection>
    </>
  );
}
