// Offline support: cache the app shell; network-first for HTML so updates arrive quickly.
const VERSION = 'fitstreak-v5';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/store.js', './js/utils.js', './js/ui.js', './js/gamify.js', './js/charts.js',
  './js/scanner.js', './js/friends.js', './js/nutrition.js', './js/backup.js', './js/lock.js',
  './js/data/exercises.js', './js/data/programs.js', './js/data/foods.js',
  './js/views/home.js', './js/views/train.js', './js/views/session.js', './js/views/food.js',
  './js/views/log.js', './js/views/friends.js', './js/views/profile.js', './js/views/progress.js', './js/views/onboarding.js', './js/views/calendar.js', './js/data/quotes.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Never cache food-database API calls.
  if (url.hostname.includes('openfoodfacts')) return;
  // Barcode library from CDN: cache after first use so scanning works offline-ish.
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // Network-first for everything same-origin, falling back to cache when offline.
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
