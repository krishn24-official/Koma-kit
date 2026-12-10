import {
  CalendarDays,
  Circle,
  Hexagon,
  IdCard,
  Images,
  ListOrdered,
  Newspaper,
  Trophy,
  Tv,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { TemplateDesign } from '@/store/useEditorStore';
import { DEFAULT_CANVAS_SIZE } from './canvasSizes';
import { DEFAULT_STYLE } from './editor';
import { createBadge, createManga, createSticker, createText } from './elements';
import type { MangaElement, TextElement } from '@/types';
import { getPreset } from './layouts';
import { newCharacterSlot } from '@/utils/characterSlots';
import { createFrame } from '@/utils/stickerShape';

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  /** Pixel size shown on the card. */
  size: string;
  icon: LucideIcon;
  /** Shown after loading: what to tap first. */
  hint: string;
  /** Builds a fresh design (new ids every time). */
  build: () => TemplateDesign;
}

/**
 * Wide news card: character art with dark fades on both sides, anime logo + NEW INFO
 * badge on the left, event logo + big date + subtitle on the right.
 * Positions are fractions of the 1600×500 card.
 */
const newsBanner = (): TemplateDesign => ({
  canvasSize: { presetId: null, width: 1600, height: 500, exact: true },
  layoutRoot: getPreset('single').root,
  presetId: 'single',
  style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: '#0a1426' },
  boxFades: { 0: { color: '#0a1426', opacity: 0.97, from: 'sides', reach: 0.8 } },
  elements: [
    createSticker({ label: 'Anime logo', x: 0.15, y: 0.4, width: 270 }),
    createBadge({ x: 0.15, y: 0.68, fontSize: 18, paddingX: 2.2, letterSpacing: 6 }),
    createSticker({ label: 'Event logo', x: 0.83, y: 0.22, width: 160 }),
    createText({
      text: 'DEC 19',
      fontId: 'montserrat-black',
      // Sized so the widest dates ("DEC 20", "NOV 30") still fit inside the card.
      fontSize: 84,
      align: 'left',
      x: 0.665,
      y: 0.54,
      letterSpacing: -2,
      strokeWidth: 0,
      shadow: true,
    }),
    createText({
      text: 'Expected : Season 4 Release info',
      fontId: 'inter-regular',
      fontSize: 17,
      align: 'left',
      x: 0.672,
      y: 0.71,
      color: '#e5e7eb',
      strokeWidth: 0,
      shadow: false,
    }),
    createText({
      text: '@yourhandle',
      fontId: 'inter-regular',
      fontSize: 11,
      align: 'right',
      x: 0.985,
      y: 0.95,
      strokeWidth: 0,
      shadow: false,
      opacity: 0.7,
    }),
  ],
});

/**
 * Group poster: the box holds the background art; character slots stand in a pyramid,
 * biggest in the middle and in front. Each fades out at the bottom and casts a shadow
 * on the ones behind it.
 */
const collagePoster = (): TemplateDesign => {
  const character = (x: number, y: number, width: number) => newCharacterSlot({ x, y, width });
  return {
    canvasSize: DEFAULT_CANVAS_SIZE,
    layoutRoot: getPreset('single').root,
    presetId: 'single',
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: '#07070c' },
    boxFades: { 0: { color: '#07070c', opacity: 0.9, from: 'bottom', reach: 0.6 } },
    // Back row first, so the front ones are drawn on top.
    elements: [
      character(0.25, 0.36, 400),
      character(0.75, 0.36, 400),
      character(0.2, 0.6, 440),
      character(0.8, 0.6, 440),
      character(0.5, 0.55, 560),
      createText({ text: 'ANIME LEGENDS', fontId: 'bangers', fontSize: 120, y: 0.9 }),
    ],
  };
};

/** A frame-collage design: the box holds the background picture, frames sit on top. */
const frameCollage = (
  backgroundColor: string,
  elements: TemplateDesign['elements'],
): TemplateDesign => ({
  canvasSize: DEFAULT_CANVAS_SIZE,
  layoutRoot: getPreset('single').root,
  presetId: 'single',
  style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor },
  elements,
});

/**
 * Honeycomb: 4 columns of flat-topped hexagons, every other column shifted half a
 * hexagon down, with white borders. Positions are worked out on the 1080 × 1350 canvas.
 */
