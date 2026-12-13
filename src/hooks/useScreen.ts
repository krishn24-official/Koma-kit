import { useChartStore } from '@/store/useChartStore';
import { useFlipbookStore } from '@/store/useFlipbookStore';
import { useGifStore } from '@/store/useGifStore';
import { useGraphStore } from '@/store/useGraphStore';
import { useMangaStore } from '@/store/useMangaStore';
import { useMosaicStore } from '@/store/useMosaicStore';
import { useSheetStore } from '@/store/useSheetStore';
import { useTierStore } from '@/store/useTierStore';
import { useUiStore } from '@/store/useUiStore';

export type Screen =
  | 'flipbook'
  | 'manga'
  | 'graph'
  | 'tier'
  | 'chart'
  | 'gif'
  | 'mosaic'
  | 'sheet'
  | 'home'
  | 'editor';

/** Which screen shows: a tool's own screen, Home, or the design editor. */
export function useScreen(): Screen {
  const flipbook = useFlipbookStore((s) => s.active);
  const manga = useMangaStore((s) => s.active);
  const graph = useGraphStore((s) => s.active);
  const tier = useTierStore((s) => s.active);
  const chart = useChartStore((s) => s.active);
  const gif = useGifStore((s) => s.active);
  const mosaic = useMosaicStore((s) => s.active);
  const sheet = useSheetStore((s) => s.active);
  const home = useUiStore((s) => s.home);
  if (flipbook) return 'flipbook';
  if (manga) return 'manga';
  if (graph) return 'graph';
  if (tier) return 'tier';
  if (chart) return 'chart';
  if (gif) return 'gif';
  if (mosaic) return 'mosaic';
  if (sheet) return 'sheet';
  return home ? 'home' : 'editor';
}
