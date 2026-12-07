import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './utils/axiosAuth'

// the chosen theme (Light / Dark / System) on <html> before the first paint, so a page never flashes in
// the other theme; ThemeProvider keeps it up to date after that
(function applySavedTheme() {
  try {
    const saved = localStorage.getItem('FutureBRTS_theme');
    const mode = saved === 'light' || saved === 'dark' ? saved : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.classList.add(`theme-${mode}`);
  } catch { /* no storage: ThemeProvider sets it */ }
})();

// Register Service Worker for PWA - wrapped in IIFE to avoid top-level statement parsing issues
(function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(registration => {
        console.log('[SW] Service Worker registered:', registration.scope);

        // Check for updates periodically
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // New version available - show update prompt
                if (confirm('A new version of Future BRTS is available! Click OK to refresh.')) {
                  window.location.reload();
                }
              }
            });
          }
        });

        // Check for updates every 30 minutes
        setInterval(() => {
          registration.update().catch(() => {});
        }, 30 * 60 * 1000);
      });

      // Handle online/offline events
      window.addEventListener('online', () => {
        console.log('[PWA] App is online');
        // Trigger background sync if supported
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'SYNC_OFFLINE' });
        }

        // Optionally reload to get fresh data
        setTimeout(() => {
          if (confirm('Connection restored! Reload to refresh data?')) {
            window.location.reload();
          }
        }, 1000);
      });

      window.addEventListener('offline', () => {
        console.log('[PWA] App is offline');
      });

      // Handle beforeinstallprompt for PWA installation
      let deferredPrompt: any = null;

      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        (window as any).deferredPrompt = e;

        // Dispatch custom event for UI to show install button
        window.dispatchEvent(new CustomEvent('pwa-installable', {
          detail: { prompt: e }
        }));
      });

      window.addEventListener('appinstalled', () => {
        console.log('[PWA] App installed');
        // Clear the deferred prompt
        (window as any).deferredPrompt = null;
      });
  });
})();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);