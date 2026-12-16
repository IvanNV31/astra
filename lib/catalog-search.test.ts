import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CatalogSearchController } from "./catalog-search.ts";
import { CatalogRequestError, requestCatalog, type CatalogRequest, type CatalogResponse, type CatalogTitle } from "./catalog-client.ts";
const item = (request: CatalogRequest, id = "1"): CatalogTitle => ({ provider: request.provider, mediaType: request.mediaType, externalId: id,
  name: `${request.mediaType} ${id}`, originalName: null, overview: null, posterUrl: null, backdropUrl: null, releaseDate: null, year: null,
  genres: [], providerScore: null, providerVoteCount: null, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: "https://example.test/title" });
function response(request: CatalogRequest, ids = ["1"], hasNextPage = false): CatalogResponse {
  assert.equal(request.action, "search");
  return { data: { action: "search", items: ids.map(id => item(request, id)), page: request.action === "search" ? request.page : 1, hasNextPage },
    meta: { provider: request.provider, language: request.language, cache: "miss", expiresAt: "2026-12-05T00:00:00Z" } };
}
async function until(condition: () => boolean) {
  const end = Date.now() + 2000;
  while (!condition()) { if (Date.now() > end) throw new Error("Search state did not settle"); await new Promise(resolve => setTimeout(resolve, 1)); }
}
test("catalog debounce coalesces edits and uses only the selected source", async () => {
  const calls: CatalogRequest[] = [];
  const controller = new CatalogSearchController(async request => { calls.push(request); return response(request); }, 10);
  controller.search("Du", "movie"); controller.search("Dun", "movie"); controller.search("Dune", "movie");
  await until(() => controller.getSnapshot().status === "ready");
  assert.equal(calls.length, 1); assert.equal(calls[0].action === "search" && calls[0].query, "Dune");
  controller.search("a"); await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(calls.length, 1); assert.equal(controller.getSnapshot().status, "idle"); controller.dispose();
});
test("obsolete searches abort and cannot overwrite a newer result even if the transport ignores abort", async () => {
  const pending: { request: CatalogRequest; signal: AbortSignal; resolve: (response: CatalogResponse) => void }[] = [];
  const controller = new CatalogSearchController((request, signal) => new Promise(resolve => pending.push({ request, signal, resolve })), 0);
  controller.search("Older", "movie"); await until(() => pending.length === 1);
  controller.search("Newer", "movie"); await until(() => pending.length === 2);
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve(response(pending[1].request, ["2"])); await until(() => controller.getSnapshot().status === "ready");
  pending[0].resolve(response(pending[0].request)); await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(controller.getSnapshot().items[0].externalId, "2"); assert.equal(controller.getSnapshot().query, "Newer"); controller.dispose();
});
test("all sources preserve their identity and a failed source retries without duplicating healthy results", async () => {
  let failed = true;
  const calls: string[] = [];
  const controller = new CatalogSearchController(async request => {
    calls.push(request.mediaType);
    if (request.mediaType === "anime" && failed) throw new CatalogRequestError("provider_timeout");
    return response(request);
  }, 0);
  controller.search("Story"); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(controller.getSnapshot().items.length, 2); assert.equal(controller.getSnapshot().errors.length, 1);
  failed = false; controller.retry(); await until(() => !controller.getSnapshot().loadingMore);
  assert.equal(controller.getSnapshot().items.length, 3); assert.deepEqual(calls, ["movie", "series", "anime", "anime"]);
  assert.equal(controller.getSnapshot().errors.length, 0); controller.dispose();
});
test("pagination deduplicates provider identities and does not dispatch a double load", async () => {
  let calls = 0;
  const controller = new CatalogSearchController(async request => {
    calls++; return response(request, request.action === "search" && request.page === 1 ? ["1", "2"] : ["2", "3"], request.action === "search" && request.page === 1);
  }, 0);
  controller.search("Movie", "movie"); await until(() => controller.getSnapshot().status === "ready");
  controller.loadMore(); controller.loadMore(); await until(() => !controller.getSnapshot().loadingMore);
  assert.equal(calls, 2); assert.deepEqual(controller.getSnapshot().items.map(item => item.externalId), ["1", "2", "3"]);
  assert.equal(controller.getSnapshot().hasMore, false); controller.dispose();
});
test("empty success differs from provider failure and retry-after prevents an early repeat", async () => {
  let calls = 0;
  const controller = new CatalogSearchController(async request => { calls++; if (request.mediaType === "movie") throw new CatalogRequestError("provider_rate_limited", 60); return response(request, []); }, 0);
  controller.search("Nothing"); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(controller.getSnapshot().items.length, 0); assert.equal(controller.getSnapshot().errors.length, 1);
  controller.retry(); assert.equal(calls, 4); // Anime vacío en TMDB también consulta AniList.
  controller.search("Nothing", "anime"); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(controller.getSnapshot().errors.length, 0); assert.equal(controller.getSnapshot().items.length, 0); controller.dispose();
});
test("history is bounded, filter-aware and explicitly discarded with account state", async () => {
  const controller = new CatalogSearchController(async request => response(request), 0);
  for (let index = 0; index < 8; index++) { controller.search(`Story ${index}`, "movie"); await until(() => controller.getSnapshot().status === "ready"); }
  assert.equal(controller.getSnapshot().history.length, 6);
  controller.clearHistory(); assert.deepEqual(controller.getSnapshot().history, []);
  controller.search("Another", "anime"); await until(() => controller.getSnapshot().status === "ready");
  controller.dispose(); assert.deepEqual(controller.getSnapshot().history, []); assert.equal(controller.getSnapshot().query, "");
});
test("function errors are sanitized and success must match the requested provider/type/page", async () => {
  const request: CatalogRequest = { action: "search", provider: "tmdb", mediaType: "movie", query: "Dune", page: 1, language: "es-ES" };
  const client = (value: unknown) => ({ functions: { invoke: async () => value } }) as unknown as Pick<SupabaseClient, "functions">;
  const errorResponse = Response.json({ error: { code: "provider_timeout", message: "private provider token" } }, { status: 504 });
  await assert.rejects(requestCatalog(client({ error: { context: errorResponse } }), request), error => error instanceof CatalogRequestError && !error.message.includes("private"));
  const bad = response(request); if (bad.data.action === "search") bad.data.items[0].mediaType = "anime";
  await assert.rejects(requestCatalog(client({ data: bad, error: null }), request), CatalogRequestError);
  assert.equal((await requestCatalog(client({ data: response(request), error: null }), request)).data.action, "search");
});

