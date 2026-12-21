import { Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { toDesignSize } from '@/constants/canvasSizes';
import { useT } from '@/i18n';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { CanvasElement } from '@/types';
import { cn } from '@/utils/cn';
import {
  BAR_COLORS,
  createHook,
  createProgressBar,
  HOOK_LOOKS,
  HOOK_SECONDS,
  isHook,
  isProgressBar,
  type BarEdge,
  type HookLookId,
} from '@/utils/hook';

/** Puts `added` on the canvas in place of the elements `replaced` picks, selected (one undo step). */
function putInstead(replaced: (el: CanvasElement) => boolean, added: CanvasElement) {
  useEditorStore.setState((s) => ({
    elements: [...s.elements.filter((el) => !replaced(el)), added],
    selection: { kind: 'element', id: added.id },
  }));
}

function removeWhere(test: (el: CanvasElement) => boolean) {
  useEditorStore.setState((s) => {
    const sel = s.selection;
    const gone = sel?.kind === 'element' && s.elements.some((el) => el.id === sel.id && test(el));
    return { elements: s.elements.filter((el) => !test(el)), selection: gone ? null : sel };
  });
}

/**
 * Hook text and progress bar: a big line in the first seconds of a video that makes
 * people stay, and a bar along an edge that fills as it plays.
 */
export function HookSection() {
  const t = useT();
  const hasHook = useEditorStore((s) => s.elements.some(isHook));
  const hasBar = useEditorStore((s) => s.elements.some(isProgressBar));
  const [text, setText] = useState('');
  const [look, setLook] = useState<HookLookId>('bold');
  const [seconds, setSeconds] = useState<number>(3);
  const [edge, setEdge] = useState<BarEdge>('bottom');
  const [color, setColor] = useState<string>(BAR_COLORS[0]);

  const size = () => toDesignSize(useEditorStore.getState().canvasSize);

  const addHook = () => {
    const words = text.trim();
    if (!words) {
      useUiStore.getState().showToast(t('Type the hook first'), 'info');
      return;
    }
    putInstead(isHook, createHook(words, look, seconds, size().height));
  };

  const addBar = () => putInstead(isProgressBar, createProgressBar(edge, color, size()));

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="text-xs text-neutral-500">
          {t('A big line in the first seconds that makes people stay. Say why to watch.')}
        </p>
        <Field label={t('Hook')}>
          {(id) => (
            <TextInput
              id={id}
              value={text}
              maxLength={60}
              placeholder={t('Wait for the end…')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addHook()}
            />
          )}
        </Field>
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('Look')}</p>
          <SegmentedControl
            ariaLabel={t('Look')}
            value={look}
            onChange={setLook}
            options={HOOK_LOOKS.map((l) => ({ value: l.id, label: t(l.label) }))}
          />
        </div>
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('Shows for')}</p>
          <SegmentedControl
            ariaLabel={t('Shows for')}
            value={seconds}
            onChange={setSeconds}
            options={HOOK_SECONDS.map((s) => ({ value: s, label: `${s} s` }))}
          />
        </div>
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" icon={<Sparkles />} onClick={addHook}>
            {hasHook ? t('Change the hook') : t('Add hook')}
          </Button>
          {hasHook && (
            <Button icon={<Trash2 />} onClick={() => removeWhere(isHook)}>
              {t('Remove')}
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3 border-t border-neutral-800 pt-4">
        <p className="text-sm font-medium text-neutral-200">{t('Progress bar')}</p>
        <p className="text-xs text-neutral-500">
          {t('A bar along the edge that fills as the video plays, so people see how long is left.')}
        </p>
        <SegmentedControl
          ariaLabel={t('Edge')}
          value={edge}
          onChange={setEdge}
          options={[
            { value: 'top', label: t('Top') },
            { value: 'bottom', label: t('Bottom') },
          ]}
        />
        <div className="flex gap-2" role="radiogroup" aria-label={t('Bar color')}>
          {BAR_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              onClick={() => setColor(c)}
              className={cn(
                'h-9 w-9 rounded-full border-2',
                color === c ? 'border-brand-400' : 'border-neutral-700',
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" onClick={addBar}>
            {hasBar ? t('Change the bar') : t('Add progress bar')}
          </Button>
          {hasBar && (
            <Button icon={<Trash2 />} onClick={() => removeWhere(isProgressBar)}>
              {t('Remove')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
