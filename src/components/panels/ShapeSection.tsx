import { Circle, Minus, MoveUpRight, Square, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { PanelSection } from '@/components/ui/PanelSection';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { createShape } from '@/constants/elements';
import { toDesignSize } from '@/constants/canvasSizes';
import { useEditorStore } from '@/store/useEditorStore';
import type { ShapeElement, ShapeKind } from '@/types';
import { isLineKind } from '@/utils/shapes';

const KINDS: Array<{ kind: ShapeKind; label: string; icon: LucideIcon }> = [
  { kind: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { kind: 'line', label: 'Line', icon: Minus },
  { kind: 'rect', label: 'Box', icon: Square },
  { kind: 'ellipse', label: 'Circle', icon: Circle },
];

/** Buttons that add an arrow, line, box or circle in the middle of the design. */
export function ShapeAddButtons() {
  const addElement = useEditorStore((s) => s.addElement);
  const add = (kind: ShapeKind) => {
    // Sized for the design: the defaults suit a 1080-wide post.
    const k = toDesignSize(useEditorStore.getState().canvasSize).width / 1080;
    const shape = createShape(kind);
    addElement({
      ...shape,
      width: shape.width * k,
      height: shape.height * k,
      strokeWidth: shape.strokeWidth * k,
    });
  };
  return (
    <div className="grid grid-cols-4 gap-2">
      {KINDS.map(({ kind, label, icon: Icon }) => (
        <Button key={kind} size="sm" icon={<Icon />} onClick={() => add(kind)}>
          {label}
        </Button>
      ))}
    </div>
  );
}

type Update = (patch: Partial<ShapeElement>) => void;

const round = (v: number) => String(Math.round(v));

/** Settings of a selected shape. */
export function ShapeFields({ shape, update }: { shape: ShapeElement; update: Update }) {
  if (shape.progress) return <ProgressBarFields bar={shape} update={update} />;
  const line = isLineKind(shape.kind);
  return (
    <PanelSection title={line ? 'Line' : 'Shape'}>
      <div className="space-y-4">
        <ColorPicker
          label={line ? 'Color' : 'Line color'}
          value={shape.color}
          swatches={TEXT_COLOR_SWATCHES}
          onChange={(color) => update({ color })}
        />
        <Slider
          label="Thickness"
          min={line ? 2 : 0}
          max={60}
          value={shape.strokeWidth}
          onChange={(strokeWidth) => update({ strokeWidth })}
          formatValue={round}
        />
        <Toggle label="Dashed" checked={shape.dashed} onChange={(dashed) => update({ dashed })} />
        {line ? (
          <Slider
            label="Length"
            min={40}
            max={2400}
            value={shape.width}
            onChange={(width) => update({ width })}
            formatValue={round}
          />
        ) : (
          <>
            <Slider
              label="Width"
              min={40}
              max={2400}
              value={shape.width}
              onChange={(width) => update({ width })}
              formatValue={round}
            />
            <Slider
              label="Height"
              min={40}
              max={2400}
              value={shape.height}
              onChange={(height) => update({ height })}
              formatValue={round}
            />
            {shape.kind === 'rect' && (
              <Slider
                label="Round corners"
                min={0}
                max={1}
                step={0.05}
                value={shape.roundness}
                onChange={(roundness) => update({ roundness })}
                formatValue={(v) => `${Math.round(v * 100)}%`}
              />
            )}
            <Toggle
              label="Fill inside"
              checked={shape.fill !== null}
              onChange={(on) => update({ fill: on ? shape.color : null })}
            />
            {shape.fill !== null && (
              <ColorPicker
                label="Fill color"
                value={shape.fill}
                swatches={TEXT_COLOR_SWATCHES}
                onChange={(fill) => update({ fill })}
              />
            )}
          </>
        )}
        {line && (
          <p className="text-xs text-neutral-500">
            Turn it with the Rotation slider below to point it.
          </p>
        )}
      </div>
    </PanelSection>
  );
}

/** Settings of a progress bar (it fills as the video plays). */
function ProgressBarFields({ bar, update }: { bar: ShapeElement; update: Update }) {
  return (
    <PanelSection title="Progress bar">
      <div className="space-y-4">
        <ColorPicker
          label="Bar color"
          value={bar.color}
          swatches={TEXT_COLOR_SWATCHES}
          onChange={(color) => update({ color })}
        />
        <Toggle
          label="Track behind"
          checked={bar.fill !== null}
          onChange={(on) => update({ fill: on ? '#000000' : null })}
        />
        {bar.fill !== null && (
          <ColorPicker
            label="Track color"
            value={bar.fill}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(fill) => update({ fill })}
          />
        )}
        <Slider
          label="Thickness"
          min={4}
          max={60}
          value={bar.height}
          onChange={(height) => update({ height })}
          formatValue={round}
        />
        <Slider
          label="Length"
          min={100}
          max={2400}
          value={bar.width}
          onChange={(width) => update({ width })}
          formatValue={round}
        />
        <Slider
          label="Round ends"
          min={0}
          max={1}
          step={0.05}
          value={bar.roundness}
          onChange={(roundness) => update({ roundness })}
          formatValue={(v) => `${Math.round(v * 100)}%`}
        />
        <p className="text-xs text-neutral-500">
          It fills from left to right as the video plays.
        </p>
      </div>
    </PanelSection>
  );
}
