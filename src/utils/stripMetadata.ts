/**
 * Takes location and other camera details out of photos and clips as they're added, so
 * what is kept in this browser (autosave, My templates) and put in .komakit files holds
 * none. Pictures aren't re-encoded: only the metadata parts of the file are left out,
 * so quality is the same. A photo's rotation is kept.
 *
 * JPEG: EXIF, XMP, IPTC, comments and data after the picture (e.g. motion-photo clips)
 *       go; the rotation is written back in a tiny EXIF block.
 * PNG:  eXIf and text chunks go.
 * WebP: EXIF and XMP chunks go.
 * MP4/MOV: GPS positions (ISO 6709 text, as phones write) are replaced with zeros.
 */

/** Files bigger than this are kept as they are (reading them costs too much memory). */
const MAX_PICTURE_BYTES = 80 * 1024 * 1024;
/** The movie header (moov) of a clip is read up to this size. */
const MAX_MOOV_BYTES = 64 * 1024 * 1024;

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

// ── JPEG ──────────────────────────────────────────────────────────────────

/** The orientation (1–8) in EXIF data (TIFF, with or without "Exif\0\0" before it), or 1. */
function orientationIn(exif: Uint8Array): number {
  const data = ascii(exif, 0, 6) === 'Exif\0\0' ? exif.subarray(6) : exif;
  if (data.length < 8) return 1;
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  const little = ascii(data, 0, 2) === 'II';
  if (!little && ascii(data, 0, 2) !== 'MM') return 1;
  try {
    const ifd = view.getUint32(4, little);
    const count = view.getUint16(ifd, little);
    for (let i = 0; i < count; i++) {
      const at = ifd + 2 + i * 12;
      if (view.getUint16(at, little) === 0x0112) {
        const value = view.getUint16(at + 8, little);
        return value >= 1 && value <= 8 ? value : 1;
      }
    }
  } catch {
    // A broken EXIF block: no rotation.
  }
  return 1;
}

/** EXIF data (TIFF) holding only the orientation. */
function orientationExif(orientation: number): Uint8Array {
  // prettier-ignore
  return new Uint8Array([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF, first IFD at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // Orientation
    0x00, 0x00, 0x00, 0x00, // no next IFD
  ]);
}

/** A tiny JPEG APP1 segment holding only the orientation. */
const orientationSegment = (orientation: number) =>
  concat([
    new Uint8Array([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]), // APP1, 34, "Exif\0\0"
    orientationExif(orientation),
  ]);

/** Segments that hold metadata, by their marker and how their data starts. */
function isMetadataSegment(marker: number, data: Uint8Array): boolean {
  if (marker === 0xe1 || marker === 0xed || marker === 0xfe) return true; // EXIF/XMP, IPTC, comment
  // APP2 holds the colour profile (kept) or multi-picture info pointing past the end (not).
  if (marker === 0xe2) return ascii(data, 0, 4) === 'MPF\0';
  return false;
}

/** A JPEG without its metadata, or null when it has none (or can't be read). */
export function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let orientation = 1;
  let changed = false;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1]!;
    if (marker === 0xff) {
      at++; // fill byte
      continue;
    }
    if (marker === 0xda) break; // start of the picture data
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) return null;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    const data = bytes.subarray(at + 4, end);
    if (isMetadataSegment(marker, data)) {
      if (marker === 0xe1 && orientation === 1) orientation = orientationIn(data);
      changed = true;
    } else {
      parts.push(bytes.subarray(at, end));
    }
    at = end;
  }
  if (at + 4 > bytes.length) return null;
  // The picture data runs to the end marker; anything after it is extra (motion photos).
  let end = bytes.length;
  for (let i = at + 2; i + 1 < bytes.length; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      end = i + 2;
      break;
    }
  }
  if (end < bytes.length) changed = true;
  if (!changed) return null;
  if (orientation !== 1) parts.splice(1, 0, orientationSegment(orientation));
  parts.push(bytes.subarray(at, end));
  return concat(parts);
}

// ── PNG ───────────────────────────────────────────────────────────────────

const PNG_METADATA = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

let crcTable: Uint32Array | undefined;
function crc32(bytes: Uint8Array): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const b of bytes) crc = crcTable[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A PNG chunk (length, type, data, CRC). */
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function stripPng(bytes: Uint8Array): Uint8Array | null {
  if (ascii(bytes, 1, 3) !== 'PNG' || bytes[0] !== 0x89) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let changed = false;
  let orientation = 1;
  let firstData = -1;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    const type = ascii(bytes, at + 4, 4);
    if (PNG_METADATA.has(type)) {
      if (type === 'eXIf') orientation = orientationIn(bytes.subarray(at + 8, at + 8 + length));
      changed = true;
    } else {
      if (type === 'IDAT' && firstData < 0) firstData = parts.length;
      parts.push(bytes.subarray(at, end));
    }
    at = end;
    if (type === 'IEND') break;
  }
  if (!changed) return null;
  // The rotation stays, in its own small eXIf chunk (before the picture data).
  if (orientation !== 1 && firstData > 0) {
    parts.splice(firstData, 0, pngChunk('eXIf', orientationExif(orientation)));
  }
  return concat(parts);
}

