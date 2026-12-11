/**
 * The app's language. English is written in the code; other languages map each English
 * text to its translation, and anything not translated yet stays in English. Texts with
 * {name} parts get them filled in.
 *
 * The choice is kept on the device; the first time, the phone's own language decides.
 */
import { create } from 'zustand';
import { HINDI } from './hi';

export type Lang = 'en' | 'hi';

export const LANGUAGES: ReadonlyArray<{ value: Lang; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी' },
];

const KEY = 'koma-kit-lang';

const TABLES: Record<Lang, Readonly<Record<string, string>>> = { en: {}, hi: HINDI };

/** The saved choice, or the phone's language the first time. */
export function startLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'hi') return saved;
  } catch {
    // Storage blocked: use the phone's language.
  }
  const phone = typeof navigator === 'undefined' ? '' : navigator.language;
  return phone.toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

interface LangState {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

export const useLangStore = create<LangState>((set) => ({
  lang: startLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // Kept for this visit only.
    }
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    set({ lang });
  },
}));

/** `text` in `lang`, with {name} parts filled from `values`. */
export function translate(
  lang: Lang,
  text: string,
  values?: Record<string, string | number>,
): string {
  const out = TABLES[lang][text] ?? text;
  if (!values) return out;
  return out.replace(/\{(\w+)\}/g, (all, name: string) =>
    name in values ? String(values[name]) : all,
  );
}

/** For code outside components (toasts): the current language's text. */
export const t = (text: string, values?: Record<string, string | number>): string =>
  translate(useLangStore.getState().lang, text, values);

/** In components: a `t` that redraws them when the language changes. */
export function useT(): (text: string, values?: Record<string, string | number>) => string {
  const lang = useLangStore((s) => s.lang);
  return (text, values) => translate(lang, text, values);
}

// The page says which language it's in (screen readers, fonts for Devanagari).
if (typeof document !== 'undefined') document.documentElement.lang = useLangStore.getState().lang;
