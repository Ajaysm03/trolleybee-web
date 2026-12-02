// TrolleyBee Service Worker — cache-first for shell, network-first for API
const CACHE_NAME = 'trolleybee-v1';
const SHELL_ASSETS = ['/', '/manifest.json'];

// Install: pre-cache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch strategy:
// - API calls (/make-server-*) → network-first, no cache
// - Supabase calls → network-only
// - Everything else → cache-first with network fallback
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip API and Supabase requests — always network
  if (
    url.pathname.includes('/make-server-') ||
    url.hostname.includes('supabase') ||
    url.hostname.includes('openai')
  ) {
    return; // Browser default (network)
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          // Cache successful responses for HTML, JS, CSS, images
          if (
            response.ok &&
            (event.request.destination === 'document' ||
              event.request.destination === 'script' ||
              event.request.destination === 'style' ||
              event.request.destination === 'image' ||
              event.request.destination === 'font')
          ) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) =>
              cache.put(event.request, clone)
            );
          }
          return response;
        })
        .catch(() => {
          // Offline fallback for navigation requests → serve app shell
          if (event.request.destination === 'document') {
            return caches.match('/');
          }
        });
    })
  );
});
