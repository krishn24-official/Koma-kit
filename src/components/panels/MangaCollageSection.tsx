import { Images, Minus, Plus, Shuffle } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { PanelSection } from '@/components/ui/PanelSection';
import { useMangaCollage } from '@/hooks/useMangaCollage';
import { useEditorStore } from '@/store/useEditorStore';
import { countCells } from '@/utils/layoutTree';
import { MAX_COLLAGE_PANELS } from '@/utils/mangaCollage';

/**
 * Manga collage generator: pick pictures (e.g. panels from different shows) and get a
 * random slanted collage with a big hero panel; New arrangement shuffles the panels.
 */
export function MangaCollageSection() {
  const boxCount = useEditorStore((s) => countCells(s.layoutRoot));
  const [panels, setPanels] = useState<number | null>(null);
  const count = Math.max(2, Math.min(MAX_COLLAGE_PANELS, panels ?? boxCount));
  const { fromFiles, rearrange } = useMangaCollage();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <PanelSection title="Manga collage" section="manga-collage">
      <div className="space-y-3">
        <p className="text-xs text-neutral-400">
          Random slanted panels with one big panel. Your first picture goes in the big one. Drag or
          tilt any line afterwards.
        </p>
        <Button
          variant="primary"
          fullWidth
          icon={<Images />}
          onClick={() => inputRef.current?.click()}
        >
          Make from pictures
        </Button>
        <HiddenFileInput
          ref={inputRef}
          multiple
          onFiles={(files) => {
            setPanels(null);
            void fromFiles(files);
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <span className="mr-1 text-sm text-neutral-300">Panels</span>
            <IconButton
              label="Fewer panels"
              icon={<Minus />}
              disabled={count <= 2}
              onClick={() => setPanels(count - 1)}
            />
            <span className="w-6 text-center text-sm tabular-nums">{count}</span>
            <IconButton
              label="More panels"
              icon={<Plus />}
              disabled={count >= MAX_COLLAGE_PANELS}
              onClick={() => setPanels(count + 1)}
            />
          </div>
          <Button
            icon={<Shuffle />}
            onClick={() => {
              rearrange(count);
              setPanels(null);
            }}
          >
            New arrangement
          </Button>
        </div>
      </div>
    </PanelSection>
  );
}
