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

// AST-058 · Web Push: muestra el aviso y, al tocarlo, abre o enfoca Astra en la pantalla indicada.
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 120) : "Astra";
  const url = typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//") ? data.url : "/#inicio";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === "string" ? data.body.slice(0, 240) : "",
    icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
    tag: typeof data.tag === "string" ? data.tag.slice(0, 200) : undefined, data: { url },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      await client.focus();
      if ("navigate" in client) await client.navigate(target.href);
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});
