import { Crop, Scan } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { useCrop } from '@/hooks/useCrop';
import { useFitToPictures } from '@/hooks/useFitToPictures';
import { CanvasSizePicker } from './CanvasSizePicker';
import { SplitSection } from './SplitSection';

export function CanvasPanel() {
  const fitToPictures = useFitToPictures();
  const { start: startCrop } = useCrop();

  return (
    <div className="space-y-6">
      <PanelSection title="Size">
        <CanvasSizePicker />
      </PanelSection>
      <PanelSection title="Crop & fit">
        <div className="grid grid-cols-2 gap-2">
          <Button icon={<Crop />} onClick={startCrop}>
            Crop
          </Button>
          <Button icon={<Scan />} onClick={fitToPictures}>
            Fit to pictures
          </Button>
        </div>
      </PanelSection>
      <PanelSection title="Carousel & multi-picture posts">
        <SplitSection />
      </PanelSection>
    </div>
  );
}