// ── WebP ──────────────────────────────────────────────────────────────────

export function stripWebp(bytes: Uint8Array): Uint8Array | null {
  if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let changed = false;
  let orientation = 1;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const type = ascii(bytes, at, 4);
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size + (size % 2);
    if (at + 8 + size > bytes.length) return null;
    if (type === 'EXIF' || type === 'XMP ') {
      if (type === 'EXIF') orientation = orientationIn(bytes.subarray(at + 8, at + 8 + size));
      changed = true;
    } else parts.push(bytes.subarray(at, Math.min(end, bytes.length)));
    at = end;
  }
  if (!changed) return null;
  // The rotation stays, in its own small EXIF chunk (it goes after the picture data).
  const keepRotation = orientation !== 1;
  if (keepRotation) {
    const exif = orientationExif(orientation);
    const head = new Uint8Array(8);
    head.set([0x45, 0x58, 0x49, 0x46]); // "EXIF"
    new DataView(head.buffer).setUint32(4, exif.length, true);
    parts.push(head, exif);
  }
  const body = concat(parts);
  // The extended header says which extra chunks follow: XMP no longer, EXIF only for the rotation.
  if (ascii(body, 0, 4) === 'VP8X') body[8] = body[8]! & (keepRotation ? ~0x04 : ~0x0c);
  const out = new Uint8Array(12 + body.length);
  out.set(bytes.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, 4 + body.length, true);
  out.set(body, 12);
  return out;
}

// ── MP4 / MOV ─────────────────────────────────────────────────────────────

/** "+37.7749-122.4194+010.000/" and the like (ISO 6709), as phones store where a clip was made. */
const ISO6709 = /[+-]\d{2}(?:\.\d+)?[+-]\d{3}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?(?:CRS[\w:]*)?\//g;

/** Where the movie header box is: [start, end) in the file, or null. */
async function findMoov(file: Blob): Promise<[number, number] | null> {
  let at = 0;
  while (at + 8 <= file.size) {
    const head = new Uint8Array(await file.slice(at, at + 16).arrayBuffer());
    const view = new DataView(head.buffer);
    let size = view.getUint32(0);
    const type = ascii(head, 4, 4);
    if (size === 1 && head.length >= 16) size = Number(view.getBigUint64(8));
    else if (size === 0) size = file.size - at;
    if (size < 8) return null;
    if (type === 'moov') return [at, Math.min(file.size, at + size)];
    at += size;
  }
  return null;
}

/**
 * The clip with its GPS position (in the movie header) replaced by zeros, or null when
 * it has none. Sizes don't change, so the rest of the file is used as it is.
 */
export async function stripVideoLocation(file: Blob): Promise<Blob | null> {
  const moov = await findMoov(file).catch(() => null);
  if (!moov || moov[1] - moov[0] > MAX_MOOV_BYTES) return null;
  const bytes = new Uint8Array(await file.slice(moov[0], moov[1]).arrayBuffer());
  // Latin-1 keeps one character per byte, so positions in the text are positions in bytes.
  const text = new TextDecoder('latin1').decode(bytes);
  let changed = false;
  for (const match of text.matchAll(ISO6709)) {
    for (let i = 0; i < match[0].length; i++) {
      const at = match.index + i;
      if (bytes[at]! >= 0x31 && bytes[at]! <= 0x39) bytes[at] = 0x30; // digits 1–9 → 0
    }
    changed = true;
  }
  if (!changed) return null;
  return new Blob([file.slice(0, moov[0]), bytes as BlobPart, file.slice(moov[1])], {
    type: file.type,
  });
}

// ── Files ─────────────────────────────────────────────────────────────────

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const isVideo = (file: File) =>
  file.type.startsWith('video/') || /\.(mp4|m4v|mov|3gp)$/i.test(file.name);

/**
 * The file without location and camera details (same name, type and picture). Files it
 * can't read, or that have none, come back as they are.
 */
export async function stripMetadata(file: File): Promise<File> {
  try {
    if (isVideo(file)) {
      const clean = await stripVideoLocation(file);
      return clean
        ? new File([clean], file.name, { type: file.type, lastModified: file.lastModified })
        : file;
    }
    if (file.size > MAX_PICTURE_BYTES) return file;
    const strip =
      file.type === 'image/jpeg'
        ? stripJpeg
        : file.type === 'image/png'
          ? stripPng
          : file.type === 'image/webp'
            ? stripWebp
            : null;
    if (!strip) return file;
    const clean = strip(new Uint8Array(await file.arrayBuffer()));
    return clean
      ? new File([clean as BlobPart], file.name, {
          type: file.type,
          lastModified: file.lastModified,
        })
      : file;
  } catch {
    return file;
  }
}
