import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import './app.css';
import { analytics } from '#lib/analytics.js';
import { startI18n } from '#lib/i18n/index.js';
import { prefs } from '#lib/prefs.js';
import { session } from '#lib/session.js';
import { visitCounter } from '#lib/visits.js';
import { router } from './routes.js';

session.start();
prefs.start();
// Usage stats (lib/analytics.ts): how long the tab was used, and the last batch as it closes.
analytics.visible();
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? analytics.hidden() : analytics.visible()));
// All-time visit counts (lib/visits.ts): a number per day, for everyone, signed in or not.
const visits = visitCounter(() => session.userId != null);
if (document.visibilityState === 'visible') visits.visible();
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? visits.hidden() : visits.visible()));
addEventListener('pagehide', () => analytics.flush());

// The language loads first, so the first paint is already in it.
void startI18n().finally(() => createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />));
