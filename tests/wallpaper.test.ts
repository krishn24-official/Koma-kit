import { describe, expect, it } from 'vitest';
import {
  clampSize,
  defaultPlacement,
  deviceScreenSize,
  deviceTaskbar,
  isPortraitScreen,
  lockScreenInsets,
  placementZoom,
  resizePlacement,
  wallpaperFileName,
  zoomPlacement,
} from '@/utils/wallpaper';

describe('wallpaper', () => {
  it('reads this screen in real pixels (Windows scaling included)', () => {
    // 1920 × 1080 laptop at 150%: the browser reports 1280 × 720.
    expect(deviceScreenSize({ width: 1280, height: 720 }, 1.5)).toEqual({
      width: 1920,
      height: 1080,
    });
    expect(deviceScreenSize({ width: 412, height: 915 }, 2.625)).toEqual({
      width: 1082,
      height: 2402,
    });
  });

  it('keeps typed sizes sensible', () => {
    expect(clampSize({ width: 0, height: Number.NaN })).toEqual({ width: 1, height: 1 });
    expect(clampSize({ width: 99999, height: 1080.4 })).toEqual({ width: 8192, height: 1080 });
  });

  it('names the file after the picture and the size', () => {
    expect(wallpaperFileName('one piece 1110.png', { width: 1920, height: 1080 })).toBe(
      'one piece 1110-wallpaper-1920x1080.png',
    );
  });
});

describe('wallpaper placement', () => {
  const start = { x: 0.2, y: 0.1, w: 0.6, h: 0.8 };

  it('stretches only the side that is dragged', () => {
    const left = resizePlacement(start, 'w', -0.1, 0.3);
    expect(left.x).toBeCloseTo(0.1);
    expect(left.w).toBeCloseTo(0.7);
    expect(left.y).toBe(0.1);
    expect(left.h).toBe(0.8);
    const right = resizePlacement(start, 'e', 0.1, 0);
    expect(right.x).toBe(0.2);
    expect(right.w).toBeCloseTo(0.7);
    const top = resizePlacement(start, 'n', 0, -0.1);
    expect(top.y).toBeCloseTo(0);
    expect(top.h).toBeCloseTo(0.9);
    expect(top.w).toBe(0.6);
  });

  it('keeps the shape from a corner, with the opposite corner still', () => {
    const p = resizePlacement(start, 'nw', -0.06, -0.08);
    expect(p.w / p.h).toBeCloseTo(start.w / start.h);
    expect(p.x + p.w).toBeCloseTo(0.8);
    expect(p.y + p.h).toBeCloseTo(0.9);
  });

  it('zooms around the centre and reports the zoom', () => {
    const p = zoomPlacement(start, 2);
    expect(p.x + p.w / 2).toBeCloseTo(0.5);
    expect(p.y + p.h / 2).toBeCloseTo(0.5);
    expect(placementZoom(p, start)).toBeCloseTo(2);
  });

  it('starts whole or filling, by the fit', () => {
    const page = { width: 1231, height: 1107 };
    const screen = { width: 1920, height: 1080 };
    const whole = defaultPlacement(page, screen, 'color');
    expect(whole.y).toBeCloseTo(0);
    expect(whole.h).toBeCloseTo(1);
    expect(whole.x).toBeGreaterThan(0);
    const fill = defaultPlacement(page, screen, 'fill');
    expect(fill.x).toBeCloseTo(0);
    expect(fill.w).toBeCloseTo(1);
    expect(fill.y).toBeLessThan(0);
  });
});

describe('wallpaper taskbar', () => {
  it('reads the taskbar from the part of the screen windows cannot use', () => {
    // 1920 × 1080 at 125%: 864 tall, windows get 826 (taskbar 38 → 48 real pixels).
    expect(deviceTaskbar({ height: 864, availHeight: 825.6 }, 1.25)).toBe(48);
    expect(deviceTaskbar({ height: 915, availHeight: 915 }, 2.6)).toBe(0);
    expect(deviceTaskbar({ height: 1080, availHeight: 500 }, 1)).toBe(0);
  });

  it('puts the whole picture above the taskbar', () => {
    const page = { width: 1231, height: 1107 };
    const screen = { width: 1920, height: 1080 };
    const p = defaultPlacement(page, screen, 'color', { top: 0, bottom: 48 });
    expect(p.y).toBeCloseTo(0);
    expect((p.y + p.h) * 1080).toBeCloseTo(1032);
  });
});

describe('wallpaper lock screen', () => {
  it('keeps a whole picture between the clock and the shortcuts', () => {
    const phone = { width: 1080, height: 2400 };
    const insets = lockScreenInsets(phone);
    // A tall page, so it would reach the top and bottom without the insets.
    const p = defaultPlacement({ width: 800, height: 2000 }, phone, 'color', insets);
    expect(p.y * 2400).toBeCloseTo(insets.top);
    expect((p.y + p.h) * 2400).toBeCloseTo(2400 - insets.bottom);
    expect(p.x).toBeGreaterThan(0);
  });

  it('treats only upright screens as phones', () => {
    expect(isPortraitScreen({ width: 1080, height: 2400 })).toBe(true);
    expect(isPortraitScreen({ width: 1920, height: 1080 })).toBe(false);
    expect(isPortraitScreen({ width: 1600, height: 1700 })).toBe(false);
  });
});
