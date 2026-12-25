// Otomatik üretildi: node tools/build-sw.mjs
const CACHE = 'murdle-d34d385fc0f8';
const FILES = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "css/app.css",
 "js/data.js",
 "js/engine.js",
 "js/grid.js",
 "js/library.js",
 "js/main.js",
 "js/score.js",
 "js/settings.js",
 "js/stats.js",
 "js/store.js",
 "js/ui.js",
 "js/vault.js",
 "js/workspace.js",
 "fonts/alegreya-latin-ext-wght-normal.woff2",
 "fonts/alegreya-latin-wght-normal.woff2",
 "fonts/alegreya-sans-latin-400-normal.woff2",
 "fonts/alegreya-sans-latin-700-normal.woff2",
 "fonts/alegreya-sans-latin-ext-400-normal.woff2",
 "fonts/alegreya-sans-latin-ext-700-normal.woff2",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/maskable-512.png",
 "data/evren.json",
 "data/kitaplar.enc"
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('murdle-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
