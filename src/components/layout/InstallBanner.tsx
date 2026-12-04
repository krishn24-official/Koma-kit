import { Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useUiStore } from '@/store/useUiStore';
import { installApp, isInstalledApp, useCanInstall } from '@/utils/install';

const DISMISSED_KEY = 'koma-install-dismissed';
/** Not right away: after the visitor has had a moment with the editor. */
const DELAY_MS = 20_000;

const wasDismissed = () => {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Offers to install Koma Kit as an app (where the browser allows it): it then opens from
 * the home screen and shows up in the phone's Share menu, so sharing a post from the X
 * app makes a post card. Shown once; "Not now" hides it for good.
 */
export function InstallBanner() {
  const canInstall = useCanInstall();
  const [dismissed, setDismissed] = useState(wasDismissed);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!canInstall || dismissed) return;
    const timer = setTimeout(() => setReady(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, [canInstall, dismissed]);

  if (!canInstall || dismissed || !ready || isInstalledApp()) return null;

  const hide = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Private mode: hidden for this visit only.
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="install-title"
      className="fixed inset-x-3 top-16 z-40 rounded-xl border border-neutral-800 bg-neutral-900/95 p-3 shadow-2xl backdrop-blur sm:right-4 sm:left-auto sm:w-96"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-400">
          <Smartphone className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p id="install-title" className="text-sm font-semibold">
            Install Koma Kit
          </p>
          <p className="mt-0.5 text-xs text-neutral-400">
            Open it from your home screen, and share a post from the X app to Koma Kit to make a
            post card in one tap.
          </p>
        </div>
        <IconButton label="Close" icon={<X />} className="-mt-1 -mr-1 size-8" onClick={hide} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button size="sm" variant="ghost" onClick={hide}>
          Not now
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            void installApp().then((installed) => {
              hide();
              if (installed) {
                useUiStore.getState().showToast('Koma Kit installed', 'success');
              }
            })
          }
        >
          Install
        </Button>
      </div>
    </div>
  );
}
