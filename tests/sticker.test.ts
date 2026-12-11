import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  loudness,
  loopFrames,
  MOTIONS,
  MOTION_SECONDS,
  pictureBox,
  poseAt,
  solidBounds,
  SOUND_MOTIONS,
  START_LOOK,
  STICKER_SIDE,
  wrapWords,
} from '@/utils/sticker';
import { pictureAt, roundSeconds } from '@/utils/stickerExport';
import { animatedWebp, webpFrameData } from '@/utils/webpAnim';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const ascii = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
const u32 = (b: Uint8Array, at: number) =>
  new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at, true);
const u24 = (b: Uint8Array, at: number) => b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16);

/** Top-level chunks of a WebP file: id, where its data starts, its size. */
function chunks(file: Uint8Array) {
  const list: { id: string; at: number; size: number }[] = [];
  for (let at = 12; at + 8 <= file.length;) {
    const size = u32(file, at + 4);
    list.push({ id: ascii(file, at), at: at + 8, size });
    at += 8 + size + (size & 1);
  }
  return list;
}

describe('still WebP frames', () => {
  it('keeps the ALPH and VP8 chunks of a see-through picture, and drops the rest', () => {
    const data = webpFrameData(fixture('alpha.webp'));
    expect(data.alpha).toBe(true);
    expect(ascii(data.chunks, 0)).toBe('ALPH');
    expect(ascii(data.chunks, 8 + u32(data.chunks, 4) + (u32(data.chunks, 4) & 1))).toBe('VP8 ');
  });

  it('reads a plain picture and drops EXIF', () => {
    const plain = webpFrameData(fixture('opaque.webp'));
    expect(plain.alpha).toBe(false);
    expect(ascii(plain.chunks, 0)).toBe('VP8 ');
    const withExif = webpFrameData(fixture('gps.webp'));
    expect(new TextDecoder('latin1').decode(withExif.chunks)).not.toContain('EXIF');
  });

  it('refuses something that is not a WebP', () => {
    expect(() => webpFrameData(fixture('plain.jpg'))).toThrow('Not a WebP');
  });
});

describe('animated WebP', () => {
  const frames = [
    { webp: fixture('alpha.webp'), ms: 66.7 },
    { webp: fixture('opaque.webp'), ms: 100 },
  ];
  const file = animatedWebp(frames, 8, 6);

  it('is a RIFF file of the right length with VP8X, ANIM and one ANMF per frame', () => {
    expect(ascii(file, 0)).toBe('RIFF');
    expect(ascii(file, 8)).toBe('WEBP');
    expect(u32(file, 4)).toBe(file.length - 8);
    const list = chunks(file);
    expect(list.map((c) => c.id)).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF']);
    const end = list.at(-1)!;
    expect(end.at + end.size + (end.size & 1)).toBe(file.length);
  });

  it('says it moves, has see-through parts, its size, and loops for ever', () => {
    const [vp8x, anim] = chunks(file);
    expect(file[vp8x!.at]! & 0x02).toBe(0x02);
    expect(file[vp8x!.at]! & 0x10).toBe(0x10);
    expect(u24(file, vp8x!.at + 4) + 1).toBe(8);
    expect(u24(file, vp8x!.at + 7) + 1).toBe(6);
    expect(file[anim!.at + 4]! | (file[anim!.at + 5]! << 8)).toBe(0);
  });

  it('gives each frame its length, full size, and no blending', () => {
    const frameChunks = chunks(file).filter((c) => c.id === 'ANMF');
    expect(frameChunks.map((c) => u24(file, c.at + 12))).toEqual([67, 100]);
    for (const c of frameChunks) {
      expect(u24(file, c.at + 6) + 1).toBe(8);
      expect(u24(file, c.at + 9) + 1).toBe(6);
      expect(file[c.at + 15]).toBe(0x02);
    }
    expect(ascii(file, frameChunks[0]!.at + 16)).toBe('ALPH');
    expect(ascii(file, frameChunks[1]!.at + 16)).toBe('VP8 ');
  });

  it('needs at least one frame', () => {
    expect(() => animatedWebp([], 8, 6)).toThrow();
  });
});

describe('sticker movement', () => {
  it('starts and ends every movement at the same place, so it loops smoothly', () => {
    for (const { value } of MOTIONS) {
      const length = MOTION_SECONDS[value];
      const a = poseAt(value, 0);
      const b = poseAt(value, length - 1e-6);
      expect(b.dx).toBeCloseTo(a.dx, 3);
      expect(b.dy).toBeCloseTo(a.dy, 3);
      expect(b.rotate).toBeCloseTo(a.rotate, 2);
      expect(b.scale).toBeCloseTo(a.scale, 2);
      // The next round repeats the first.
      const later = poseAt(value, length * 2.3);
      const first = poseAt(value, length * 0.3);
      for (const key of ['dx', 'dy', 'rotate', 'scale'] as const) {
        expect(later[key]).toBeCloseTo(first[key], 6);
      }
    }
  });

  it('actually moves, and stays near the middle', () => {
    for (const { value } of MOTIONS.filter(
      (m) => m.value !== 'none' && !SOUND_MOTIONS.has(m.value),
    )) {
      const poses = Array.from({ length: 40 }, (_, i) =>
        poseAt(value, (i / 40) * MOTION_SECONDS[value]),
      );
      const changes = poses.some(
        (p) => p.dx !== 0 || p.dy !== 0 || p.rotate !== 0 || Math.abs(p.scale - 1) > 0.01,
      );
      expect(changes).toBe(true);
      for (const p of poses) {
        expect(Math.abs(p.dx)).toBeLessThan(0.1);
        expect(Math.abs(p.dy)).toBeLessThan(0.1);
        expect(p.scale).toBeLessThan(1.25);
      }
    }
  });

  it('splits one round into frames', () => {
    expect(loopFrames('bounce', 15)).toEqual({ count: 12, ms: (0.8 * 1000) / 12 });
    expect(loopFrames('none', 15).count).toBe(15);
  });
});

