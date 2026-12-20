import { describe, expect, it } from 'vitest';
import { placePostReel } from '@/utils/postReel';

// A card with a 16:9 video is about as tall as it is wide.
const card = (width: number) => width * 0.95;

describe('placePostReel', () => {
  it('keeps a reel’s headline and card clear of what Reels covers, apart', () => {
    const h = 1920;
    const p = placePostReel(h, card, true);
    const cardTop = p.cardY * h - card(p.cardWidth) / 2;
    const cardBottom = p.cardY * h + card(p.cardWidth) / 2;
    const headlineBottom = p.headlineY! * h + (p.headlineSize * 1.15) / 2;
    expect(p.headlineY! * h - (p.headlineSize * 1.15) / 2).toBeGreaterThanOrEqual(h * 0.12);
    expect(cardBottom).toBeLessThanOrEqual(h * 0.8 + 0.5);
    expect(headlineBottom).toBeLessThanOrEqual(cardTop);
  });

  it('shrinks the card to fit a square with a headline', () => {
    const h = 1080;
    const p = placePostReel(h, card, true);
    expect(p.cardWidth).toBeLessThan(960);
    const cardBottom = p.cardY * h + card(p.cardWidth) / 2;
    expect(cardBottom).toBeLessThanOrEqual(h - 48 + 0.5);
    expect(p.headlineY! * h - (p.headlineSize * 1.15) / 2).toBeGreaterThanOrEqual(48 - 0.5);
  });

  it('centres the card alone and keeps it full size when it fits', () => {
    const p = placePostReel(1920, (w) => w * 0.5, false);
    expect(p.headlineY).toBeNull();
    expect(p.cardWidth).toBe(990);
    // In the middle of the uncovered part (12% to 80%).
    expect(p.cardY).toBeCloseTo((0.12 + 0.8) / 2, 5);
  });
});
