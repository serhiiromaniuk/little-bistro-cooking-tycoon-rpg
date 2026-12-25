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

/** Marks the cache of a version that was in charge: a tab may still run it. */
const USED = new URL('./used-version', self.location.href).href;

/** Keeps the version that was in charge before this one and drops the others (TR §5.4). */
async function takeOver() {
  await (await caches.open(CACHE)).put(USED, new Response());
  const names = (await caches.keys()).filter((name) => name.startsWith('bistro-'));
  // Only caches made before this one: a newer one belongs to a version that is still installing.
  let kept = false;
  for (const name of names.slice(0, names.indexOf(CACHE)).reverse()) {
    if (!kept && await (await caches.open(name)).match(USED)) kept = true;
    else await caches.delete(name);
  }
  // The first visit too is served from the cache, should the network drop before a reload.
  await self.clients.claim();
}

self.addEventListener('activate', (event) => event.waitUntil(takeOver()));

// The page asks before it says the game works offline; a missing file is fetched again first.
self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (event.data !== 'verify') return;
  event.waitUntil(fill().then(() => true, () => false).then((complete) => event.ports[0].postMessage(complete)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(cached(index).then((response) => response ?? fetch(request)));
    return;
  }
  if (listed.has(request.url)) {
    event.respondWith(cached(request).then((response) => response ?? fetch(request)));
    return;
  }
  // A page from the previous build may request a lazy chunk after this worker claims it.
  // Search only our versioned caches, never another application's cache or a navigation.
  if (request.url.startsWith(new URL('./assets/', self.location.href).href)) {
    event.respondWith((async () => {
      for (const name of await caches.keys()) {
        if (!name.startsWith('bistro-') || name === CACHE) continue;
        const response = await (await caches.open(name)).match(request, { ignoreVary: true });
        if (response) return response;
      }
      return fetch(request);
    })());
  }
});
