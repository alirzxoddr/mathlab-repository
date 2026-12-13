const CACHE_NAME = 'mathlab-speed-v10';
const PRECACHE_URLS = [
  '/',
  '/styles.css',
  '/app.js',
  '/otp_ui.js',
  '/growth_suite_ui.js',
  '/signature_suite_ui.js',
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

// PWA Web Push Notification Handler (Android, Desktop & iOS 16.4+ Home Screen PWA)
self.addEventListener('push', (event) => {
  let data = { title: 'آکادمی ریاضی مثلب', body: 'خبر جدیدی در مثلب منتظر شماست!', url: '/' };
  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text() || data.body;
    }
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      dir: 'rtl',
      lang: 'fa',
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
