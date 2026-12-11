import { useState } from 'react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { LANGUAGES, useLangStore, useT, type Lang } from '@/i18n';
import { GREETINGS, greetingText, type Greeting } from '@/utils/stickerGreetings';

/** Greetings to start a sticker from (good morning, festivals…), in English or Hindi. */
export function StickerGreetings({ onPick }: { onPick: (greeting: Greeting, lang: Lang) => void }) {
  const t = useT();
  const appLang = useLangStore((s) => s.lang);
  const [lang, setLang] = useState<Lang>(appLang);
  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-400 uppercase">
          {t('Greetings')}
        </p>
        <div className="w-40">
          <SegmentedControl
            ariaLabel={t('Greeting language')}
            options={LANGUAGES}
            value={lang}
            onChange={setLang}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {GREETINGS.map((greeting) => (
          <button
            key={greeting.id}
            type="button"
            lang={lang}
            onClick={() => onPick(greeting, lang)}
            className="flex flex-col items-center gap-1 rounded-lg border border-neutral-800 px-1 py-2 text-xs text-neutral-200 hover:border-brand-500"
          >
            <span className="text-2xl leading-none" aria-hidden>
              {greeting.emoji}
            </span>
            <span className="line-clamp-2 text-center">{greetingText(greeting, lang)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
