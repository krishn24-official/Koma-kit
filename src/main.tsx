import { Analytics } from '@vercel/analytics/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import './styles/index.css';
// Saves the open design in this browser and puts it back on the next visit.
import './store/autosave';
import { reportUncaught } from './utils/errorReport';
import { initGoogleAnalytics } from './utils/googleAnalytics';
// Catches the browser's "can be installed" event before React starts.
import './utils/install';

initGoogleAnalytics();
// Crashes on real phones become short lines in the Vercel logs (nothing personal).
if (import.meta.env.PROD) reportUncaught();

// Fonts loaded without holding up the page (see index.html) are switched on once loaded.
const showWhenLoaded = (link: HTMLLinkElement) => {
  const show = () => (link.media = 'all');
  if (link.sheet) show();
  else link.addEventListener('load', show, { once: true });
};
document.querySelectorAll<HTMLLinkElement>('link[data-late-font]').forEach(showWhenLoaded);

/** Japanese and Hindi fonts: big, and needed only for some texts, so fetched after the start. */
const CJK_HINDI_FONTS =
  'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@900&family=Dela+Gothic+One&family=Reggae+One&family=RocknRoll+One&family=Mochiy+Pop+One&family=Potta+One&family=M+PLUS+Rounded+1c:wght@800&family=Shippori+Mincho+B1:wght@800&family=Yuji+Syuku&family=Rampart+One&family=Baloo+2:wght@800&display=swap';
const addLateFonts = () => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = CJK_HINDI_FONTS;
  link.crossOrigin = 'anonymous';
  link.media = 'print';
  showWhenLoaded(link);
  document.head.append(link);
};
const whenIdle = () =>
  'requestIdleCallback' in window
    ? requestIdleCallback(addLateFonts, { timeout: 3000 })
    : setTimeout(addLateFonts, 1000);
if (document.readyState === 'complete') whenIdle();
else window.addEventListener('load', whenIdle, { once: true });

// The offline copy of the app (see sw/sw.js); only in the built site.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary actionLabel="Reload" onRecover={() => window.location.reload()}>
      <App />
    </ErrorBoundary>
    {/* Anonymous page-view counts for the Vercel dashboard (no cookies). Only sends data on Vercel deployments. */}
    <Analytics />
  </StrictMode>,
);
