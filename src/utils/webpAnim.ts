/**
 * Animated WebP, put together from still WebP frames. Browsers save a canvas as a still
 * WebP but not as an animated one, so each frame is saved on its own and its picture data
 * is moved into one animated file (the RIFF layout in Google's WebP container spec:
 * VP8X, ANIM, then one ANMF per frame).
 */

const text = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const ascii = (bytes: Uint8Array, at: number) =>
  String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
const u32 = (bytes: Uint8Array, at: number) =>
  (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0;

/** The picture data of a still WebP: its ALPH, VP8 and VP8L chunks, headers included. */
export interface WebpFrameData {
  chunks: Uint8Array;
  /** True if the picture has see-through parts (an ALPH chunk, or a VP8L picture). */
  alpha: boolean;
}

/** Reads the picture chunks of a still WebP file. Throws if it isn't one. */
export function webpFrameData(file: Uint8Array): WebpFrameData {
  if (file.length < 20 || ascii(file, 0) !== 'RIFF' || ascii(file, 8) !== 'WEBP') {
    throw new Error('Not a WebP picture');
  }
  const end = Math.min(file.length, 8 + u32(file, 4));
  const kept: Uint8Array[] = [];
  let alpha = false;
  for (let at = 12; at + 8 <= end;) {
    const id = ascii(file, at);
    const size = u32(file, at + 4);
    const padded = 8 + size + (size & 1);
    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') {
      if (at + 8 + size > end) throw new Error('Broken WebP picture');
      kept.push(file.subarray(at, Math.min(end, at + padded)));
      if (id !== 'VP8 ') alpha = true;
    }
    at += padded;
  }
  if (!kept.some((c) => ascii(c, 0) === 'VP8 ' || ascii(c, 0) === 'VP8L')) {
    throw new Error('The WebP has no picture');
  }
  const total = kept.reduce((n, c) => n + c.length, 0);
  const chunks = new Uint8Array(total);
  let at = 0;
  for (const c of kept) {
    chunks.set(c, at);
    at += c.length;
  }
  return { chunks, alpha };
}

class Writer {
  private bytes: number[] = [];
  u8(v: number) {
    this.bytes.push(v & 0xff);
  }
  u16(v: number) {
    this.u8(v);
    this.u8(v >> 8);
  }
  u24(v: number) {
    this.u16(v);
    this.u8(v >> 16);
  }
  u32(v: number) {
    this.u16(v);
    this.u16(v >>> 16);
  }
  ascii(s: string) {
    this.bytes.push(...text(s));
  }
  get length() {
    return this.bytes.length;
  }
  done() {
    return Uint8Array.from(this.bytes);
  }
}

export interface AnimFrame {
  /** A still WebP file of the whole canvas. */
  webp: Uint8Array;
  /** How long it shows, in milliseconds. */
  ms: number;
}

/**
 * One animated WebP of `width` × `height` that plays the frames for ever. Every frame
 * covers the whole picture and replaces the one before (no blending), so see-through
 * parts stay see-through.
 */
export function animatedWebp(frames: AnimFrame[], width: number, height: number): Uint8Array {
  if (frames.length === 0) throw new Error('No frames');
  const data = frames.map((f) => webpFrameData(f.webp));
  const alpha = data.some((d) => d.alpha);

  const head = new Writer();
  head.ascii('VP8X');
  head.u32(10);
  head.u8(0x02 | (alpha ? 0x10 : 0)); // animation, alpha
  head.u24(0);
  head.u24(width - 1);
  head.u24(height - 1);
  head.ascii('ANIM');
  head.u32(6);
  head.u32(0); // background: see-through
  head.u16(0); // loop for ever

  const frameHeads = frames.map((frame, i) => {
    const w = new Writer();
    w.ascii('ANMF');
    w.u32(16 + data[i]!.chunks.length);
    w.u24(0);
    w.u24(0);
    w.u24(width - 1);
    w.u24(height - 1);
    w.u24(Math.max(1, Math.min(0xffffff, Math.round(frame.ms))));
    w.u8(0x02); // don't blend with the frame before; don't clear after
    return w.done();
  });

  const body =
    head.length + frameHeads.reduce((n, h, i) => n + h.length + data[i]!.chunks.length, 0);
  const out = new Uint8Array(12 + body);
  out.set(text('RIFF'), 0);
  new DataView(out.buffer).setUint32(4, 4 + body, true);
  out.set(text('WEBP'), 8);
  let at = 12;
  out.set(head.done(), at);
  at += head.length;
  frameHeads.forEach((h, i) => {
    out.set(h, at);
    at += h.length;
    out.set(data[i]!.chunks, at);
    at += data[i]!.chunks.length;
  });
  return out;
}
