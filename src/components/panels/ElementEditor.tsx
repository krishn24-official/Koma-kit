import {
  Wand2,
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  Check,
  ChevronsUp,
  Copy,
  Crop,
  Aperture,
  Eraser,
  ImageUpscale,
  FlipHorizontal2,
  ImagePlus,
  Move,
  PenTool,
  Scissors,
  SquarePlus,
  ZoomIn,
  ZoomOut,
  Trash2,
  Grip,
  PencilLine,
  PersonStanding,
  Blend,
  Swords,
  Hourglass,
  CalendarDays,
  Newspaper,
} from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { DEFAULT_TEXT_BOX, DEFAULT_TEXT_GRADIENT, ELEMENT_LIMITS } from '@/constants/elements';
import { useStickerCrop } from '@/hooks/useStickerCrop';
import { useStickerUpload } from '@/hooks/useStickerUpload';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { BadgeElement, CanvasElement, StickerElement, TextAlign, TextElement } from '@/types';
import { badgeHeight, maxBadgeTextSize, resizeBadge, setBadgeTextSize } from '@/utils/elements';
import { cn } from '@/utils/cn';
import { isFrame, SHAPES, setStickerShape, shapeClipPath, zoomSticker } from '@/utils/stickerShape';
import { useFrameDraw } from '@/hooks/useFrameDraw';
import { isPiece, useCutoutActions } from '@/hooks/useCutoutActions';
import { EffectsSections } from './EffectsSections';
import { FontPicker } from './FontPicker';
import { TextLookPicker } from './TextLookPicker';
import { TextAnimationSection } from './TextAnimationSection';
import { MangaFields } from './MangaSection';
import { ChatFields } from './ChatSection';
import { PostFields } from './PostSection';
import { ScreenFields } from './ScreenSection';
import { ShapeFields } from './ShapeSection';
import { applyColorsToAll } from '@/store/colorActions';
import {
  isInFrontOfCharacter,
  putTextBehind,
  removeCharacterInFront,
} from '@/store/characterFront';
import { TimingSection } from './TimingSection';

type Update<T> = (patch: Partial<T>) => void;

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
] as const satisfies ReadonlyArray<{ value: TextAlign; label: string }>;

const percent = (v: number) => `${Math.round(v * 100)}%`;

const FILL_OPTIONS = [
  { value: 'color', label: 'Color' },
  { value: 'gradient', label: 'Gradient' },
] as const;

