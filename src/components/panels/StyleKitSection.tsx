import { AtSign, Bookmark, Palette, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextInput } from '@/components/ui/Field';
import { PanelSection } from '@/components/ui/PanelSection';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { getFont } from '@/constants/fonts';
import { useSelectedElement } from '@/store/selectors';
import { addHandle, applyKitToDesign, saveTextToKit } from '@/store/styleKitActions';
import { useStyleKitStore } from '@/store/useStyleKitStore';
import { FontPicker } from './FontPicker';

/**
 * My style kit: the user's own font, colors and handle, saved in this browser and
 * used on any design in one tap. New texts start in the kit's font and colors.
 */
export function StyleKitSection() {
  const kit = useStyleKitStore((s) => s.kit);
  const update = useStyleKitStore((s) => s.update);
  const selected = useSelectedElement();
  const selectedText = selected?.type === 'text' ? selected : null;

  if (!kit) {
    return (
      <PanelSection title="My style kit">
        <p className="mb-3 text-sm text-neutral-400">
          Save your font, colors and handle once, then give any design your look in one tap.
        </p>
        <Button fullWidth icon={<Palette />} onClick={() => update({})}>
          Create my kit
        </Button>
        {selectedText && (
          <Button
            fullWidth
            className="mt-2"
            icon={<Bookmark />}
            onClick={() => saveTextToKit(selectedText)}
          >
            Start from this text's style
          </Button>
        )}
      </PanelSection>
    );
  }

  const font = getFont(kit.fontId);
  return (
    <PanelSection
      title="My style kit"
      action={
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 />}
          onClick={() => {
            if (window.confirm('Delete your style kit?')) useStyleKitStore.getState().clear();
          }}
        >
          Delete
        </Button>
      }
    >
      <div className="space-y-4">
        {/* What the kit looks like. */}
        <div
          className="flex h-16 items-center justify-center gap-3 rounded-lg bg-neutral-800 px-3"
          aria-hidden
        >
          <span
            className="truncate text-3xl"
            style={{
              fontFamily: `"${font.family}"`,
              fontWeight: font.weight,
              color: kit.textColor,
              WebkitTextStroke: `1.5px ${kit.outlineColor}`,
              paintOrder: 'stroke fill',
            }}
          >
            Aa
          </span>
          <span
            className="rounded-md px-2 py-0.5 text-sm font-semibold"
            style={{ background: kit.accent, color: kit.textColor }}
          >
            {kit.handle.trim() || 'accent'}
          </span>
        </div>

        <Button
          variant="primary"
          fullWidth
          icon={<Palette />}
          onClick={() => applyKitToDesign(kit)}
        >
          Use my kit on this design
        </Button>

        <details className="group rounded-lg border border-neutral-800">
          <summary className="cursor-pointer px-3 py-2 text-sm text-neutral-300">
            Font: <span className="text-neutral-100">{font.label}</span>
          </summary>
          <div className="p-3 pt-1">
            <FontPicker value={kit.fontId} onChange={(fontId) => update({ fontId })} />
          </div>
        </details>
        <ColorPicker
          label="Text color"
          swatches={TEXT_COLOR_SWATCHES}
          value={kit.textColor}
          onChange={(textColor) => update({ textColor })}
        />
        <ColorPicker
          label="Outline color"
          swatches={TEXT_COLOR_SWATCHES}
          value={kit.outlineColor}
          onChange={(outlineColor) => update({ outlineColor })}
        />
        <ColorPicker
          label="Accent (badges, boxes behind text)"
          swatches={TEXT_COLOR_SWATCHES}
          value={kit.accent}
          onChange={(accent) => update({ accent })}
        />
        <Field label="Your handle">
          {(id) => (
            <TextInput
              id={id}
              value={kit.handle}
              maxLength={60}
              placeholder="@yourpage"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => update({ handle: e.target.value })}
            />
          )}
        </Field>
        <Button
          fullWidth
          icon={<AtSign />}
          disabled={!kit.handle.trim()}
          onClick={() => addHandle(kit)}
        >
          Add my handle
        </Button>
        {selectedText && (
          <Button fullWidth icon={<Bookmark />} onClick={() => saveTextToKit(selectedText)}>
            Save this text's style to my kit
          </Button>
        )}
        <p className="text-xs text-neutral-500">
          Saved in this browser. New texts start in your kit's font and colors.
        </p>
      </div>
    </PanelSection>
  );
}
