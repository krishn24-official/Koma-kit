/**
 * Video export: MP4 (H.264), WebM (VP9) or animated GIF, of the whole timeline or a part
 * of it. Loaded on demand (dynamic import), so Mediabunny is only downloaded when someone
 * exports a video.
 *
 * Every frame is drawn with the same `drawTemplate` used for still images. MP4 and WebM
 * frames are encoded with WebCodecs; the original sound of every unmuted video and the
 * voice note are mixed into one soundtrack, re-encoded (AAC in MP4 when available, Opus
 * in WebM) and muxed alongside. GIFs have no sound.
 */
import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  canEncodeVideo,
  getFirstEncodableAudioCodec,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  QUALITY_HIGH,
  QUALITY_MEDIUM,
  type InputAudioTrack,
  type WrappedCanvas,
} from 'mediabunny';
import type { PostElement } from '@/types';
import { postImageKey } from './drawElements';
import { AUDIO_SAMPLE_RATE, decodeAudioFile } from './audio';
import { GifEncoder } from './gifEncoder';
import { loadImage } from './media';
import { getAppearance } from './elementTiming';
import { drawTemplate, loadDrawAssets, type TemplateSnapshot } from './renderToCanvas';
import {
  getActiveItem,
  getPlayLength,
  getPlayStart,
  getTimelineDuration,
  getVideoLocalTime,
  postClipTiming,
  type Timing,
} from './timeline';
import { videoSize } from './videoSize';

export type VideoContainer = 'mp4' | 'webm' | 'gif';

export interface VideoExportOptions {
  container: VideoContainer;
  /** The "p" number (720, 1080): the video's short side in pixels. */
  resolution: number;
  fps: number;
  /** Part of the timeline to export, in seconds; null for all of it. */
  range: { from: number; to: number } | null;
  signal: AbortSignal;
  /** Called with 0–1 as frames are encoded. */
  onProgress: (fraction: number) => void;
}

export interface VideoExportResult {
  blob: Blob;
  /** Something the user should know (e.g. no sound), or null. */
  warning: string | null;
}

interface FrameReader {
  frames: AsyncGenerator<WrappedCanvas | null, void, unknown>;
  current: CanvasImageSource | null;
}

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Export canceled', 'AbortError');
};