function TextFields({ text, update }: { text: TextElement; update: Update<TextElement> }) {
  const inFront = useEditorStore((s) => isInFrontOfCharacter(s.elements, text.id));
  return (
    <>
      <PanelSection title="Text">
        <div className="space-y-4">
          {inFront && (
            <Button fullWidth icon={<PersonStanding />} onClick={() => putTextBehind(text.id)}>
              Put behind the character
            </Button>
          )}
          <Field label="Text">
            {(id) => (
              <TextArea
                id={id}
                rows={2}
                value={text.text}
                placeholder="Type something…"
                onChange={(e) => update({ text: e.target.value })}
              />
            )}
          </Field>
          <SegmentedControl
            ariaLabel="Text alignment"
            options={ALIGN_OPTIONS}
            value={text.align}
            onChange={(align) => update({ align })}
          />
          <Slider
            label="Letter spacing"
            {...ELEMENT_LIMITS.letterSpacing}
            value={text.letterSpacing}
            onChange={(letterSpacing) => update({ letterSpacing })}
          />
          <Slider
            label="Curve"
            min={-100}
            max={100}
            step={1}
            value={text.curve ?? 0}
            onChange={(curve) => update({ curve: Math.abs(curve) < 1 ? 0 : curve })}
            formatValue={(v) =>
              Math.abs(v) < 1
                ? 'Straight'
                : `${v > 0 ? 'Arch' : 'Smile'} ${Math.round(Math.abs(v))}`
            }
          />
        </div>
      </PanelSection>
      <TextLookPicker text={text} onPick={(look) => update(look)} />
      <PanelSection title="Font">
        <FontPicker value={text.fontId} onChange={(fontId) => update({ fontId })} />
      </PanelSection>
      <PanelSection title="Look">
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel="Text fill"
            options={FILL_OPTIONS}
            value={text.gradient ? 'gradient' : 'color'}
            onChange={(fill) =>
              update({
                gradient:
                  fill === 'gradient'
                    ? {
                        ...DEFAULT_TEXT_GRADIENT,
                        from: text.color === '#ffffff' ? DEFAULT_TEXT_GRADIENT.from : text.color,
                      }
                    : null,
              })
            }
          />
          {text.gradient ? (
            <>
              <ColorPicker
                label="From"
                value={text.gradient.from}
                swatches={TEXT_COLOR_SWATCHES}
                onChange={(from) => update({ gradient: { ...text.gradient!, from } })}
              />
              <ColorPicker
                label="To"
                value={text.gradient.to}
                swatches={TEXT_COLOR_SWATCHES}
                onChange={(to) => update({ gradient: { ...text.gradient!, to } })}
              />
              <Slider
                label="Direction"
                min={0}
                max={360}
                step={5}
                value={text.gradient.angle}
                formatValue={(v) => `${v}°`}
                onChange={(angle) => update({ gradient: { ...text.gradient!, angle } })}
              />
            </>
          ) : (
            <ColorPicker
              label="Text color"
              value={text.color}
              swatches={TEXT_COLOR_SWATCHES}
              onChange={(color) => update({ color })}
            />
          )}
          <Slider
            label="Outline width"
            {...ELEMENT_LIMITS.strokeWidth}
            value={text.strokeWidth}
            onChange={(strokeWidth) => update({ strokeWidth })}
          />
          {text.strokeWidth > 0 && (
            <ColorPicker
              label="Outline color"
              value={text.strokeColor}
              swatches={TEXT_COLOR_SWATCHES}
              onChange={(strokeColor) => update({ strokeColor })}
            />
          )}
          <Toggle
            label="Drop shadow"
            checked={text.shadow}
            onChange={(shadow) => update({ shadow })}
          />
        </div>
      </PanelSection>
      <PanelSection title="Box behind text">
        <div className="space-y-4">
          <Toggle
            label="Show box"
            checked={Boolean(text.box)}
            onChange={(on) => update({ box: on ? { ...DEFAULT_TEXT_BOX } : null })}
          />
          {text.box && (
            <>
              <ColorPicker
                label="Box color"
                value={text.box.color}
                swatches={TEXT_COLOR_SWATCHES}
                onChange={(color) => update({ box: { ...text.box!, color } })}
              />
              <Slider
                label="Box opacity"
                min={0.1}
                max={1}
                step={0.05}
                value={text.box.opacity}
                formatValue={percent}
                onChange={(opacity) => update({ box: { ...text.box!, opacity } })}
              />
              <Slider
                label="Space around text"
                min={0}
                max={1.5}
                step={0.05}
                value={text.box.padding}
                formatValue={percent}
                onChange={(padding) => update({ box: { ...text.box!, padding } })}
              />
              <Slider
                label="Roundness"
                min={0}
                max={1}
                step={0.05}
                value={text.box.roundness}
                formatValue={percent}
                onChange={(roundness) => update({ box: { ...text.box!, roundness } })}
              />
            </>
          )}
        </div>
      </PanelSection>
      <TextAnimationSection text={text} update={update} />
    </>
  );
}

