// Service worker for Future BRTS.
//
// It caches ONLY the app shell (the page, the manifest, the icons, the offline page) and the built
// files. Answers of the API are personal (a student's work, a school's data): they always come from
// the network and are never kept in a cache on a shared phone.
//
// Before, the worker put the body of each answer into the cache and then gave the same, already
// read answer to the page, so every script failed to load and the app stayed blank; it also kept
// API answers in a cache, and had two fetch handlers.

const CACHE_NAME = 'future-brts-shell-v3';

const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/favicon.png',
  '/logo.png',
  '/offline.html',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/maskable-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

// every older cache (future-brts-v1, -static-v1, -dynamic-v1, -api-v1) is removed
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;                       // writes go to the server only
  if (!url.protocol.startsWith('http')) return;               // not ours
  if (url.origin !== self.location.origin) return;            // other sites (fonts, sign-in, ads)
  if (url.pathname.startsWith('/api/')) return;                // personal data: never cached
  if (url.pathname.startsWith('/uploads/') || url.pathname.startsWith('/downloads/')) return;
  // the dev server's own files: never cached, so a reload always shows the new code
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/')) return;

  // A page: the network first, then the saved shell, then the offline page.
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () =>
          (await caches.match('/index.html'))
          || (await caches.match('/offline.html'))
          || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }),
        ),
    );
    return;
  }

  // Built files and icons: from the cache when saved, refreshed from the network.
  event.respondWith(
    caches.match(request).then((cached) => {
      const fromNetwork = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || fromNetwork;
    }),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  if (type === 'CLEAR_CACHE') caches.keys().then((names) => names.forEach((n) => caches.delete(n)));
  // SYNC_OFFLINE: nothing is kept offline, so there is nothing to send
});

// ── Web push ──────────────────────────────────────────────────────────────────
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Future BRTS', {
    body: d.body || '',
    icon: '/icons/icon-192x192.png',
    tag: d.tag || undefined,
    data: { url: (d.data && d.data.url) || d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        const open = list.find((c) => c.url.startsWith(self.location.origin) && 'focus' in c);
        if (open) return open.focus();
        return self.clients.openWindow(url);
      })
      .catch(() => self.clients.openWindow(url)),
  );
});
