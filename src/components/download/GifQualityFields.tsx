import type { GifEstimate } from '@/hooks/useGifEstimate';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { GIF_FPS_OPTIONS, GIF_WIDTHS } from '@/constants/editor';
import type { AspectRatio } from '@/types';
import { cn } from '@/utils/cn';
import { fitGif, formatBytes, X_GIF_LIMIT_BYTES, type GifQuality } from '@/utils/gifSize';
import { videoSize } from '@/utils/videoSize';

interface GifQualityFieldsProps {
  quality: GifQuality;
  fit: boolean;
  aspectRatio: AspectRatio;
  estimate: GifEstimate;
  onChange: (patch: Partial<GifQuality & { fit: boolean }>) => void;
}

/** GIF size and speed, "keep under 15 MB", and how big the file will be. */
export function GifQualityFields({
  quality,
  fit,
  aspectRatio,
  estimate,
  onChange,
}: GifQualityFieldsProps) {
  const sizes = GIF_WIDTHS.map((w) => {
    const size = videoSize(w.value, aspectRatio);
    return { value: w.value, label: w.label, hint: `${size.width}×${size.height}` };
  });
  const fitted = estimate.state === 'done' && fit ? fitGif(estimate.bytes, quality) : null;
  const lowered =
    fitted && (fitted.resolution !== quality.resolution || fitted.fps !== quality.fps);
  const tooBig =
    estimate.state === 'done' &&
    (fit ? fitted !== null && !fitted.fits : estimate.bytes > X_GIF_LIMIT_BYTES);

  return (
    <>
      <PanelSection title="Size">
        <SegmentedControl
          ariaLabel="GIF size"
          options={sizes}
          value={quality.resolution}
          onChange={(resolution) => onChange({ resolution })}
        />
      </PanelSection>
      <PanelSection title="Smoothness (frames per second)">
        <SegmentedControl
          ariaLabel="Frames per second"
          options={GIF_FPS_OPTIONS}
          value={quality.fps}
          onChange={(fps) => onChange({ fps })}
        />
      </PanelSection>
      <div className="space-y-2">
        <Toggle
          label="Keep under 15 MB (X's limit)"
          checked={fit}
          onChange={(next) => onChange({ fit: next })}
        />
        <p
          aria-live="polite"
          className={cn(
            'rounded-lg px-3 py-2 text-xs',
            tooBig ? 'bg-amber-500/10 text-amber-300' : 'bg-neutral-800/60 text-neutral-300',
          )}
        >
          {estimate.state === 'working'
            ? 'Working out the file size…'
            : estimate.state === 'failed'
              ? "Couldn't estimate the file size."
              : lowered && fitted
                ? `About ${formatBytes(estimate.bytes)} as chosen, so it will be made at ${fitted.resolution}p, ${fitted.fps} fps: about ${formatBytes(fitted.bytes)}.${fitted.fits ? '' : ' Still too big for X: pick a shorter part.'}`
                : tooBig
                  ? `About ${formatBytes(estimate.bytes)}: too big for X (15 MB). Pick a shorter part, a smaller size or fewer frames.`
                  : `About ${formatBytes(estimate.bytes)}.`}
        </p>
      </div>
    </>
  );
}