function StickerFields({
  sticker,
  update,
}: {
  sticker: StickerElement;
  update: Update<StickerElement>;
}) {
  const uploadSticker = useStickerUpload();
  const { start: startCrop } = useStickerCrop();
  const { start: drawFrame } = useFrameDraw();
  const { removeOriginal, moveToNewBox } = useCutoutActions();
  const frame = isFrame(sticker);
  const inputRef = useRef<HTMLInputElement>(null);
  const panning = useUiStore((s) => s.stickerPan === sticker.id);
  const setStickerPan = useUiStore((s) => s.setStickerPan);
  if (sticker.follows) {
    const link = sticker.follows;
    return (
      <PanelSection title="Character in front">
        <p className="mb-3 text-sm text-neutral-400">
          A cut-out copy of a picture, kept on top of it so texts below it show behind the
          character. It moves with the picture.
        </p>
        <Button fullWidth icon={<Trash2 />} onClick={() => removeCharacterInFront(link)}>
          Stop keeping it in front
        </Button>
      </PanelSection>
    );
  }
  return (
    <>
      <PanelSection title="Picture">
        <div className={sticker.src ? 'grid grid-cols-2 gap-2' : undefined}>
          {sticker.src && (
            <Button variant="primary" icon={<Crop />} onClick={() => startCrop(sticker.id)}>
              Crop
            </Button>
          )}
          <Button
            variant={sticker.src ? 'secondary' : 'primary'}
            fullWidth
            icon={<ImagePlus />}
            onClick={() => inputRef.current?.click()}
          >
            {sticker.src ? 'Replace' : `Choose ${sticker.label.toLowerCase()}`}
          </Button>
          {sticker.src && (
            <>
              <Button
                variant={panning ? 'primary' : 'secondary'}
                icon={panning ? <Check /> : <Move />}
                className="col-span-2"
                onClick={() => setStickerPan(panning ? null : sticker.id)}
              >
                {panning ? 'Done moving picture' : 'Move picture inside'}
              </Button>
              <Button icon={<ZoomOut />} onClick={() => update(zoomSticker(sticker, 1 / 1.15))}>
                Zoom out
              </Button>
              <Button icon={<ZoomIn />} onClick={() => update(zoomSticker(sticker, 1.15))}>
                Zoom in
              </Button>
              <Button icon={<FlipHorizontal2 />} onClick={() => update({ flipX: !sticker.flipX })}>
                Flip
              </Button>
              <Button
                icon={<Scissors />}
                onClick={() => drawFrame({ kind: 'element', id: sticker.id })}
              >
                Cut out
              </Button>
              <Button
                icon={<Eraser />}
                onClick={() =>
                  useUiStore.getState().setBgRemove({ kind: 'element', id: sticker.id })
                }
              >
                Remove background
              </Button>
              <Button
                icon={<Aperture />}
                onClick={() => useUiStore.getState().setBgBlur({ kind: 'element', id: sticker.id })}
              >
                Blur background
              </Button>
              <Button
                icon={<Grip />}
                onClick={() =>
                  useUiStore.getState().setScreentone({ kind: 'element', id: sticker.id })
                }
              >
                Manga filter
              </Button>
              <Button
                icon={<PersonStanding />}
                onClick={() =>
                  useUiStore.getState().setCharFront({ kind: 'element', id: sticker.id })
                }
              >
                Character in front
              </Button>
              <Button
                icon={<PencilLine />}
                onClick={() =>
                  useUiStore.getState().setLineArt({ kind: 'element', id: sticker.id })
                }
              >
                Line art
              </Button>
              <Button
                icon={<Blend />}
                onClick={() =>
                  useUiStore.getState().setPosterLook({ kind: 'element', id: sticker.id })
                }
              >
                Poster looks
              </Button>
              <Button
                icon={<Wand2 />}
                onClick={() =>
                  useUiStore.getState().setObjectRemove({ kind: 'element', id: sticker.id })
                }
              >
                Remove object
              </Button>
              <Button
                icon={<ImageUpscale />}
                onClick={() =>
                  useUiStore.getState().setUpscale({ kind: 'element', id: sticker.id })
                }
              >
                Upscale
              </Button>
            </>
          )}
        </div>
        <HiddenFileInput
          ref={inputRef}
          accept="image/*"
          onFiles={(files) => uploadSticker(sticker.id, files)}
        />
      </PanelSection>
      {isPiece(sticker) && (
        <PanelSection title="Cut-out">
          <div className={sticker.cutFrom ? 'grid grid-cols-2 gap-2' : undefined}>
            {sticker.cutFrom && (
              <Button variant="danger" icon={<Trash2 />} onClick={() => removeOriginal(sticker)}>
                Remove original
              </Button>
            )}
            <Button fullWidth icon={<SquarePlus />} onClick={() => void moveToNewBox(sticker)}>
              Move to new box
            </Button>
          </div>
        </PanelSection>
      )}
      {(sticker.src || frame) && (
        <PanelSection title="Shape">
          <div className="grid grid-cols-3 gap-2">
            {SHAPES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={sticker.shape === id}
                onClick={() => update(setStickerShape(sticker, id))}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-lg border py-2 text-xs transition-colors',
                  sticker.shape === id
                    ? 'border-brand-500 bg-brand-500/10 text-white'
                    : 'border-neutral-800 text-neutral-300 hover:border-neutral-600',
                )}
              >
                <span
                  className={cn('h-7 bg-neutral-300', id === 'none' ? 'w-10' : 'w-7')}
                  style={{ clipPath: shapeClipPath(id, 28, 28) }}
                  aria-hidden
                />
                {label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={sticker.shape === 'custom'}
              onClick={() => drawFrame({ kind: 'element', id: sticker.id })}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-lg border py-2 text-xs transition-colors',
                sticker.shape === 'custom'
                  ? 'border-brand-500 bg-brand-500/10 text-white'
                  : 'border-neutral-800 text-neutral-300 hover:border-neutral-600',
              )}
            >
              <PenTool className="size-7 p-1 text-neutral-300" aria-hidden />
              {sticker.src ? 'Cut out' : sticker.shape === 'custom' ? 'Redraw' : 'Draw'}
            </button>
          </div>
        </PanelSection>
      )}
      {(sticker.src || frame) && (
        <EffectsSections
          effects={sticker}
          update={update}
          onApplyColorsToAll={() => applyColorsToAll(sticker.adjust)}
          autoSource={sticker.src || undefined}
        />
      )}
    </>
  );
}

