// يحفظ ملفات التطبيق على الجوال ليعمل بدون إنترنت.
// عند وجود إنترنت تُحدَّث النسخة في الخلفية وتظهر في الفتحة التالية.
const CACHE = 'sehtak-sales-v1';
const FILES = [
  './', 'style.css', 'logic.js', 'report.js', 'app.js', 'manifest.webmanifest',
  'img/logo.png', 'img/hero.jpg', 'img/tile_carton.jpg', 'img/tile_pack.jpg',
  'img/tile_quarter.jpg', 'img/tile_half.jpg', 'img/tile_riyal.jpg',
  'img/icon-180.png', 'img/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const key = request.mode === 'navigate' ? './' : request;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) cache.put(key, response.clone());
          return response;
        });
      if (!saved) return fresh;
      event.waitUntil(fresh.catch(() => {}));
      return saved;
    }),
  );
});
