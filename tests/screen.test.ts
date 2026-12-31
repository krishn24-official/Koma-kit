import { describe, expect, it } from 'vitest';
import {
  createDevice,
  createReaction,
  createScene,
  createScreen,
  reactionCorners,
  sceneFullCorners,
} from '@/constants/elements';
import { atlasLayout, firmUp, keptShare, maskPlan, maskTile } from '@/utils/reactionMask';
import { DEVICE_KINDS, DEVICE_SHAPES } from '@/utils/devices';
import type { ScreenElement } from '@/types';
import {
  deviceOf,
  growTriangle,
  isConvex,
  mapPoint,
  moveCorner,
  screenAspect,
  screenBounds,
  screenClipTiming,
  screenCrop,
  screenExtent,
  screenLayout,
  squareToQuad,
} from '@/utils/screen';
import { scaleElement } from '@/utils/elements';

type Corners = ScreenElement['corners'];

const tv: Corners = [
  { x: -200, y: -110 },
  { x: 180, y: -90 },
  { x: 190, y: 100 },
  { x: -210, y: 120 },
];

describe('squareToQuad', () => {
  it('puts the square corners exactly on the screen corners', () => {
    const m = squareToQuad(tv);
    const at = [mapPoint(m, 0, 0), mapPoint(m, 1, 0), mapPoint(m, 1, 1), mapPoint(m, 0, 1)];
    at.forEach((p, i) => {
      expect(p.x).toBeCloseTo(tv[i]!.x, 6);
      expect(p.y).toBeCloseTo(tv[i]!.y, 6);
    });
  });

  it('is a plain stretch for a rectangle', () => {
    const m = squareToQuad(createScreen(400).corners);
    expect(m.g).toBe(0);
    expect(m.h).toBe(0);
    expect(mapPoint(m, 0.5, 0.5).x).toBeCloseTo(0);
  });
});

describe('isConvex', () => {
  it('accepts a screen seen at an angle and refuses a folded one', () => {
    expect(isConvex(tv)).toBe(true);
    const folded = [...tv] as Corners;
    folded[2] = { x: -300, y: -200 };
    expect(isConvex(folded)).toBe(false);
  });
});

describe('moveCorner', () => {
  const design = { width: 1080, height: 1350 };

  it('moves one corner, keeps the others where they were, and re-centres', () => {
    const screen = createScreen(400);
    const patch = moveCorner(screen, 1, 100, 0, design)!;
    const moved = { ...screen, ...patch };
    const onCanvas = (s: ScreenElement, i: number) => ({
      x: s.x * design.width + s.corners[i]!.x,
      y: s.y * design.height + s.corners[i]!.y,
    });
    expect(onCanvas(moved, 0).x).toBeCloseTo(onCanvas(screen, 0).x);
    expect(onCanvas(moved, 1).x).toBeCloseTo(onCanvas(screen, 1).x + 100);
    const b = screenBounds(moved.corners);
    expect(b.left + b.width / 2).toBeCloseTo(0);
  });

  it('refuses a move that would fold the screen', () => {
    expect(moveCorner(createScreen(400), 0, 600, 300, design)).toBeNull();
  });
});

describe('screenCrop', () => {
  it('cuts the sides off a wide clip on a 4:3 screen, and stretches when asked', () => {
    const screen = createScreen(400);
    screen.corners = [
      { x: -200, y: -150 },
      { x: 200, y: -150 },
      { x: 200, y: 150 },
      { x: -200, y: 150 },
    ];
    expect(screenAspect(screen.corners)).toBeCloseTo(4 / 3);
    const crop = screenCrop(screen, { width: 1920, height: 1080 });
    expect(crop.h).toBe(1);
    expect(crop.w).toBeCloseTo(4 / 3 / (16 / 9));
    expect(crop.x).toBeCloseTo((1 - crop.w) / 2);
    expect(screenCrop({ ...screen, fit: 'fill' }, { width: 1920, height: 1080 })).toEqual({
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    });
  });
});

