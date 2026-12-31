import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createChat, createPost } from '@/constants/elements';
import type { PostClip, PostElement } from '@/types';
import { chatLength, messageTimes } from '@/utils/chatTiming';
import { describeElement } from '@/utils/elements';
import { postLayout, postText } from '@/utils/post';
import { wrapText } from '@/utils/postKit';
import { getTimelineDuration } from '@/utils/timeline';

/** Every letter is half its font size wide. */
const ctx = {
  font: '400 10px x',
  measureText(this: { font: string }, text: string) {
    return { width: (text.length * parseFloat(this.font.split(' ')[1]!)) / 2 };
  },
} as unknown as CanvasRenderingContext2D;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
});

afterAll(() => vi.unstubAllGlobals());

const clip = (width: number, height: number) => ({ width, height }) as PostClip;
const styled = (patch: Partial<PostElement>) => postLayout(createPost(patch));

describe('wrapText', () => {
  it('leaves room for a name on the first line only', () => {
    ctx.font = '400 10px x';
    const lines = wrapText(ctx, 'aaaa bbbb', 50, 25);
    expect(lines.map((l) => l.map((r) => [r.text, r.x]))).toEqual([[['aaaa', 25]], [['bbbb', 0]]]);
  });

  it('starts under the name when the first word does not fit beside it', () => {
    ctx.font = '400 10px x';
    const lines = wrapText(ctx, 'aaaaaaaa b', 50, 25);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual([]);
    expect(lines[1]![0]).toMatchObject({ x: 0 });
  });
});

describe('Instagram style', () => {
  it('shows a tall clip whole, from edge to edge', () => {
    const { media, width, height } = styled({ platform: 'instagram', clip: clip(1080, 1920) });
    expect(media).toMatchObject({ x: 0, w: width });
    expect(media!.h / media!.w).toBeCloseTo(16 / 9, 2);
    expect(height).toBeGreaterThan(media!.y + media!.h);
  });
});

describe('TikTok style', () => {
  it('fills the card with a tall clip', () => {
    const { media, width, height } = styled({ platform: 'tiktok', clip: clip(1080, 1920) });
    expect(media).toMatchObject({ x: 0, y: 0, w: width, h: height });
  });

  it('shows a wide clip whole, in the middle of a tall card', () => {
    const { media, width, height } = styled({ platform: 'tiktok', clip: clip(1920, 1080) });
    expect(media!.h).toBeCloseTo((width * 9) / 16);
    expect(media!.y + media!.h / 2).toBeCloseTo(height / 2);
    expect(height / width).toBeCloseTo(1.5);
  });
});

describe('chats', () => {
  it('grows with its messages, in every app', () => {
    const chat = createChat();
    for (const app of ['whatsapp', 'instagram', 'x', 'messages'] as const) {
      const all = postLayout({ ...chat, chat: { ...chat.chat!, app } });
      const none = postLayout({ ...chat, chat: { ...chat.chat!, app, messages: [] } });
      expect(all.height).toBeGreaterThan(none.height);
      expect(all.media).toBeNull();
    }
  });

  it('loads fonts for its messages, and is named after the person', () => {
    const chat = { ...createChat(), name: 'Mikasa' };
    expect(postText(chat)).toContain('no spoilers');
    expect(describeElement(chat)).toBe('Chat: Mikasa');
  });
});

describe('messages popping up', () => {
  const base = createChat();
  const popping = { ...base, chat: { ...base.chat!, popUp: 1 } };

  it('come one after another, skipping empty ones', () => {
    expect(messageTimes(base.chat!)).toBeNull();
    expect(messageTimes(popping.chat)).toEqual([1, 2, 3]);
    const [a, b, c] = popping.chat.messages;
    const mineFirst = { ...popping.chat, messages: [b!, { ...a!, text: ' ' }, c!] };
    expect(messageTimes(mineFirst)).toEqual([0.3, 1.3]);
  });

  it('make a video long enough for all of them, on their own', () => {
    expect(getTimelineDuration({}, 1, [base])).toBe(0);
    expect(getTimelineDuration({}, 1, [popping])).toBe(chatLength(popping.chat));
    const later = { ...popping, timing: { from: 4, until: null } } as unknown as PostElement;
    expect(getTimelineDuration({}, 1, [later])).toBe(4 + chatLength(popping.chat));
    expect(
      getTimelineDuration({}, 1, [{ ...popping, chat: { ...popping.chat, messages: [] } }]),
    ).toBe(0);
  });

  it('do not change the size of the chat', () => {
    expect(postLayout(popping).height).toBe(postLayout(base).height);
  });
});

it('keeps designs from before the styles as posts on X', () => {
  expect('paint' in styled({})).toBe(false);
});
