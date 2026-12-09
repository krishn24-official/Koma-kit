/**
 * A small animated GIF encoder (no dependencies).
 *
 * Each frame gets its own palette (median cut over a sample of its pixels), so colorful
 * art keeps its colors. Pixels are mapped to the nearest palette color through a 15-bit
 * color cache, then LZW-compressed as GIF requires. The GIF loops forever.
 *
 * After the first frame, pixels that look the same as what's already on screen are left
 * transparent, so each frame only stores what changed. Anime often keeps the background
 * still while characters move, which makes the files much smaller.
 */

/** Pixels closer than this (sum of r, g, b differences) to what's shown aren't redrawn. */
const SAME_COLOR = 18;
/** Palette index used for "unchanged" pixels. */
const TRANSPARENT = 255;

/** Growable byte buffer. */
class Bytes {
  private buf = new Uint8Array(1 << 16);
  length = 0;

  private reserve(extra: number) {
    if (this.length + extra <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.length + extra) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
  }

  byte(b: number) {
    this.reserve(1);
    this.buf[this.length++] = b;
  }

  word(w: number) {
    this.byte(w & 0xff);
    this.byte((w >> 8) & 0xff);
  }

  bytes(data: ArrayLike<number>) {
    this.reserve(data.length);
    this.buf.set(data, this.length);
    this.length += data.length;
  }

  text(s: string) {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i));
  }

  result(): Uint8Array {
    return this.buf.slice(0, this.length);
  }
}

// ─── Palette ─────────────────────────────────────────────────────────────────

/** Up to `colors` colors for an RGBA frame, as r,g,b triplets (always 256 entries). */
export function buildPalette(rgba: Uint8ClampedArray, colors = 256): Uint8Array {
  const pixels = rgba.length / 4;
  // About 40k samples is plenty to find the main colors.
  const step = Math.max(1, Math.floor(pixels / 40000));
  const count = Math.ceil(pixels / step);
  const samples = new Uint32Array(count);
  for (let p = 0, n = 0; p < pixels; p += step, n++) {
    const i = p * 4;
    samples[n] = (rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!;
  }

  // A box is a run of `samples`; its widest channel is measured once, when it's made.
  interface Box {
    start: number;
    end: number;
    ch: number;
    range: number;
  }
  const measure = (start: number, end: number): Box => {
    let ch = 0;
    let range = -1;
    for (let c = 0; c < 3; c++) {
      const shift = 16 - c * 8;
      let lo = 255;
      let hi = 0;
      for (let j = start; j < end; j++) {
        const v = (samples[j]! >> shift) & 0xff;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo > range) {
        range = hi - lo;
        ch = c;
      }
    }
    return { start, end, ch, range };
  };

  // Sorting keys: channel value, then position, so equal values keep their order.
  const keys = new Uint32Array(count);
  const sorted = new Uint32Array(count);

  // Median cut: keep splitting the box with the most spread (weighted by its size).
  const boxes: Box[] = [measure(0, count)];
  while (boxes.length < colors) {
    let pick = -1;
    let score = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!;
      const length = box.end - box.start;
      if (length < 2) continue;
      const s = box.range * Math.sqrt(length);
      if (s > score) {
        score = s;
        pick = i;
      }
    }
    if (pick < 0) break;
    const box = boxes[pick]!;
    const { start, end } = box;
    const length = end - start;
    const shift = 16 - box.ch * 8;
    const k = keys.subarray(0, length);
    for (let j = 0; j < length; j++) k[j] = (((samples[start + j]! >> shift) & 0xff) << 17) | j;
    k.sort();
    for (let j = 0; j < length; j++) sorted[j] = samples[start + (k[j]! & 0x1ffff)]!;
    samples.set(sorted.subarray(0, length), start);
    const mid = start + (length >> 1);
    boxes.splice(pick, 1, measure(start, mid), measure(mid, end));
  }

  const palette = new Uint8Array(256 * 3);
  boxes.forEach((box, i) => {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let j = box.start; j < box.end; j++) {
      const c = samples[j]!;
      r += (c >> 16) & 0xff;
      g += (c >> 8) & 0xff;
      b += c & 0xff;
    }
    const n = Math.max(1, box.end - box.start);
    palette[i * 3] = Math.round(r / n);
    palette[i * 3 + 1] = Math.round(g / n);
    palette[i * 3 + 2] = Math.round(b / n);
  });
  return palette;
}

/**
 * Palette index of every pixel: the nearest of the first `colors` palette colors (colors
 * cached at 5 bits per channel).
 */
export function mapToPalette(
  rgba: Uint8ClampedArray,
  palette: Uint8Array,
  colors = 256,
): Uint8Array {
  const pixels = rgba.length / 4;
  const out = new Uint8Array(pixels);
  const cache = new Int16Array(32768).fill(-1);
  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let index = cache[key]!;
    if (index < 0) {
      let best = Infinity;
      for (let k = 0; k < colors; k++) {
        const dr = palette[k * 3]! - r;
        const dg = palette[k * 3 + 1]! - g;
        const db = palette[k * 3 + 2]! - b;
        // Weighted for how the eye sees differences.
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < best) {
          best = d;
          index = k;
        }
      }
      cache[key] = index;
    }
    out[p] = index;
  }
  return out;
}

// ─── LZW ─────────────────────────────────────────────────────────────────────

const MIN_CODE_SIZE = 8;

/**
 * Code for "prefix followed by index" (-1 = none yet). Shared by every frame: only the
 * entries used are cleared again, which is far quicker than clearing all 2 MB each time
 * the table fills up.
 */
