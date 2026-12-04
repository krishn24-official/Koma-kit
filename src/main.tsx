import { Analytics } from '@vercel/analytics/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';
// Saves the open design in this browser and puts it back on the next visit.
import './store/autosave';
import { initGoogleAnalytics } from './utils/googleAnalytics';
// Catches the browser's "can be installed" event before React starts.
import './utils/install';

initGoogleAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* Anonymous page-view counts for the Vercel dashboard (no cookies). Only sends data on Vercel deployments. */}
    <Analytics />
  </StrictMode>,
);
