import { describe, expect, it } from 'vitest';
import { createShape, createText } from '@/constants/elements';
import { getTimelineDuration } from '@/utils/timeline';
import { createHook, createProgressBar, HOOK_LOOKS, isHook, isProgressBar } from '@/utils/hook';
import { progressAt, shapePaths } from '@/utils/shapes';

const STORY = { width: 1080, height: 1920 };

describe('createHook', () => {
  it('shows big capitals from the start for the chosen seconds', () => {
    const hook = createHook('Wait for the end', 'bold', 3, STORY.height);
    expect(hook.hook).toBe(true);
    expect(hook.text).toBe('WAIT FOR THE\nEND');
    expect(hook.timing).toMatchObject({ from: 0, until: 3, exit: 'fade' });
    expect(hook.fontSize).toBeGreaterThanOrEqual(64);
    expect(hook.fontSize).toBeLessThanOrEqual(120);
    expect(hook.align).toBe('center');
  });

  it('sits below the top bar of a tall video, and nearer the top of a square one', () => {
    const tall = createHook('Watch this', 'bold', 2, STORY.height);
    const square = createHook('Watch this', 'bold', 2, 1080);
    const tallTop = tall.y * STORY.height - (tall.fontSize * 1.15) / 2;
    expect(tallTop).toBeGreaterThan(0.14 * STORY.height);
    expect(square.y).toBeLessThan(0.2);
  });

  it('gives each look its entrance, and boxed looks a box', () => {
    for (const look of HOOK_LOOKS) {
      const hook = createHook('Hi', look.id, 2, STORY.height);
      expect(hook.timing!.enter).toBe(look.enter);
      expect(!!hook.box).toBe(!!look.box);
    }
  });

  it('keeps long hooks to three lines', () => {
    const hook = createHook('this is a really long hook that keeps going and going', 'red', 2, 1920);
    expect(hook.text.split('\n')).toHaveLength(3);
  });

  it('makes a still design a short video', () => {
    const hook = createHook('Hi', 'bold', 5, STORY.height);
    expect(getTimelineDuration({}, 1, [hook], [])).toBe(5);
  });
});

describe('createProgressBar', () => {
  it('spans the width along the chosen edge', () => {
    const bottom = createProgressBar('bottom', '#ef4444', STORY);
    expect(bottom.progress).toBe(true);
    expect(bottom.width).toBe(1080);
    expect(bottom.y * STORY.height + bottom.height / 2).toBeCloseTo(STORY.height);
    const top = createProgressBar('top', '#ef4444', STORY);
    expect(top.y * STORY.height - top.height / 2).toBeCloseTo(0);
  });

  it('keeps its shape to clip the fill even without a track', () => {
    const bar = { ...createProgressBar('top', '#fff', STORY), fill: null };
    expect(shapePaths(bar, 1080, 14, 0).fill).not.toBeNull();
    expect(shapePaths(createShape('rect'), 100, 100, 10).fill).toBeNull();
  });
});

describe('progressAt', () => {
  it('fills with the playhead and stays within 0–1', () => {
    expect(progressAt(0, 10)).toBe(0);
    expect(progressAt(2.5, 10)).toBe(0.25);
    expect(progressAt(12, 10)).toBe(1);
    expect(progressAt(-1, 10)).toBe(0);
  });

  it('shows full without a timeline, so it can be seen', () => {
    expect(progressAt(0, 0)).toBe(1);
  });
});

describe('isHook / isProgressBar', () => {
  it('finds only the hook and the bar', () => {
    expect(isHook(createHook('Hi', 'bold', 2, 1920))).toBe(true);
    expect(isHook(createText())).toBe(false);
    expect(isProgressBar(createProgressBar('top', '#fff', STORY))).toBe(true);
    expect(isProgressBar(createShape('rect'))).toBe(false);
  });
});
