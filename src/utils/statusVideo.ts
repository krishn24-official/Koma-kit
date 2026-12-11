/**
 * WhatsApp Status from photos: each photo in turn over a blurred copy of itself,
 * slowly zooming, fading into the next, with an optional caption and song.
 */

/** WhatsApp plays up to 30 s of a Status video. */
export const STATUS_MAX_SECONDS = 30;
export const STATUS_MAX_PHOTOS = 10;
/** Video size (WhatsApp shrinks bigger ones anyway); a picture Status is 1080 × 1920. */
export const STATUS_VIDEO = { width: 720, height: 1280 };
export const STATUS_PICTURE = { width: 1080, height: 1920 };
export const STATUS_FPS = 30;
/** How long one photo fades into the next. */
export const FADE_SECONDS = 0.4;
const ZOOM = 0.06;
const SAMPLE_RATE = 48_000;

/** Seconds per photo so that all of them fit in 30 s. */
export const secondsEach = (count: number, wanted: number): number =>
  count <= 0 ? wanted : Math.min(wanted, STATUS_MAX_SECONDS / count);

export const statusLength = (count: number, wanted: number): number =>
  count * secondsEach(count, wanted);

export interface SlideMoment {
  /** The photo showing. */
  index: number;
  /** 0 at its start, 1 at its end (for the zoom). */
  progress: number;
  /** The next photo while fading into it, else null. */
  next: number | null;
  /** How far the fade is: 0 = only `index`, 1 = only `next`. */
  mix: number;
}

/** What is on screen `t` seconds in. */
export function slideAt(t: number, count: number, each: number): SlideMoment {
  const time = Math.max(0, t);
  const index = Math.min(count - 1, Math.floor(time / each));
  const into = time - index * each;
  const progress = Math.min(1, into / each);
  const fadeFrom = each - FADE_SECONDS;
  if (index < count - 1 && into > fadeFrom) {
    return { index, progress, next: index + 1, mix: (into - fadeFrom) / FADE_SECONDS };
  }
  return { index, progress, next: null, mix: 0 };
}

/** One photo made ready to draw quickly at a size: its blurred background, and itself. */
export interface PreparedSlide {
  back: HTMLCanvasElement;
  photo: HTMLCanvasElement;
}

/** Where a w × h picture sits inside the frame, as large as fits (leaving room for the caption). */
export function fitInside(w: number, h: number, width: number, height: number) {
  const scale = Math.min((width * 0.92) / w, (height * 0.8) / h);
  return { width: w * scale, height: h * scale };
}

export function prepareSlide(
  image: CanvasImageSource & { width: number; height: number },
  width: number,
  height: number,
): PreparedSlide {
  const iw = (image as HTMLImageElement).naturalWidth || image.width;
  const ih = (image as HTMLImageElement).naturalHeight || image.height;

  const back = document.createElement('canvas');
  back.width = width;
  back.height = height;
  const bctx = back.getContext('2d')!;
  bctx.imageSmoothingQuality = 'high';
  const blur = Math.round(width / 24);
  bctx.filter = `blur(${blur}px)`;
  if (bctx.filter === `blur(${blur}px)`) {
    // Drawn a little bigger, so the blur's soft edges stay outside the frame.
    const cover = Math.max(width / iw, height / ih) * 1.12;
    bctx.drawImage(
      image,
      (width - iw * cover) / 2,
      (height - ih * cover) / 2,
      iw * cover,
      ih * cover,
    );
    bctx.filter = 'none';
  } else {
    // No canvas filters: shrink a lot and grow back in steps (smooth, not blocky).
    let step = document.createElement('canvas');
    step.width = 24;
    step.height = Math.round((24 * height) / width);
    const cover = Math.max(step.width / iw, step.height / ih);
    step
      .getContext('2d')!
      .drawImage(
        image,
        (step.width - iw * cover) / 2,
        (step.height - ih * cover) / 2,
        iw * cover,
        ih * cover,
      );
    while (step.width * 3 < width) {
      const next = document.createElement('canvas');
      next.width = step.width * 3;
      next.height = step.height * 3;
      const nctx = next.getContext('2d')!;
      nctx.imageSmoothingQuality = 'high';
      nctx.drawImage(step, 0, 0, next.width, next.height);
      step.width = step.height = 0;
      step = next;
    }
    bctx.drawImage(step, 0, 0, width, height);
    step.width = step.height = 0;
  }
  bctx.fillStyle = 'rgba(0,0,0,0.25)';
  bctx.fillRect(0, 0, width, height);

  const size = fitInside(iw, ih, width, height);
  const photo = document.createElement('canvas');
  photo.width = Math.round(size.width * (1 + ZOOM));
  photo.height = Math.round(size.height * (1 + ZOOM));
  const pctx = photo.getContext('2d')!;
  pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(image, 0, 0, photo.width, photo.height);
  return { back, photo };
}

export const releaseSlides = (slides: PreparedSlide[]) => {
  for (const s of slides) s.back.width = s.back.height = s.photo.width = s.photo.height = 0;
};

const CAPTION_FONT = 'system-ui, "Baloo 2", sans-serif';

