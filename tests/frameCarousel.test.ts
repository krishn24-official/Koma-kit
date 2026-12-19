import { describe, expect, it } from 'vitest';
import { carouselSplit, slideShapeFor } from '@/store/frameCarousel';

describe('frame carousel', () => {
  it('picks the slide that crops the frame the least', () => {
    expect(slideShapeFor(1920, 1080)).toBe('1:1');
    expect(slideShapeFor(1080, 1080)).toBe('1:1');
    expect(slideShapeFor(1080, 1350)).toBe('4:5');
    expect(slideShapeFor(1080, 1920)).toBe('3:4');
  });

  it('needs two frames and stops at twenty slides', () => {
    expect(carouselSplit(1, 1920, 1080)).toBeNull();
    expect(carouselSplit(3, 1920, 1080)).toEqual({
      platform: 'instagram',
      slides: 3,
      shape: '1:1',
    });
    expect(carouselSplit(14, 800, 1000)?.slides).toBe(14);
    expect(carouselSplit(25, 800, 1000)?.slides).toBe(20);
    expect(carouselSplit(25, 800, 1000)?.shape).toBe('4:5');
    expect(carouselSplit(3, 1920, 1080, '3:4')?.shape).toBe('3:4');
  });
});
