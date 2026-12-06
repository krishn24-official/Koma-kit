import { Camera, Eraser, ImagePlus, ScanFace } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useCurrentLayout, useFilledCellCount } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { useFrameGrabStore } from '@/store/useFrameGrabStore';
import { centerOnFaces } from '@/store/faceActions';
import { useUiStore } from '@/store/useUiStore';

export function ImagesSection() {
  const cellCount = useCurrentLayout().cells.length;
  const filled = useFilledCellCount();
  const hasAnyMedia = useEditorStore((s) => Object.keys(s.cells).length > 0);
  /** Two or more still pictures (in boxes or on the canvas): worth doing all at once. */
  const pictureCount = useEditorStore(
    (s) =>
      Object.values(s.cells).reduce(
        (n, items) => n + (items?.filter((i) => i.kind === 'image').length ?? 0),
        0,
      ) + s.elements.filter((el) => el.type === 'sticker' && el.src).length,
  );
  /** Boxes with a still picture, for centring them all on faces. */
  const boxPictures = useEditorStore((s) =>
    Object.values(s.cells).reduce(
      (n, items) => n + (items?.filter((i) => i.kind === 'image').length ?? 0),
      0,
    ),
  );
  const clearMedia = useEditorStore((s) => s.clearMedia);
  const { uploadMany } = useMediaUpload();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <PanelSection
      title={`Images & videos (${filled}/${cellCount})`}
      action={
        hasAnyMedia && (
          <Button variant="ghost" size="sm" onClick={clearMedia}>
            Clear all
          </Button>
        )
      }
    >
      <Button
        variant="primary"
        fullWidth
        icon={<ImagePlus />}
        disabled={filled >= cellCount}
        onClick={() => inputRef.current?.click()}
      >
        {filled >= cellCount ? 'All cells filled' : 'Add images or videos'}
      </Button>
      <Button
        fullWidth
        icon={<Camera />}
        className="mt-2"
        onClick={() => void useFrameGrabStore.getState().show()}
      >
        Grab frames from a video
      </Button>
      {pictureCount >= 2 && (
        <Button
          fullWidth
          icon={<Eraser />}
          className="mt-2"
          onClick={() => useUiStore.getState().setBatchCutout(true)}
        >
          Remove backgrounds ({pictureCount} pictures)
        </Button>
      )}
      {boxPictures >= 2 && (
        <Button fullWidth icon={<ScanFace />} className="mt-2" onClick={() => void centerOnFaces()}>
          Center every picture on its face
        </Button>
      )}
      <HiddenFileInput ref={inputRef} multiple onFiles={uploadMany} />
    </PanelSection>
  );
}