describe('sticker layout', () => {
  it('fits the picture inside the square with room for the outline', () => {
    for (const ratio of [0.3, 1, 3]) {
      for (const caption of ['', 'NANI?!']) {
        const look = { ...START_LOOK, caption, outline: 0.04 };
        const box = pictureBox(ratio, STICKER_SIDE, look);
        const t = look.outline * STICKER_SIDE;
        expect(box.w / box.h).toBeCloseTo(ratio, 5);
        expect(box.x - t).toBeGreaterThanOrEqual(0);
        expect(box.y - t).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w + t).toBeLessThanOrEqual(STICKER_SIDE);
        expect(box.y + box.h + t).toBeLessThanOrEqual(STICKER_SIDE);
      }
    }
  });

  it('moves the picture away from the caption', () => {
    const top = pictureBox(1, 512, { ...START_LOOK, caption: 'Hi', captionAt: 'top' });
    const bottom = pictureBox(1, 512, { ...START_LOOK, caption: 'Hi', captionAt: 'bottom' });
    expect(top.y).toBeGreaterThan(bottom.y);
  });

  it('finds the solid part of a picture', () => {
    const solid = (x: number, y: number) => (x >= 3 && x <= 5 && y >= 2 && y <= 7 ? 255 : 0);
    expect(solidBounds(solid, 10, 10)).toEqual({ x: 3, y: 2, w: 3, h: 6 });
    expect(solidBounds(() => 0, 10, 10)).toBeNull();
  });
});

describe('video moment stickers', () => {
  const frames = ['a', 'b', 'c', 'd'];
  it('shows each frame for its share of a second, then starts over', () => {
    expect([0, 0.24, 0.25, 0.5, 0.99, 1, 1.3].map((t) => pictureAt(frames, 4, t))).toEqual([
      'a',
      'a',
      'b',
      'c',
      'd',
      'a',
      'b',
    ]);
  });

  it('plays the whole moment as one round, or one round of the movement', () => {
    const fake = {} as HTMLCanvasElement;
    const look = { ...START_LOOK, motion: 'bounce' as const };
    expect(roundSeconds({ pictures: [fake, fake, fake], ratio: 1, fps: 12 }, look)).toBe(0.25);
    expect(roundSeconds({ pictures: [fake], ratio: 1, fps: 1 }, look)).toBe(0.8);
  });
});

describe('talking stickers', () => {
  it('stays shut when silent and opens with the sound', () => {
    expect(poseAt('talk', 0.3, 0).squash).toBe(0);
    const open = poseAt('talk', 0.3, 0.8);
    expect(open.squash).toBeCloseTo(0.8);
    expect(open.dy).toBeLessThan(0);
    expect(poseAt('talk', 0.3, 5).squash).toBe(1);
  });

  it('follows the loudness of the sound, rising fast and falling slower', () => {
    const rate = 1000;
    const fps = 10;
    // Silence, a loud bit, then silence: 100 samples per frame.
    const data = new Float32Array(1000);
    for (let i = 300; i < 500; i++) data[i] = Math.sin(i) * 0.8;
    const levels = loudness([data], rate, fps, 10);
    expect(levels).toHaveLength(10);
    expect(levels[0]).toBe(0);
    expect(levels[3]).toBeGreaterThan(0.9);
    expect(levels[4]).toBeGreaterThan(0.9);
    // After the sound stops it closes over a few frames, not all at once.
    expect(levels[5]).toBeGreaterThan(0.2);
    expect(levels[5]).toBeLessThan(levels[4]!);
    expect(levels[9]).toBeLessThan(0.1);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  });

  it('gives silence as all zeros', () => {
    expect(loudness([new Float32Array(500)], 1000, 10, 5)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('captions in bubbles', () => {
  it('wraps words into lines that fit', () => {
    const measure = (line: string) => line.length * 10;
    expect(wrapWords('I am the bone of my sword', 80, measure)).toEqual([
      'I am the',
      'bone of',
      'my sword',
    ]);
    // One long word stays whole on its own line.
    expect(wrapWords('Supercalifragilistic', 50, measure)).toEqual(['Supercalifragilistic']);
    expect(wrapWords('  ', 50, measure)).toEqual([]);
  });

  it('puts the picture under the bubble', () => {
    const look = { ...START_LOOK, caption: 'Hi!', captionStyle: 'speech' as const };
    const box = pictureBox(1, STICKER_SIDE, look);
    expect(box.y).toBeGreaterThanOrEqual(STICKER_SIDE * 0.36);
    expect(box.y + box.h).toBeLessThanOrEqual(STICKER_SIDE);
    // Without words there's no bubble, and the picture gets the whole square.
    const empty = pictureBox(1, STICKER_SIDE, { ...look, caption: '' });
    expect(empty.h).toBeGreaterThan(box.h);
  });
});
