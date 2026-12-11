import type { FontOption } from '@/types';

/** Fonts are loaded from Google Fonts in index.html. */
export const FONTS: FontOption[] = [
  { id: 'bangers', label: 'Bangers', family: 'Bangers', weight: 400 },
  { id: 'anton', label: 'Anton', family: 'Anton', weight: 400 },
  { id: 'bebas-neue', label: 'Bebas Neue', family: 'Bebas Neue', weight: 400 },
  { id: 'permanent-marker', label: 'Marker', family: 'Permanent Marker', weight: 400 },
  { id: 'playfair', label: 'Playfair', family: 'Playfair Display', weight: 700 },
  { id: 'cinzel', label: 'Cinzel', family: 'Cinzel', weight: 700 },
  { id: 'oswald', label: 'Oswald', family: 'Oswald', weight: 700 },
  { id: 'inter', label: 'Inter Bold', family: 'Inter', weight: 800 },
  { id: 'inter-regular', label: 'Inter', family: 'Inter', weight: 500 },
  { id: 'montserrat-black', label: 'Montserrat', family: 'Montserrat', weight: 900 },
  // Display fonts.
  { id: 'luckiest-guy', label: 'Luckiest Guy', family: 'Luckiest Guy', weight: 400 },
  { id: 'bungee', label: 'Bungee', family: 'Bungee', weight: 400 },
  { id: 'black-ops', label: 'Black Ops', family: 'Black Ops One', weight: 400 },
  { id: 'russo', label: 'Russo', family: 'Russo One', weight: 400 },
  { id: 'lilita', label: 'Lilita', family: 'Lilita One', weight: 400 },
  // Japanese (kana and kanji) as well as Latin letters.
  {
    id: 'noto-sans-jp',
    label: 'Noto Sans JP',
    family: 'Noto Sans JP',
    weight: 900,
    japanese: true,
  },
  {
    id: 'dela-gothic',
    label: 'Dela Gothic',
    family: 'Dela Gothic One',
    weight: 400,
    japanese: true,
  },
  { id: 'reggae', label: 'Reggae', family: 'Reggae One', weight: 400, japanese: true },
  { id: 'rocknroll', label: 'RocknRoll', family: 'RocknRoll One', weight: 400, japanese: true },
  { id: 'mochiy-pop', label: 'Mochiy Pop', family: 'Mochiy Pop One', weight: 400, japanese: true },
  { id: 'potta', label: 'Potta', family: 'Potta One', weight: 400, japanese: true },
  { id: 'rampart', label: 'Rampart', family: 'Rampart One', weight: 400, japanese: true },
  {
    id: 'mplus-rounded',
    label: 'M+ Rounded',
    family: 'M PLUS Rounded 1c',
    weight: 800,
    japanese: true,
  },
  {
    id: 'shippori-mincho',
    label: 'Shippori Mincho',
    family: 'Shippori Mincho B1',
    weight: 800,
    japanese: true,
  },
  { id: 'yuji-syuku', label: 'Yuji Brush', family: 'Yuji Syuku', weight: 400, japanese: true },
  // Hindi (Devanagari) as well as Latin letters.
  { id: 'baloo', label: 'Baloo', family: 'Baloo 2', weight: 800, hindi: true },
];

export const DEFAULT_FONT_ID = 'bangers';

export const getFont = (id: string): FontOption =>
  FONTS.find((font) => font.id === id) ?? FONTS[0]!;

export const toCssFont = (font: FontOption, sizePx: number): string =>
  `${font.weight} ${sizePx}px "${font.family}"`;
