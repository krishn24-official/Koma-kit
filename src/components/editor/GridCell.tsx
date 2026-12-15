import { ArrowLeftRight } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { canReadClipboard, usePaste } from '@/hooks/usePaste';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useActiveItem, useCurrentAspectRatio } from '@/store/selectors';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { PixelRect, Polygon } from '@/types';
import { cellOutlinePath } from '@/utils/layoutMath';
import { boxFadeCss, clearSpot } from '@/utils/background';
import { adjustFilter, fadeMaskStyle, outlineFilter, strokeFilter } from '@/utils/pictureEffects';
import { ToneFilter, useToneFilterId } from './ToneFilter';
import { AT_REST, boxEnterProgress, boxLookAt } from '@/utils/elementTiming';
import { cellLayers, formatTime } from '@/utils/timeline';
import { CellImageView } from './CellImageView';
import { CellVideoView } from './CellVideoView';
import { EmptyCell } from './EmptyCell';
import { MediaCropper } from './MediaCropper';
import { StrokeFilter } from './StrokeFilter';
import { SlashLine, SpeedLines, Stars } from './AnimeFx';
import { lookFilter, lookPolygon, polygonCss, toneCss } from '@/utils/animeFx';

interface GridCellProps {
  index: number;
  rect: PixelRect;
  radius: number;
  /** Preview pixels per design unit. */
  unit: number;
  /** Slanted outline (pixels, relative to `rect`), or null for a rectangle. */
  polygon: Polygon | null;
}

/** Outline in the box (slanted shape, or rounded rectangle), stroked just inside. */
function BoxOutline({
  d,
  width,
  height,
  stroke,
  color,
}: {
  d: string;
  width: number;
  height: number;
  stroke: number;
  color: string;
}) {
  return (
    <svg
      width={width}
      height={height}
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={{ clipPath: `path('${d}')` }}
      aria-hidden
    >
      <path d={d} fill="none" stroke={color} strokeWidth={stroke * 2} strokeLinejoin="round" />
    </svg>
  );
}

