import { PanelSection } from '@/components/ui/PanelSection';
import { LayersSection } from './LayersSection';
import { LayoutPicker } from './LayoutPicker';
import { MangaCollageSection } from './MangaCollageSection';
import { SmartLayoutSection } from './SmartLayoutSection';

/** How the boxes are arranged: a ready layout, then changing it box by box, or a manga collage. */
export function LayoutPanel() {
  return (
    <div className="space-y-6">
      <PanelSection title="Layout">
        <LayoutPicker />
      </PanelSection>
      <SmartLayoutSection />
      <LayersSection />
      <MangaCollageSection />
    </div>
  );
}