const honeycomb = (): TemplateDesign => {
  const W = 300; // hexagon width (design units)
  const H = (W * Math.sqrt(3)) / 2;
  const stepX = W * 0.75 * 1.06; // a little space between hexagons
  const stepY = H * 1.06;
  const cols = 4;
  const rows = 4;
  const clusterW = W + (cols - 1) * stepX;
  const clusterH = H + (rows - 1) * stepY + stepY / 2;
  const left = (1080 - clusterW) / 2 + W / 2;
  const top = (1350 - clusterH) / 2 + H / 2;
  const frames = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      frames.push(
        createFrame({
          shape: 'hexagon',
          width: W,
          x: (left + c * stepX) / 1080,
          y: (top + r * stepY + (c % 2 ? stepY / 2 : 0)) / 1350,
          border: { width: 7, color: '#ffffff' },
          shadow: { strength: 0.45, blur: 24, distance: 6 },
        }),
      );
    }
  }
  return frameCollage('#1b2333', frames);
};

/** Bubbles: overlapping circles of different sizes; the bigger ones in front. */
const bubbles = (): TemplateDesign => {
  const spots: Array<[number, number, number]> = [
    [0.8, 0.12, 250],
    [0.22, 0.86, 260],
    [0.62, 0.86, 300],
    [0.74, 0.42, 340],
    [0.5, 0.2, 300],
    [0.24, 0.2, 380],
    [0.3, 0.55, 460],
  ];
  return frameCollage(
    '#2b5fb8',
    spots.map(([x, y, width]) =>
      createFrame({ shape: 'circle', x, y, width, border: { width: 10, color: '#ffffff' } }),
    ),
  );
};

/** Polaroid scatter: tilted photos with thick white borders on a light background. */
const polaroids = (): TemplateDesign => {
  const spots: Array<[number, number, number]> = [
    [0.27, 0.22, -7],
    [0.72, 0.25, 6],
    [0.3, 0.55, 4],
    [0.7, 0.6, -5],
    [0.48, 0.83, 3],
  ];
  return frameCollage(
    '#f3efe7',
    spots.map(([x, y, rotation]) =>
      createFrame({
        shape: 'square',
        slotAspect: 0.82,
        x,
        y,
        rotation,
        width: 400,
        border: { width: 18, color: '#ffffff' },
        shadow: { strength: 0.35, blur: 30, distance: 10 },
      }),
    ),
  );
};

// ─── Helpers for list-style templates ───────────────────────────────────────

/** A plain colored box (a caption bubble with no outline), e.g. a row or a tier tile. */
const tile = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  text = '',
  patch: Partial<MangaElement> = {},
): MangaElement => ({
  ...createManga('caption'),
  x,
  y,
  width,
  height,
  fill,
  text,
  strokeWidth: 0,
  fontId: 'bangers',
  fontSize: 90,
  textColor: '#111111',
  ...patch,
});

/** Plain text without outline or shadow. */
const plain = (patch: Partial<TextElement>): TextElement =>
  createText({ strokeWidth: 0, shadow: false, fontId: 'inter', ...patch });

/** A dark design on one box (the background art, optional) with elements on top. */
const listDesign = (
  backgroundColor: string,
  elements: TemplateDesign['elements'],
  canvasSize = DEFAULT_CANVAS_SIZE,
): TemplateDesign => ({
  canvasSize,
  layoutRoot: getPreset('single').root,
  presetId: 'single',
  style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor },
  boxFades: { 0: { color: backgroundColor, opacity: 0.85, from: 'full', reach: 1 } },
  elements,
});

/** Picture slot: an empty rounded frame without border, tap to fill. */
const slot = (x: number, y: number, width: number, slotAspect = 1) =>
  createFrame({
    shape: 'rounded',
    slotAspect,
    x,
    y,
    width,
    border: { width: 0, color: '#ffffff' },
    shadow: { strength: 0, blur: 20, distance: 6 },
  });

/**
 * Tier list: S to D rows, a colored letter tile and 4 picture slots each.
 * Worked out on the 1080 × 1350 canvas.
 */
const tierList = (): TemplateDesign => {
  const H = 1350;
  const tiers: Array<[string, string]> = [
    ['S', '#ff7f7f'],
    ['A', '#ffbf7f'],
    ['B', '#ffdf7f'],
    ['C', '#bfff7f'],
    ['D', '#7fbfff'],
  ];
  const top = 170;
  const rowH = (H - top - 20) / tiers.length;
  const boxH = rowH - 14;
  const elements: TemplateDesign['elements'] = [
    createText({ text: 'MY ANIME TIER LIST', fontSize: 92, y: 85 / H, strokeWidth: 0 }),
  ];
  tiers.forEach(([letter, color], i) => {
    const y = (top + rowH * (i + 0.5)) / H;
    elements.push(tile(635 / 1080, y, 860, boxH, '#1f2430'));
    elements.push(tile(105 / 1080, y, 170, boxH, color, letter, { fontSize: 110 }));
    for (let k = 0; k < 4; k++) {
      elements.push(slot((310 + k * 215) / 1080, y, 200, 200 / (boxH - 12)));
    }
  });
  return listDesign('#11141b', elements);
};

