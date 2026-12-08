import type { StickerAdjust } from '@/types';

export interface Look {
  id: string;
  label: string;
  adjust: Required<StickerAdjust>;
}

const look = (id: string, label: string, patch: Partial<StickerAdjust>): Look => ({
  id,
  label,
  adjust: {
    brightness: 1,
    contrast: 1,
    saturation: 1,
    temperature: 0,
    tint: 0,
    fade: 0,
    blur: 0,
    sharpen: 0,
    ...patch,
  },
});

/** The color settings a look sets (blur and sharpness are left as they are). */
export const COLOR_KEYS = [
  'brightness',
  'contrast',
  'saturation',
  'temperature',
  'tint',
  'fade',
] as const satisfies ReadonlyArray<keyof StickerAdjust>;

/** One-tap color settings for a picture. Each just sets the sliders, so it can be tuned after. */
export const LOOKS: Look[] = [
  look('warm', 'Warm', { temperature: 0.45, saturation: 1.1, contrast: 1.05 }),
  look('cool', 'Cool night', { temperature: -0.6, tint: 0.1, brightness: 0.92, contrast: 1.1 }),
  look('vivid', 'Vivid', { saturation: 1.4, contrast: 1.12 }),
  look('film', 'Faded film', { fade: 0.55, contrast: 0.9, saturation: 0.8, temperature: 0.15 }),
  look('dreamy', 'Dreamy', { brightness: 1.08, fade: 0.3, tint: 0.25, saturation: 1.1 }),
  look('manga', 'Manga B&W', { saturation: 0, contrast: 1.35 }),
];
