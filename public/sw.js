const CACHE_NAME = 'mathlab-speed-v2';
const PRECACHE_URLS = [
  '/',
  '/styles.css',
  '/app.js',
  '/manifest.json',
  '/icon-192.png'
];
const BYPASS_PREFIXES = ['/api/', '/admin', '/webhook', '/health', '/sw.js'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

  const isAsset = /\.(?:css|js|woff2?|ttf|png|jpe?g|webp|svg|ico|json)$/i.test(url.pathname);

  // فایل‌های ثابت: نمایش فوری از کش کروم + آپدیت بی‌صدا در پس‌زمینه
  if (isAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            cache.put(req, res.clone());
          }
          return res;
        }).catch(() => cached);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return networkPromise;
      })
    );
    return;
  }

  // صفحه اصلی و صفحات HTML: حداکثر ۱.۵ ثانیه صبر برای شبکه، در غیر این صورت لود فوری از کش
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req).then((res) => {
          if (res && res.status === 200 && !res.headers.has('Set-Cookie')) {
            cache.put(req, res.clone());
          }
          return res;
        });

        if (cached) {
          event.waitUntil(networkPromise.catch(() => {}));
          const timeoutFallback = new Promise((resolve) => setTimeout(() => resolve(cached), 1500));
          return Promise.race([networkPromise.catch(() => cached), timeoutFallback]);
        }
        return networkPromise;
      })
    );
  }
});
