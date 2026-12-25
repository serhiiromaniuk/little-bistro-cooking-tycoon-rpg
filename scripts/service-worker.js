// The offline shell (TR §5.4 «T21»). `sw-plugin.ts` fills in the two constants and writes `dist/sw.js`.
const CACHE = 'bistro-__VERSION__';
/** Every built file, relative to the worker; `./` stands for index.html. */
const FILES = __FILES__;

const listed = new Set(FILES.map((file) => new URL(file, self.location.href).href));
const index = new URL('./', self.location.href).href;

// A host may add `Vary`, which would hide a precached file from a module script's request.
const cached = async (request) => (await caches.open(CACHE)).match(request, { ignoreVary: true });

/** Fetches what the cache lacks: the whole list at once, or nothing. */
async function fill() {
  const cache = await caches.open(CACHE);
  const found = await Promise.all(FILES.map((file) => cache.match(file, { ignoreVary: true })));
  const missing = FILES.filter((_, i) => !found[i]);
  // `no-cache` asks the server again, so a stale HTTP cache cannot mix two builds.
  await cache.addAll(missing.map((file) => new Request(file, { cache: 'no-cache' })));
}

// A file that fails to download fails the install, and an older worker stays in charge.
self.addEventListener('install', (event) => event.waitUntil(fill()));

// The first visit too is served from the cache, should the network drop before a reload.
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The page asks before it says the game works offline; a missing file is fetched again first.
self.addEventListener('message', (event) => {
  if (event.data !== 'verify') return;
  event.waitUntil(fill().then(() => true, () => false).then((complete) => event.ports[0].postMessage(complete)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const key = request.mode === 'navigate' ? index : listed.has(request.url) ? request.url : null;
  if (key) event.respondWith(cached(key).then((response) => response ?? fetch(request)));
});
