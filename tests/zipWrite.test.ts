import { describe, expect, it } from 'vitest';
import { crc32, makeZip } from '@/utils/zipWrite';

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

describe('zip files', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  const files = [
    { name: 'sticker-01.webp', data: new Uint8Array([1, 2, 3, 4, 5]) },
    { name: 'tray.png', data: new Uint8Array([9, 8, 7]) },
    { name: 'ステッカー.webp', data: new Uint8Array(0) },
  ];
  const zip = makeZip(files, new Date(2026, 11, 11, 13, 30, 20));
  const v = view(zip);

  it('ends with a directory that lists every file where it really is', () => {
    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(3);
    const size = v.getUint32(end + 12, true);
    let at = v.getUint32(end + 16, true);
    expect(at + size).toBe(end);
    const decoder = new TextDecoder();
    for (const file of files) {
      expect(v.getUint32(at, true)).toBe(0x02014b50);
      expect(v.getUint16(at + 8, true) & 0x0800).toBe(0x0800);
      const nameLength = v.getUint16(at + 28, true);
      expect(decoder.decode(zip.subarray(at + 46, at + 46 + nameLength))).toBe(file.name);
      expect(v.getUint32(at + 16, true)).toBe(crc32(file.data));
      const local = v.getUint32(at + 42, true);
      expect(v.getUint32(local, true)).toBe(0x04034b50);
      expect(v.getUint16(local + 8, true)).toBe(0);
      const dataAt = local + 30 + v.getUint16(local + 26, true);
      expect(Array.from(zip.subarray(dataAt, dataAt + file.data.length))).toEqual(
        Array.from(file.data),
      );
      at += 46 + nameLength;
    }
  });

  it('stamps the date and time', () => {
    const time = v.getUint16(10, true);
    const date = v.getUint16(12, true);
    expect([time >> 11, (time >> 5) & 63, (time & 31) * 2]).toEqual([13, 30, 20]);
    expect([(date >> 9) + 1980, (date >> 5) & 15, date & 31]).toEqual([2026, 12, 11]);
  });
});
