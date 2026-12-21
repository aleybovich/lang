/**
 * Offline support: every file the app needs is cached on install, and served from that cache first.
 * Bump VERSION whenever any app file changes, so browsers fetch the new set and drop the old one,
 * and APP_VERSION in app.js with it (shown on the numbers menu; a test checks they match).
 */
const VERSION = 'viet-numbers-v6';
const FILES = [
    './',
    'index.html',
    'app.css',
    'numbers-core.js',
    'store.js',
    'app.js',
    'numbers.json',
    'manifest.json',
    'icon.svg',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(VERSION)
            // reload: skip the HTTP cache, so a new version never caches a stale file
            .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k.startsWith('viet-numbers-') && k !== VERSION).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Cache first; anything not cached (or not ours) goes to the network as usual.
self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    event.respondWith(
        caches.open(VERSION)
            // A page opened with a query string (?utm=…) is still the app shell.
            .then(cache => cache.match(req, { ignoreSearch: req.mode === 'navigate' }))
            .then(hit => hit || fetch(req))
    );
});
