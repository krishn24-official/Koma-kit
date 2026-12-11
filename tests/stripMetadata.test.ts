import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  stripJpeg,
  stripMetadata,
  stripPng,
  stripVideoLocation,
  stripWebp,
} from '@/utils/stripMetadata';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

/** An EXIF Orientation = 6 entry (big-endian), as the cleaner writes it. */
const ORIENTATION_6 = '\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06';

/** The JPEG's picture data: from the first start-of-scan marker to the end. */
const scan = (bytes: Uint8Array) => text(bytes).slice(text(bytes).indexOf('\xff\xda'));

describe('stripJpeg', () => {
  const original = fixture('gps.jpg');
  const clean = stripJpeg(original)!;

  it('leaves out the camera, GPS and comment', () => {
    expect(text(original)).toContain('SecretPhoneMaker');
    for (const secret of ['SecretPhoneMaker', 'SecretModel', 'SecretComment']) {
      expect(text(clean)).not.toContain(secret);
    }
    expect(clean.length).toBeLessThan(original.length);
  });

  it('keeps the rotation, the colour profile and the picture data as they were', () => {
    // A tiny EXIF block with only Orientation = 6.
    expect(text(clean)).toContain('Exif\0\0MM\0*');
    expect(text(clean)).toContain(ORIENTATION_6);
    expect(text(clean)).toContain('ICC_PROFILE');
    expect(scan(clean)).toBe(scan(original));
  });

  it('drops data after the end of the picture (motion-photo clips)', () => {
    const withTrailer = new Uint8Array([...original, ...Buffer.from('MotionPhoto_Data secret')]);
    const result = stripJpeg(withTrailer)!;
    expect(text(result)).not.toContain('MotionPhoto_Data');
    expect(result[result.length - 2]).toBe(0xff);
    expect(result[result.length - 1]).toBe(0xd9);
  });

  it('returns null for a JPEG with no metadata, and for files that are not JPEGs', () => {
    expect(stripJpeg(fixture('plain.jpg'))).toBeNull();
    expect(stripJpeg(fixture('gps.png'))).toBeNull();
    expect(stripJpeg(new Uint8Array([0xff, 0xd8, 0x00]))).toBeNull();
  });
});

describe('stripPng and stripWebp', () => {
  it('leave out EXIF and text chunks of a PNG', () => {
    const clean = stripPng(fixture('gps.png'))!;
    expect(text(clean)).not.toContain('SecretPhoneMaker');
    expect(text(clean)).not.toContain('SecretText');
    expect(text(clean)).toContain('IDAT');
    expect(text(clean)).toContain(ORIENTATION_6); // the rotation stays
    expect(text(clean).endsWith('IEND\xaeB`\x82')).toBe(true);
  });

  it('leave out the EXIF chunk of a WebP and fix its header', () => {
    const original = fixture('gps.webp');
    const clean = stripWebp(original)!;
    expect(text(clean)).not.toContain('SecretPhoneMaker');
    expect(text(clean)).toContain(ORIENTATION_6); // the rotation stays
    const view = new DataView(clean.buffer, clean.byteOffset);
    expect(view.getUint32(4, true)).toBe(clean.length - 8); // RIFF size
    const vp8x = text(clean).indexOf('VP8X');
    if (vp8x >= 0) expect(clean[vp8x + 8]! & 0x0c).toBe(0x08); // EXIF (rotation) only, no XMP
  });
});

/** An MP4-like file: ftyp, mdat, then moov holding udta/©xyz with a position. */
function clip(position: string): Blob {
  const box = (type: string, body: Uint8Array) => {
    const out = Buffer.alloc(8 + body.length);
    out.writeUInt32BE(out.length, 0);
    out.write(type, 4, 'latin1');
    Buffer.from(body).copy(out, 8);
    return out;
  };
  const xyz = box(
    '\xa9xyz',
    Buffer.concat([Buffer.from([0, 18, 0x15, 0xc7]), Buffer.from(position)]),
  );
  const moov = box('moov', box('udta', xyz));
  return new Blob([box('ftyp', Buffer.from('isom')), box('mdat', Buffer.alloc(64, 7)), moov], {
    type: 'video/mp4',
  });
}

describe('stripVideoLocation', () => {
  it('replaces the GPS position with zeros, keeping every size', async () => {
    const original = clip('+37.7749-122.4194/');
    const clean = (await stripVideoLocation(original))!;
    expect(clean.size).toBe(original.size);
    const bytes = text(new Uint8Array(await clean.arrayBuffer()));
    expect(bytes).toContain('+00.0000-000.0000/');
    expect(bytes).not.toContain('37.7749');
  });

  it('handles the iPhone form with height', async () => {
    const clean = (await stripVideoLocation(clip('+37.7858-122.4064+005.000/')))!;
    expect(text(new Uint8Array(await clean.arrayBuffer()))).toContain('+00.0000-000.0000+000.000/');
  });

  it('returns null when there is no position', async () => {
    expect(await stripVideoLocation(clip('no position here'))).toBeNull();
  });
});

describe('stripMetadata', () => {
  it('keeps the name and type of the file', async () => {
    const file = new File([fixture('gps.jpg')], 'holiday.jpg', { type: 'image/jpeg' });
    const clean = await stripMetadata(file);
    expect(clean.name).toBe('holiday.jpg');
    expect(clean.type).toBe('image/jpeg');
    expect(text(new Uint8Array(await clean.arrayBuffer()))).not.toContain('SecretModel');
  });

  it('gives back other files untouched', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    expect(await stripMetadata(file)).toBe(file);
    const broken = new File([new Uint8Array([0xff, 0xd8, 1, 2])], 'x.jpg', { type: 'image/jpeg' });
    expect(await stripMetadata(broken)).toBe(broken);
  });
});
