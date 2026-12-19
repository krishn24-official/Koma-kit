import { Copy, Download, Share2, Smile } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useUiStore } from '@/store/useUiStore';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { VideoSizePicker } from '@/components/ui/VideoSizePicker';
import { getExactScale } from '@/constants/canvasSizes';
import {
  EXPORT_SCALES,
  isVideoFormat,
  VIDEO_FPS,
  VIDEO_WIDTHS,
  X_MAX_VIDEO_SECONDS,
} from '@/constants/editor';
import { TimeInput } from '@/components/ui/TimeInput';
import { GifQualityFields } from './GifQualityFields';
import { useGifEstimate } from '@/hooks/useGifEstimate';
import { canCopyImage, canShareFiles, designPng, useExport, prepareStill } from '@/hooks/useExport';
import {
  useCurrentAspectRatio,
  useCurrentLayout,
  useFilledCellCount,
  useHasAudibleVideo,
  useHasVideo,
  useTimelineDuration,
} from '@/store/selectors';
import { getTemplateSnapshot } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import type { ExportFormat, SlideSplit } from '@/types';
import { describeSplit, splitPieces } from '@/utils/slideSplit';
import { formatTime } from '@/utils/timeline';
import { videoSize } from '@/utils/videoSize';
import { matchingShape, orderedShapes, type SizeChoice } from '@/utils/videoSizes';
import { DesignPostText } from './DesignPostText';
import { OtherSizes } from './OtherSizes';

/** "each 1080×1350" for the slides of a split. */
function slideHint(split: SlideSplit, size: { width: number; height: number }): string {
  const first = splitPieces(split)[0]!;
  const sizes = new Set(
    splitPieces(split).map(
      (p) => `${Math.round(p.w * size.width)}×${Math.round(p.h * size.height)}`,
    ),
  );
  return sizes.size === 1
    ? `each ${Math.round(first.w * size.width)}×${Math.round(first.h * size.height)}`
    : 'full size';
}

const LENGTH_OPTIONS = [
  { value: 'all', label: 'Whole video' },
  { value: 'part', label: 'Part' },
] as const;

function Note({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: React.ReactNode }) {
  return (
    <p
      className={
        tone === 'warn'
          ? 'rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300'
          : 'rounded-lg bg-neutral-800/60 px-3 py-2 text-xs text-neutral-300'
      }
    >
      {children}
    </p>
  );
}

interface DownloadOptionsProps {
  /** Called after a download, copy or share finishes (e.g. to close the dialog). */
  onDone?: () => void;
}

/** GIF size, speed and "keep under 15 MB", with an estimate of the design's GIF. */
function DesignGifFields({ range }: { range: { from: number; to: number } }) {
  const options = useEditorStore((s) => s.exportOptions);
  const updateOptions = useEditorStore((s) => s.updateExportOptions);
  const aspectRatio = useCurrentAspectRatio();
  const quality = { resolution: options.gifWidth, fps: options.gifFps };
  const estimate = useGifEstimate(
    [quality.resolution, quality.fps, range.from, range.to].join('|'),
    async () => {
      const { estimateDesignGif } = await import('@/utils/designGif');
      return estimateDesignGif(getTemplateSnapshot(), range, quality, aspectRatio);
    },
  );
  return (
    <GifQualityFields
      quality={quality}
      fit={options.gifFit}
      aspectRatio={aspectRatio}
      estimate={estimate}
      onChange={({ resolution, fps, fit }) =>
        updateOptions({
          ...(resolution !== undefined && { gifWidth: resolution }),
          ...(fps !== undefined && { gifFps: fps }),
          ...(fit !== undefined && { gifFit: fit }),
        })
      }
    />
  );
}

