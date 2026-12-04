import { PanelSection } from '@/components/ui/PanelSection';
import { ImagesSection } from './ImagesSection';
import { LayersSection } from './LayersSection';
import { LayoutPicker } from './LayoutPicker';
import { MangaCollageSection } from './MangaCollageSection';

export function LayoutPanel() {
  return (
    <div className="space-y-6">
      <ImagesSection />
      <MangaCollageSection />
      <LayersSection />
      <PanelSection title="Layout">
        <LayoutPicker />
      </PanelSection>
    </div>
  );
}
