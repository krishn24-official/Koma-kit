import { useCurrentAspectRatio } from '@/store/selectors';
import { useSafeZone } from '@/hooks/useSafeZone';

/**
 * The bands a phone covers on a tall story (Reels, TikTok): top, bottom and the side
 * edges. Editor only; the download is the full picture.
 */
export function SafeZone() {
  const [on] = useSafeZone();
  const ratio = useCurrentAspectRatio();
  if (!on || ratio.height <= ratio.width) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
      <div className="absolute inset-x-0 top-0 h-[14%] bg-black/40" />
      <div className="absolute inset-x-0 bottom-0 h-[20%] bg-black/40" />
      <div className="absolute inset-y-[14%] left-0 w-[6%] border-r border-dashed border-white/70" />
      <div className="absolute inset-y-[14%] right-0 w-[6%] border-l border-dashed border-white/70" />
    </div>
  );
}