const BADGE_FILL_SWATCHES = [
  '#ffffff',
  '#000000',
  '#e11d48',
  '#f59e0b',
  '#2563eb',
  '#16a34a',
  '#7c3aed',
];

/**
 * Badge settings, most-used first: text, colors, size, then shape and font.
 */
function BadgeFields({ badge, update }: { badge: BadgeElement; update: Update<BadgeElement> }) {
  const height = badgeHeight(badge);
  return (
    <>
      <PanelSection title="Badge">
        <Field label="Text">
          {(id) => (
            <TextInput
              id={id}
              value={badge.text}
              onChange={(e) => update({ text: e.target.value })}
            />
          )}
        </Field>
      </PanelSection>

      <PanelSection title="Colors">
        <div className="space-y-4">
          <ColorPicker
            label="Text color"
            value={badge.textColor}
            swatches={TEXT_COLOR_SWATCHES}
            onChange={(textColor) => update({ textColor })}
          />
          <Toggle
            label="Filled badge"
            checked={badge.fill !== null}
            onChange={(on) => update({ fill: on ? '#e11d48' : null })}
          />
          {badge.fill !== null && (
            <ColorPicker
              label="Badge color"
              value={badge.fill}
              swatches={BADGE_FILL_SWATCHES}
              onChange={(fill) => update({ fill })}
            />
          )}
          <Slider
            label="Border width"
            {...ELEMENT_LIMITS.borderWidth}
            step={0.5}
            value={badge.borderWidth}
            onChange={(borderWidth) => update({ borderWidth })}
          />
          {badge.borderWidth > 0 && (
            <ColorPicker
              label="Border color"
              value={badge.borderColor}
              swatches={TEXT_COLOR_SWATCHES}
              onChange={(borderColor) => update({ borderColor })}
            />
          )}
        </div>
      </PanelSection>

      <PanelSection title="Size">
        <div className="space-y-4">
          <Slider
            label="Badge size"
            min={12}
            max={240}
            value={height}
            onChange={(h) => update(resizeBadge(badge, h / height))}
            formatValue={(v) => String(Math.round(v))}
          />
          <Slider
            label="Text size"
            min={ELEMENT_LIMITS.fontSize.min}
            max={Math.max(ELEMENT_LIMITS.fontSize.min + 1, Math.floor(maxBadgeTextSize(badge)))}
            value={badge.fontSize}
            onChange={(size) => update(setBadgeTextSize(badge, size))}
            formatValue={(v) => String(Math.round(v))}
          />
        </div>
      </PanelSection>

      <PanelSection title="Shape">
        <div className="space-y-4">
          <Slider
            label="Roundness"
            min={0}
            max={1}
            step={0.05}
            value={badge.roundness}
            onChange={(roundness) => update({ roundness })}
            formatValue={percent}
          />
          <Slider
            label="Width padding"
            {...ELEMENT_LIMITS.padding}
            step={0.1}
            value={badge.paddingX}
            onChange={(paddingX) => update({ paddingX })}
            formatValue={(v) => v.toFixed(1)}
          />
          <Slider
            label="Height padding"
            min={0}
            max={1.5}
            step={0.05}
            value={badge.paddingY}
            onChange={(paddingY) => update({ paddingY })}
            formatValue={(v) => v.toFixed(2)}
          />
          <Slider
            label="Letter spacing"
            {...ELEMENT_LIMITS.letterSpacing}
            value={badge.letterSpacing}
            onChange={(letterSpacing) => update({ letterSpacing })}
          />
        </div>
      </PanelSection>

      <PanelSection title="Font">
        <FontPicker value={badge.fontId} onChange={(fontId) => update({ fontId })} />
      </PanelSection>
    </>
  );
}

/** Settings for the selected element: type-specific fields, then size/position/order. */
/** For a piece of a poster made by a tool: open that tool again to change the poster. */
function PosterEditSection({ element }: { element: CanvasElement }) {
  const ui = useUiStore.getState();
  const tool = element.versus ? 'versus' : element.poster?.tool;
  if (!tool) return null;
  const { title, text, button, icon, open } = {
    versus: {
      title: 'Versus poster',
      text: 'Change the names, pictures or stats of the poster.',
      button: 'Edit versus poster',
      icon: <Swords />,
      open: () => ui.setVersus(true),
    },
    countdown: {
      title: 'Release countdown',
      text: 'Change the show, what is coming or the day and time. The days left are counted again.',
      button: 'Edit countdown poster',
      icon: <Hourglass />,
      open: () => ui.setCountdown(true),
    },
    today: {
      title: 'Today in anime',
      text: 'Add or take away picks. Pictures already on the poster are kept.',
      button: 'Edit picks',
      icon: <CalendarDays />,
      open: () => ui.setTodayAnime(true),
    },
    news: {
      title: 'News banner',
      text: 'Change the size or the summary. The picture stays.',
      button: 'Edit news banner',
      icon: <Newspaper />,
      open: () => ui.setAnimeNews(true),
    },
  }[tool];
  return (
    <PanelSection title={title}>
      <p className="mb-3 text-sm text-neutral-400">{text} Things you added stay.</p>
      <Button fullWidth variant="primary" icon={icon} onClick={open}>
        {button}
      </Button>
    </PanelSection>
  );
}

