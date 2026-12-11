/**
 * Crash reports from real phones: when part of the app breaks, a short note (what broke,
 * where in the code, which screen) goes to /api/error-report and becomes one line in
 * the Vercel logs. Nothing the person made or typed is sent: quoted text, links' queries
 * and long numbers are taken out of the message first.
 */

export interface ErrorNote {
  message: string;
  /** The first few places in the app's code, as file:line:column. */
  stack: string[];
  /** Which screen was open. */
  screen: string;
}

/** At most this many reports a visit (one bad loop can't flood the logs). */
const MAX_REPORTS = 5;

/** Errors that aren't the app's fault or say nothing useful. */
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /AbortError|The user aborted|Canceled/i,
  /NotAllowedError/i,
];

/** Text that could hold something personal: quoted words, links' queries, long numbers, emails. */
export function scrub(text: string): string {
  return text
    .replace(/(["'`“‘])[^"'`”’]*(["'`”’])/g, '$1…$2')
    .replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1')
    .replace(/blob:[^\s"')]+/g, 'blob:…')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '…@…')
    .replace(/\d{5,}/g, '…')
    .slice(0, 300);
}

/** The app's own places in a stack trace (other scripts, e.g. extensions, are left out). */
export function stackPlaces(stack: string | undefined, origin: string): string[] {
  if (!stack) return [];
  const places: string[] = [];
  for (const match of stack.matchAll(/(https?:\/\/[^\s)]+?):(\d+):(\d+)/g)) {
    const [, url, line, column] = match;
    try {
      const u = new URL(url!);
      if (u.origin !== origin) continue;
      places.push(`${u.pathname}:${line}:${column}`);
    } catch {
      // Not a link.
    }
    if (places.length >= 6) break;
  }
  return places;
}

/** The note for an error, or null if it's one to leave out. */
export function noteFor(error: unknown, screen: string, origin: string): ErrorNote | null {
  const err = error instanceof Error ? error : null;
  const raw = err ? `${err.name}: ${err.message}` : String(error);
  if (IGNORED.some((re) => re.test(raw))) return null;
  const stack = stackPlaces(err?.stack, origin);
  // A crash with none of the app's code in it came from somewhere else.
  if (err?.stack && stack.length === 0) return null;
  return { message: scrub(raw), stack, screen: scrub(screen).slice(0, 40) };
}

let sent = 0;
const seen = new Set<string>();

/** Sends a short report of the crash (only on the live site, a few a visit). */
export function reportError(error: unknown, screen: string): void {
  if (!import.meta.env.PROD || sent >= MAX_REPORTS) return;
  const note = noteFor(error, screen, window.location.origin);
  if (!note) return;
  const key = `${note.message}|${note.stack[0] ?? ''}`;
  if (seen.has(key)) return;
  seen.add(key);
  sent++;
  const body = JSON.stringify(note);
  try {
    if (
      !navigator.sendBeacon?.('/api/error-report', new Blob([body], { type: 'application/json' }))
    ) {
      void fetch('/api/error-report', { method: 'POST', body, keepalive: true }).catch(
        () => undefined,
      );
    }
  } catch {
    // Reporting must never break anything.
  }
}

/** The screen open now (App keeps it on the page), and the dialog over it if any. */
export const currentScreen = (): string => {
  const dialog = document.querySelector('[role=dialog] h2')?.textContent;
  const screen = document.body.dataset.screen ?? 'app';
  return dialog ? `${screen} / ${dialog}` : screen;
};

/** Reports crashes that nothing caught (in event handlers, promises). */
export function reportUncaught(): void {
  window.addEventListener('error', (e) => reportError(e.error ?? e.message, currentScreen()));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, currentScreen()));
}
