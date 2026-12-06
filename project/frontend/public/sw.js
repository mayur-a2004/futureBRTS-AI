// Future BRTS Service Worker - Production Ready PWA
// Version: 1.0.0

const CACHE_NAME = 'future-brts-v1';
const STATIC_CACHE = 'future-brts-static-v1';
const DYNAMIC_CACHE = 'future-brts-dynamic-v1';
const API_CACHE = 'future-brts-api-v1';

const STATIC_ASSETS = [
  '/',
  '/landing',
  '/auth/login',
  '/auth/register',
  '/future-education',
  '/builder',
  '/future-education',
  '/future-education/quiz-battle',
  '/future-education/homework',
  '/future-education/exams',
  '/future-education/results',
  '/future-education/roadmaps',
  '/future-education/tasks',
  '/future-education/timetable',
  '/future-education/builder',
  '/future-education/dashboard',
  '/future-education/parent-dashboard',
  '/future-education/school-leaderboard',
  '/future-education/virtual-lab',
  '/future-education/teacher-workspace',
  '/future-education/student-workspace',
  '/future-education/teacher-workspace',
  '/future-education/teacher-dashboard',
  '/future-education/student-workspace',
  '/future-education/teacher-dashboard',
  '/future-education/teacher/dashboard',
  '/minerva',
  '/dashboard',
  '/dashboard/',
  '/pricing',
  '/about',
  '/contact',
  '/pricing',
  '/features',
  '/blog',
  '/careers',
  '/login',
  '/register',
  '/auth/login',
  '/auth/register',
  '/onboarding',
  '/dashboard',
  '/profile',
  '/settings',
  '/roadmap',
  '/tasks',
  '/resume',
  '/history',
  '/war-room',
  '/workspace',
  '/projects',
  '/builder',
  '/prediction',
  '/prediction/',
  '/growth',
  '/growth/',
  '/careers',
  '/careers/',
  '/about',
  '/about/',
  '/pricing',
  '/pricing/',
  '/features',
  '/features/',
  '/blog',
  '/blog/',
  '/careers',
  '/careers/',
  '/contact',
  '/contact/',
  '/privacy',
  '/terms',
  '/legal',
  '/help',
  '/support',
  '/docs',
  '/api/status',
  '/manifest.json',
  '/favicon.ico',
  '/favicon.png',
  '/logo.png',
  '/apple-touch-icon.png',
  '/robots.txt',
  '/sitemap.xml',
  '/llms.txt',
  '/offline.html'
];

const STATIC_CACHE_MAX_AGE = 365 * 24 * 60 * 60; // 1 year
const DYNAMIC_CACHE_MAX_AGE = 7 * 24 * 60 * 60; // 7 days
const API_CACHE_MAX_AGE = 5 * 60; // 5 minutes

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[SW] Caching static assets');
        return cache.addAll(STATIC_ASSETS.map(url => new Request(url, { cache: 'reload' })));
      })
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.error('[SW] Install failed:', err);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== STATIC_CACHE && name !== DYNAMIC_CACHE && name !== API_CACHE)
            .map((name) => caches.delete(name))
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip non-HTTPS requests (except localhost)
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    return;
  }

  // Skip chrome-extension and other non-http(s) schemes
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // Skip chrome-extension:// and other extensions
  if (url.protocol === 'chrome-extension:') {
    return;
  }

  const isAPI = url.pathname.startsWith('/api/');
  const isStaticAsset = /\.(js|css|png|jpg|jpeg|gif|webp|svg|woff|woff2|ttf|eot|ico|woff|map)$/i.test(url.pathname);
  const isHTML = request.headers.get('accept')?.includes('text/html');

  // Strategy: Cache First for static assets
  if (isStaticAsset) {
    event.respondWith(cacheFirstStrategy(request, STATIC_CACHE, STATIC_CACHE_MAX_AGE));
    return;
  }

  // Strategy: Stale While Revalidate for HTML pages
  if (isHTML || url.pathname === '/' || url.pathname.endsWith('.html')) {
    event.respondWith(staleWhileRevalidateStrategy(request, DYNAMIC_CACHE, DYNAMIC_CACHE_MAX_AGE));
    return;
  }

  // Strategy: Network First for API calls
  if (isAPI) {
    event.respondWith(networkFirstStrategy(request, API_CACHE, API_CACHE_MAX_AGE));
    return;
  }

  // Default: Stale While Revalidate for everything else
  event.respondWith(staleWhileRevalidateStrategy(request, DYNAMIC_CACHE, DYNAMIC_CACHE_MAX_AGE));
});

