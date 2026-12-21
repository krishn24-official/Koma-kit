import { AudioLines, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  CAPTION_LANGUAGES,
  SPEECH_MODELS,
  lastSpeechModel,
  rememberSpeechModel,
  speechModelId,
  speechModelMb,
  type CaptionLanguage,
  type SpeechModelKind,
} from '@/constants/speechModel';
import { useT } from '@/i18n';
import { askModel } from '@/store/modelAsk';
import { getTemplateSnapshot } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { CanvasElement, TextElement } from '@/types';
import {
  CAPTION_LOOKS,
  getCaptionLook,
  isAutoCaption,
  makeCaptions,
  wordsFromCaptions,
  type CaptionLookId,
  type HeardWord,
} from '@/utils/captions';

/** Where the captions sit (share of the height from the top). */
const PLACES = [
  { value: 0.5, label: 'Middle' },
  { value: 0.66, label: 'Lower' },
  { value: 0.78, label: 'Bottom' },
] as const;

const WORDS_PER_LINE = [
  { value: 2, label: '2 words' },
  { value: 3, label: '3 words' },
  { value: 5, label: '5 words' },
] as const;

const HIGHLIGHTS = ['#ffe600', '#4ade80', '#ff3b5c', '#38bdf8', '#ffffff', '#a855f7'];

type Busy = { stage: 'mix' | 'download' | 'listen'; fraction: number } | null;

const isCaption = (el: CanvasElement): el is TextElement => isAutoCaption(el);

/**
 * Captions from what's said in the video: the clips' sound and voice notes are heard by
 * a speech model on the device, and each short line shows while it's said, the word
 * being said lit up. Changing the look, length or place restyles captions already made.
 */
