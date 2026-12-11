/**
 * Ready-made greeting stickers: the words in English or Hindi, an emoji to start with
 * (swap in your own photo), and a caption colour that suits the day.
 */

export interface Greeting {
  id: string;
  en: string;
  hi: string;
  emoji: string;
  color: string;
}

export const GREETINGS: ReadonlyArray<Greeting> = [
  { id: 'morning', en: 'Good morning', hi: 'सुप्रभात', emoji: '☀️', color: '#facc15' },
  { id: 'night', en: 'Good night', hi: 'शुभ रात्रि', emoji: '🌙', color: '#c7d2fe' },
  { id: 'birthday', en: 'Happy birthday', hi: 'जन्मदिन मुबारक', emoji: '🎂', color: '#f9a8d4' },
  { id: 'diwali', en: 'Happy Diwali', hi: 'शुभ दीपावली', emoji: '🪔', color: '#fdba74' },
  { id: 'holi', en: 'Happy Holi', hi: 'होली मुबारक', emoji: '🎨', color: '#67e8f9' },
  { id: 'eid', en: 'Eid Mubarak', hi: 'ईद मुबारक', emoji: '🕌', color: '#6ee7b7' },
  { id: 'new-year', en: 'Happy New Year', hi: 'नया साल मुबारक', emoji: '🎆', color: '#fde047' },
  { id: 'congrats', en: 'Congratulations', hi: 'बधाई हो', emoji: '🎉', color: '#fcd34d' },
  { id: 'thanks', en: 'Thank you', hi: 'धन्यवाद', emoji: '🙏', color: '#ffffff' },
];

export const greetingText = (greeting: Greeting, lang: 'en' | 'hi'): string =>
  lang === 'hi' ? greeting.hi : greeting.en;