export async function exportVideo(
  snapshot: TemplateSnapshot,
  options: VideoExportOptions,
): Promise<VideoExportResult> {
  const { layout, aspectRatio, cells } = snapshot;
  const { fps, signal } = options;
  const cellCount = layout.cells.length;

  const duration = getTimelineDuration(
    cells,
    cellCount,
    snapshot.elements,
    snapshot.voiceNote?.duration,
  );
  if (duration <= 0) throw new Error('Add a video or a voice note to export a video');

  const { container } = options;
  const gif = container === 'gif';
  const from = Math.min(Math.max(0, options.range?.from ?? 0), duration);
  const to = options.range ? Math.min(Math.max(options.range.to, from), duration) : duration;
  if (to - from < 1 / fps) throw new Error('The part to export is too short');
  const frameCount = Math.max(1, Math.ceil((to - from) * fps));

  // Some phones can't encode large or very wide videos: step the size down until the
  // encoder accepts it (e.g. a 1080p banner becomes 720p) before giving up.
  const videoCodec = container === 'webm' ? 'vp9' : 'avc';
  let width = 0;
  let height = 0;
  for (let resolution = options.resolution; ; resolution = Math.round(resolution * 0.8)) {
    ({ width, height } = videoSize(resolution, aspectRatio));
    if (gif || (await canEncodeVideo(videoCodec, { width, height, bitrate: QUALITY_HIGH }))) {
      break;
    }
    if (resolution <= 360) {
      throw new Error(
        `This browser can't create ${container === 'webm' ? 'WebM' : 'MP4'} videos. Try the latest Chrome.`,
      );
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // GIF frames are read back from the canvas.
  const ctx = canvas.getContext('2d', { willReadFrequently: gif });
  if (!ctx) throw new Error('Canvas is not supported in this browser');

  const visibleCells = Array.from({ length: cellCount }, (_, i) => cells[i] ?? []);
  const visibleItems = visibleCells.flat();
  // Post cards with a clip: each clip is decoded like a video in a box.
  const clipPosts = snapshot.elements.filter(
    (el): el is PostElement & { clip: NonNullable<PostElement['clip']> } =>
      el.type === 'post' && el.clip !== null && !el.hidden,
  );

  const inputs: Input[] = [];
  const openInput = (file: Blob) => {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    inputs.push(input);
    return input;
  };
  const readers = new Map<string, FrameReader>();
  let warning: string | null = null;
  /** A clip played in the preview, but this browser has no picture track for it. */
  let unreadPicture = false;

  const output = new Output({
    format:
      container === 'webm'
        ? new WebMOutputFormat()
        : new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const gifEncoder = gif ? new GifEncoder(width, height) : null;

  try {
    // Pictures, fonts and stickers are loaded once up front.
    const [images, assets] = await Promise.all([
      Promise.all(
        visibleItems
          .filter((item) => item.kind === 'image')
          .map(async (item) => [item.id, await loadImage(item.src)] as const),
      ).then((entries) => new Map(entries)),
      loadDrawAssets(snapshot),
    ]);

    // One frame decoder per video. It is asked for exactly the timestamps where that
    // video is on screen, in order, so it decodes sequentially (fast).
    for (const items of visibleCells) {
      for (const item of items) {
        if (item.kind !== 'video') continue;
        const shownAt: number[] = [];
        for (let f = 0; f < frameCount; f++) {
          const t = from + f / fps;
          if (getActiveItem(items, t)?.id === item.id) shownAt.push(t);
        }
        if (shownAt.length === 0) continue;

        const track = await openInput(item.file).getPrimaryVideoTrack();
        // No track, or one this browser can't decode: the box is left empty. Say so,
        // the way a clip with unreadable sound is reported below.
        if (!track || !(await track.canDecode())) {
          unreadPicture = true;
          continue;
        }

        const firstTimestamp = await track.getFirstTimestamp();
        const times = shownAt.map((t) => Math.max(firstTimestamp, getVideoLocalTime(item, t)));

        // Decode no larger than the output to save memory on phones.
        const shrink = Math.min(
          1,
          Math.max(width, height) / Math.max(track.displayWidth, track.displayHeight),
        );
        const sink = new CanvasSink(track, {
          width: Math.max(2, Math.round(track.displayWidth * shrink)),
          height: Math.max(2, Math.round(track.displayHeight * shrink)),
          fit: 'fill',
          // One canvas drawn, one being decoded ahead, one spare.
          poolSize: 3,
        });
        readers.set(item.id, { frames: sink.canvasesAtTimestamps(times), current: null });
      }
    }
    for (const post of clipPosts) {
      const onScreen = Array.from({ length: frameCount }, (_, f) => from + f / fps).some(
        (t) => getAppearance(post, t, duration).visible,
      );
      if (!onScreen) continue;
      const timing = postClipTiming(post)!;
      const track = await openInput(post.clip.file).getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) {
        unreadPicture = true;
        continue;
      }
      const firstTimestamp = await track.getFirstTimestamp();
      const times = Array.from({ length: frameCount }, (_, f) =>
        Math.max(firstTimestamp, getVideoLocalTime(timing, from + f / fps)),
      );
      // The card shows the clip much smaller than the frame: no bigger than that.
      const shown = (post.width / aspectRatio.width) * width;
      const shrink = Math.min(1, (shown * 1.5) / track.displayWidth);
      const sink = new CanvasSink(track, {
        width: Math.max(2, Math.round(track.displayWidth * shrink)),
        height: Math.max(2, Math.round(track.displayHeight * shrink)),
        fit: 'fill',
        poolSize: 3,
      });
      readers.set(postReaderKey(post.id), {
        frames: sink.canvasesAtTimestamps(times),
        current: null,
      });
    }

    const videoSource = gif
      ? null
      : new CanvasSource(canvas, { codec: videoCodec, bitrate: QUALITY_HIGH });
    if (videoSource) output.addVideoTrack(videoSource, { frameRate: fps });

    // Audio: the sound of every unmuted video, each placed where it plays, mixed together.
    let writeAudio: (() => Promise<void>) | null = null;
    const audioClips: AudioClip[] = [];
    for (const items of gif ? [] : visibleCells) {
      for (const item of items) {
        if (item.kind !== 'video' || item.muted) continue;
        const track = await openInput(item.file).getPrimaryAudioTrack();
        if (!track) continue; // a clip without sound
        if (!(await track.canDecode())) {
          warning = "This browser can't read some clips' sound, so they are silent";
          continue;
        }
        // Its sound stops when the next item replaces it in its box.
        const next = items[items.indexOf(item) + 1];
        audioClips.push({ timing: item, track, until: next?.start ?? null });
      }
    }
    for (const post of gif ? [] : clipPosts) {
      if (post.clip.muted) continue;
      const track = await openInput(post.clip.file).getPrimaryAudioTrack();
      if (!track) continue;
      if (!(await track.canDecode())) {
        warning = "This browser can't read some clips' sound, so they are silent";
        continue;
      }
      // Its sound stops when the card disappears.
      audioClips.push({ timing: postClipTiming(post)!, track, until: post.timing?.until ?? null });
    }
    // The voice note plays from the start, over everything else.
    let voice: AudioBuffer | null = null;
    if (snapshot.voiceNote && !gif) {
      try {
        voice = await decodeAudioFile(snapshot.voiceNote.file);
      } catch {
        warning = "This browser can't read the voice note, so it is left out";
      }
    }
    if (audioClips.length > 0 || voice) {
      const codec = await getFirstEncodableAudioCodec(
        container === 'webm' ? ['opus'] : ['aac', 'opus'],
        {
          numberOfChannels: MIX_CHANNELS,
          sampleRate: MIX_SAMPLE_RATE,
          bitrate: QUALITY_MEDIUM,
        },
      );
      if (!codec) {
        warning = "This browser can't encode sound, so the MP4 is silent";
      } else {
        if (codec !== 'aac' && container === 'mp4') {
          warning = 'Sound was saved as Opus; some apps may not play it';
        }
        const audioSource = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM });
        output.addAudioTrack(audioSource);
        writeAudio = () =>
          writeMixedAudio(audioSource, audioClips, voice, duration, { from, to }, signal);
      }
    }

    if (!gif) await output.start();

    /** Decodes every clip's picture for frame `f`, all clips at once. */
    const decodeFrame = (f: number) => {
      const t = from + f / fps;
      const wanted: FrameReader[] = [];
      for (const items of visibleCells) {
        const item = getActiveItem(items, t);
        const reader = item?.kind === 'video' ? readers.get(item.id) : undefined;
        if (reader) wanted.push(reader);
      }
      for (const post of clipPosts) {
        const reader = readers.get(postReaderKey(post.id));
        if (reader) wanted.push(reader);
      }
      const decoded = Promise.all(
        wanted.map(async (reader) => [reader, await reader.frames.next()] as const),
      );
      // If the export stops (canceled) before this is awaited, its error isn't reported.
      decoded.catch(() => undefined);
      return decoded;
    };

    const writeVideo = async () => {
      const size = { width, height };
      // The next frame's pictures are decoded while this one is drawn and encoded.
      let decoding = frameCount > 0 ? decodeFrame(0) : null;
      for (let f = 0; f < frameCount; f++) {
        throwIfAborted(signal);
        const t = from + f / fps;

        for (const [reader, next] of await decoding!) {
          if (!next.done && next.value) reader.current = next.value.canvas;
        }
        decoding = f + 1 < frameCount ? decodeFrame(f + 1) : null;
        // Each card shows its clip's current frame in place of its picture.
        for (const post of clipPosts) {
          const reader = readers.get(postReaderKey(post.id));
          if (reader?.current) assets.stickers.set(postImageKey(post.id, 'media'), reader.current);
        }

        drawTemplate(
          ctx,
          snapshot,
          size,
          t,
          (item) =>
            item.kind === 'image'
              ? (images.get(item.id) ?? null)
              : (readers.get(item.id)?.current ?? null),
          assets,
          true,
        );
        if (videoSource) {
          await videoSource.add(f / fps, 1 / fps);
        } else if (gifEncoder) {
          // GIF delays are whole hundredths of a second: spread the rounding so the total
          // length stays right.
          const delay = Math.round(((f + 1) * 100) / fps) - Math.round((f * 100) / fps);
          gifEncoder.addFrame(ctx.getImageData(0, 0, width, height).data, delay);
          // Let the progress bar (and Cancel) update between frames.
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        options.onProgress((f + 1) / frameCount);
      }
    };

    // Audio and video are written in parallel, so Mediabunny can interleave them.
    await Promise.all([writeVideo(), writeAudio?.()]);
    throwIfAborted(signal);
    if (unreadPicture) {
      warning = "This browser can't read some clips' picture, so they are left out";
    }
    if (gifEncoder) return { blob: gifEncoder.finish(), warning };
    await output.finalize();

    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    const type = container === 'webm' ? 'video/webm' : 'video/mp4';
    return { blob: new Blob([buffer], { type }), warning };
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    await Promise.all(
      [...readers.values()].map((reader) => reader.frames.return().catch(() => undefined)),
    );
    inputs.forEach((input) => input.dispose());
  }
}

/** Key of a post card's clip among the frame readers. */
const postReaderKey = (id: string) => `post:${id}`;

/** A video whose sound goes into the mix. */
interface AudioClip {
  timing: Timing;
  track: InputAudioTrack;
  /** Timeline time when it's replaced or hidden (its sound stops), or null. */
  until: number | null;
}

/** The mixed soundtrack is stereo at 48 kHz, whatever the clips use. */
const MIX_SAMPLE_RATE = AUDIO_SAMPLE_RATE;
const MIX_CHANNELS = 2;
/** Mixed audio is handed to the encoder in 1-second pieces. */
const MIX_CHUNK = MIX_SAMPLE_RATE;

/**
 * When a clip's sound plays on the timeline and which part of the file it uses:
 * from when it starts playing (after any delay) until its trimmed end, until the next
 * item replaces it in its box, or until the timeline ends.
 */
function clipSegment(clip: AudioClip, duration: number) {
  const { timing: item } = clip;
  const playStart = getPlayStart(item);
  const until = clip.until ?? Infinity;
  // A looping clip repeats until the next item in its box or the end of the video.
  const end = item.loop
    ? Math.min(duration, until)
    : Math.min(duration, playStart + getPlayLength(item), until);
  const to = item.loop ? item.trimEnd : item.trimStart + Math.max(0, end - playStart);
  return { playStart, end, from: item.trimStart, to };
}

/**
 * Decodes the part of a track between `from` and `to` (seconds into the file) into one
 * buffer. Decoded packets don't line up with the trim points, so the first one is cut
 * to the exact sample.
 */
async function readAudioRange(
  track: InputAudioTrack,
  from: number,
  to: number,
  signal: AbortSignal,
): Promise<AudioBuffer | null> {
  const { sampleRate, numberOfChannels } = track;
  const total = Math.round((to - from) * sampleRate);
  if (total <= 0) return null;

  const out = new AudioBuffer({ length: total, numberOfChannels, sampleRate });
  let written = 0;
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, to)) {
    throwIfAborted(signal);
    if (written >= total) break;
    const skip = Math.max(0, Math.round((from - timestamp) * sampleRate));
    const take = Math.min(buffer.length - skip, total - written);
    if (take <= 0) continue;
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const source = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
      out.getChannelData(ch).set(source.subarray(skip, skip + take), written);
    }
    written += take;
  }
  return written > 0 ? out : null;
}