/** Next-episode preview: wide art fading to dark on the left, episode number and title. */
const episodePreview = (): TemplateDesign => {
  const canvasSize = { presetId: '16:9', width: 1920, height: 1080, exact: false };
  const H = (1080 * 1080) / 1920; // design units
  return {
    canvasSize,
    layoutRoot: getPreset('single').root,
    presetId: 'single',
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: '#0b0b14' },
    boxFades: { 0: { color: '#0b0b14', opacity: 0.96, from: 'left', reach: 0.85, hold: 0.45 } },
    elements: [
      createSticker({ label: 'Anime logo', x: 0.86, y: 70 / H, width: 220 }),
      createBadge({
        text: 'NEXT EPISODE',
        x: 0.16,
        y: 120 / H,
        fontSize: 18,
        fill: '#e11d48',
        borderWidth: 0,
        paddingX: 1.2,
        roundness: 0.2,
      }),
      createText({
        text: 'EPISODE 12',
        fontId: 'anton',
        fontSize: 120,
        align: 'left',
        x: 0.06,
        y: 225 / H,
        strokeWidth: 0,
        gradient: { from: '#ffffff', to: '#a5b4fc', angle: 180 },
      }),
      plain({
        text: '"The title of the episode\ngoes right here"',
        fontId: 'inter',
        fontSize: 36,
        align: 'left',
        x: 0.06,
        y: 355 / H,
        color: '#e5e7eb',
      }),
      plain({
        text: 'Airs Saturday · 23:30 JST',
        fontSize: 24,
        align: 'left',
        x: 0.06,
        y: 470 / H,
        color: '#ffffff',
        box: { color: '#ffffff', opacity: 0.12, padding: 0.5, roundness: 1 },
      }),
      plain({
        text: '@yourhandle',
        fontSize: 16,
        align: 'right',
        x: 0.97,
        y: 0.95,
        opacity: 0.7,
      }),
    ],
  };
};

/** Character profile: art on the left, name (also in Japanese) and facts on the right. */
const characterProfile = (): TemplateDesign => {
  const H = 1350;
  const fact = (label: string, value: string, i: number) =>
    plain({
      text: `${label}\n${value}`,
      fontSize: 34,
      align: 'left',
      x: 0.56,
      y: (760 + i * 125) / H,
      color: '#e5e7eb',
    });
  return {
    canvasSize: DEFAULT_CANVAS_SIZE,
    layoutRoot: getPreset('single').root,
    presetId: 'single',
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0, radius: 0, backgroundColor: '#140f1f' },
    boxFades: { 0: { color: '#140f1f', opacity: 0.97, from: 'right', reach: 0.6 } },
    elements: [
      newCharacterSlot({ x: 0.3, y: 0.55, width: 640 }),
      createBadge({
        text: 'CHARACTER PROFILE',
        x: 0.73,
        y: 160 / H,
        fontSize: 20,
        borderColor: '#c084fc',
        textColor: '#e9d5ff',
      }),
      createText({
        text: 'NAME',
        fontId: 'bebas-neue',
        fontSize: 150,
        align: 'left',
        x: 0.56,
        y: 330 / H,
        strokeWidth: 0,
      }),
      plain({
        text: 'なまえ',
        fontId: 'noto-sans-jp',
        fontSize: 56,
        align: 'left',
        x: 0.56,
        y: 455 / H,
        color: '#c084fc',
      }),
      plain({
        text: 'Short line about who\nthey are and their role.',
        fontSize: 30,
        align: 'left',
        x: 0.56,
        y: 580 / H,
        color: '#a1a1aa',
      }),
      fact('AGE', '17', 0),
      fact('BIRTHDAY', 'April 1', 1),
      fact('ABILITY', 'Ability name', 2),
      fact('VOICE', 'Voice actor', 3),
    ],
  };
};

/** Top 5 ranking: a number, a wide picture slot and a title on each row. */
const ranking = (): TemplateDesign => {
  const H = 1350;
  const top = 230;
  const rowH = (H - top - 40) / 5;
  const medal = ['#fbbf24', '#e5e7eb', '#f59e0b', '#ffffff', '#ffffff'];
  const elements: TemplateDesign['elements'] = [
    createText({ text: 'TOP 5 ANIME', fontId: 'anton', fontSize: 110, y: 95 / H, strokeWidth: 0 }),
    plain({ text: 'of the season', fontSize: 34, y: 175 / H, color: '#a1a1aa' }),
  ];
  for (let i = 0; i < 5; i++) {
    const y = (top + rowH * (i + 0.5)) / H;
    elements.push(tile(0.5, y, 1020, rowH - 16, '#1c1f2b'));
    elements.push(
      createText({
        text: `${i + 1}`,
        fontId: 'bangers',
        fontSize: 140,
        x: 95 / 1080,
        y,
        color: medal[i]!,
        strokeWidth: 0,
        shadow: true,
      }),
    );
    elements.push(slot(355 / 1080, y, 320, 16 / 9));
    elements.push(
      plain({
        text: 'Anime title\nStudio · 12 episodes',
        fontSize: 34,
        align: 'left',
        x: 545 / 1080,
        y,
      }),
    );
  }
  return listDesign('#0e1018', elements);
};

