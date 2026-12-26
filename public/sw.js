// Service worker: keeps the app shell available offline. It never caches Firebase or Cloudinary traffic
// (those are other origins), so signed-in data is always fresh and never stored by the worker.
const VERSION = 'v1';
const CACHE = `kd-${VERSION}`;
const SHELL = ['./', './offline.html', './icon-192.png', './kd-logo.jpg', './manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('kd-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// The page asks the waiting worker to take over only when the user taps "Refresh".
self.addEventListener('message', (event) => { if (event.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        (await caches.open(CACHE)).put('./', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('./')) || (await caches.match('./offline.html'));
      }
    })());
    return;
  }

  // Built files have content hashes in their names, so cache-first is safe; everything else revalidates.
  const hashed = url.pathname.includes('/assets/');
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    const network = fetch(request).then((res) => { if (res.ok) cache.put(request, res.clone()); return res; }).catch(() => cached);
    return hashed ? cached || network : cached || network;
  })());
});