/**
 * Mixes every clip's sound and the voice note into one soundtrack and writes the part
 * `range` covers. The browser's offline audio engine places each clip at its start time
 * and converts sample rates and mono/stereo as needed.
 */
async function writeMixedAudio(
  source: AudioBufferSource,
  clips: AudioClip[],
  voice: AudioBuffer | null,
  duration: number,
  range: { from: number; to: number },
  signal: AbortSignal,
): Promise<void> {
  // Mixed up to the end of the part; the beginning is cut off below.
  const length = Math.max(1, Math.ceil(range.to * MIX_SAMPLE_RATE));
  const mixer = new OfflineAudioContext(MIX_CHANNELS, length, MIX_SAMPLE_RATE);

  for (const clip of clips) {
    const { playStart, end, from, to } = clipSegment(clip, duration);
    if (end <= playStart) continue;
    const buffer = await readAudioRange(clip.track, from, to, signal);
    if (!buffer) continue;
    const node = mixer.createBufferSource();
    node.buffer = buffer;
    node.connect(mixer.destination);
    if (clip.timing.loop) {
      // One pass of the trimmed sound, repeated until the clip's end.
      node.loop = true;
      node.loopStart = 0;
      node.loopEnd = buffer.duration;
      node.start(playStart);
      node.stop(end);
    } else {
      node.start(playStart);
    }
  }
  if (voice) {
    const node = mixer.createBufferSource();
    node.buffer = voice;
    node.connect(mixer.destination);
    node.start(0);
  }
  throwIfAborted(signal);

  const mixed = await mixer.startRendering();
  preventClipping(mixed);

  for (
    let offset = Math.round(range.from * MIX_SAMPLE_RATE);
    offset < mixed.length;
    offset += MIX_CHUNK
  ) {
    throwIfAborted(signal);
    await source.add(sliceAudioBuffer(mixed, offset, Math.min(MIX_CHUNK, mixed.length - offset)));
  }
}

/** Two loud clips at once can add up past full volume; scale down so nothing distorts. */
function preventClipping(buffer: AudioBuffer): void {
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    for (const sample of buffer.getChannelData(ch)) peak = Math.max(peak, Math.abs(sample));
  }
  if (peak <= 1) return;
  const gain = 0.98 / peak;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i]! *= gain;
  }
}

function sliceAudioBuffer(buffer: AudioBuffer, offset: number, length: number): AudioBuffer {
  const out = new AudioBuffer({
    length,
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate,
  });
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(offset, offset + length));
  }
  return out;
}