/** This week's anime: one row per day with a day tile, a picture slot, title and time. */
const weeklySchedule = (): TemplateDesign => {
  const H = 1350;
  const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const colors = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6'];
  const top = 200;
  const rowH = (H - top - 30) / days.length;
  const boxH = rowH - 12;
  const elements: TemplateDesign['elements'] = [
    createText({
      text: "THIS WEEK'S ANIME",
      fontId: 'anton',
      fontSize: 92,
      y: 85 / H,
      strokeWidth: 0,
    }),
    plain({ text: 'Jan 5 – Jan 11', fontSize: 30, y: 155 / H, color: '#a1a1aa' }),
  ];
  days.forEach((day, i) => {
    const y = (top + rowH * (i + 0.5)) / H;
    elements.push(tile(0.5, y, 1020, boxH, '#1a1d29'));
    elements.push(
      tile(120 / 1080, y, 160, boxH, colors[i]!, day, { fontId: 'anton', fontSize: 46 }),
    );
    elements.push(slot(305 / 1080, y, 170, 170 / (boxH - 14)));
    elements.push(plain({ text: 'Anime title', fontSize: 38, align: 'left', x: 415 / 1080, y }));
    elements.push(
      plain({
        text: '23:00',
        fontId: 'montserrat-black',
        fontSize: 34,
        align: 'right',
        x: 1030 / 1080,
        y,
        color: colors[i]!,
      }),
    );
  });
  return listDesign('#0d0f16', elements);
};

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'news-banner',
    name: 'News banner',
    description: 'Character art, anime logo, NEW INFO badge, event logo, date and subtitle.',
    size: '1600 × 500',
    icon: Newspaper,
    hint: 'Tap the box for the art and the dashed slots for logos',
    build: newsBanner,
  },
  {
    id: 'collage-poster',
    name: 'Group poster',
    description: 'Background art with characters stacked in a pyramid, fading into the dark.',
    size: '4:5',
    icon: Users,
    hint: 'Tap the box for the background and the dashed slots for characters',
    build: collagePoster,
  },
  {
    id: 'honeycomb',
    name: 'Honeycomb',
    description: 'Hexagon frames in a honeycomb with white borders.',
    size: '4:5',
    icon: Hexagon,
    hint: 'Tap a hexagon to add a picture, and the background for the art behind',
    build: honeycomb,
  },
  {
    id: 'bubbles',
    name: 'Bubbles',
    description: 'Overlapping round frames of different sizes.',
    size: '4:5',
    icon: Circle,
    hint: 'Tap a circle to add a picture',
    build: bubbles,
  },
  {
    id: 'polaroids',
    name: 'Polaroid scatter',
    description: 'Tilted photos with thick white borders.',
    size: '4:5',
    icon: Images,
    hint: 'Tap a photo frame to add a picture',
    build: polaroids,
  },
  {
    id: 'tier-list',
    name: 'Tier list',
    description: 'S to D tiers with colored letter tiles and 4 picture slots per tier.',
    size: '4:5',
    icon: ListOrdered,
    hint: 'Tap a slot to add a picture; tap a letter or the title to change it',
    build: tierList,
  },
  {
    id: 'episode-preview',
    name: 'Episode preview',
    description: 'Wide art fading to dark, NEXT EPISODE badge, episode number, title and air time.',
    size: '16:9',
    icon: Tv,
    hint: 'Tap the box for the art, then edit the episode number and title',
    build: episodePreview,
  },
  {
    id: 'character-profile',
    name: 'Character profile',
    description: 'Character art with name, Japanese name, a short bio and four facts.',
    size: '4:5',
    icon: IdCard,
    hint: 'Tap the box for the background and the dashed slot for the character',
    build: characterProfile,
  },
  {
    id: 'ranking',
    name: 'Top 5 ranking',
    description: 'Numbered rows, each with a wide picture slot, title and details.',
    size: '4:5',
    icon: Trophy,
    hint: 'Tap a slot to add a picture, then edit each title',
    build: ranking,
  },
  {
    id: 'weekly-schedule',
    name: "This week's anime",
    description: 'Monday to Sunday rows with a picture slot, anime title and air time.',
    size: '4:5',
    icon: CalendarDays,
    hint: 'Tap a slot to add a picture, then edit the titles and times',
    build: weeklySchedule,
  },
];
