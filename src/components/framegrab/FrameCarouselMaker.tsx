import { Download, GalleryHorizontal, Pencil, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { canShareFiles } from '@/hooks/useExport';
import { slideShapeFor } from '@/store/frameCarousel';
import { useUiStore } from '@/store/useUiStore';
import type { SlideShape } from '@/types';
import { cn } from '@/utils/cn';
import { downloadBlob } from '@/utils/download';
import {
  carouselGroups,
  frameSlide,
  frameSlideSize,
  type FrameFit,
  type FrameSlideShape,
} from '@/utils/frameSlides';
import { MAX_SLIDES } from '@/utils/slideSplit';

type Format = 'jpeg' | 'png';

const FITS: ReadonlyArray<{ value: FrameFit; label: string; hint: string }> = [
  { value: 'crop', label: 'Fill', hint: 'Cropped to the shape' },
  { value: 'whole', label: 'Whole frame', hint: 'Blurred behind' },
];
const FORMATS: ReadonlyArray<{ value: Format; label: string }> = [
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

interface Work {
  done: number;
  total: number;
}

/**
 * The picked frames as carousels ready to post: up to 20 a carousel (what Instagram and
 * X take in one post), as many carousels as it takes. Each one downloads (ZIP), shares
 * straight to an app, or opens in the editor to add text.
 */
export function FrameCarouselMaker({
  files,
  frame,
  baseName,
  onEdit,
  onClose,
}: {
  /** The picked frames at full size, in order. */
  files: File[];
  frame: { width: number; height: number };
  baseName: string;
  /** Opens one carousel in the editor (the design is replaced; Undo brings it back). */
  onEdit: (files: File[], shape: SlideShape) => void;
  onClose: () => void;
}) {
  const showToast = useUiStore((s) => s.showToast);
  const [per, setPer] = useState(() => Math.min(MAX_SLIDES, Math.max(2, files.length)));
  const [shape, setShape] = useState<FrameSlideShape>(() =>
    slideShapeFor(frame.width, frame.height),
  );
  const [fit, setFit] = useState<FrameFit>('crop');
  const [format, setFormat] = useState<Format>('jpeg');
  const [work, setWork] = useState<Work | null>(null);
  const [canShare] = useState(canShareFiles);
  const stop = useRef(false);

  // Made and freed in one effect (a memo's pictures would be freed by a second mount).
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = files.map((file) => URL.createObjectURL(file));
    setUrls(made);
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const groups = carouselGroups(
    files.map((file, i) => ({ file, url: urls[i] ?? '' })),
    per,
  );
  const size = frameSlideSize(shape, frame.width, frame.height);
  const ratio = size.width / size.height;

  const shapes = (['frame', '1:1', '4:5', '3:4'] as const).map((value) => {
    const s = frameSlideSize(value, frame.width, frame.height);
    return { value, label: value === 'frame' ? "Frame's" : value, hint: `${s.width}×${s.height}` };
  });

  /** The slides of one carousel, numbered in posting order. */
  const slidesOf = async (group: File[], index: number, folder: boolean, progress: Work) => {
    const mime = `image/${format}`;
    const ext = format === 'png' ? 'png' : 'jpg';
    const out: File[] = [];
    for (const [i, file] of group.entries()) {
      if (stop.current) throw new DOMException('Stopped', 'AbortError');
      const blob = await frameSlide(file, size, fit, mime);
      const number = String(i + 1).padStart(2, '0');
      const name = folder
        ? `carousel-${index + 1}/${number}.${ext}`
        : `${baseName}-carousel-${index + 1}-${number}.${ext}`;
      out.push(new File([blob], name, { type: blob.type }));
      progress.done++;
      setWork({ ...progress });
    }
    return out;
  };

  const run = async (task: (progress: Work) => Promise<void>, total: number) => {
    stop.current = false;
    const progress = { done: 0, total };
    setWork(progress);
    try {
      await task(progress);
    } catch (error) {
      if (!isAbort(error)) {
        console.error(error);
        showToast("Couldn't make the slides", 'error');
      }
    } finally {
      setWork(null);
    }
  };

  const zip = async (entries: File[], name: string) => {
    const { makeZipBlob } = await import('@/utils/zipWrite');
    downloadBlob(await makeZipBlob(entries.map((f) => ({ name: f.name, blob: f }))), name);
  };

  const downloadOne = (index: number) => {
    const group = groups[index]!.map((g) => g.file);
    void run(async (progress) => {
      await zip(
        await slidesOf(group, index, false, progress),
        `${baseName}-carousel-${index + 1}.zip`,
      );
      showToast(`Carousel ${index + 1}: ${plural(group.length, 'slide')} in one ZIP`, 'success');
    }, group.length);
  };

  const shareOne = (index: number) => {
    const group = groups[index]!.map((g) => g.file);
    void run(async (progress) => {
      const slides = await slidesOf(group, index, false, progress);
      try {
        await navigator.share({ files: slides });
      } catch (error) {
        if (!isAbort(error)) useUiStore.getState().setReadyToShare(slides);
      }
    }, group.length);
  };

  const downloadAll = () => {
    void run(async (progress) => {
      const all: File[] = [];
      for (const [index, group] of groups.entries()) {
        all.push(
          ...(await slidesOf(
            group.map((g) => g.file),
            index,
            true,
            progress,
          )),
        );
      }
      await zip(all, `${baseName}-carousels.zip`);
      showToast(`${plural(groups.length, 'carousel')} in one ZIP, a folder for each`, 'success');
    }, files.length);
  };

  const edit = (index: number) => {
    const editShape: SlideShape =
      shape === 'frame' ? slideShapeFor(frame.width, frame.height) : shape;
    onEdit(
      groups[index]!.map((g) => g.file),
      editShape,
    );
  };

  const lonely = groups.length > 0 && groups[groups.length - 1]!.length === 1;

  return (
    <ToolDialog
      id="frame-carousels"
      title="Make carousels"
      icon={<GalleryHorizontal />}
      busy={work !== null}
      onClose={onClose}
      footer={
        work ? (
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-300">Making slides</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full bg-brand-500 transition-[width]"
                style={{ width: `${(work.done / Math.max(1, work.total)) * 100}%` }}
              />
            </div>
            <span className="text-sm text-neutral-300 tabular-nums">
              {work.done} / {work.total}
            </span>
            <IconButton label="Stop" icon={<X />} onClick={() => (stop.current = true)} />
          </div>
        ) : (
          <Button variant="primary" fullWidth icon={<Download />} onClick={downloadAll}>
            {groups.length > 1
              ? `Download all ${groups.length} carousels (ZIP)`
              : 'Download the carousel (ZIP)'}
          </Button>
        )
      }
    >
      <NumberStepper
        label="Pictures per carousel"
        value={per}
        min={2}
        max={MAX_SLIDES}
        onChange={setPer}
      />
      <p className="text-xs text-neutral-400">
        {plural(files.length, 'frame')} make {plural(groups.length, 'carousel')}. Instagram and X
        both take up to {MAX_SLIDES} pictures in one post.
        {lonely && ' The last one has a single frame, so it posts as one picture.'}
      </p>
      <SegmentedControl
        ariaLabel="Slide shape"
        options={shapes}
        value={shape}
        onChange={setShape}
      />
      <SegmentedControl ariaLabel="Fit" options={FITS} value={fit} onChange={setFit} />
      <SegmentedControl
        ariaLabel="Picture type"
        options={FORMATS}
        value={format}
        onChange={setFormat}
      />

      <ol className="space-y-3" aria-label="Carousels">
        {groups.map((group, index) => (
          <li key={index} className="rounded-xl border border-neutral-800 bg-neutral-950/50 p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-medium">
                Carousel {index + 1}
                <span className="ml-2 text-xs font-normal text-neutral-400">
                  {plural(group.length, 'slide')}
                </span>
              </span>
              <IconButton
                label={`Open carousel ${index + 1} in the editor to add text`}
                icon={<Pencil />}
                disabled={work !== null || group.length < 2}
                onClick={() => edit(index)}
              />
              {canShare && (
                <IconButton
                  label={`Share carousel ${index + 1}`}
                  icon={<Share2 />}
                  disabled={work !== null}
                  onClick={() => shareOne(index)}
                />
              )}
              <IconButton
                label={`Download carousel ${index + 1} (ZIP)`}
                icon={<Download />}
                disabled={work !== null}
                onClick={() => downloadOne(index)}
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {group.map(({ url }, i) => (
                <div
                  key={i}
                  className="relative h-24 shrink-0 overflow-hidden rounded-md bg-black"
                  style={{ aspectRatio: ratio }}
                >
                  {url && fit === 'whole' && (
                    <img
                      src={url}
                      alt=""
                      className="absolute inset-0 size-full scale-110 object-cover blur-md brightness-50"
                    />
                  )}
                  {url && (
                    <img
                      src={url}
                      alt={`Slide ${i + 1}`}
                      className={cn(
                        'relative size-full',
                        fit === 'whole' ? 'object-contain' : 'object-cover',
                      )}
                    />
                  )}
                  <span className="absolute bottom-0.5 left-1 rounded bg-black/70 px-1 text-[10px] text-white tabular-nums">
                    {i + 1}
                  </span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <p className="text-xs text-neutral-500">
        Share sends a carousel's slides in order to Instagram or X on a phone. The pencil opens it
        in the editor to add a title or text; there each picture fills its slide (tap a box and Fit
        whole picture to see all of it).
      </p>
    </ToolDialog>
  );
}
