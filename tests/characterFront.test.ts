// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { putBack, putBackMany } from '@/components/editor/pictureTarget';
import { createSticker, createText, FULL_CROP } from '@/constants/elements';
import { placeSticker } from '@/hooks/useStickerUpload';
import { addCharacterInFront, followerOf } from '@/store/characterFront';
import { useEditorStore } from '@/store/useEditorStore';
import { clearHistory, undo } from '@/store/useHistoryStore';
import type { CanvasElement, FollowLink, StickerElement } from '@/types';

// jsdom can't draw: the cut is faked, and records what it was asked to cut.
const cut = vi.hoisted(() => ({ fail: false }));
vi.mock('@/utils/cutToShape', () => ({
  cutToShape: vi.fn(async (pictureSrc: string) => {
    if (cut.fail) throw new Error('no canvas');
    return new File([`cut from ${pictureSrc}`], 'character.png', { type: 'image/png' });
  }),
}));

// jsdom has no object URLs.
URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
URL.revokeObjectURL = vi.fn();

const cutout = () => new File(['cut'], 'character.png', { type: 'image/png' });
const picture = (id: string) =>
  createSticker({
    id,
    src: `blob:${id}`,
    file: new File([id], `${id}.png`, { type: 'image/png' }),
    naturalWidth: 100,
    naturalHeight: 100,
  });
const text = (id: string) => createText({ id, text: id });
const order = () =>
  useEditorStore
    .getState()
    .elements.map((e) => (e.type === 'sticker' && e.follows ? 'copy' : e.id));
const setElements = (elements: CanvasElement[]) =>
  useEditorStore.setState({ elements, selection: null });

const link: FollowLink = { kind: 'element', id: 'pic' };

describe('character in front', () => {
  beforeEach(() => setElements([]));

  it('puts the copy above the texts when the picture is below them', () => {
    setElements([picture('pic'), text('title')]);
    expect(addCharacterInFront(link, cutout(), 100, 100)).toBe(true);
    expect(order()).toEqual(['pic', 'title', 'copy']);
  });

  it('moves a picture that was above the texts down below them', () => {
    setElements([text('title'), picture('badge'), text('subtitle'), picture('pic')]);
    expect(addCharacterInFront(link, cutout(), 100, 100)).toBe(true);
    expect(order()).toEqual(['pic', 'title', 'badge', 'subtitle', 'copy']);
  });

  it('moves the picture below the texts when it sits between them', () => {
    setElements([text('title'), picture('pic'), text('subtitle')]);
    addCharacterInFront(link, cutout(), 100, 100);
    expect(order()).toEqual(['pic', 'title', 'subtitle', 'copy']);
  });

  it('adds a title between the picture and the copy when there is no text', () => {
    setElements([picture('pic')]);
    addCharacterInFront(link, cutout(), 100, 100);
    const [pic, title, copy] = useEditorStore.getState().elements;
    expect(pic?.id).toBe('pic');
    expect(title?.type).toBe('text');
    expect(copy?.type === 'sticker' && copy.follows).toEqual(link);
  });

  it('takes the copy away when the picture is replaced by another one', () => {
    setElements([picture('pic'), text('title')]);
    addCharacterInFront(link, cutout(), 100, 100);
    const replaced = placeSticker('pic', {
      src: 'blob:new',
      file: new File(['new'], 'new.png', { type: 'image/png' }),
      naturalWidth: 300,
      naturalHeight: 200,
      crop: { ...FULL_CROP },
    });
    expect(replaced).toBe(true);
    const { elements } = useEditorStore.getState();
    expect(followerOf(elements, link)).toBeNull();
    expect(elements.find((e) => e.id === 'pic')).toMatchObject({ src: 'blob:new' });
    expect(order()).toEqual(['pic', 'title']);
  });

  it('says nothing was taken away when the picture had no copy', () => {
    setElements([picture('pic')]);
    const replaced = placeSticker('pic', {
      src: 'blob:new',
      file: null,
      naturalWidth: 10,
      naturalHeight: 10,
      crop: { ...FULL_CROP },
    });
    expect(replaced).toBe(false);
  });
});

describe('character in front after a picture tool (picture look, blur, upscale…)', () => {
  const copyOf = () =>
    followerOf(useEditorStore.getState().elements, link) as StickerElement | null;
  const edited = () => new File(['look'], 'pic-look.png', { type: 'image/png' });
  const leader = () =>
    useEditorStore.getState().elements.find((e) => e.id === 'pic') as StickerElement;

  beforeEach(() => {
    cut.fail = false;
    setElements([picture('pic'), text('title')]);
    addCharacterInFront(link, cutout(), 100, 100);
  });

  it('cuts the copy again from the edited picture', async () => {
    const before = copyOf()!;
    await putBack(link, leader(), edited(), 100, 100);
    const after = copyOf()!;
    expect(after.id).toBe(before.id);
    expect(after.src).not.toBe(before.src);
    expect(await after.file!.text()).toBe(`cut from ${leader().src}`);
    // Same size and place: only the pixels change.
    expect(after.naturalWidth).toBe(before.naturalWidth);
    expect(order()).toEqual(['pic', 'title', 'copy']);
  });

  it("takes the copy away if it can't be cut again", async () => {
    cut.fail = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await putBack(link, leader(), edited(), 100, 100);
    expect(copyOf()).toBeNull();
    expect(leader().file?.name).toBe('pic-look.png');
  });

  it('is one undo step with the edited picture', async () => {
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1_000_000);
    clearHistory();
    const before = { picture: leader().src, copy: copyOf()!.src };
    now.mockReturnValue(2_000_000);
    await putBack(link, leader(), edited(), 100, 100);
    expect(undo()).toBe(true);
    expect(leader().src).toBe(before.picture);
    expect(copyOf()!.src).toBe(before.copy);
    now.mockRestore();
  });

  it('does the same when several pictures are put back at once', async () => {
    const before = copyOf()!.src;
    await putBackMany([{ target: link, file: edited(), w: 100, h: 100 }]);
    expect(copyOf()!.src).not.toBe(before);
    expect(await copyOf()!.file!.text()).toBe(`cut from ${leader().src}`);
  });
});