describe('screenClipTiming', () => {
  it('plays from when the screen appears, from the chosen point in the clip', () => {
    const screen = createScreen(400, {
      media: {
        kind: 'video',
        src: '',
        file: new Blob(),
        width: 1280,
        height: 720,
        duration: 17,
        muted: false,
        loop: false,
      },
      clipStart: 3,
      timing: { from: 2, until: 8, enter: 'none', exit: 'none', duration: 0.3, slowZoom: false },
    });
    expect(screenClipTiming(screen)).toMatchObject({ start: 2, trimStart: 3, trimEnd: 17 });
    expect(screenClipTiming({ ...screen, media: null })).toBeNull();
  });
});

describe('scaleElement', () => {
  it('grows a screen around its middle', () => {
    const screen = createScreen(400);
    const patch = scaleElement(screen, 2) as Partial<ScreenElement>;
    expect(screenBounds(patch.corners!).width).toBeCloseTo(800);
  });
});

describe('growTriangle', () => {
  it('moves every side out by the same distance, whichever way the points go', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    const c = { x: 0, y: 10 };
    for (const tri of [[a, b, c], [a, c, b]] as const) {
      const [q0, q1, q2] = growTriangle(tri[0], tri[1], tri[2], 1);
      const grown = [q0, q1, q2];
      // The side along y = 0 is now at y = -1, the side along x = 0 at x = -1.
      const ys = grown.map((p) => p.y);
      const xs = grown.map((p) => p.x);
      expect(Math.min(...ys)).toBeCloseTo(-1);
      expect(Math.min(...xs)).toBeCloseTo(-1);
    }
  });
});

describe('device frames', () => {
  it('starts flat in the device shape, the size asked for', () => {
    const phone = createDevice('phone', 700);
    const b = screenBounds(phone.corners);
    expect(b.height).toBeCloseTo(700);
    expect(b.width / b.height).toBeCloseTo(
      DEVICE_SHAPES.phone.width / DEVICE_SHAPES.phone.height,
    );
  });

  it('lays the clip out in the device screen, not the whole device', () => {
    const tv = createDevice('tv');
    const layout = screenLayout(tv);
    const { width, height, screen } = DEVICE_SHAPES.tv;
    expect(layout.aspect).toBeCloseTo(width / height);
    expect(layout.screen.x).toBeCloseTo(screen.x / width);
    expect(layout.screen.h).toBeCloseTo(screen.h / height);
    // A bare screen is all screen.
    expect(screenLayout(createScreen()).screen).toEqual({ x: 0, y: 0, w: 1, h: 1, r: 0 });
  });

  it('crops a wide clip to a tall phone screen', () => {
    const phone = createDevice('phone');
    const crop = screenCrop(phone, { width: 1920, height: 1080 });
    const { w, h } = DEVICE_SHAPES.phone.screen;
    expect(crop.h).toBe(1);
    expect(crop.w).toBeCloseTo(w / h / (16 / 9));
  });

  it('every device screen sits inside the device', () => {
    for (const kind of DEVICE_KINDS) {
      const { width, height, screen } = DEVICE_SHAPES[kind];
      expect(screen.x).toBeGreaterThanOrEqual(0);
      expect(screen.y).toBeGreaterThanOrEqual(0);
      expect(screen.x + screen.w).toBeLessThanOrEqual(width);
      expect(screen.y + screen.h).toBeLessThanOrEqual(height);
    }
  });
});

describe('reactions', () => {
  const gif = {
    kind: 'video' as const,
    src: '',
    file: new Blob(),
    width: 480,
    height: 270,
    duration: 2.5,
    muted: true,
    loop: false,
  };

  it('starts as a repeating circle face-cam, square', () => {
    const r = createReaction(gif, 'circle', 300);
    expect(r.media?.loop).toBe(true);
    const b = screenBounds(r.corners);
    expect(b.width).toBeCloseTo(300);
    expect(b.height).toBeCloseTo(300);
    expect(screenLayout(r).screen.r).toBeCloseTo(0.5);
  });

  it('keeps the clip shape when cut out', () => {
    const corners = reactionCorners('cutout', gif, 480);
    const b = screenBounds(corners);
    expect(b.width / b.height).toBeCloseTo(480 / 270);
  });

  it('is not a device, even if one was set', () => {
    const r = createReaction(gif, 'rounded', 300, { device: 'tv' });
    expect(deviceOf(r)).toBeNull();
  });
});