test("popular discovery and typed search share filters and clear predictably", async () => {
  const calls: CatalogRequest[] = [];
  const controller = new CatalogSearchController(async request => {
    calls.push(request);
    assert.ok(request.action === "search" || request.action === "discover");
    return { ...response({ ...request, action: "search", query: "fixture" }), data: { action: request.action, items: [item(request)], page: request.page, hasNextPage: false } };
  }, 0);
  controller.browseIfIdle(); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(calls.length, 3);
  assert.ok(calls.every(request => request.action === "discover"));
  assert.deepEqual(controller.getSnapshot().history, []);
  controller.search("Story", "anime"); await until(() => controller.getSnapshot().status === "ready");
  assert.deepEqual(calls[3], { action: "search", provider: "tmdb", mediaType: "anime", language: "es-ES", query: "Story", page: 1 });
  controller.search("", "anime"); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(calls[4].action, "discover");
  assert.equal(calls[4].mediaType, "anime");
  assert.equal(controller.getSnapshot().history.length, 1);
  controller.search("", "all"); await until(() => controller.getSnapshot().status === "ready");
  assert.equal(controller.getSnapshot().items.length, 3);
  controller.dispose();
});

test("combined results prefer AniList for matching animated works but retain live adaptations and other years", async () => {
  const { mergeCatalogPages } = await import("./catalog-search.ts");
  const request = { action: "discover", provider: "tmdb", mediaType: "series", language: "es-ES", page: 1 } as const;
  const animated = { ...item(request), name: "Sky Story", year: 2024, animated: true };
  const live = { ...animated, externalId: "2", animated: false };
  const remake = { ...animated, externalId: "3", year: 2022 };
  const unrelatedMovie = { ...animated, externalId: "1", mediaType: "movie" as const };
  const anime = { ...item({ ...request, provider: "anilist", mediaType: "anime" }), name: "Historia del cielo", aliases: ["Sky-Story"],
    format: "TV", year: 2024 };
  assert.deepEqual(mergeCatalogPages([animated, live, remake, unrelatedMovie, anime, anime]), [live, remake, unrelatedMovie, anime]);
});

test("anime: si TMDB no encuentra el título, la búsqueda continúa en AniList", async () => {
  const calls: CatalogRequest[] = [];
  const anilistOnly = { provider: "anilist", externalId: "9", mediaType: "anime", name: "Solo en AniList", originalName: null, overview: null, posterUrl: null,
    backdropUrl: null, releaseDate: null, year: 2020, genres: [], providerScore: null, providerVoteCount: null, status: null, episodeCount: 12,
    seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: "https://anilist.co/anime/9", format: "TV" } satisfies CatalogTitle;
  const controller = new CatalogSearchController(async request => {
    calls.push(request);
    if (request.action !== "search") throw new Error("unexpected");
    const items = request.provider === "anilist" ? [anilistOnly] : [];
    return { data: { action: "search", items, page: request.page, hasNextPage: request.provider === "anilist" },
      meta: { provider: request.provider, language: "es-ES", cache: "miss", expiresAt: "2026-12-17T00:00:00Z" } };
  }, 0);
  controller.search("Rareza", "anime"); await until(() => controller.getSnapshot().status === "ready");
  assert.deepEqual(calls.map(call => call.provider), ["tmdb", "anilist"]);
  assert.deepEqual(controller.getSnapshot().items.map(item => item.externalId), ["9"]);
  controller.loadMore(); await until(() => controller.getSnapshot().status === "ready" && !controller.getSnapshot().loadingMore);
  assert.deepEqual(calls.slice(2).map(call => [call.provider, call.action === "search" && call.page]), [["anilist", 2]]);
});
