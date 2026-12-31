import { Captions, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/Field';
import { TimeInput } from '@/components/ui/TimeInput';
import { createSubtitle } from '@/constants/elements';
import { useEditorStore } from '@/store/useEditorStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import type { TextElement } from '@/types';
import { editCaptionText } from '@/utils/captions';
import { formatTime } from '@/utils/timeline';

/** How long a new line stays on screen. */
const LINE_LENGTH = 2.5;

/**
 * Subtitles you type. Each line is a text on the canvas with a start and an end, so
 * the video download includes it for that stretch and hides it the rest of the time.
 */
export function SubtitlesSection() {
  const elements = useEditorStore((s) => s.elements);
  const addElement = useEditorStore((s) => s.addElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const current = usePlaybackStore((s) => s.currentTime);
  const [line, setLine] = useState('');
  const [from, setFrom] = useState(() => usePlaybackStore.getState().currentTime);
  const [until, setUntil] = useState(
    () => usePlaybackStore.getState().currentTime + LINE_LENGTH,
  );

  const lines = elements
    .filter((el): el is TextElement => el.type === 'text' && Boolean(el.subtitle) && !el.hidden)
    .slice()
    .sort((a, b) => (a.timing?.from ?? 0) - (b.timing?.from ?? 0));

  const add = () => {
    const text = line.trim();
    if (!text) return;
    const start = Math.max(0, from);
    const end = Math.max(start + 0.2, until);
    addElement(createSubtitle(text, start, end));
    setLine('');
    setFrom(end);
    setUntil(end + LINE_LENGTH);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-500">
        A line at the bottom, between two times. It is part of the video.
      </p>
      <TextInput
        aria-label="Subtitle line"
        placeholder="Type a line"
        value={line}
        onChange={(e) => setLine(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
      />
      <div className="flex flex-wrap items-end gap-2">
        <TimeInput label="Starts" value={from} onChange={(v) => setFrom(v ?? 0)} />
        <TimeInput
          label="Ends"
          value={until}
          onChange={(v) => setUntil(v ?? from + LINE_LENGTH)}
        />
        <Button size="sm" variant="ghost" onClick={() => {
          setFrom(current);
          setUntil(current + LINE_LENGTH);
        }}>
          From here
        </Button>
      </div>
      <Button size="sm" icon={<Captions />} disabled={!line.trim()} onClick={add}>
        Add line
      </Button>
      {lines.length > 0 && (
        <ul className="space-y-2">
          {lines.map((el) => (
            <SubtitleRow
              key={el.id}
              element={el}
              onChange={(text) => updateElement(el.id, editCaptionText(el, text))}
              onRemove={() => removeElement(el.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SubtitleRow({
  element,
  onChange,
  onRemove,
}: {
  element: TextElement;
  onChange: (text: string) => void;
  onRemove: () => void;
}) {
  const from = element.timing?.from ?? 0;
  const until = element.timing?.until;
  return (
    <li className="flex items-center gap-2">
      <TextInput
        aria-label="Subtitle line"
        value={element.text}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1"
      />
      <span className="shrink-0 text-[11px] text-neutral-500 tabular-nums">
        {formatTime(from)}–{until === null || until === undefined ? 'end' : formatTime(until)}
      </span>
      <IconButton label="Remove line" icon={<Trash2 />} onClick={onRemove} />
    </li>
  );
}
