import { ChartEntrySection } from '@/components/chart/ChartPanels';
import { MangaEntrySection } from '@/components/manga/MangaPanels';
import { TierEntrySection } from '@/components/tier/TierPanels';
import { GifEntrySection } from '@/components/gif/GifPanels';
import { MosaicEntrySection } from '@/components/mosaic/MosaicPanels';
import { SheetEntrySection } from '@/components/sheet/SheetChrome';
import { MyTemplatesSection } from './MyTemplatesSection';
import { TemplatesSection } from './TemplatesSection';

/** Saved designs (My templates), ready-made starter templates, the card sheet, mosaic, GIF maker and season chart. */
export function TemplatesPanel() {
  return (
    <div className="space-y-6">
      <MyTemplatesSection />
      <TemplatesSection />
      <SheetEntrySection />
      <MosaicEntrySection />
      <GifEntrySection />
      <ChartEntrySection />
      <TierEntrySection />
      <MangaEntrySection />
    </div>
  );
}
