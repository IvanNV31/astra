/* AST-055 · Service worker de Astra (generado por scripts/build-sw.mjs). */
const VERSION = "__ASTRA_VERSION__";
const PRECACHE = [] /* __ASTRA_PRECACHE__ */;
const CACHE = `astra-shell-${VERSION}`;
const PRECACHED = new Set(PRECACHE);

self.addEventListener("install", event => {
  // La nueva versión espera hasta que la persona acepte actualizar (mensaje SKIP_WAITING).
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("astra-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data && event.data.type === "GET_VERSION" && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Supabase, Edge Functions, TMDB/AniList y cualquier otro origen van directo a la red:
  // nunca se guardan respuestas privadas ni de otra cuenta.
  if (url.origin !== self.location.origin || request.headers.has("authorization")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/", { cacheName: CACHE })) || Response.error()));
    return;
  }
  if (PRECACHED.has(url.pathname) || url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cached = await caches.match(url.pathname, { cacheName: CACHE });
      if (cached) return cached;
      const response = await fetch(request);
      // Los recursos con hash son inmutables; se guardan solo si son respuestas propias correctas.
      if (response.ok && response.type === "basic" && url.pathname.startsWith("/_next/static/")) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(url.pathname, copy)));
      }
      return response;
    })());
  }
});
