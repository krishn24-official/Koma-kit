import { useEffect, useMemo, useRef } from 'react';
import { useContainerSize } from '@/hooks/useContainerSize';
import { useCurrentAspectRatio, useCurrentLayout } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { gradientCss } from '@/utils/background';
import { getCellShapes } from '@/utils/layoutMath';
import { CanvasBackground } from './CanvasBackground';
import { CanvasResizeHandles } from './CanvasResizeHandles';
import { ColorPickOverlay } from './ColorPickOverlay';
import { CropOverlay } from './CropOverlay';
import { GridCell } from './GridCell';
import { LayoutDividers } from './LayoutDividers';
import { ElementView } from './ElementView';
import { FrameDrawOverlay } from './FrameDrawOverlay';
import { grainCss, grainOf, vignetteCss, vignetteOf } from '@/utils/finish';
import { SlideGuides } from './SlideGuides';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { impactLandings, posterShake, STILL } from '@/utils/animeFx';

/** Space kept around the canvas for its resize grips. */
const HANDLE_ROOM = 24;

/**
 * Live preview of the template, scaled to fit the available space.
 * Everything is stored in design units and multiplied by `unit` here.
 */
export function TemplateCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const container = useContainerSize(containerRef);
  const layout = useCurrentLayout();
  const aspectRatio = useCurrentAspectRatio();
  const style = useEditorStore((s) => s.style);
  const elements = useEditorStore((s) => s.elements);
  const clearSelection = useEditorStore((s) => s.clearSelection);
  const isCropping = useUiStore((s) => s.cropRect !== null);
  const cells = useEditorStore((s) => s.cells);
  const shakeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  const available = {
    width: container.width - HANDLE_ROOM * 2,
    height: container.height - HANDLE_ROOM * 2,
  };
  const unit =
    available.width > 0 && available.height > 0
      ? Math.min(available.width / aspectRatio.width, available.height / aspectRatio.height)
      : 0;
  const canvasSize = { width: aspectRatio.width * unit, height: aspectRatio.height * unit };

  const rects = useMemo(
    () =>
      getCellShapes(
        layout,
        { width: aspectRatio.width * unit, height: aspectRatio.height * unit },
        style,
        unit,
      ),
    [layout, aspectRatio, style, unit],
  );

  // "Impact" parts shake the poster and flash it white as they land, like the download.
  // Followed outside React, so the canvas isn't redrawn on every frame.
  const boxCount = layout.cells.length;
  const landings = useMemo(
    () => impactLandings({ cells, elements }, boxCount),
    [cells, elements, boxCount],
  );
  useEffect(() => {
    const apply = (time: number) => {
      const shake = landings.length ? posterShake(landings, time) : STILL;
      if (shakeRef.current) {
        shakeRef.current.style.transform =
          shake === STILL
            ? ''
            : `scale(${shake.zoom}) translate(${shake.dx * canvasSize.width}px, ${shake.dy * canvasSize.height}px)`;
      }
      if (flashRef.current) flashRef.current.style.opacity = String(shake.flash);
    };
    apply(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.subscribe((s) => apply(s.currentTime));
  }, [landings, canvasSize.width, canvasSize.height]);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {unit > 0 && (
        <div
          data-canvas-area
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          style={canvasSize}
        >
          <div
            data-canvas
            className="absolute inset-0 overflow-hidden shadow-2xl ring-1 shadow-black/60 ring-white/10"
            style={{
              backgroundColor: style.backgroundColor,
              backgroundImage: style.backgroundType === 'gradient' ? gradientCss(style) : undefined,
            }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) clearSelection();
            }}
          >
            <div
              ref={shakeRef}
              className="absolute inset-0"
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) clearSelection();
              }}
            >
              <CanvasBackground style={style} unit={unit} />

              {rects.map((rect, index) => (
                <GridCell
                  key={index}
                  index={index}
                  rect={rect}
                  radius={style.radius * unit}
                  unit={unit}
                  polygon={rect.polygon}
                />
              ))}

              <LayoutDividers canvasSize={canvasSize} padding={style.padding * unit} />

              <div className="pointer-events-none absolute inset-0 z-20">
                {elements.map((element) => (
                  <ElementView
                    key={element.id}
                    element={element}
                    unit={unit}
                    canvasSize={canvasSize}
                  />
                ))}
              </div>
              {/* The finish goes over everything, like in the download. */}
              {vignetteOf(style) > 0 && (
                <div
                  className="pointer-events-none absolute inset-0 z-20"
                  style={vignetteCss(style)}
                />
              )}
              {grainOf(style) > 0 && (
                <div
                  className="pointer-events-none absolute inset-0 z-20"
                  style={grainCss(style, canvasSize.width)}
                />
              )}
            </div>
            <div
              ref={flashRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 z-30 bg-white"
              style={{ opacity: 0 }}
            />
            <FrameDrawOverlay size={canvasSize} />
            <SlideGuides />
          </div>

          {isCropping ? (
            <CropOverlay size={canvasSize} unit={unit} />
          ) : (
            <CanvasResizeHandles size={canvasSize} />
          )}
          <ColorPickOverlay unit={unit} canvasSize={canvasSize} />
        </div>
      )}
    </div>
  );
}
