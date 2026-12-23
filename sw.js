// BrowserBudget service worker: makes the site installable and usable offline.
// Bump VERSION whenever you deploy changes so installed copies pick them up.
const VERSION = 'v2';
const CACHE = 'browserbudget-' + VERSION;

// Paths are relative to this file, so the app works from a subfolder (e.g. GitHub Pages).
const PRECACHE = [
  './',
  'style.css',
  'manifest.webmanifest',
  'src/core.js',
  'src/store.js',
  'src/ui.js',
  'src/files.js',
  'src/nav.js',
  'src/pwa.js',
  'src/pages/overview.js',
  'src/pages/expenses.js',
  'src/pages/recurring.js',
  'src/pages/setup.js',
  'src/pages/settings.js',
  'src/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'expenses/',
  'recurring/',
  'setup/',
  'settings/'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((p) => new Request(p, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        // Only touch our own caches: other sites on the same github.io origin keep theirs.
        keys.filter((k) => /^browserbudget-/.test(k) && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pages: network first so updates show up when online; cache when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            // Filters are in the query string; every variant is the same page.
            caches.open(CACHE).then((c) => c.put(url.origin + url.pathname, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // Assets: serve from cache immediately, refresh the cache in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
