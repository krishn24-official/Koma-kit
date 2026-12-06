import type { TextElement } from '@/types';

/** What a text look sets: everything about how the letters look, not what they say,
 * their size, curve or place. */
export type TextLook = Pick<
  TextElement,
  | 'fontId'
  | 'color'
  | 'strokeColor'
  | 'strokeWidth'
  | 'shadow'
  | 'letterSpacing'
  | 'box'
  | 'gradient'
>;

export interface TextLookPreset {
  id: string;
  label: string;
  look: TextLook;
}

const plain = { box: null, gradient: null, letterSpacing: 0 } as const;

/** One-tap looks for a text, each a ready mix of the text's own settings. */
export const TEXT_LOOKS: TextLookPreset[] = [
  {
    id: 'manga-title',
    label: 'Manga title',
    look: {
      ...plain,
      fontId: 'bangers',
      color: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 8,
      shadow: true,
    },
  },
  {
    id: 'meme',
    label: 'Meme',
    look: {
      ...plain,
      fontId: 'anton',
      color: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 7,
      shadow: false,
    },
  },
  {
    id: 'sunset',
    label: 'Sunset',
    look: {
      ...plain,
      fontId: 'luckiest-guy',
      color: '#fde047',
      strokeColor: '#3b0764',
      strokeWidth: 7,
      shadow: true,
      gradient: { from: '#fde047', to: '#f43f5e', angle: 180 },
    },
  },
  {
    id: 'subtitle',
    label: 'Subtitle',
    look: {
      ...plain,
      fontId: 'inter',
      color: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 0,
      shadow: false,
      box: { color: '#000000', opacity: 0.65, padding: 0.3, roundness: 0.25 },
    },
  },
  {
    id: 'highlight',
    label: 'Highlight',
    look: {
      ...plain,
      fontId: 'montserrat-black',
      color: '#111111',
      strokeColor: '#000000',
      strokeWidth: 0,
      shadow: false,
      box: { color: '#facc15', opacity: 1, padding: 0.25, roundness: 0.1 },
    },
  },
  {
    id: 'sticker',
    label: 'Sticker',
    look: {
      ...plain,
      fontId: 'lilita',
      color: '#ec4899',
      strokeColor: '#ffffff',
      strokeWidth: 12,
      shadow: true,
    },
  },
  {
    id: 'marker',
    label: 'Marker',
    look: {
      ...plain,
      fontId: 'permanent-marker',
      color: '#111111',
      strokeColor: '#ffffff',
      strokeWidth: 6,
      shadow: false,
    },
  },
  {
    id: 'retro',
    label: 'Retro',
    look: {
      ...plain,
      fontId: 'bungee',
      color: '#fef3c7',
      strokeColor: '#b45309',
      strokeWidth: 8,
      shadow: true,
      letterSpacing: 4,
    },
  },
  {
    id: 'elegant',
    label: 'Elegant',
    look: {
      ...plain,
      fontId: 'cinzel',
      color: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 0,
      shadow: true,
      letterSpacing: 12,
    },
  },
  {
    id: 'action',
    label: 'Action',
    look: {
      ...plain,
      fontId: 'dela-gothic',
      color: '#ffffff',
      strokeColor: '#dc2626',
      strokeWidth: 9,
      shadow: true,
      gradient: { from: '#ffffff', to: '#fca5a5', angle: 180 },
    },
  },
  {
    id: 'cute',
    label: 'Cute',
    look: {
      ...plain,
      fontId: 'mochiy-pop',
      color: '#ffffff',
      strokeColor: '#f472b6',
      strokeWidth: 10,
      shadow: false,
    },
  },
  {
    id: 'brush',
    label: 'Brush',
    look: {
      ...plain,
      fontId: 'yuji-syuku',
      color: '#111111',
      strokeColor: '#ffffff',
      strokeWidth: 5,
      shadow: false,
    },
  },
];

/** True when the text already has this look. */
export function hasLook(text: TextElement, look: TextLook): boolean {
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  return (Object.keys(look) as (keyof TextLook)[]).every((key) => same(text[key], look[key]));
}
