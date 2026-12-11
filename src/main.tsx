import { Analytics } from '@vercel/analytics/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import './styles/index.css';
// Saves the open design in this browser and puts it back on the next visit.
import './store/autosave';
import { initGoogleAnalytics } from './utils/googleAnalytics';
// Catches the browser's "can be installed" event before React starts.
import './utils/install';

initGoogleAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary actionLabel="Reload" onRecover={() => window.location.reload()}>
      <App />
    </ErrorBoundary>
    {/* Anonymous page-view counts for the Vercel dashboard (no cookies). Only sends data on Vercel deployments. */}
    <Analytics />
  </StrictMode>,
);
