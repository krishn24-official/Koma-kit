import { Download, Music, Pause, Play, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { VideoSizePicker } from '@/components/ui/VideoSizePicker';
import { canShareFiles } from '@/hooks/useExport';
import { useGraphStore } from '@/store/useGraphStore';
import { GrowControls } from './GrowControls';
import { useUiStore } from '@/store/useUiStore';
import { ACCEPTED_AUDIO, decodeAudioFile } from '@/utils/audio';
import { sanitizeFileName } from '@/utils/download';
import { isTimeline, raceSteps, soundCues, videoDuration, type GraphShape } from '@/utils/graph';
import {
  GIF_FPS,
  playlistDuration,
  soundtrackFor,
  videoSize,
  type VideoPart,
} from '@/utils/graphVideo';
import { formatBytes, X_GIF_LIMIT_BYTES } from '@/utils/gifSize';
import { saveVideos } from '@/utils/saveVideos';
import { orderedShapes, overallProgress, shapeFileName, type VideoShape } from '@/utils/videoSizes';

/** The chart's own shapes, laid out for each size. */
const CHART_SHAPE: Record<VideoShape, GraphShape> = {
  '9:16': 'story',
  '16:9': 'wide',
  '1:1': 'square',
  '4:5': 'portrait',
};
const VIDEO_SHAPE: Record<GraphShape, VideoShape> = {
  story: '9:16',
  wide: '16:9',
  square: '1:1',
  portrait: '4:5',
};

const RESOLUTIONS = [
  { value: 1080, label: '1080p' },
  { value: 720, label: '720p', hint: 'Smaller, faster' },
] as const;

const FORMATS = [
  { value: 'mp4', label: 'MP4', hint: 'Music, small file' },
  { value: 'gif', label: 'GIF', hint: 'Plays anywhere' },
] as const;
type Format = (typeof FORMATS)[number]['value'];

const GIF_SIZES = [
  { value: 360, label: '360p' },
  { value: 480, label: '480p' },
  { value: 600, label: '600p', hint: 'Bigger file' },
] as const;

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Sound under the MP4: effects (tick, ding), a song and where it starts, and hearing it. */
function MusicPicker({ duration }: { duration: number }) {
  const music = useGraphStore((s) => s.music);
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const cues = look.sounds ? soundCues(data, look) : [];
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const playerRef = useRef<{ context: AudioContext; node: AudioBufferSourceNode } | null>(null);

  const stop = () => {
    const player = playerRef.current;
    playerRef.current = null;
    if (player) {
      player.node.onended = null;
      player.node.stop();
      void player.context.close();
    }
    setListening(false);
  };
  // Stops when the box closes.
  useEffect(() => stop, []);

  const pick = async (file: File) => {
    stop();
    setLoading(true);
    try {
      const buffer = await decodeAudioFile(file);
      useGraphStore
        .getState()
        .setMusic({ name: file.name.replace(/\.[^.]+$/, ''), buffer, start: 0 });
    } catch {
      useUiStore.getState().showToast("Couldn't read that sound file. Try an MP3 or M4A", 'error');
    } finally {
      setLoading(false);
    }
  };

  const listen = () => {
    if (listening || (!music && cues.length === 0)) return stop();
    const context = new AudioContext();
    const node = context.createBufferSource();
    node.buffer = soundtrackFor(music, duration, cues);
    node.connect(context.destination);
    node.onended = stop;
    node.start();
    playerRef.current = { context, node };
    setListening(true);
  };

  const latest = music ? Math.max(0, Math.floor(music.buffer.duration - duration)) : 0;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Toggle
            label="Sound effects (tick, ding)"
            checked={look.sounds}
            onChange={(sounds) => {
              stop();
              useGraphStore.getState().updateLook({ sounds });
            }}
          />
        </div>
        {look.sounds && !music && (
          <IconButton
            label={listening ? 'Stop' : 'Listen'}
            icon={listening ? <Pause /> : <Play />}
            onClick={listen}
          />
        )}
      </div>
      <HiddenFileInput
        ref={inputRef}
        accept={ACCEPTED_AUDIO}
        onFiles={([file]) => {
          if (file) void pick(file);
        }}
      />
      {music ? (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-neutral-800 px-3 py-2">
            <Music className="size-4 shrink-0 text-neutral-400" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm">{music.name}</span>
            <IconButton
              label={listening ? 'Stop' : 'Listen'}
              icon={listening ? <Pause /> : <Play />}
              onClick={listen}
            />
            <IconButton
              label="No music"
              icon={<X />}
              onClick={() => {
                stop();
                useGraphStore.getState().setMusic(null);
              }}
            />
          </div>
          {latest > 0 && (
            <Slider
              label="Start the song at"
              value={Math.min(music.start, latest)}
              min={0}
              max={latest}
              step={1}
              formatValue={time}
              onChange={(start) => {
                stop();
                useGraphStore.getState().setMusic({ ...music, start });
              }}
            />
          )}
          <p className="text-xs text-neutral-500">
            Fades out at the end. Use music you&apos;re allowed to post.
          </p>
        </>
      ) : (
        <Button
          fullWidth
          size="sm"
          icon={<Music />}
          loading={loading}
          onClick={() => inputRef.current?.click()}
        >
          Add music (MP3, M4A…)
        </Button>
      )}
    </div>
  );
}