/** Format, resolution and file name, plus the Download / Copy / Share buttons. */
export function DownloadOptions({ onDone }: DownloadOptionsProps) {
  // The picture is made while the options are chosen, so Download saves it at once.
  useEffect(() => prepareStill(), []);
  const options = useEditorStore((s) => s.exportOptions);
  const updateOptions = useEditorStore((s) => s.updateExportOptions);
  const hasClipSound = useHasAudibleVideo();
  const hasVoice = useEditorStore((s) => s.sounds.some((sound) => sound.volume > 0));
  const hasVideo = useHasVideo();
  const hasAudio = hasClipSound || hasVoice;
  const aspectRatio = useCurrentAspectRatio();
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const emptyCells = useCurrentLayout().cells.length - useFilledCellCount();
  const duration = useTimelineDuration();
  const hasTimeline = duration > 0;
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const { download, copy, share, busy, downloadCover } = useExport();
  const [capabilities] = useState(() => ({ copy: canCopyImage(), share: canShareFiles() }));

  const format: ExportFormat =
    isVideoFormat(options.format) && !hasTimeline ? 'png' : options.format;
  const isVideo = isVideoFormat(format);
  const isGif = format === 'gif';
  // A carousel canvas downloads as its slides (pictures only).
  const split = canvasSize.split ?? null;
  const pieces = split && !isVideo && !options.keepWhole ? splitPieces(split).length : 0;
  const slideRegions = useMemo(
    () => (split && pieces > 0 ? splitPieces(split) : null),
    [split, pieces],
  );
  // Video sizes: the design's own shape (named after the standard shape it matches, if
  // any), and other shapes made from it too.
  const ownShape = matchingShape(canvasSize.width, canvasSize.height);
  const [sizes, setSizes] = useState<SizeChoice[]>(() => [ownShape ?? 'as-is']);
  const chosenSizes = orderedShapes(sizes, ownShape ?? 'as-is');
  const exportSizes = isVideo ? chosenSizes.map((s) => (s === ownShape ? 'as-is' : s)) : undefined;

  // The part of the timeline a video covers (the whole of it unless a part is set).
  const clip = options.clip;
  const clipFrom = clip ? Math.min(clip.from, duration) : 0;
  const clipTo = clip ? Math.min(Math.max(clip.to, clipFrom), duration) : duration;
  const length = clipTo - clipFrom;
  const setClip = (from: number, to: number) => {
    const start = Math.min(Math.max(0, from), duration);
    updateOptions({ clip: { from: start, to: Math.min(Math.max(to, start), duration) } });
  };

  const formatOptions = [
    { value: 'png' as const, label: 'PNG', hint: 'Image' },
    { value: 'jpeg' as const, label: 'JPG', hint: 'Smaller' },
    ...(hasTimeline
      ? [
          { value: 'mp4' as const, label: 'MP4', hint: 'Video' },
          { value: 'webm' as const, label: 'WebM', hint: 'Video' },
          { value: 'gif' as const, label: 'GIF', hint: 'No sound' },
        ]
      : []),
  ];

  const pixels = (scale: number) =>
    `${Math.round(aspectRatio.width * scale)}×${Math.round(aspectRatio.height * scale)}`;
  const exactScale = getExactScale(canvasSize);
  const scaleOptions = [
    // Platform and typed sizes get their exact pixels as the first choice.
    ...(canvasSize.exact && !EXPORT_SCALES.some((s) => s.value === exactScale)
      ? [{ value: exactScale, label: 'Exact', hint: pixels(exactScale) }]
      : []),
    ...EXPORT_SCALES.map((s) => ({ value: s.value, label: s.label, hint: pixels(s.value) })),
  ];

  const videoOptions = VIDEO_WIDTHS.map((w) => {
    const size = videoSize(w.value, aspectRatio);
    return { value: w.value, label: w.label, hint: `${size.width}×${size.height}` };
  });

  return (
    <div className="space-y-6">
      <PanelSection title="Format">
        <SegmentedControl
          ariaLabel="Format"
          options={formatOptions}
          value={format}
          onChange={(next) => updateOptions({ format: next })}
        />
      </PanelSection>

      {split && !isVideo && (
        <PanelSection title="Slides">
          <SegmentedControl
            ariaLabel="Slides or one picture"
            options={[
              {
                value: 'split',
                label: describeSplit(split),
                hint: slideHint(split, canvasSize),
              },
              {
                value: 'whole',
                label: 'One picture',
                hint: `${canvasSize.width}×${canvasSize.height}`,
              },
            ]}
            value={options.keepWhole ? 'whole' : 'split'}
            onChange={(v) => updateOptions({ keepWhole: v === 'whole' })}
          />
        </PanelSection>
      )}

      {isGif ? (
        <DesignGifFields range={{ from: clipFrom, to: clipTo }} />
      ) : pieces > 0 ? null : (
        <PanelSection title="Resolution">
          {isVideo ? (
            <SegmentedControl
              ariaLabel="Video resolution"
              options={videoOptions}
              value={options.videoWidth}
              onChange={(videoWidth) => updateOptions({ videoWidth })}
            />
          ) : (
            <SegmentedControl
              ariaLabel="Resolution"
              options={scaleOptions}
              value={options.scale}
              onChange={(scale) => updateOptions({ scale })}
            />
          )}
        </PanelSection>
      )}

      {isVideo && (
        <PanelSection title="Length">
          <div className="space-y-3">
            <SegmentedControl
              ariaLabel="Length"
              options={LENGTH_OPTIONS}
              value={clip ? 'part' : 'all'}
              onChange={(next) =>
                next === 'part'
                  ? setClip(
                      // Start from the playhead when it isn't at the end.
                      currentTime < duration - 0.5 ? currentTime : 0,
                      Math.min(duration, (currentTime < duration - 0.5 ? currentTime : 0) + 5),
                    )
                  : updateOptions({ clip: null })
              }
            />
            {clip && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <TimeInput
                    label="From"
                    value={clipFrom}
                    onChange={(v) => setClip(v ?? 0, clipTo)}
                  />
                  <Button size="sm" fullWidth onClick={() => setClip(currentTime, clipTo)}>
                    From playhead
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <TimeInput
                    label="To"
                    value={clipTo}
                    onChange={(v) => setClip(clipFrom, v ?? duration)}
                  />
                  <Button size="sm" fullWidth onClick={() => setClip(clipFrom, currentTime)}>
                    To playhead
                  </Button>
                </div>
              </div>
            )}
          </div>
        </PanelSection>
      )}

      {format === 'jpeg' && (
        <Slider
          label="JPG quality"
          min={0.6}
          max={1}
          step={0.01}
          value={options.quality}
          onChange={(quality) => updateOptions({ quality })}
          formatValue={(v) => `${Math.round(v * 100)}%`}
        />
      )}

      <Field label="File name">
        {(id) => (
          <TextInput
            id={id}
            value={options.fileName}
            onChange={(e) => updateOptions({ fileName: e.target.value })}
          />
        )}
      </Field>

      {isVideo && (
        <div className="space-y-1">
          <VideoSizePicker
            value={chosenSizes}
            onChange={setSizes}
            asIs={
              ownShape
                ? undefined
                : {
                    label: 'As designed',
                    places: `${canvasSize.width} × ${canvasSize.height}`,
                    ratio: canvasSize.width / canvasSize.height,
                  }
            }
          />
          {chosenSizes.some((s) => s !== (ownShape ?? 'as-is')) && (
            <p className="text-xs text-neutral-500">
              In other sizes the boxes stretch to the new shape, and texts and stickers keep their
              place. Check how it looks with the canvas size menu first if you like.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        {isVideo && isGif && <Note>{formatTime(length)} · GIF, loops, no sound</Note>}
        {isVideo && !isGif && (
          <Note>
            {formatTime(length)} · {VIDEO_FPS} fps · {format === 'webm' ? 'VP9' : 'H.264'}
            {hasVoice && hasClipSound
              ? ' with your sounds and clip sound'
              : hasVoice
                ? ' with your sounds'
                : hasClipSound
                  ? ' with original sound'
                  : ' · no sound'}
          </Note>
        )}
        {isVideo && !isGif && !hasAudio && hasVideo && (
          <Note tone="warn">
            All clips are muted. Select a clip and tap its speaker button to turn its sound on.
          </Note>
        )}
        {isVideo && length > X_MAX_VIDEO_SECONDS && (
          <Note tone="warn">
            Longer than {formatTime(X_MAX_VIDEO_SECONDS)}. X may reject it for most accounts.
          </Note>
        )}
        {split && isVideo && (
          <Note>
            Videos come out as one wide video. Pick PNG or JPG to get the{' '}
            {split.platform === 'instagram' ? 'slides' : 'pictures'}.
          </Note>
        )}
        {pieces > 0 && split?.platform === 'x' && (
          <Note>Add them to one post in this order: X keeps the order you pick them in.</Note>
        )}
        {pieces > 0 && split?.platform === 'instagram' && (
          <Note>Pick them in this order when you post (1, 2, 3…) so the slides join up.</Note>
        )}
        {!isVideo && hasTimeline && (
          <Note>
            Saves the frame at {formatTime(currentTime)}. Pick MP4, WebM or GIF for the video.
          </Note>
        )}
        {emptyCells > 0 && (
          <Note tone="warn">
            {emptyCells} empty {emptyCells === 1 ? 'cell' : 'cells'} will be filled with the
            background color.
          </Note>
        )}
      </div>

      <div className="space-y-2">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          onClick={() => void download(exportSizes).then(onDone)}
        >
          {isVideo && chosenSizes.length > 1
            ? `Create & download ${chosenSizes.length} ${isGif ? 'GIFs' : 'videos'}`
            : isGif
              ? 'Create & download GIF'
              : isVideo
                ? 'Create & download video'
                : pieces > 0
                  ? `Download ${pieces} ${format === 'jpeg' ? 'JPGs' : 'PNGs'}`
                  : `Download ${format === 'jpeg' ? 'JPG' : 'PNG'}`}
        </Button>
        {((capabilities.copy && !isVideo && pieces === 0) || capabilities.share) && (
          <div className="grid grid-cols-2 gap-2">
            {capabilities.copy && !isVideo && pieces === 0 && (
              <Button
                icon={<Copy />}
                loading={busy === 'copy'}
                onClick={() => void copy().then(onDone)}
                className={capabilities.share ? undefined : 'col-span-2'}
              >
                Copy
              </Button>
            )}
            {capabilities.share && (
              <Button
                icon={<Share2 />}
                loading={busy === 'share'}
                onClick={() => void share(exportSizes).then(onDone)}
                className={capabilities.copy && !isVideo && pieces === 0 ? undefined : 'col-span-2'}
              >
                Share
              </Button>
            )}
          </div>
        )}
      </div>

      {isVideo && (
        <Button
          icon={<Download />}
          loading={busy === 'download'}
          onClick={() => void downloadCover()}
        >
          Save this frame as the cover
        </Button>
      )}
      <DesignPostText
        regions={slideRegions}
        at={!isVideo && hasTimeline ? currentTime : null}
        itemName={split?.platform === 'x' ? 'Picture' : 'Slide'}
      />
      {!isVideo && pieces === 0 && <OtherSizes format={format === 'jpeg' ? 'jpeg' : 'png'} />}
      {!isVideo && pieces === 0 && <MakeSticker onDone={onDone} />}
    </div>
  );
}

/** Takes the design into the sticker maker (to cut out, caption, give it a sound). */
function MakeSticker({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const picture = await designPng();
      onDone?.();
      useUiStore.getState().setDownloadDialogOpen(false);
      useUiStore.getState().setStickerMaker(true, picture);
    } catch (error) {
      console.error(error);
      useUiStore.getState().showToast("Couldn't make a picture of the design", 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button fullWidth icon={<Smile />} loading={busy} disabled={busy} onClick={() => void make()}>
      Make it a WhatsApp sticker
    </Button>
  );
}
