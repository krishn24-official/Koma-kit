import { Loader2, Scissors, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useT } from '@/i18n';
import { getTemplateSnapshot } from '@/store/selectors';
import { cutPauses } from '@/store/silenceActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { cutLength, findSilences } from '@/utils/silences';

/** Sound is checked at 16 kHz (as for captions). */
const RATE = 16000;
/** Seconds of each pause kept next to the words. */
const KEEP = 0.12;

const PAUSES = [
  { value: 0.3, label: '0.3 s' },
  { value: 0.5, label: '0.5 s' },
  { value: 1, label: '1 s' },
] as const;

const seconds = (s: number) => `${s.toFixed(1)} s`;

/**
 * Remove silences: finds the pauses in what's said (clips' sound and voice notes) and,
 * after showing where they are, cuts them out of the whole video at once.
 */
export function SilencesSection() {
  const t = useT();
  const cells = useEditorStore((s) => s.cells);
  const sounds = useEditorStore((s) => s.sounds);
  const [minPause, setMinPause] = useState(0.5);
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // The pauses found are for the video as it was: any change to it asks again.
  useEffect(() => setSamples(null), [cells, sounds]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const cuts = useMemo(
    () => (samples ? findSilences(samples, RATE, { minPause, keep: KEEP }) : []),
    [samples, minPause],
  );
  const total = samples ? samples.length / RATE : 0;
  const removed = cutLength(cuts);

  const find = async () => {
    const toast = useUiStore.getState().showToast;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    try {
      const { mixSpeech } = await import('@/utils/videoExport');
      const mix = await mixSpeech(getTemplateSnapshot(), controller.signal);
      if (!mix) {
        toast(t('Add a video with sound or a voice note first'), 'info');
        return;
      }
      if (mix.warning) toast(t(mix.warning), 'info');
      setSamples(mix.samples);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message = error instanceof Error ? error.message : String(error);
      toast(t("Couldn't read the sound: {message}", { message }), 'error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  };

  const cut = () => {
    const count = cuts.length;
    cutPauses(cuts);
    setSamples(null);
    useUiStore.getState().showToast(
      t('Cut {count} pauses: {seconds} shorter. Undo puts them back.', {
        count,
        seconds: seconds(removed),
      }),
      'success',
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-500">
        {t(
          'Cuts the pauses out of what you say, like jump cuts. Clips, voice notes, texts and captions all move up together.',
        )}
      </p>
      <div>
        <p className="mb-1.5 text-sm text-neutral-300">{t('Cut pauses longer than')}</p>
        <SegmentedControl
          ariaLabel={t('Cut pauses longer than')}
          value={minPause}
          onChange={setMinPause}
          options={PAUSES.map((p) => ({ value: p.value, label: p.label }))}
        />
      </div>

      {samples && (
        <div className="space-y-2 rounded-xl border border-neutral-800 p-3">
          {cuts.length === 0 ? (
            <p className="text-sm text-neutral-300">
              {t('No pauses that long. Try a shorter one.')}
            </p>
          ) : (
            <>
              <p className="text-sm text-neutral-200">
                {t('{count} pauses · {seconds} shorter ({from} → {to})', {
                  count: cuts.length,
                  seconds: seconds(removed),
                  from: seconds(total),
                  to: seconds(total - removed),
                })}
              </p>
              {/* The video from start to end, the pauses to cut in red. */}
              <div
                className="relative h-3 overflow-hidden rounded-full bg-emerald-600/70"
                role="img"
                aria-label={t('{count} pauses · {seconds} shorter ({from} → {to})', {
                  count: cuts.length,
                  seconds: seconds(removed),
                  from: seconds(total),
                  to: seconds(total - removed),
                })}
              >
                {cuts.map((c) => (
                  <div
                    key={c.from}
                    className="absolute inset-y-0 bg-red-500"
                    style={{
                      left: `${(c.from / total) * 100}%`,
                      width: `${Math.max(0.4, ((c.to - c.from) / total) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {cuts.length > 0 && (
              <Button variant="primary" size="sm" icon={<Scissors />} onClick={cut}>
                {t('Cut the pauses')}
              </Button>
            )}
            <Button size="sm" icon={<X />} onClick={() => setSamples(null)}>
              {t('Cancel')}
            </Button>
          </div>
        </div>
      )}

      {!samples && (
        <Button
          size="sm"
          icon={busy ? <Loader2 className="animate-spin" /> : <Search />}
          disabled={busy}
          onClick={() => void find()}
        >
          {busy ? t('Listening for pauses…') : t('Find pauses')}
        </Button>
      )}
    </div>
  );
}