function drawSlide(
  ctx: CanvasRenderingContext2D,
  slide: PreparedSlide,
  progress: number,
  alpha: number,
) {
  const { width, height } = ctx.canvas;
  ctx.globalAlpha = alpha;
  ctx.drawImage(slide.back, 0, 0, width, height);
  const zoom = 1 + ZOOM * progress;
  const w = (slide.photo.width / (1 + ZOOM)) * zoom;
  const h = (slide.photo.height / (1 + ZOOM)) * zoom;
  const top = height * 0.44 - h / 2;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = width * 0.03;
  ctx.drawImage(slide.photo, (width - w) / 2, top, w, h);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

/** Caption lines no wider than the frame. */
export function captionLines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(tryLine).width > max) {
        lines.push(line);
        line = word;
      } else line = tryLine;
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, 3);
}

function drawCaption(ctx: CanvasRenderingContext2D, caption: string) {
  if (!caption.trim()) return;
  const { width, height } = ctx.canvas;
  const size = Math.round(width * 0.068);
  ctx.font = `800 ${size}px ${CAPTION_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = captionLines(ctx, caption, width * 0.86);
  const lineHeight = size * 1.25;
  let y = height * 0.88 - ((lines.length - 1) * lineHeight) / 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.fillStyle = '#ffffff';
  for (const line of lines) {
    ctx.strokeText(line, width / 2, y);
    ctx.fillText(line, width / 2, y);
    y += lineHeight;
  }
}

/** The frame `t` seconds in. */
export function drawStatusFrame(
  ctx: CanvasRenderingContext2D,
  slides: PreparedSlide[],
  each: number,
  caption: string,
  t: number,
) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  if (!slides.length) return;
  const moment = slideAt(t, slides.length, each);
  drawSlide(ctx, slides[moment.index]!, moment.progress, 1);
  if (moment.next !== null) drawSlide(ctx, slides[moment.next]!, 0, moment.mix);
  drawCaption(ctx, caption);
}

export interface StatusMusic {
  buffer: AudioBuffer;
  /** Seconds into the song to start from. */
  from: number;
}

/** The song cut to the video's length, fading in briefly and out over the last second. */
export async function cutMusic(music: StatusMusic, length: number): Promise<AudioBuffer> {
  const frames = Math.max(1, Math.round(length * SAMPLE_RATE));
  const mixer = new OfflineAudioContext(2, frames, SAMPLE_RATE);
  const node = mixer.createBufferSource();
  node.buffer = music.buffer;
  const gain = mixer.createGain();
  const fadeOut = Math.min(1, length / 3);
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(1, Math.min(0.3, length / 4));
  gain.gain.setValueAtTime(1, length - fadeOut);
  gain.gain.linearRampToValueAtTime(0, length);
  node.connect(gain).connect(mixer.destination);
  node.start(0, Math.max(0, music.from), length);
  return mixer.startRendering();
}

/** The photos (and song) as a 720 × 1280 MP4. */
export async function statusVideo(
  images: Array<CanvasImageSource & { width: number; height: number }>,
  wantedEach: number,
  caption: string,
  music: StatusMusic | null,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const {
    AudioBufferSource,
    BufferTarget,
    CanvasSource,
    canEncodeVideo,
    getFirstEncodableAudioCodec,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
    QUALITY_MEDIUM,
  } = await import('mediabunny');
  const { width, height } = STATUS_VIDEO;
  if (!(await canEncodeVideo('avc', { width, height }))) {
    throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }
  const each = secondsEach(images.length, wantedEach);
  const length = images.length * each;
  let codec: 'aac' | 'opus' | null = null;
  let sound: AudioBuffer | null = null;
  if (music) {
    codec = (await getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: 2,
      sampleRate: SAMPLE_RATE,
      bitrate: QUALITY_MEDIUM,
    })) as 'aac' | 'opus' | null;
    if (!codec) throw new Error("This browser can't save sound in a video. Try the latest Chrome.");
    sound = await cutMusic(music, length);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const slides = images.map((image) => prepareSlide(image, width, height));
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(video, { frameRate: STATUS_FPS });
  const audio = codec ? new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM }) : null;
  if (audio) output.addAudioTrack(audio);
  try {
    await output.start();
    const frames = Math.max(1, Math.round(length * STATUS_FPS));
    const writeFrames = async () => {
      for (let f = 0; f < frames; f++) {
        if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
        const t = f / STATUS_FPS;
        drawStatusFrame(ctx, slides, each, caption, t);
        await video.add(t, 1 / STATUS_FPS);
        onProgress((f + 1) / frames);
      }
    };
    await Promise.all([writeFrames(), audio && sound ? audio.add(sound) : Promise.resolve()]);
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    releaseSlides(slides);
    canvas.width = canvas.height = 0;
  }
}

/** One photo as a 1080 × 1920 picture Status (JPEG). */
export async function statusPicture(
  image: CanvasImageSource & { width: number; height: number },
  caption: string,
): Promise<Blob> {
  const { width, height } = STATUS_PICTURE;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const slides = [prepareSlide(image, width, height)];
  drawStatusFrame(canvas.getContext('2d')!, slides, 1, caption, 0);
  releaseSlides(slides);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('Could not encode image');
  return blob;
}
