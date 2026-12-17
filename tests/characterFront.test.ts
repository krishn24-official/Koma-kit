// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSticker, createText, FULL_CROP } from '@/constants/elements';
import { placeSticker } from '@/hooks/useStickerUpload';
import { addCharacterInFront, followerOf } from '@/store/characterFront';
import { useEditorStore } from '@/store/useEditorStore';
import type { CanvasElement, FollowLink } from '@/types';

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
