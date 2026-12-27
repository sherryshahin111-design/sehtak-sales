// يحفظ ملفات التطبيق على الجوال ليعمل بدون إنترنت.
// عند وجود إنترنت تُحدَّث النسخة في الخلفية وتظهر في الفتحة التالية.
const CACHE = 'sehtak-sales-v40';
const FILES = [
  './', 'style.css', 'logic.js', 'report.js', 'app.js', 'boss.js', 'pdf.js', 'cloud.js', 'store.js', 'lang.js', 'teamreport.js', 'manifest.webmanifest',
  'img/logo.png', 'img/hero.jpg', 'img/tile_carton.jpg', 'img/tile_pack.jpg',
  'img/tile_quarter.jpg', 'img/tile_half.jpg', 'img/tile_riyal.jpg',
  'img/icon-180.png', 'img/icon-192.png',
  'img/rep_head_day.webp', 'img/rep_head_month.webp', 'img/rep_empty.webp', 'img/rep_cash.webp',
  'img/rep_num_green.webp', 'img/rep_total.webp', 'img/rep_both.webp', 'img/rep_pack.webp', 'img/rep_carton.webp',
  'img/rep_fig_net.webp', 'img/rep_fig_pack.webp', 'img/rep_fig_carton.webp',
  'img/readex-400.woff2', 'img/readex-600.woff2',
  'img/readex-700.woff2',
  'img/scene_bg.webp', 'img/scene_bottle.webp', 'img/gem_carton.webp', 'img/gem_pack.webp',
  'img/gem_carton_blank.webp', 'img/gem_pack_blank.webp',
  'img/num-800.woff2', 'img/gold_0.webp', 'img/gold_1.webp', 'img/gold_2.webp', 'img/gold_3.webp',
  'img/gold_4.webp', 'img/gold_5.webp', 'img/gold_6.webp', 'img/gold_7.webp', 'img/gold_8.webp',
  'img/gold_9.webp', 'img/gold_d.webp', 'img/gold_c.webp', 'img/coins.webp',
  'img/total_cash.webp',
];

// الاستضافة تطلب من المتصفح التمسك بالملف 10 دقائق، فنلغي ذلك كي يظهر التحديث في الفتحة التالية.
async function save(cache, key, response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-cache');
  await cache.put(key, new Response(await response.blob(), { status: response.status, headers }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (file) => {
      const response = await fetch(file, { cache: 'reload' });
      if (!response.ok) throw new Error(file);
      await save(cache, file, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sehtak-sales-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// إشعار المشرف بكل عملية وقفل يوم ومندوب جديد، حتى والتطبيق مقفول.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* إشعار بدون نص */ }
  event.waitUntil(self.registration.showNotification(data.title || 'مبيعات صحتك', {
    body: data.body || 'فيه جديد عند المناديب', icon: 'img/icon-192.png', badge: 'img/icon-192.png', lang: 'ar', dir: 'rtl',
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    return open ? open.focus() : self.clients.openWindow(self.registration.scope);
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const home = new URL(request.url).pathname === new URL(self.registration.scope).pathname;
  const key = home ? './' : request;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(request, { cache: 'no-cache' })
        .then(async (response) => {
          if (response.ok) await save(cache, key, response.clone());
          return response;
        });
      if (!saved) return fresh;
      event.waitUntil(fresh.catch(() => {}));
      return saved;
    }),
  );
});