const lzwTable = new Int16Array(4096 * 256).fill(-1);
const lzwUsed = new Int32Array(4096);

/** GIF's LZW compression of 8-bit indices, written as length-prefixed sub-blocks. */
function writeLzw(out: Bytes, indices: Uint8Array): void {
  const clearCode = 1 << MIN_CODE_SIZE;
  const endCode = clearCode + 1;
  const table = lzwTable;
  let used = 0;
  const reset = () => {
    for (let j = 0; j < used; j++) table[lzwUsed[j]!] = -1;
    used = 0;
  };
  let codeSize = MIN_CODE_SIZE + 1;
  let nextCode = endCode + 1;

  const block = new Uint8Array(255);
  let blockLength = 0;
  let bits = 0;
  let bitCount = 0;
  const flushByte = (b: number) => {
    block[blockLength++] = b;
    if (blockLength === 255) {
      out.byte(255);
      out.bytes(block);
      blockLength = 0;
    }
  };
  const emit = (code: number) => {
    bits |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      flushByte(bits & 0xff);
      bits >>>= 8;
      bitCount -= 8;
    }
  };

  out.byte(MIN_CODE_SIZE);
  emit(clearCode);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]!;
    const key = prefix * 256 + k;
    const code = table[key]!;
    if (code >= 0) {
      prefix = code;
      continue;
    }
    emit(prefix);
    if (nextCode === 4096) {
      // Table full: start over.
      emit(clearCode);
      reset();
      codeSize = MIN_CODE_SIZE + 1;
      nextCode = endCode + 1;
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      table[key] = nextCode++;
      lzwUsed[used++] = key;
    }
    prefix = k;
  }
  reset();
  emit(prefix);
  emit(endCode);
  if (bitCount > 0) flushByte(bits & 0xff);
  if (blockLength > 0) {
    out.byte(blockLength);
    out.bytes(block.subarray(0, blockLength));
  }
  out.byte(0); // end of image data
}

// ─── File ────────────────────────────────────────────────────────────────────

export class GifEncoder {
  private out = new Bytes();
  /** The picture on screen after the last frame (r, g, b per pixel). */
  private shown: Uint8Array | null = null;

  constructor(
    private width: number,
    private height: number,
    /** Store only what changed between frames (off: every frame whole). */
    private onlyChanges = true,
  ) {
    const out = this.out;
    out.text('GIF89a');
    out.word(width);
    out.word(height);
    out.byte(0x70); // no global color table, 8-bit color resolution
    out.byte(0); // background color index
    out.byte(0); // pixel aspect ratio
    // Loop forever (NETSCAPE2.0 extension).
    out.bytes([0x21, 0xff, 0x0b]);
    out.text('NETSCAPE2.0');
    out.bytes([0x03, 0x01, 0x00, 0x00, 0x00]);
  }

  /** Bytes written so far (to estimate a GIF's size from a few frames). */
  get byteLength(): number {
    return this.out.length;
  }

  /** Adds an RGBA frame shown for `delay` hundredths of a second. */
  addFrame(rgba: Uint8ClampedArray, delay: number): void {
    // One palette entry is kept free for "unchanged" pixels.
    const colors = this.onlyChanges ? 255 : 256;
    const palette = buildPalette(rgba, colors);
    const indices = mapToPalette(rgba, palette, colors);
    const skipped = this.onlyChanges ? this.skipUnchanged(indices, palette) : false;
    const out = this.out;
    // Graphic control: delay; frames stay on screen under the next one (disposal 1), whose
    // transparent pixels let them show through.
    out.bytes([0x21, 0xf9, 0x04, (1 << 2) | (skipped ? 1 : 0)]);
    out.word(Math.max(2, Math.round(delay)));
    out.bytes([skipped ? TRANSPARENT : 0x00, 0x00]);
    // Image descriptor with a 256-color local palette.
    out.byte(0x2c);
    out.word(0);
    out.word(0);
    out.word(this.width);
    out.word(this.height);
    out.byte(0x87);
    out.bytes(palette);
    writeLzw(out, indices);
  }

  /**
   * Marks pixels that would look the same as what's on screen as transparent, and keeps
   * track of what the screen shows. Returns true if any pixel was skipped.
   */
  private skipUnchanged(indices: Uint8Array, palette: Uint8Array): boolean {
    let shown = this.shown;
    if (!shown) {
      shown = this.shown = new Uint8Array(indices.length * 3);
      for (let p = 0; p < indices.length; p++) {
        const c = indices[p]! * 3;
        shown[p * 3] = palette[c]!;
        shown[p * 3 + 1] = palette[c + 1]!;
        shown[p * 3 + 2] = palette[c + 2]!;
      }
      return false;
    }
    let skipped = false;
    for (let p = 0; p < indices.length; p++) {
      const c = indices[p]! * 3;
      const s = p * 3;
      const r = palette[c]!;
      const g = palette[c + 1]!;
      const b = palette[c + 2]!;
      if (
        Math.abs(r - shown[s]!) + Math.abs(g - shown[s + 1]!) + Math.abs(b - shown[s + 2]!) <=
        SAME_COLOR
      ) {
        indices[p] = TRANSPARENT;
        skipped = true;
      } else {
        shown[s] = r;
        shown[s + 1] = g;
        shown[s + 2] = b;
      }
    }
    return skipped;
  }

  finish(): Blob {
    this.out.byte(0x3b);
    const bytes = this.out.result();
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
  }
}
