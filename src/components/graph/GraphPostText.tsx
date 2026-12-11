import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea, TextInput } from '@/components/ui/Field';
import { useGraphStore } from '@/store/useGraphStore';
import { useUiStore } from '@/store/useUiStore';
import { altText, postText } from '@/utils/graph';

const HASHTAGS_KEY = 'koma-graph-hashtags';

const readHashtags = () => {
  try {
    return localStorage.getItem(HASHTAGS_KEY) ?? '';
  } catch {
    return '';
  }
};

/** A caption for the post, made from the chart's numbers, with hashtags kept for next time. */
export function GraphPostText() {
  const [hashtags, setHashtags] = useState(readHashtags);
  const [text, setText] = useState(() => {
    const { data, look } = useGraphStore.getState();
    return postText(data, look);
  });
  const [alt, setAlt] = useState(() => {
    const { data, look } = useGraphStore.getState();
    return altText(data, look);
  });
  const full = [text.trim(), hashtags.trim()].filter(Boolean).join('\n\n');

  const keepHashtags = (value: string) => {
    setHashtags(value);
    try {
      localStorage.setItem(HASHTAGS_KEY, value);
    } catch {
      // Not kept: storage unavailable.
    }
  };

  const copy = async (value = full, what = 'Post text') => {
    try {
      await navigator.clipboard.writeText(value);
      useUiStore.getState().showToast(`${what} copied`, 'success');
    } catch {
      useUiStore.getState().showToast("Couldn't copy. Select the text and copy it", 'error');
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
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <TextInput
          aria-label="Hashtags"
          value={hashtags}
          maxLength={200}
          placeholder="Hashtags, kept for next time: #BoxOffice #Movies"
          onChange={(e) => keepHashtags(e.target.value)}
        />
        <Button size="sm" fullWidth icon={<Copy />} disabled={!full} onClick={() => void copy()}>
          Copy post text
        </Button>
        <p className="text-xs text-neutral-500">
          Made from the chart&apos;s numbers. Change anything before copying.
        </p>
        <p className="pt-2 text-sm font-medium text-neutral-200">Alt text (picture description)</p>
        <TextArea
          aria-label="Alt text"
          rows={4}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
        />
        <Button
          size="sm"
          fullWidth
          icon={<Copy />}
          disabled={!alt.trim()}
          onClick={() => void copy(alt.trim(), 'Alt text')}
        >
          Copy alt text
        </Button>
        <p className="text-xs text-neutral-500">
          For people using screen readers. Paste it where X and Instagram ask to describe the
          picture (Alt or Accessibility).
        </p>
      </div>
    </details>
  );
}