export function GridCell({ index, rect, radius, unit, polygon }: GridCellProps) {
  // Slanted boxes are cut to their outline (clicks outside it reach the box behind).
  const outline = cellOutlinePath({ ...rect, polygon }, radius);
  const clipPath = polygon ? `path('${outline}')` : undefined;
  const toneId = useToneFilterId();
  const items = useEditorStore((s) => s.cells[index]);
  const item = useActiveItem(index);
  const time = usePlaybackStore((s) => s.currentTime);
  const layers = cellLayers(items, time);
  const under = layers.length > 1 ? layers[0]!.item : null;
  const topOpacity = layers.length > 0 ? layers[layers.length - 1]!.opacity : 1;
  const isSelected = useEditorStore(
    (s) => s.selection?.kind === 'cell' && s.selection.index === index,
  );
  const swapSource = useEditorStore((s) => s.swapSource);
  const fade = useEditorStore((s) => s.boxFades[index]);
  const boxEffects = useEditorStore((s) => s.boxEffects[index]);
  const cropItemId = useUiStore((s) => (s.mediaCrop?.index === index ? s.mediaCrop.itemId : null));
  const cropItem = cropItemId ? (items?.find((it) => it.id === cropItemId) ?? null) : null;
  const select = useEditorStore((s) => s.select);
  const swapCells = useEditorStore((s) => s.swapCells);
  const { uploadToCell } = useMediaUpload();
  const { pasteFromClipboard } = usePaste();

  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const isSwapTarget = swapSource !== null && swapSource !== index;
  const upcoming = !item && items?.[0] ? items[0] : null;
  // Waiting for its picture during playback (a build-up animation): the box stays empty.
  const playing = usePlaybackStore((s) => s.isPlaying);
  const hideEmpty = playing && upcoming !== null;
  // While its picture comes in, the box moves like the download. Once it's in the
  // progress stays 1, so the box isn't redrawn on every frame.
  const progress = usePlaybackStore((s) => boxEnterProgress(item, s.currentTime));
  const look = boxLookAt(item, progress);
  const aspect = useCurrentAspectRatio();

  const handlePointerDown = () => {
    if (swapSource !== null && swapSource !== index) {
      swapCells(swapSource, index);
      return;
    }
    select({ kind: 'cell', index });
  };

  const handleDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    void uploadToCell(index, Array.from(e.dataTransfer.files));
  };

  const showRing = isSelected || isDragOver || swapSource === index;
  const size = { width: rect.width, height: rect.height };
  // Effects apply to a box's picture (like the download), not while cropping it.
  const effects = item && !cropItem ? boxEffects : undefined;

  const moving = look !== AT_REST;
  const wipe = look.wipe ?? 1;
  const cutOut = moving ? lookPolygon(look) : null;
  const mono = moving ? (look.mono ?? 0) : 0;
  const outerFilter = [
    effects ? outlineFilter(effects, unit) : undefined,
    moving ? lookFilter(look, unit) || undefined : undefined,
  ]
    .filter(Boolean)
    .join(' ');

  // Layers (outside in): glow/shadow → edge-fade mask + clip → picture colors.
  return (
    <div
      className="absolute"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        filter: outerFilter || undefined,
        ...(moving && {
          opacity: look.opacity,
          transform: `translate(${look.dx * aspect.width * unit}px, ${look.dy * aspect.height * unit}px) scale(${look.scale})`,
          clipPath: cutOut ? polygonCss(cutOut) : undefined,
        }),
      }}
    >
      {moving && (look.streak ?? 0) > 0 && (
        <SpeedLines streak={look.streak ?? 0} canvasWidth={aspect.width * unit} unit={unit} />
      )}
      {effects && (
        <StrokeFilter
          id={`${toneId}-stroke`}
          stroke={effects.stroke}
          unit={unit}
          width={rect.width}
          height={rect.height}
        />
      )}
      <div
        className="absolute inset-0"
        style={{ filter: effects ? strokeFilter(effects.stroke, `${toneId}-stroke`) : undefined }}
      >
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            borderRadius: polygon ? undefined : radius,
            clipPath,
            ...(effects ? fadeMaskStyle(effects.fade) : {}),
          }}
          onPointerDown={handlePointerDown}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          {(item || under) && (
            <div
              className="absolute inset-0"
              style={{ filter: effects ? adjustFilter(effects.adjust, toneId) : undefined }}
            >
              {effects && <ToneFilter id={toneId} adjust={effects.adjust} unit={unit} />}
              {under && !cropItem && (
                <div className="pointer-events-none absolute inset-0">
                  {under.kind === 'video' ? (
                    <CellVideoView key={under.id} index={index} item={under} size={size} />
                  ) : (
                    <CellImageView key={under.id} index={index} item={under} size={size} />
                  )}
                </div>
              )}
              {item && (
                <div className="absolute inset-0" style={{ opacity: topOpacity }}>
                  {item.kind === 'video' && (
                    <CellVideoView key={item.id} index={index} item={item} size={size} />
                  )}
                  {item.kind === 'image' && (
                    <CellImageView key={item.id} index={index} item={item} size={size} />
                  )}
                </div>
              )}
            </div>
          )}
          {!item && !hideEmpty && (
            <EmptyCell
              compact={rect.width < 90 || rect.height < 70}
              highlighted={isDragOver}
              selected={isSelected}
              upcomingLabel={upcoming ? `Starts at ${formatTime(upcoming.start)}` : undefined}
              onChoose={() => inputRef.current?.click()}
              spot={clearSpot(fade)}
              onPaste={
                canReadClipboard()
                  ? () => void pasteFromClipboard({ kind: 'cell', index })
                  : undefined
              }
            />
          )}

          {mono > 0 && (
            <div className="pointer-events-none absolute inset-0" style={toneCss(mono, unit)} />
          )}

          {cropItem && <MediaCropper item={cropItem} size={size} />}

          {fade && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: boxFadeCss(fade) }}
            />
          )}

          {isSwapTarget && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-brand-500/30 text-white">
              <ArrowLeftRight className="size-6 drop-shadow" aria-hidden />
            </div>
          )}

          {showRing &&
            (polygon ? (
              <BoxOutline
                d={outline}
                width={rect.width}
                height={rect.height}
                stroke={2}
                color="rgb(244 63 94)"
              />
            ) : (
              <div
                className="pointer-events-none absolute inset-0 ring-2 ring-brand-500 ring-inset"
                style={{ borderRadius: radius }}
              />
            ))}

          <HiddenFileInput
            ref={inputRef}
            multiple
            onFiles={(files) => uploadToCell(index, files)}
          />
        </div>
      </div>
      {effects && effects.border.width > 0 && polygon && (
        <BoxOutline
          d={outline}
          width={rect.width}
          height={rect.height}
          stroke={effects.border.width * unit}
          color={effects.border.color}
        />
      )}
      {effects && effects.border.width > 0 && !polygon && (
        // The box border, on top of the (possibly faded) picture, like the download.
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: radius,
            boxShadow: `inset 0 0 0 ${effects.border.width * unit}px ${effects.border.color}`,
          }}
        />
      )}
      {moving && wipe < 1 && <SlashLine wipe={wipe} unit={unit} />}
      {moving && look.sparkle !== undefined && <Stars p={look.sparkle} unit={unit} />}
    </div>
  );
}