export function ElementEditor({ element }: { element: CanvasElement }) {
  const updateElement = useEditorStore((s) => s.updateElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const moveElement = useEditorStore((s) => s.moveElement);
  const moveElementToEnd = useEditorStore((s) => s.moveElementToEnd);
  const update = (patch: Partial<CanvasElement>) => updateElement(element.id, patch);

  // Badges have their own Badge size / Text size sliders.
  const size =
    element.type === 'sticker'
      ? {
          label: 'Width',
          ...ELEMENT_LIMITS.stickerWidth,
          value: element.width,
          key: 'width' as const,
        }
      : element.type === 'text'
        ? {
            label: 'Size',
            ...ELEMENT_LIMITS.fontSize,
            value: element.fontSize,
            key: 'fontSize' as const,
          }
        : null;

  return (
    <div className="space-y-6">
      <PosterEditSection element={element} />
      {/* Timed elements: their times come first (that's what's adjusted most). */}
      {element.timing && <TimingSection element={element} />}
      {element.type === 'text' && <TextFields text={element} update={update} />}
      {element.type === 'sticker' && <StickerFields sticker={element} update={update} />}
      {element.type === 'badge' && <BadgeFields badge={element} update={update} />}
      {element.type === 'manga' && <MangaFields manga={element} update={update} />}
      {element.type === 'shape' && <ShapeFields shape={element} update={update} />}
      {element.type === 'post' &&
        (element.chat ? (
          <ChatFields post={element} chat={element.chat} update={update} />
        ) : (
          <PostFields post={element} update={update} />
        ))}
      {element.type === 'screen' && <ScreenFields screen={element} update={update} />}

      {!element.timing && <TimingSection element={element} />}

      <PanelSection
        title={
          element.type === 'badge' ||
          element.type === 'manga' ||
          element.type === 'post' ||
          element.type === 'shape' ||
          element.type === 'screen'
            ? 'Position'
            : 'Size & position'
        }
      >
        <div className="space-y-4">
          {size && (
            <Slider
              label={size.label}
              min={size.min}
              max={size.max}
              value={size.value}
              onChange={(v) => update({ [size.key]: v })}
              formatValue={(v) => String(Math.round(v))}
            />
          )}
          <Slider
            label="Rotation"
            {...ELEMENT_LIMITS.rotation}
            value={element.rotation}
            onChange={(rotation) => update({ rotation })}
            formatValue={(v) => `${v}°`}
          />
          <Slider
            label="Opacity"
            min={0.1}
            max={1}
            step={0.05}
            value={element.opacity}
            onChange={(opacity) => update({ opacity })}
            formatValue={percent}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" icon={<AlignCenterVertical />} onClick={() => update({ x: 0.5 })}>
              Center X
            </Button>
            <Button size="sm" icon={<AlignCenterHorizontal />} onClick={() => update({ y: 0.5 })}>
              Center Y
            </Button>
            <Button size="sm" icon={<ArrowUp />} onClick={() => moveElement(element.id, 1)}>
              Forward
            </Button>
            <Button size="sm" icon={<ArrowDown />} onClick={() => moveElement(element.id, -1)}>
              Backward
            </Button>
            <Button
              size="sm"
              icon={<ChevronsUp />}
              onClick={() => moveElementToEnd(element.id, 'front')}
            >
              To front
            </Button>
            <Button
              size="sm"
              icon={<ChevronsDown />}
              onClick={() => moveElementToEnd(element.id, 'back')}
            >
              To back
            </Button>
          </div>
        </div>
      </PanelSection>

      <div className="grid grid-cols-2 gap-2">
        <Button icon={<Copy />} onClick={() => duplicateElement(element.id)}>
          Duplicate
        </Button>
        <Button variant="danger" icon={<Trash2 />} onClick={() => removeElement(element.id)}>
          Delete
        </Button>
      </div>
    </div>
  );
}
