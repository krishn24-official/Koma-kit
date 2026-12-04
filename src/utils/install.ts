/**
 * Installing the site as an app (Chrome, Edge and Samsung Internet on Android and
 * desktop). The browser announces once that it can be installed; the event is kept so a
 * button can open the install prompt later. Imported early (main.tsx) so the
 * announcement isn't missed.
 */
import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep it for our own button instead of the browser's mini bar.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** True while the browser offers to install the app. */
export const useCanInstall = (): boolean =>
  useSyncExternalStore(subscribe, () => deferred !== null);

/** True when running as the installed app. */
export const isInstalledApp = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;

/** Opens the browser's install prompt. Resolves true if the app was installed. */
export async function installApp(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  // A prompt can only be shown once.
  deferred = null;
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}
