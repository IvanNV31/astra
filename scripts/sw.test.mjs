// AST-055: ejecuta el service worker generado en un entorno simulado para comprobar qué se cachea.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const template = await readFile(new URL("./sw-template.js", import.meta.url), "utf8");
function load(version, precache = ["/", "/manifest.webmanifest", "/_next/static/app.js"]) {
  const listeners = {}, stores = new Map(), network = [];
  const caches = {
    async open(name) { if (!stores.has(name)) stores.set(name, new Map()); const store = stores.get(name);
      return { async addAll(requests) { for (const request of requests) store.set(new URL(request.url).pathname, new Response(`cached ${request.url}`)); },
        async put(key, response) { store.set(key, response); } }; },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(key, { cacheName }) { return stores.get(cacheName)?.get(typeof key === "string" ? key : new URL(key.url).pathname); },
  };
  const self = { location: new URL("https://astra.example/"), clients: { claim: async () => {} }, skipped: false, skipWaiting() { self.skipped = true; },
    addEventListener(type, listener) { listeners[type] = listener; } };
  let online = true;
  const fetch = async request => { network.push(request.url); if (!online) throw new TypeError("offline"); return new Response(`network ${request.url}`); };
  const source = template.replace("\"__ASTRA_VERSION__\"", JSON.stringify(version)).replace("[] /* __ASTRA_PRECACHE__ */", JSON.stringify(precache));
  // En un worker real las URL relativas se resuelven contra su origen.
  const WorkerRequest = class extends Request { constructor(url, init) { super(new URL(url, self.location), init); } };
  vm.runInNewContext(source, { self, caches, fetch, Request: WorkerRequest, Response, URL, Set });
  async function dispatch(type, extra = {}) {
    const waits = []; let responded;
    listeners[type]?.({ waitUntil: promise => waits.push(promise), respondWith: promise => { responded = promise; }, ...extra });
    await Promise.all(waits); return responded ? await responded : undefined;
  }
  // Objeto mínimo con la forma de FetchEvent.request (Request de Node no permite mode "navigate").
  const request = (url, init = {}) => ({ url, method: init.method ?? "GET", mode: init.navigate ? "navigate" : "cors", headers: new Headers(init.headers) });
  return { self, stores, network, dispatch, request, offline() { online = false; } };
}

test("install precaches the versioned shell and activate removes older Astra caches only", async () => {
  const sw = load("v2");
  sw.stores.set("astra-shell-v1", new Map()); sw.stores.set("other-app", new Map());
  await sw.dispatch("install"); await sw.dispatch("activate");
  assert.deepEqual([...sw.stores.keys()].sort(), ["astra-shell-v2", "other-app"]);
  assert.deepEqual([...sw.stores.get("astra-shell-v2").keys()].sort(), ["/", "/_next/static/app.js", "/manifest.webmanifest"]);
  assert.equal(sw.self.skipped, false);
  await sw.dispatch("message", { data: { type: "SKIP_WAITING" } }); assert.equal(sw.self.skipped, true);
});

test("navigation uses the network and falls back to the cached shell offline", async () => {
  const sw = load("v1"); await sw.dispatch("install");
  assert.equal(await (await sw.dispatch("fetch", { request: sw.request("https://astra.example/#inicio", { navigate: true }) })).text(), "network https://astra.example/#inicio");
  sw.offline();
  assert.equal(await (await sw.dispatch("fetch", { request: sw.request("https://astra.example/", { navigate: true }) })).text(), "cached https://astra.example/");
});

test("private, cross-origin and non-GET requests are never intercepted or cached", async () => {
  const sw = load("v1"); await sw.dispatch("install");
  for (const request of [sw.request("https://project.supabase.co/rest/v1/ratings"), sw.request("https://project.supabase.co/functions/v1/catalog", { method: "POST", body: "{}" }),
    sw.request("https://astra.example/_next/static/app.js", { headers: { authorization: "Bearer x" } }), sw.request("https://image.tmdb.org/t/p/w500/a.jpg"),
    sw.request("https://astra.example/api/private")]) {
    assert.equal(await sw.dispatch("fetch", { request }), undefined, request.url);
  }
  assert.equal(sw.stores.get("astra-shell-v1").size, 3);
});

test("hashed static assets are served from cache and new ones are stored after a network hit", async () => {
  const sw = load("v1"); await sw.dispatch("install");
  assert.equal(await (await sw.dispatch("fetch", { request: sw.request("https://astra.example/_next/static/app.js") })).text(), "cached https://astra.example/_next/static/app.js");
  assert.equal(sw.network.length, 0);
  await sw.dispatch("fetch", { request: sw.request("https://astra.example/_next/static/chunk-2.js") });
  assert.equal(sw.network.length, 1);
});

test("push shows a bounded notification and only opens same-origin Astra paths", async () => {
  const sw = load("v1");
  const shown = [], opened = [];
  sw.self.registration = { showNotification: async (title, options) => { shown.push({ title, ...options }); } };
  sw.self.clients.matchAll = async () => [];
  sw.self.clients.openWindow = async url => { opened.push(url); };
  await sw.dispatch("push", { data: { json: () => ({ title: "Serie", body: "Nuevo episodio hoy", url: "//evil.example/x", tag: "k" }) } });
  assert.equal(shown[0].title, "Serie"); assert.equal(shown[0].data.url, "/#inicio");
  await sw.dispatch("push", { data: { json: () => { throw new SyntaxError("bad"); } } });
  assert.equal(shown[1].title, "Astra");
  await sw.dispatch("notificationclick", { notification: { close() {}, data: { url: "/#calendario" } } });
  assert.deepEqual(opened, ["https://astra.example/#calendario"]);
});
