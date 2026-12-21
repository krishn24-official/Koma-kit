/**
 * Video export: MP4 (H.264), WebM (VP9) or animated GIF, of the whole timeline or a part
 * of it. Loaded on demand (dynamic import), so Mediabunny is only downloaded when someone
 * exports a video.
 *
 * Every frame is drawn with the same `drawTemplate` used for still images. MP4 and WebM
 * frames are encoded with WebCodecs; the original sound of every unmuted video and every
 * sound (voice notes, music), each at its own volume, are mixed into one soundtrack,
 * re-encoded (AAC in MP4 when available, Opus in WebM) and muxed alongside. GIFs have
 * no sound.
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
import type { PostElement, Sound } from '@/types';
import { postImageKey, screenImageKey } from './drawElements';
import { hasScreenClip, screenBounds, screenClipTiming } from './screen';
import { AUDIO_SAMPLE_RATE, decodeAudioFile } from './audio';
import { GifEncoder } from './gifEncoder';
import { loadImage } from './media';
import { getAppearance } from './elementTiming';
import { clipVolume, fitFades, soundEnd } from './sound';
import { drawTemplate, loadDrawAssets, type TemplateSnapshot } from './renderToCanvas';
import {
  cellLayers,
  clipSpeed,
  fadeInOf,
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

  const duration = getTimelineDuration(cells, cellCount, snapshot.elements, snapshot.sounds);
  if (duration <= 0) throw new Error('Add a video or a sound to export a video');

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

  // Screens with a clip: decoded the same way.
  const clipScreens = snapshot.elements.filter(hasScreenClip);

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
          // Also the frames where this clip is the one fading out underneath the next.
          if (cellLayers(items, t).some((layer) => layer.item.id === item.id)) shownAt.push(t);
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

    for (const screen of clipScreens) {
      const onScreen = Array.from({ length: frameCount }, (_, f) => from + f / fps).some(
        (t) => getAppearance(screen, t, duration).visible,
      );
      if (!onScreen) continue;
      const timing = screenClipTiming(screen)!;
      const track = await openInput(screen.media.file).getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) {
        unreadPicture = true;
        continue;
      }
      const firstTimestamp = await track.getFirstTimestamp();
      const times = Array.from({ length: frameCount }, (_, f) =>
        Math.max(firstTimestamp, getVideoLocalTime(timing, from + f / fps)),
      );
      // No bigger than the screen is shown in the video (a little more, for sharpness).
      const shown = (screenBounds(screen.corners).width / aspectRatio.width) * width;
      const shrink = Math.min(1, (shown * 1.5) / track.displayWidth);
      const sink = new CanvasSink(track, {
        width: Math.max(2, Math.round(track.displayWidth * shrink)),
        height: Math.max(2, Math.round(track.displayHeight * shrink)),
        fit: 'fill',
        poolSize: 3,
      });
      readers.set(screenImageKey(screen.id), {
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
    const { clips: audioClips, sounds, warning: soundWarning } = gif
      ? { clips: [], sounds: [], warning: null }
      : await collectAudio(snapshot, duration, openInput, true);
    warning = soundWarning ?? warning;
    if (audioClips.length > 0 || sounds.length > 0) {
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
          writeMixedAudio(audioSource, audioClips, sounds, duration, { from, to }, signal);
      }
    }

    if (!gif) await output.start();

    /** Decodes every clip's picture for frame `f`, all clips at once. */
    const decodeFrame = (f: number) => {
      const t = from + f / fps;
      const wanted: FrameReader[] = [];
      for (const items of visibleCells) {
        for (const layer of cellLayers(items, t)) {
          const reader = layer.item.kind === 'video' ? readers.get(layer.item.id) : undefined;
          if (reader) wanted.push(reader);
        }
      }
      for (const post of clipPosts) {
        const reader = readers.get(postReaderKey(post.id));
        if (reader) wanted.push(reader);
      }
      for (const screen of clipScreens) {
        const reader = readers.get(screenImageKey(screen.id));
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
        // Each screen shows its clip's current frame.
        for (const screen of clipScreens) {
          const reader = readers.get(screenImageKey(screen.id));
          if (reader?.current) assets.stickers.set(screenImageKey(screen.id), reader.current);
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
  /** 0 to 1. */
  volume: number;
}

/** A sound with its whole file decoded. */
interface DecodedSound {
  sound: Sound;
  buffer: AudioBuffer;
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
  const speed = clipSpeed(item);
  const end = item.loop
    ? Math.min(duration, until)
    : Math.min(duration, playStart + getPlayLength(item), until);
  // Faster playback uses more of the file per second of timeline.
  const to = item.loop
    ? item.trimEnd
    : Math.min(item.trimEnd, item.trimStart + Math.max(0, end - playStart) * speed);
  return { playStart, end, from: item.trimStart, to, speed };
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
 * Every sound that plays in the design: each unmuted clip (in a box, a post card or on a
 * screen) placed where it plays, and each sound (voice notes, and music when `music`).
 * Sounds this browser can't read are left out, with a warning.
 */
async function collectAudio(
  snapshot: TemplateSnapshot,
  duration: number,
  openInput: (file: Blob) => Input,
  music: boolean,
): Promise<{ clips: AudioClip[]; sounds: DecodedSound[]; warning: string | null }> {
  let warning: string | null = null;
  const clips: AudioClip[] = [];
  /** Adds a clip's sound, unless it has none or this browser can't read it. */
  const addClip = async (file: Blob, clip: Omit<AudioClip, 'track'>) => {
    const track = await openInput(file).getPrimaryAudioTrack();
    if (!track) return; // a clip without sound
    if (!(await track.canDecode())) {
      warning = "This browser can't read some clips' sound, so they are silent";
      return;
    }
    clips.push({ ...clip, track });
  };

  const cellCount = snapshot.layout.cells.length;
  for (let i = 0; i < cellCount; i++) {
    const items = snapshot.cells[i] ?? [];
    for (const item of items) {
      if (item.kind !== 'video' || item.muted) continue;
      // Its sound stops when the next item replaces it in its box, overlapping the next
      // clip for as long as that clip is fading in.
      const next = items[items.indexOf(item) + 1];
      await addClip(item.file, {
        timing: item,
        until: next ? next.start + fadeInOf(next) : null,
        volume: clipVolume(item),
      });
    }
  }
  for (const el of snapshot.elements) {
    // A post card's clip stops when the card disappears.
    if (el.type === 'post' && el.clip && !el.hidden && !el.clip.muted) {
      await addClip(el.clip.file, {
        timing: postClipTiming(el)!,
        until: el.timing?.until ?? null,
        volume: clipVolume(el.clip),
      });
    }
    // A screen's clip stops when the screen disappears.
    if (hasScreenClip(el) && !el.media.muted) {
      await addClip(el.media.file, {
        timing: screenClipTiming(el)!,
        until: el.timing?.until ?? null,
        volume: clipVolume(el.media),
      });
    }
  }

  // Voice notes and music, each where it starts on the timeline.
  const sounds: DecodedSound[] = [];
  for (const sound of snapshot.sounds ?? []) {
    if (!music && sound.kind === 'music') continue;
    if (sound.volume <= 0 || soundEnd(sound, duration) <= sound.start) continue;
    try {
      sounds.push({ sound, buffer: await decodeAudioFile(sound.file) });
    } catch {
      warning = `This browser can't read the sound "${sound.name}", so it is left out`;
    }
  }
  return { clips, sounds, warning };
}

/**
 * Mixes clips' sounds and sounds into one buffer from the start of the timeline to `to`.
 * The browser's offline audio engine places each at its start time, applies volumes and
 * fades, and converts sample rates and mono/stereo as needed.
 */
async function mixAudio(
  clips: AudioClip[],
  sounds: DecodedSound[],
  duration: number,
  to: number,
  channels: number,
  sampleRate: number,
  signal: AbortSignal,
): Promise<AudioBuffer> {
  const length = Math.max(1, Math.ceil(to * sampleRate));
  const mixer = new OfflineAudioContext(channels, length, sampleRate);

  for (const clip of clips) {
    const { playStart, end, from, to: fileTo, speed } = clipSegment(clip, duration);
    if (end <= playStart) continue;
    const buffer = await readAudioRange(clip.track, from, fileTo, signal);
    if (!buffer) continue;
    const node = mixer.createBufferSource();
    node.buffer = buffer;
    node.playbackRate.value = speed;
    node.connect(volumeNode(mixer, clip.volume));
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
  for (const { sound, buffer } of sounds) placeSound(mixer, sound, buffer, duration);
  throwIfAborted(signal);

  const mixed = await mixer.startRendering();
  preventClipping(mixed);
  return mixed;
}

/** Sample rate speech recognition listens at. */
export const SPEECH_SAMPLE_RATE = 16000;

export interface SpeechMix {
  /** The design's speech, mono at 16 kHz, from the start of the timeline. */
  samples: Float32Array;
  /** Something the user should know (a sound left out), or null. */
  warning: string | null;
}

/**
 * The sound of the design to make captions from: every clip's sound and the voice notes,
 * mixed as the video download plays them, without music (it would get in the way of the
 * words). Null when nothing in the design has sound.
 */
export async function mixSpeech(
  snapshot: TemplateSnapshot,
  signal: AbortSignal,
): Promise<SpeechMix | null> {
  const { layout, cells } = snapshot;
  const duration = getTimelineDuration(
    cells,
    layout.cells.length,
    snapshot.elements,
    snapshot.sounds,
  );
  if (duration <= 0) return null;
  const inputs: Input[] = [];
  const openInput = (file: Blob) => {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    inputs.push(input);
    return input;
  };
  try {
    const { clips, sounds, warning } = await collectAudio(snapshot, duration, openInput, false);
    if (clips.length === 0 && sounds.length === 0) return null;
    const mixed = await mixAudio(
      clips,
      sounds,
      duration,
      duration,
      1,
      SPEECH_SAMPLE_RATE,
      signal,
    );
    return { samples: mixed.getChannelData(0), warning };
  } finally {
    inputs.forEach((input) => input.dispose());
  }
}

/**
 * Mixes every clip's sound and every sound into one soundtrack and writes the part
 * `range` covers. The browser's offline audio engine places each at its start time,
 * applies volumes and fades, and converts sample rates and mono/stereo as needed.
 */
async function writeMixedAudio(
  source: AudioBufferSource,
  clips: AudioClip[],
  sounds: DecodedSound[],
  duration: number,
  range: { from: number; to: number },
  signal: AbortSignal,
): Promise<void> {
  // Mixed up to the end of the part; the beginning is cut off below.
  const mixed = await mixAudio(
    clips,
    sounds,
    duration,
    range.to,
    MIX_CHANNELS,
    MIX_SAMPLE_RATE,
    signal,
  );

  for (
    let offset = Math.round(range.from * MIX_SAMPLE_RATE);
    offset < mixed.length;
    offset += MIX_CHUNK
  ) {
    throwIfAborted(signal);
    await source.add(sliceAudioBuffer(mixed, offset, Math.min(MIX_CHUNK, mixed.length - offset)));
  }
}

/** A gain node at a fixed volume, connected to the mix. */
function volumeNode(mixer: BaseAudioContext, volume: number): AudioNode {
  if (volume >= 1) return mixer.destination;
  const gain = mixer.createGain();
  gain.gain.value = Math.max(0, volume);
  gain.connect(mixer.destination);
  return gain;
}

/**
 * Plays `sound` in the mix: its part of the file from its start time, repeated to the
 * end of the video if it loops, at its volume, with its fades in and out.
 */
function placeSound(
  mixer: BaseAudioContext,
  sound: Sound,
  buffer: AudioBuffer,
  duration: number,
): void {
  const start = sound.start;
  const end = soundEnd(sound, duration);
  const trimEnd = Math.min(sound.trimEnd, buffer.duration);
  const trimStart = Math.min(sound.trimStart, trimEnd);
  if (end <= start || trimEnd - trimStart <= 0) return;

  const gain = mixer.createGain();
  const volume = Math.max(0, Math.min(1, sound.volume));
  const { fadeIn, fadeOut } = fitFades(sound, end - start);
  const level = gain.gain;
  level.setValueAtTime(fadeIn > 0 ? 0 : volume, start);
  if (fadeIn > 0) level.linearRampToValueAtTime(volume, start + fadeIn);
  if (fadeOut > 0) {
    level.setValueAtTime(volume, end - fadeOut);
    level.linearRampToValueAtTime(0, end);
  }
  gain.connect(mixer.destination);

  const node = mixer.createBufferSource();
  node.buffer = buffer;
  node.connect(gain);
  if (sound.loop) {
    node.loop = true;
    node.loopStart = trimStart;
    node.loopEnd = trimEnd;
  }
  node.start(start, trimStart, sound.loop ? undefined : trimEnd - trimStart);
  node.stop(end);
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