// Cache First Strategy - for static assets
async function cacheFirstStrategy(request, cacheName, maxAge) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  if (cachedResponse) {
    // Check if cached response is still fresh
    const cachedDate = cachedResponse.headers.get('date');
    if (cachedDate) {
      const age = Date.now() - new Date(cachedDate).getTime();
      if (age < maxAge * 1000) {
        return cachedResponse;
      }
    } else {
      return cachedResponse;
    }
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const clonedResponse = networkResponse.clone();
      // Add date header for freshness tracking
      const headers = new Headers(networkResponse.headers);
      headers.set('date', new Date().toUTCString());
      const responseToCache = new Response(networkResponse.body, {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers
      });
      await cache.put(request, responseToCache);
    }
    return networkResponse;
  } catch (error) {
    // Return cached version even if stale
    if (cachedResponse) return cachedResponse;
    throw error;
  }
}

// Stale While Revalidate Strategy - for HTML pages
async function staleWhileRevalidateStrategy(request, cacheName, maxAge) {
  const cache = await caches.open(cacheName);
  const cachedResponse = await cache.match(request);

  // Fetch fresh version in background
  const fetchPromise = fetch(request).then((networkResponse) => {
    if (networkResponse.ok) {
      const clonedResponse = networkResponse.clone();
      const headers = new Headers(networkResponse.headers);
      headers.set('date', new Date().toUTCString());
      const responseToCache = new Response(networkResponse.body, {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers
      });
      caches.open(cacheName).then(cache => cache.put(request, responseToCache));
    }
    return networkResponse;
  }).catch(() => {
    // Network failed, will fall back to cache
  });

  // Return cached version immediately if available
  if (cachedResponse) {
    return cachedResponse;
  }

  // Wait for network if no cache
  return fetchPromise;
}

// Network First Strategy - for API calls
async function networkFirstStrategy(request, cacheName, maxAge) {
  const cache = await caches.open(cacheName);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const clonedResponse = networkResponse.clone();
      const headers = new Headers(networkResponse.headers);
      headers.set('date', new Date().toUTCString());
      const responseToCache = new Response(networkResponse.body, {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers
      });
      await cache.put(request, responseToCache);
    }
    return networkResponse;
  } catch (error) {
    // Network failed, try cache
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      // Check if cached response is not too stale
      const cachedDate = cachedResponse.headers.get('date');
      if (cachedDate) {
        const age = Date.now() - new Date(cachedDate).getTime();
        if (age < maxAge * 1000) {
          return cachedResponse;
        }
      }
      return cachedResponse;
    }
    // Return offline response for API calls
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Offline - No cached data available',
        offline: true
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

// Handle messages from clients
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: '1.0.0' });
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    caches.keys().then(names => {
      names.forEach(name => caches.delete(name));
    });
  }

  if (event.data && event.data.type === 'SYNC_OFFLINE') {
    // Trigger background sync
    self.registration.sync.register('sync-offline-data');
  }
});

// Background Sync for offline data
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-offline-data') {
    event.waitUntil(syncOfflineData());
  }
});

async function syncOfflineData() {
  // This would sync offline data when back online
  // Implementation depends on your offline storage strategy
  console.log('[SW] Background sync triggered');
}

// Push notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  const options = {
    body: data.body || 'New notification from Future BRTS',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    image: data.image,
    vibrate: [200, 100, 200],
    tag: data.tag || 'notification',
    data: data.data || {},
    actions: data.actions || [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' }
    ],
    requireInteraction: true,
    silent: false,
    timestamp: Date.now()
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Future BRTS', options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const action = event.action;
  const data = event.notification.data || {};

  if (action === 'dismiss') {
    return;
  }

  // Default action - open app
  const url = data.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        // Try to focus existing window
        for (const client of clients) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            return client.focus();
          }
        }
        // Open new window
        return clients.openWindow(url);
      })
  );
}

// Periodic background sync (if supported)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'periodic-sync') {
    event.waitUntil(syncOfflineData());
  }
});

// Handle offline page
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match('/offline.html');
      })
    );
  }
});

console.log('[SW] Service Worker v1.0.0 loaded');