describe('reaction masks', () => {
  it('cuts out 12 frames a second, fewer for long clips', () => {
    expect(maskPlan(2.5)).toEqual({ fps: 12, count: 30 });
    expect(maskPlan(0)).toEqual({ fps: 0, count: 1 });
    const long = maskPlan(60);
    expect(long.count).toBe(180);
    expect(long.fps).toBeCloseTo(3);
  });

  it('fits every mask in one picture no bigger than 4096 a side', () => {
    for (const [count, aspect] of [
      [180, 16 / 9],
      [180, 9 / 16],
      [30, 1],
      [1, 2],
    ] as const) {
      const { width, height, cols } = atlasLayout(count, aspect);
      expect(cols * width).toBeLessThanOrEqual(4096);
      expect(Math.ceil(count / cols) * height).toBeLessThanOrEqual(4096);
      expect(width / height).toBeCloseTo(aspect, 1);
    }
  });

  it('picks the mask for a moment in the clip', () => {
    const mask = { fps: 12, count: 30, cols: 8, width: 100, height: 50 };
    expect(maskTile(mask, 0)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    // 1 s → frame 12: row 1, column 4.
    expect(maskTile(mask, 1)).toEqual({ x: 400, y: 50, w: 100, h: 50 });
    // Past the end it stays on the last one (29: row 3, column 5).
    expect(maskTile(mask, 99)).toEqual({ x: 500, y: 150, w: 100, h: 50 });
  });
});

describe('firmUp', () => {
  it('clears faint mask, fills sure mask, keeps the middle soft', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 30, 0, 0, 0, 128, 0, 0, 0, 230]);
    firmUp(data);
    expect(data[3]).toBe(0);
    expect(data[7]).toBeGreaterThan(100);
    expect(data[7]).toBeLessThan(160);
    expect(data[11]).toBe(255);
  });
});

describe('keptShare', () => {
  it('is the average opacity', () => {
    expect(keptShare(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0]))).toBeCloseTo(0.5);
    expect(keptShare(new Uint8ClampedArray(8))).toBe(0);
  });
});

describe('scene with a window', () => {
  const picture = { src: 'blob:p', file: new Blob(), width: 740, height: 557 };
  const scene = () => createScene(picture, 1435, 1080, { x: 0.5, y: 0.5 });

  it('starts with its window inside the picture, as a plain screen', () => {
    const s = scene();
    const b = screenBounds(s.corners);
    expect(b.left).toBeGreaterThanOrEqual(-1435 / 2);
    expect(b.top).toBeGreaterThanOrEqual(-540);
    expect(b.left + b.width).toBeLessThanOrEqual(1435 / 2);
    expect(deviceOf(s)).toBeNull();
    expect(screenExtent(s)).toEqual({ left: -717.5, top: -540, width: 1435, height: 1080 });
  });

  it('moves a window corner without moving the scene', () => {
    const s = scene();
    const patch = moveCorner(s, 0, -50, -30, { width: 1080, height: 1080 })!;
    expect(patch.x).toBeUndefined();
    expect(patch.y).toBeUndefined();
    expect(patch.corners![0]).toEqual({ x: s.corners[0].x - 50, y: s.corners[0].y - 30 });
    expect(patch.corners![2]).toEqual(s.corners[2]);
  });

  it('grows past the picture when a window corner goes outside it', () => {
    const s = { ...scene(), corners: sceneFullCorners({ width: 1435, height: 1080 }) };
    s.corners[1] = { x: 800, y: -600 };
    const e = screenExtent(s);
    expect(e.left + e.width).toBe(800);
    expect(e.top).toBe(-600);
  });

  it('resizes the picture and its window together', () => {
    const s = scene();
    const patch = scaleElement(s, 0.5) as Partial<ScreenElement>;
    expect(patch.scene).toMatchObject({ width: 717.5, height: 540 });
    expect(patch.corners![0]).toEqual({ x: s.corners[0].x / 2, y: s.corners[0].y / 2 });
  });
});
