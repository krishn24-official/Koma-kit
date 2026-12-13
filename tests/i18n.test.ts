import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n';
import { HINDI } from '@/i18n/hi';

/** The screens that are translated (others stay English for now). */
const TRANSLATED = [
  'src/components/home/HomeScreen.tsx',
  'src/components/home/NavSidebar.tsx',
  'src/components/home/ToolSearch.tsx',
  'src/components/layout/Header.tsx',
  'src/components/ui/ToolDialog.tsx',
  'src/components/ui/ModelAskDialog.tsx',
  'src/components/editor/PassportPhotoDialog.tsx',
  'src/components/editor/FormPhotoDialog.tsx',
  'src/components/editor/CompressImageDialog.tsx',
  ...readdirSync('src/components/sticker').map((f) => `src/components/sticker/${f}`),
  ...readdirSync('src/components/tools').map((f) => `src/components/tools/${f}`),
];
/** Files whose option labels show in those screens. */
const LABELS = [
  ...TRANSLATED,
  'src/utils/sticker.ts',
  'src/utils/stickerSounds.ts',
  'src/constants/cutoutModel.ts',
  'src/utils/passportPhoto.ts',
];

const unquote = (s: string) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');

function textsIn(files: string[], pattern: RegExp): string[] {
  const found = new Set<string>();
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(pattern)) {
      found.add(unquote(m[1] ?? m[2] ?? ''));
    }
  }
  return [...found];
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('Hindi', () => {
  it('has every text the translated screens use', () => {
    const used = [
      ...textsIn(TRANSLATED, /\bt(?:Now)?\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g),
      ...textsIn(
        ['src/constants/tools.ts'],
        /(?:title|text): (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g,
      ),
      ...textsIn(LABELS, /(?:label|hint): '((?:[^'\\]|\\.)*)'/g),
    ];
    expect(used.length).toBeGreaterThan(150);
    // Sizes and format names ("35 × 45 mm", "JPG", "A4") read the same in Hindi.
    const words = used.filter((text) => /[a-z]{3}/.test(text));
    expect(words.filter((text) => !(text in HINDI))).toEqual([]);
  });

  it('keeps the same {parts} as the English', () => {
    for (const [english, hindi] of Object.entries(HINDI)) {
      expect(placeholders(hindi), english).toEqual(placeholders(english));
    }
  });
});

describe('translate', () => {
  it('fills in the parts, and falls back to English', () => {
    expect(translate('hi', 'Save {n} stickers', { n: 3 })).toBe('3 स्टिकर सेव करें');
    expect(translate('en', 'Save {n} stickers', { n: 3 })).toBe('Save 3 stickers');
    expect(translate('hi', 'Something not translated yet')).toBe('Something not translated yet');
    expect(translate('en', 'Hi {name}', {})).toBe('Hi {name}');
  });
});
