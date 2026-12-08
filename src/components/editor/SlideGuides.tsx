import { useEditorStore } from '@/store/useEditorStore';
import { splitPieces } from '@/utils/slideSplit';

/** Dashed cuts and slide numbers on a carousel canvas. Editor only; not downloaded. */
export function SlideGuides() {
  const split = useEditorStore((s) => s.canvasSize.split);
  if (!split) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
      {splitPieces(split).map((p, i) => (
        <div
          key={i}
          className="absolute"
          style={{
            left: `${p.x * 100}%`,
            top: `${p.y * 100}%`,
            width: `${p.w * 100}%`,
            height: `${p.h * 100}%`,
          }}
        >
          {/* Cuts on the inside edges only (the canvas edge needs none). */}
          {p.x > 0 && (
            <span className="absolute inset-y-0 left-0 w-0 -translate-x-1/2 border-l-2 border-dashed border-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.9)]" />
          )}
          {p.y > 0 && (
            <span className="absolute inset-x-0 top-0 h-0 -translate-y-1/2 border-t-2 border-dashed border-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.9)]" />
          )}
          <span className="absolute top-1.5 left-1.5 rounded-full bg-black/70 px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums">
            {i + 1}
          </span>
        </div>
      ))}
    </div>
  );
}
