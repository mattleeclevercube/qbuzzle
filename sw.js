const CACHE_NAME = 'qbuzzle-v2';
const ASSETS = [
  '/',
  'index.html',
  'style.css',
  'app.js',
  'logo.png',
  'manifest.json',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        // Clone the response before putting it in the cache
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, networkResponse.clone());
        });
        return networkResponse;
      }).catch(() => {
        // Ignore network errors (offline) and rely on the cached response
      });
      
      // Return the cached response immediately if available, 
      // otherwise wait for the network response.
      return cachedResponse || fetchPromise;
    })
  );
});