export function CaptionsSection() {
  const t = useT();
  const elements = useEditorStore((s) => s.elements);
  const replaceElements = useEditorStore((s) => s.replaceElements);
  const captions = elements.filter(isCaption);

  const [model, setModel] = useState<SpeechModelKind>(lastSpeechModel);
  const [language, setLanguage] = useState<CaptionLanguage>('auto');
  const [lookId, setLookId] = useState<CaptionLookId>('bold');
  const [maxWords, setMaxWords] = useState(3);
  const [y, setY] = useState(0.66);
  const [highlight, setHighlight] = useState(getCaptionLook('bold').highlight);
  const [busy, setBusy] = useState<Busy>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Leaving the panel stops listening.
  useEffect(() => () => abortRef.current?.abort(), []);

  const look = { ...getCaptionLook(lookId), highlight };

  /** Puts `words` on the design as captions, in place of the ones made before. */
  const place = (words: HeardWord[], settings = { look, maxWords, y }) => {
    const all = useEditorStore.getState().elements;
    const made = makeCaptions(words, settings.look, settings.maxWords, settings.y);
    replaceElements([...all.filter((el) => !isAutoCaption(el)), ...made]);
    return made.length;
  };

  /** Makes the captions already there again with changed settings. */
  const restyle = (
    changes: Partial<{ lookId: CaptionLookId; maxWords: number; y: number; highlight: string }>,
  ) => {
    const nextLook = changes.lookId ?? lookId;
    const nextHighlight =
      changes.highlight ?? (changes.lookId ? getCaptionLook(changes.lookId).highlight : highlight);
    if (changes.lookId) setLookId(changes.lookId);
    if (changes.maxWords) setMaxWords(changes.maxWords);
    if (changes.y !== undefined) setY(changes.y);
    setHighlight(nextHighlight);
    if (captions.length === 0) return;
    place(wordsFromCaptions(captions), {
      look: { ...getCaptionLook(nextLook), highlight: nextHighlight },
      maxWords: changes.maxWords ?? maxWords,
      y: changes.y ?? y,
    });
  };

  const make = async () => {
    const toast = useUiStore.getState().showToast;
    if (!(await askModel(speechModelId(model)))) return;
    rememberSpeechModel(model);
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy({ stage: 'mix', fraction: 0 });
    try {
      const { mixSpeech } = await import('@/utils/videoExport');
      const mix = await mixSpeech(getTemplateSnapshot(), controller.signal);
      if (!mix) {
        toast(t('Add a video with sound or a voice note first'), 'info');
        return;
      }
      const { transcribe } = await import('@/utils/speech/transcribe');
      const words = await transcribe(mix.samples, {
        model,
        language,
        signal: controller.signal,
        onProgress: (stage, fraction) => setBusy({ stage, fraction }),
      });
      const count = words.length > 0 ? place(words) : 0;
      if (count === 0) {
        toast(t('No speech found in the video'), 'info');
        return;
      }
      toast(t('{count} captions added. Tap one to fix a word.', { count }), 'success');
      if (mix.warning) toast(t(mix.warning), 'info');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message = error instanceof Error ? error.message : String(error);
      toast(t("Couldn't make captions: {message}", { message }), 'error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  const percent = busy ? Math.round(busy.fraction * 100) : 0;
  const busyLabel = !busy
    ? ''
    : busy.stage === 'mix'
      ? t('Getting the sound…')
      : busy.stage === 'download'
        ? t('Downloading the speech model… {percent}%', { percent })
        : t('Listening… {percent}%', { percent });

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-500">
        {t(
          "Captions from what's said in your video and voice notes, word by word. Made on your device; nothing is uploaded.",
        )}
      </p>

      <Field label={t('Language')}>
        {(id) => (
          <select
            id={id}
            value={language}
            disabled={!!busy}
            onChange={(e) => setLanguage(e.target.value as CaptionLanguage)}
            className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800/60 px-2 text-sm text-neutral-100 focus:border-brand-500 focus:outline-none"
          >
            {CAPTION_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.label)}
              </option>
            ))}
          </select>
        )}
      </Field>

      <div>
        <p className="mb-1.5 text-sm text-neutral-300">{t('Speech model')}</p>
        <SegmentedControl
          ariaLabel={t('Speech model')}
          value={model}
          onChange={setModel}
          options={(['quick', 'better'] as const).map((kind) => ({
            value: kind,
            label: `${t(SPEECH_MODELS[kind].label)} · ${speechModelMb(kind)} MB`,
            hint: t(SPEECH_MODELS[kind].hint),
          }))}
        />
      </div>

      <div>
        <p className="mb-1.5 text-sm text-neutral-300">{t('Look')}</p>
        <SegmentedControl
          ariaLabel={t('Caption look')}
          value={lookId}
          onChange={(id) => restyle({ lookId: id })}
          options={CAPTION_LOOKS.map((l) => ({ value: l.id, label: t(l.label) }))}
        />
      </div>

      {look.words === 0 && (
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">{t('Words on a line')}</p>
          <SegmentedControl
            ariaLabel={t('Words on a line')}
            value={maxWords}
            onChange={(n) => restyle({ maxWords: n })}
            options={WORDS_PER_LINE.map((w) => ({ value: w.value, label: t(w.label) }))}
          />
        </div>
      )}

      <div>
        <p className="mb-1.5 text-sm text-neutral-300">{t('Place')}</p>
        <SegmentedControl
          ariaLabel={t('Caption place')}
          value={y}
          onChange={(v) => restyle({ y: v })}
          options={PLACES.map((p) => ({ value: p.value, label: t(p.label) }))}
        />
      </div>

      {lookId !== 'one-word' && (
        <ColorPicker
          label={t('Word being said')}
          value={highlight}
          swatches={HIGHLIGHTS}
          onChange={(color) => restyle({ highlight: color })}
        />
      )}

      {busy ? (
        <div className="space-y-2 rounded-xl border border-neutral-800 p-3">
          <div className="flex items-center gap-2 text-sm text-neutral-200">
            <Loader2 className="size-4 animate-spin text-brand-400" aria-hidden />
            <span className="tabular-nums">{busyLabel}</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-neutral-800"
            role="progressbar"
            aria-label={busyLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full bg-brand-500 transition-[width]"
              style={{ width: `${busy.stage === 'mix' ? 5 : percent}%` }}
            />
          </div>
          <p className="text-xs text-neutral-500">
            {t('Keep this screen open. Long videos can take a few minutes on phones.')}
          </p>
          <Button size="sm" icon={<X />} onClick={() => abortRef.current?.abort()}>
            {t('Cancel')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" icon={<AudioLines />} onClick={() => void make()}>
            {captions.length > 0 ? t('Make captions again') : t('Make captions')}
          </Button>
          {captions.length > 0 && (
            <Button
              size="sm"
              icon={<Trash2 />}
              onClick={() =>
                replaceElements(
                  useEditorStore.getState().elements.filter((el) => !isAutoCaption(el)),
                )
              }
            >
              {t('Remove captions')}
            </Button>
          )}
        </div>
      )}
      {captions.length > 0 && !busy && (
        <p className="text-xs text-neutral-500">
          {t('{count} captions. Fix a word in the list below or tap it on the canvas.', {
            count: captions.length,
          })}
        </p>
      )}
    </div>
  );
}
