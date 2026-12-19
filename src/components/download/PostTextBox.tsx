import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea, TextInput } from '@/components/ui/Field';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { ALT_TEXT_LIMIT } from '@/utils/designText';

const readKept = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

async function copyText(value: string, what: string) {
  try {
    await navigator.clipboard.writeText(value);
    useUiStore.getState().showToast(`${what} copied`, 'success');
  } catch {
    useUiStore.getState().showToast("Couldn't copy. Select the text and copy it", 'error');
  }
}

interface PostTextBoxProps {
  /** Suggested caption. */
  post: string;
  /** Suggested alt text: one for a single picture, or one per slide, in posting order. */
  alts: string[];
  /** Where the hashtags are kept between visits (different tools keep their own). */
  hashtagsKey: string;
  hashtagsHint: string;
  /** What the suggestions were made from, e.g. "the chart's numbers". */
  madeFrom: string;
  /** What each of several pictures is called: "Slide" or "Picture". */
  itemName?: string;
  /** True when the suggestions already say everything shown (charts, lists). */
  complete?: boolean;
}

/**
 * A caption (with hashtags kept for next time) and alt text for each picture, ready to
 * edit and copy. Re-mount it (with a `key`) to start again from new suggestions.
 */
export function PostTextBox({
  post,
  alts: suggested,
  hashtagsKey,
  hashtagsHint,
  madeFrom,
  itemName = 'Slide',
  complete = false,
}: PostTextBoxProps) {
  const [hashtags, setHashtags] = useState(() => readKept(hashtagsKey));
  const [text, setText] = useState(post);
  const [alts, setAlts] = useState(suggested);
  const full = [text.trim(), hashtags.trim()].filter(Boolean).join('\n\n');
  const many = alts.length > 1;

  const keepHashtags = (value: string) => {
    setHashtags(value);
    try {
      localStorage.setItem(hashtagsKey, value);
    } catch {
      // Not kept: storage unavailable.
    }
  };

  return (
    <details className="rounded-lg border border-neutral-800 p-3">
      <summary className="cursor-pointer text-sm font-medium text-neutral-200">
        Post text and alt text
      </summary>
      <div className="mt-3 space-y-2">
        <TextArea
          aria-label="Post text"
          rows={4}
          value={text}
          placeholder="Write the post's text"
          onChange={(e) => setText(e.target.value)}
        />
        <TextInput
          aria-label="Hashtags"
          value={hashtags}
          maxLength={200}
          placeholder={hashtagsHint}
          onChange={(e) => keepHashtags(e.target.value)}
        />
        <Button
          size="sm"
          fullWidth
          icon={<Copy />}
          disabled={!full}
          onClick={() => void copyText(full, 'Post text')}
        >
          Copy post text
        </Button>
        <p className="text-xs text-neutral-500">
          Made from {madeFrom}. Change anything before copying.
        </p>

        <p className="pt-2 text-sm font-medium text-neutral-200">
          {many
            ? `Alt text for each ${itemName.toLowerCase()} (${alts.length})`
            : 'Alt text (picture description)'}
        </p>
        <ol className="space-y-3">
          {alts.map((alt, i) => {
            const name = many ? `${itemName} ${i + 1}` : 'Alt text';
            const over = alt.length > ALT_TEXT_LIMIT;
            return (
              <li key={i} className="space-y-1.5">
                {many && <p className="text-xs font-semibold text-neutral-400">{name}</p>}
                <TextArea
                  aria-label={many ? `Alt text for ${name.toLowerCase()}` : 'Alt text'}
                  rows={many ? 3 : 4}
                  value={alt}
                  placeholder="Say what the picture shows"
                  onChange={(e) =>
                    setAlts((list) => list.map((a, j) => (j === i ? e.target.value : a)))
                  }
                />
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex-1 text-xs tabular-nums',
                      over ? 'text-amber-300' : 'text-neutral-500',
                    )}
                  >
                    {alt.length} / {ALT_TEXT_LIMIT}
                    {over && ' · too long for X'}
                  </span>
                  <Button
                    size="sm"
                    icon={<Copy />}
                    disabled={!alt.trim()}
                    onClick={() =>
                      void copyText(alt.trim(), many ? `Alt text ${i + 1}` : 'Alt text')
                    }
                  >
                    {many ? `Copy ${i + 1}` : 'Copy alt text'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-neutral-500">
          For people using screen readers. Paste it where X or Instagram asks to describe
          {many ? ' each picture' : ' the picture'} (Alt, or Accessibility).
          {!complete &&
            " The app can't see what your pictures show, so add who or what is in them."}
        </p>
      </div>
    </details>
  );
}
