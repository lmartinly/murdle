// node tools/build-sw.mjs : dosya listesini ve sürümü sw.js içine yazar. Herhangi bir dosya değişince çalıştır.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), files = ['index.html', 'manifest.webmanifest'];
for (const d of ['css', 'js', 'fonts', 'icons', 'data']) for (const f of (await readdir(new URL(d, root))).sort()) if (!/\.(txt|svg)$/.test(f)) files.push(`${d}/${f}`);
const hash = createHash('sha256'); for (const f of files) hash.update(f).update(await readFile(new URL(f, root)));
const v = hash.digest('hex').slice(0, 12);
await writeFile(new URL('sw.js', root), `// Otomatik üretildi: node tools/build-sw.mjs
const CACHE = 'murdle-${v}';
const FILES = ${JSON.stringify(['./', ...files], null, 1)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('murdle-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
`);
console.log('sw.js', v, files.length, 'dosya');