/** Other saved charts to play after this one, in the order they're picked. */
function PlaylistPicker({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const charts = useGraphStore((s) => s.charts);
  const currentId = useGraphStore((s) => s.currentId);
  const others = charts.filter((c) => c.id !== currentId).sort((a, b) => b.updated - a.updated);
  if (others.length === 0) return null;
  return (
    <details className="rounded-lg border border-neutral-800 p-3" open={ids.length > 0}>
      <summary className="cursor-pointer text-sm font-medium text-neutral-200">
        Play more charts after this one{ids.length ? ` (${ids.length})` : ''}
      </summary>
      <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
        {others.map((c) => {
          const place = ids.indexOf(c.id);
          return (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-neutral-800">
                <input
                  type="checkbox"
                  checked={place >= 0}
                  onChange={(e) =>
                    onChange(e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id))
                  }
                  className="size-4 accent-brand-500"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {c.look.title.trim() || 'Untitled chart'}
                </span>
                {place >= 0 && (
                  <span className="text-xs font-semibold text-brand-400">{place + 2}</span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-neutral-500">
        One video: this chart first, then the ones ticked, in the order ticked, each fading into the
        next, all in this chart&apos;s size, with one song under them all.
      </p>
    </details>
  );
}

/** The chart's video as an MP4 (a race, or the chart growing in), downloaded or shared. */
export function VideoOptions({ onDone }: { onDone: () => void }) {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const race = isTimeline(look.type);
  const [format, setFormat] = useState<Format>('mp4');
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]['value']>(1080);
  const [gifSize, setGifSize] = useState<(typeof GIF_SIZES)[number]['value']>(480);
  const gif = format === 'gif';
  const [fileName, setFileName] = useState(() =>
    look.title.trim() ? sanitizeFileName(look.title) : race ? 'bar-chart-race' : 'chart',
  );
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [canShare] = useState(canShareFiles);
  const [shapes, setShapes] = useState<VideoShape[]>(() => [VIDEO_SHAPE[look.shape]]);
  const chosen = orderedShapes(shapes, VIDEO_SHAPE[look.shape]);
  const sizes = chosen.map((s) =>
    videoSize({ ...look, shape: CHART_SHAPE[s] }, gif ? gifSize : resolution),
  );
  const [playlist, setPlaylist] = useState<string[]>([]);
  const charts = useGraphStore((s) => s.charts);
  const more: VideoPart[] = playlist.flatMap((id) => {
    const c = charts.find((x) => x.id === id);
    return c ? [{ data: c.data, look: c.look }] : [];
  });
  const duration = more.length
    ? playlistDuration([{ data, look }, ...more])
    : videoDuration(data, look);
  const steps = raceSteps(data);

  if (race && steps < 2) {
    return (
      <p className="text-sm text-neutral-400">
        A race needs at least two moments (number columns). Add them in the Data tab, or try the
        example race in the Chart tab.
      </p>
    );
  }

  const run = async (action: 'download' | 'share') => {
    const { setVideoExport, showToast } = useUiStore.getState();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    setBusy(action);
    setVideoExport({ progress: 0, cancel });
    try {
      const { exportGif, exportVideo } = await import('@/utils/graphVideo');
      const state = useGraphStore.getState();
      const name = fileName.trim() ? sanitizeFileName(fileName) : 'chart';
      const ext = gif ? 'gif' : 'mp4';
      const files: File[] = [];
      let warning: string | null = null;
      // One video per size, each laid out in that shape.
      for (const [i, shape] of chosen.entries()) {
        const label =
          chosen.length > 1 ? `Video ${i + 1} of ${chosen.length} · ${shape}` : undefined;
        const onProgress = (p: number) =>
          setVideoExport({ progress: overallProgress(i, p, chosen.length), cancel, label });
        const look = { ...state.look, shape: CHART_SHAPE[shape] };
        let blob: Blob;
        if (gif) {
          blob = await exportGif(state.data, look, gifSize, onProgress, controller.signal, more);
          if (blob.size > X_GIF_LIMIT_BYTES) {
            warning = `The GIF is ${formatBytes(blob.size)}: X takes up to 15 MB. Try a smaller size, or MP4.`;
          }
        } else {
          let note: string | null;
          ({ blob, warning: note } = await exportVideo(
            state.data,
            look,
            resolution,
            onProgress,
            controller.signal,
            state.music,
            more,
          ));
          warning ??= note;
        }
        const fileNameFor = chosen.length > 1 ? shapeFileName(name, shape, ext) : `${name}.${ext}`;
        files.push(new File([blob], fileNameFor, { type: gif ? 'image/gif' : 'video/mp4' }));
      }
      setVideoExport(null);
      const saved = await saveVideos(
        files,
        action,
        gif ? 'GIF downloaded' : 'Video downloaded',
        warning,
      );
      if (!saved) return;
      onDone();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        showToast('Canceled', 'info');
      } else {
        console.error(error);
        showToast(error instanceof Error ? error.message : "Couldn't make the video", 'error');
      }
    } finally {
      setVideoExport(null);
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <SegmentedControl ariaLabel="Format" options={FORMATS} value={format} onChange={setFormat} />
      <p className="text-sm text-neutral-300">
        {race ? `${steps} moments · ` : ''}
        {duration.toFixed(1)} s · {sizes.map((s) => `${s.width}×${s.height}`).join(', ')}
        {gif ? ` · ${GIF_FPS} fps` : ''}
      </p>
      <VideoSizePicker value={chosen} onChange={setShapes} />
      <GrowControls />
      <PlaylistPicker ids={playlist} onChange={setPlaylist} />
      {gif ? (
        <SegmentedControl
          ariaLabel="GIF size"
          options={GIF_SIZES}
          value={gifSize}
          onChange={setGifSize}
        />
      ) : (
        <>
          <SegmentedControl
            ariaLabel="Quality"
            options={RESOLUTIONS}
            value={resolution}
            onChange={setResolution}
          />
          <MusicPicker duration={duration} />
        </>
      )}
      <Field label="File name">
        {(id) => (
          <TextInput id={id} value={fileName} onChange={(e) => setFileName(e.target.value)} />
        )}
      </Field>
      <div className="space-y-2">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          disabled={busy !== null}
          onClick={() => void run('download')}
        >
          Create & download{' '}
          {chosen.length > 1 ? `${chosen.length} ${gif ? 'GIFs' : 'MP4s'}` : gif ? 'GIF' : 'MP4'}
        </Button>
        {canShare && (
          <Button
            fullWidth
            icon={<Share2 />}
            loading={busy === 'share'}
            disabled={busy !== null}
            onClick={() => void run('share')}
          >
            Create & share
          </Button>
        )}
        <p className="text-xs text-neutral-500">
          {gif
            ? `GIFs have no sound and are bigger than MP4s${race && steps > 15 ? ': a long race makes a big GIF' : ''}.`
            : race
              ? 'Change the speed under Chart → Race. For a still picture, pick Bars.'
              : 'Press play under the chart to watch it first.'}
        </p>
      </div>
    </div>
  );
}
