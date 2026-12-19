import { Crop, Scan, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { Toggle } from '@/components/ui/Toggle';
import { fromPreset, RATIO_PRESETS, toDesignSize } from '@/constants/canvasSizes';
import { useCrop } from '@/hooks/useCrop';
import { useFitToPictures } from '@/hooks/useFitToPictures';
import { useSafeZone } from '@/hooks/useSafeZone';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { reelsCrop } from '@/utils/clipEdit';
import { CanvasSizePicker } from './CanvasSizePicker';
import { SplitSection } from './SplitSection';

export function CanvasPanel() {
  const fitToPictures = useFitToPictures();
  const { start: startCrop } = useCrop();
  const [safeZone, setSafeZone] = useSafeZone();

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
      <PanelSection title="Story safe zone">
        <Toggle
          label="Show what Reels and TikTok cover"
          checked={safeZone}
          onChange={setSafeZone}
        />
        <p className="text-xs text-neutral-500">
          Shaded bands on a tall canvas. They are not part of the download.
        </p>
        <Button
          icon={<Smartphone />}
          onClick={() => {
            const design = toDesignSize(useEditorStore.getState().canvasSize);
            const crop = reelsCrop(design.width, design.height);
            setSafeZone(true);
            if (!crop) {
              useUiStore
                .getState()
                .showToast('Already a story. The shaded bands show what gets covered', 'info');
              return;
            }
            useEditorStore.getState().cropCanvas(crop);
            const story = RATIO_PRESETS.find((preset) => preset.id === '9:16');
            if (story) useEditorStore.getState().setCanvasSize(fromPreset(story));
            useUiStore
              .getState()
              .showToast('Cropped to a story. The shaded bands are not in the download', 'success');
          }}
        >
          Crop for Reels and TikTok
        </Button>
      </PanelSection>
      <div data-section="carousel-settings" className="scroll-mt-4">
        <PanelSection title="Carousel & multi-picture posts">
          <SplitSection />
        </PanelSection>
      </div>
    </div>
  );
}
