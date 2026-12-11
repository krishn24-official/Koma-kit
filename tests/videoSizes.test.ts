import { describe, expect, it } from 'vitest';
import { frameRatio } from '@/utils/flipbook';
import { mangaVideoSize } from '@/utils/mangaVideo';
import {
  matchingShape,
  orderedShapes,
  overallProgress,
  shapeFileName,
  VIDEO_SHAPES,
} from '@/utils/videoSizes';

describe('video sizes', () => {
  it('lists the four shapes platforms use, each with where it fits', () => {
    expect(VIDEO_SHAPES.map((s) => s.value)).toEqual(['9:16', '16:9', '1:1', '4:5']);
    expect(VIDEO_SHAPES.find((s) => s.value === '9:16')!.places).toMatch(/Shorts.*Reels/);
    expect(VIDEO_SHAPES.find((s) => s.value === '16:9')!.places).toMatch(/YouTube/);
  });

  it('keeps picks in a fixed order, without repeats, never empty', () => {
    expect(orderedShapes(['1:1', '9:16', '1:1'], '9:16')).toEqual(['9:16', '1:1']);
    expect(orderedShapes(['16:9', 'as-is'], 'as-is')).toEqual(['as-is', '16:9']);
    expect(orderedShapes([], '4:5')).toEqual(['4:5']);
  });

  it('names each file after its shape', () => {
    expect(shapeFileName('box-office', '9:16', 'mp4')).toBe('box-office-9x16.mp4');
    expect(shapeFileName('box-office', '4:5', 'gif')).toBe('box-office-4x5.gif');
  });

  it('knows which standard shape a design is', () => {
    expect(matchingShape(1080, 1920)).toBe('9:16');
    expect(matchingShape(1920, 1080)).toBe('16:9');
    expect(matchingShape(1080, 1350)).toBe('4:5');
    expect(matchingShape(1500, 500)).toBeNull();
  });

  it('adds up progress over several videos', () => {
    expect(overallProgress(0, 0.5, 2)).toBe(0.25);
    expect(overallProgress(1, 1, 2)).toBe(1);
    expect(overallProgress(2, 0, 3)).toBeCloseTo(2 / 3);
  });

  it('makes manga and flipbook frames in every shape, including 4:5', () => {
    expect(mangaVideoSize('4:5', 1080)).toEqual({ width: 1080, height: 1350 });
    expect(mangaVideoSize('16:9', 1080)).toEqual({ width: 1920, height: 1080 });
    expect(frameRatio('4:5', 0.7)).toBeCloseTo(0.8);
  });
});
