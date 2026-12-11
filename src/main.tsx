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
document.querySelectorAll<HTMLLinkElement>('link[data-late-font]').forEach((link) => {
  const show = () => (link.media = 'all');
  if (link.sheet) show();
  else link.addEventListener('load', show, { once: true });
});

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
