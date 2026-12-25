import { BadgeCheck, Download, Lock, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';
import { useModelAskStore } from '@/store/modelAsk';
import { DEVICE_MODELS, formatBytes } from '@/utils/deviceStorage';

function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-emerald-400 [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <span>
        <span className="block text-sm font-semibold text-neutral-100">{title}</span>
        <span className="block text-sm text-neutral-400">{children}</span>
      </span>
    </li>
  );
}

/**
 * Before an AI model is downloaded: what it's for, and plainly that it's free, safe,
 * private and removable, so a big download doesn't look like something shady.
 */
export function ModelAskDialog() {
  const ask = useModelAskStore((s) => s.ask);
  const answer = useModelAskStore((s) => s.answer);
  const t = useT();

  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask, answer]);

  const model = ask && DEVICE_MODELS.find((m) => m.id === ask.id);
  if (!ask || !model) return null;
  const size = formatBytes(model.bytes);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) answer(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="model-ask-title"
        aria-describedby="model-ask-why"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
          <div>
            <h2 id="model-ask-title" className="text-lg font-semibold text-white">
              {t('Download a free AI helper?')}
            </h2>
            <p id="model-ask-why" className="mt-1 text-sm text-neutral-300">
              {t(
                'To do this, Koma Kit needs the “{name}” model ({size}). It {use}. It is downloaded once, then works on your device, even offline.',
                { name: t(model.name), size, use: t(model.use).toLowerCase() },
              )}
            </p>
          </div>
          <ul className="space-y-3">
            <Point icon={<BadgeCheck />} title={t('Free, now and later')}>
              {t('An open-source model. No account, no payment, no ads.')}
            </Point>
            {model.works === 'sound' ? (
              <Point icon={<Lock />} title={t('Your videos and voice stay with you')}>
                {t(
                  'The model runs inside this page on your device. Your videos and voice are never uploaded or shared.',
                )}
              </Point>
            ) : model.works === 'videos' ? (
              <Point icon={<Lock />} title={t('Your videos stay with you')}>
                {t(
                  'The model runs inside this page on your device. Your videos are never uploaded or shared.',
                )}
              </Point>
            ) : (
              <Point icon={<Lock />} title={t('Your pictures stay with you')}>
                {t(
                  'The model runs inside this page on your device. Your pictures are never uploaded or shared.',
                )}
              </Point>
            )}
            <Point icon={<ShieldCheck />} title={t('Safe for your device')}>
              {t(
                "It's a data file the app reads, not an app or program. It can't see your other files, photos or apps, and it doesn't change any settings.",
              )}
            </Point>
            <Point icon={<Trash2 />} title={t('Remove it any time')}>
              {t('Home → Storage on this device → Delete. You can download it again later.')}
            </Point>
            <Point icon={<Wifi />} title={t('About {size} of data', { size })}>
              {t('Best on Wi-Fi if your mobile data is limited. Only this first time.')}
            </Point>
          </ul>
          <details className="rounded-lg border border-neutral-800 px-3 py-2 text-xs text-neutral-400">
            <summary className="cursor-pointer text-neutral-300">
              {t('Where it comes from')}
            </summary>
            <p className="mt-2">
              {t('Made by {by}, shared under the {license} license.', {
                by: model.by,
                license: model.license,
              })}{' '}
              <a
                href={model.page}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-400 underline"
              >
                {t('See it on its public page')}
              </a>
            </p>
            <p className="mt-1">
              {t(
                'Downloaded from Hugging Face, a well-known site for open AI models, from a fixed version that cannot be changed.',
              )}
            </p>
          </details>
        </div>
        <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            onClick={() => answer(true)}
          >
            {t('Download ({size})', { size })}
          </Button>
          <Button size="lg" fullWidth onClick={() => answer(false)}>
            {ask.options.decline ? t(ask.options.decline) : t('Not now')}
          </Button>
        </div>
      </div>
    </div>
  );
}
