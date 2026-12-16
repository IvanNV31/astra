import test from "node:test";
import assert from "node:assert/strict";
import { createCatalogHandler, parseCatalogRequest, catalogCacheKey, type CatalogBackend, type CacheEntry } from "../supabase/functions/_shared/catalog-handler.ts";
import { CatalogError, fetchCatalog, retrySeconds, type Fetcher } from "../supabase/functions/_shared/catalog-provider.ts";
import type { CatalogRequest } from "../supabase/functions/_shared/catalog-contract.ts";

const search = { action: "search", provider: "tmdb", mediaType: "movie", query: "Solaris", page: 1, language: "es-ES" } as const;
const movie = { id: 593, title: "Solaris", original_title: "Солярис", overview: "Un viaje", release_date: "1972-03-20", adult: false,
  poster_path: "/solaris.jpg", backdrop_path: null, vote_average: 7.8, vote_count: 100, runtime: 167, genres: [{ id: 878, name: "Ciencia ficción" }] };
const anime = { id: 1, type: "ANIME", isAdult: false, title: { english: "Cowboy Bebop", romaji: "Cowboy Bebop", native: "カウボーイビバップ" },
  description: "Un viaje<br><i>espacial</i> &amp; amistad", coverImage: { large: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/1.jpg" },
  startDate: { year: 1998, month: 4, day: 3 }, genres: ["Sci-Fi"], averageScore: 86, episodes: 26, duration: 24, status: "FINISHED" };
function harness() {
  let clock = Date.parse("2026-12-03T12:00:00Z"), reads = 0, writes = 0, calls = 0;
  let providerReply: () => Response | Promise<Response> = () => Response.json({ page: 1, total_pages: 2, results: [movie] });
  const rows = new Map<string, CacheEntry>();
  const budgets = new Map<string, number>();
  const backend: CatalogBackend = {
    async register() { return { id: "00000000-0000-0000-0000-000000000016", ratingMode: "title", seasons: [] }; },
    async authenticate(token) { if (token !== "valid.user.token") throw new CatalogError(401, "unauthorized", "Sesión inválida"); return "00000000-0000-0000-0000-000000000007"; },
    async read(req, key) { reads++; return rows.get(`${req.provider}:${req.language}:${key}`) ?? null; },
    async write(req, key, entry) { writes++; rows.set(`${req.provider}:${req.language}:${key}`, entry); },
    async takeBudget(key) { return budgets.get(key) ?? 0; },
    async backoff(provider, seconds) { budgets.set(`provider:${provider}`, seconds); },
  };
  const handler = createCatalogHandler({ backend, tmdbKey: "server-only-value", now: () => clock,
    fetcher: async () => { calls++; return providerReply(); } });
  const send = (body: unknown = search, token = "valid.user.token") => handler(new Request("http://local/catalog", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) }));
  return { handler, backend, send, rows, budgets, advance(seconds: number) { clock += seconds * 1000; },
    reply(value: typeof providerReply) { providerReply = value; }, stats: () => ({ reads, writes, calls }) };
}
test("catalog validates provider/type combinations, identifiers, bounded queries and pagination", () => {
  assert.equal(parseCatalogRequest({ ...search, query: "  Cafe\u0301   azul " }).action, "search");
  assert.deepEqual(parseCatalogRequest({ ...search, query: "  Cafe\u0301   azul " }), { ...search, query: "Café azul" });
  for (const invalid of [null, [], {}, { ...search, provider: "https://evil.test" }, { ...search, mediaType: "documentary" }, { ...search, provider: "anilist" },
    { ...search, page: "2" }, { ...search, page: 501 }, { ...search, page: 1.5 }, { ...search, query: "a" }, { ...search, query: "a".repeat(101) },
    { ...search, query: "a\u0000b" }, { ...search, language: "es'" }, { ...search, api_key: "client" },
    { action: "detail", provider: "tmdb", mediaType: "series", id: "1/credits" },
    { action: "detail", provider: "anilist", mediaType: "anime", id: "2147483648" }]) {
    assert.throws(() => parseCatalogRequest(invalid), CatalogError);
  }
});
test("unauthenticated and revoked sessions never reach privileged cache or provider", async () => {
  const h = harness();
  for (const token of ["", "sb_publishable_public", "invalid.user.token"]) assert.equal((await h.send(search, token)).status, 401);
  assert.deepEqual(h.stats(), { reads: 0, writes: 0, calls: 0 });
});
test("bounded JSON, methods and CORS return readable errors", async () => {
  const h = harness();
  assert.equal((await h.handler(new Request("http://local/catalog", { method: "OPTIONS" }))).status, 204);
  assert.equal((await h.handler(new Request("http://local/catalog"))).status, 405);
  for (const [body, type, status] of [["{", "application/json", 400], ["{}", "text/plain", 415], ["a".repeat(2049), "application/json", 413]] as const) {
    const result = await h.handler(new Request("http://local/catalog", { method: "POST", headers: { authorization: "Bearer valid.user.token", "content-type": type }, body }));
    assert.equal(result.status, status); assert.equal(result.headers.get("access-control-allow-origin"), "*");
  }
  assert.equal(h.stats().calls, 0);
});
test("first lookup normalizes TMDB and second reads shared cache without a provider call", async () => {
  const h = harness();
  const first = await (await h.send()).json();
  assert.equal(first.meta.cache, "miss"); assert.equal(first.data.items[0].externalId, "593");
  assert.equal(first.data.items[0].providerScore, 7.8); assert.equal(first.data.hasNextPage, true);
  assert.equal(first.data.items[0].posterUrl, "https://image.tmdb.org/t/p/w500/solaris.jpg");
  const second = await (await h.send()).json();
  assert.equal(second.meta.cache, "hit"); assert.deepEqual(second.data, first.data);
  assert.equal(JSON.stringify(first).includes("server-only-value"), false);
  assert.deepEqual(h.stats(), { reads: 2, writes: 1, calls: 1 });
});
test("expired cache refreshes; an outage does not present stale content as fresh", async () => {
  const h = harness(); await h.send(); h.advance(901);
  h.reply(() => new Response("provider secret details", { status: 503 }));
  const failure = await h.send(); assert.equal(failure.status, 502);
  assert.equal((await failure.text()).includes("secret"), false);
  h.reply(() => Response.json({ page: 1, total_pages: 1, results: [movie] }));
  assert.equal((await (await h.send()).json()).meta.cache, "miss");
  assert.equal(h.stats().writes, 2);
});
test("no results is a successful cached page with a shorter TTL", async () => {
  const h = harness(); h.reply(() => Response.json({ page: 1, total_pages: 0, results: [] }));
  const result = await (await h.send()).json(); assert.deepEqual(result.data.items, []); assert.equal(result.data.hasNextPage, false);
  h.advance(299); assert.equal((await (await h.send()).json()).meta.cache, "hit");
  h.advance(2); assert.equal((await (await h.send()).json()).meta.cache, "miss");
});
test("cache identity separates language, provider, movie/TV namespaces and page", async () => {
  const movieDetail = { action: "detail", provider: "tmdb", mediaType: "movie", id: "593", language: "es-ES" } as const;
  assert.notEqual(catalogCacheKey(movieDetail), catalogCacheKey({ ...movieDetail, mediaType: "series" }));
  assert.notEqual(catalogCacheKey(search), catalogCacheKey({ ...search, page: 2 }));
  const h = harness(); await h.send(); await h.send({ ...search, language: "en-US" });
  assert.equal(h.rows.size, 2); assert.equal(h.stats().calls, 2);
});
test("identical concurrent misses share one provider request", async () => {
  const h = harness();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  h.reply(async () => { await gate; return Response.json({ page: 1, total_pages: 1, results: [movie] }); });
  const first = h.send(), second = h.send();
  await new Promise(resolve => setTimeout(resolve, 10)); release();
  assert.deepEqual((await Promise.all([first, second])).map(result => result.status), [200, 200]);
  assert.equal(h.stats().calls, 1);
});
test("user limits include cache hits while provider cooldown still permits cached data", async () => {
  const h = harness(); await h.send();
  h.budgets.set("provider:tmdb", 30);
  assert.equal((await h.send()).status, 200);
  const limited = await h.send({ ...search, query: "Another title" });
  assert.equal(limited.status, 429); assert.equal(limited.headers.get("retry-after"), "30");
  h.budgets.set("user:00000000-0000-0000-0000-000000000007", 15);
  assert.equal((await h.send()).status, 429);
  assert.equal(h.stats().calls, 1);
});
test("provider 429 persists backoff; errors are never cached and never retried automatically", async () => {
  const h = harness(); h.reply(() => new Response("private", { status: 429, headers: { "retry-after": "42" } }));
  const first = await h.send(); assert.equal(first.status, 429); assert.equal(first.headers.get("retry-after"), "42");
  assert.equal((await h.send()).status, 429); assert.equal(h.stats().calls, 1); assert.equal(h.rows.size, 0);
  assert.equal(retrySeconds("invalid"), 60); assert.equal(retrySeconds("99999"), 3600);
  assert.equal(retrySeconds("Thu, 03 Dec 2026 12:00:30 GMT", Date.parse("2026-12-03T12:00:00Z")), 30);
});
test("cache failure fails closed without spending upstream quota or exposing database messages", async () => {
  const h = harness(); h.backend.read = async () => { throw new Error("password=private database trace"); };
  const result = await h.send(); assert.equal(result.status, 503); assert.equal((await result.text()).includes("password"), false);
  assert.equal(h.stats().calls, 0);
});
test("TMDB movie and series detail preserve identity, metadata and seasons", async () => {
  let url: URL | undefined;
  const fetcher: Fetcher = async input => { url = new URL(String(input)); return Response.json(movie); };
  const result = await fetchCatalog({ action: "detail", provider: "tmdb", mediaType: "movie", id: "593", language: "es-ES" }, { fetcher, tmdbKey: "only-server" });
  assert.equal(result.action, "detail"); if (result.action !== "detail") return;
  assert.equal(result.item.runtimeMinutes, 167); assert.deepEqual(result.item.genres, ["Ciencia ficción"]);
  assert.equal(url?.pathname, "/3/movie/593"); assert.equal(url?.searchParams.get("language"), "es-ES");
  const series = await fetchCatalog({ action: "detail", provider: "tmdb", mediaType: "series", id: "593", language: "es-ES" }, { tmdbKey: "only-server",
    fetcher: async () => Response.json({ id: 593, name: "Una serie", number_of_episodes: 20, number_of_seasons: 2, seasons: [{ id: 42, name: "Temporada 1", season_number: 1, episode_count: 10 }] }) });
  assert.equal(series.action === "detail" && series.item.seasons[0].externalId, "42");
});
test("AniList uses fixed parameterized GraphQL, normalizes plain text and 100-point scores", async () => {
  let sent: { query: string; variables: unknown } | undefined;
  const request: CatalogRequest = { ...search, provider: "anilist", mediaType: "anime", query: 'test" { malicious }', page: 2 };
  const result = await fetchCatalog(request, { fetcher: async (input, init) => {
    assert.equal(String(input), "https://graphql.anilist.co"); sent = JSON.parse(String(init?.body));
    return Response.json({ data: { Page: { pageInfo: { hasNextPage: true }, media: [anime] } } });
  } });
  assert.equal(sent?.query.includes("malicious"), false); assert.deepEqual(sent?.variables, { query: request.query, page: 2 });
  assert.equal(result.action, "search"); if (result.action !== "search") return;
  assert.equal(result.items[0].providerScore, 8.6); assert.equal(result.items[0].overview, "Un viaje\nespacial & amistad");
  assert.equal(result.items[0].originalName, "カウボーイビバップ"); assert.equal(result.hasNextPage, true);
});
test("AniList detail, empty page and GraphQL errors distinguish absence from outage", async () => {
  const detail: CatalogRequest = { action: "detail", provider: "anilist", mediaType: "anime", id: "1", language: "es-ES" };
  const result = await fetchCatalog(detail, { fetcher: async () => Response.json({ data: { Media: anime } }) });
  assert.equal(result.action === "detail" && result.item.episodeCount, 26);
  const empty = await fetchCatalog({ ...search, provider: "anilist", mediaType: "anime" }, { fetcher: async () => Response.json({ data: { Page: { pageInfo: { hasNextPage: false }, media: [] } } }) });
  assert.equal(empty.action === "search" && empty.items.length, 0);
  for (const [body, code] of [[{ data: { Media: null } }, "title_not_found"], [{ errors: [{ status: 404, message: "private" }] }, "title_not_found"],
    [{ errors: [{ status: 500, message: "private" }] }, "provider_unavailable"], [{ errors: [{ status: 429 }] }, "provider_rate_limited"]] as const) {
    await assert.rejects(fetchCatalog(detail, { fetcher: async () => Response.json(body) }), (error: unknown) => error instanceof CatalogError && error.code === code && !error.message.includes("private"));
  }
});
test("malformed upstream bodies, wrong identities, missing keys and timeouts cannot become successful cache entries", async () => {
  const h = harness();
  for (const value of [{}, { page: 1, total_pages: 1, results: [{ id: "bad", title: "Malformed" }] }, { page: 2, total_pages: 2, results: [] }]) {
    h.reply(() => Response.json(value)); assert.equal((await h.send()).status, 502);
  }
  assert.equal(h.rows.size, 0);
  const detail: CatalogRequest = { action: "detail", provider: "tmdb", mediaType: "movie", id: "2", language: "es-ES" };
  await assert.rejects(fetchCatalog(detail), (error: unknown) => error instanceof CatalogError && error.code === "provider_not_configured");
  await assert.rejects(fetchCatalog(detail, { tmdbKey: "private", fetcher: async () => Response.json(movie) }), CatalogError);
  await assert.rejects(fetchCatalog(detail, { tmdbKey: "private", fetcher: async () => { throw new DOMException("private", "TimeoutError"); } }), (error: unknown) => error instanceof CatalogError && error.status === 504);
  const adult = await fetchCatalog(search, { tmdbKey: "private", fetcher: async () => Response.json({ page: 1, total_pages: 1, results: [{ ...movie, adult: true }] }) });
  assert.equal(adult.action === "search" && adult.items.length, 0);
});

test("discovery uses provider popularity without querying or registering titles", async () => {
  const request: CatalogRequest = { action: "discover", provider: "tmdb", mediaType: "movie", language: "es-ES", page: 1 };
  assert.deepEqual(parseCatalogRequest(request), request);
  assert.throws(() => parseCatalogRequest({ ...request, query: "Movie" }), CatalogError);
  assert.throws(() => parseCatalogRequest({ ...request, provider: "anilist", mediaType: "anime", page: 251 }), CatalogError);
  assert.notEqual(catalogCacheKey(request), catalogCacheKey(search));
  const h = harness();
  h.backend.register = async () => { throw new Error("Browsing cannot register titles"); };
  const first = await h.send(request);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).data.action, "discover");
  assert.equal((await (await h.send(request)).json()).meta.cache, "hit");

  const result = await fetchCatalog({ ...request, provider: "anilist", mediaType: "anime" }, {
    fetcher: async (_, init) => {
      const body = JSON.parse(String(init?.body));
      assert.match(body.query, /TRENDING_DESC/);
      assert.deepEqual(body.variables, { page: 1 });
      return Response.json({ data: { Page: { media: [anime], pageInfo: { hasNextPage: true } } } });
    },
  });
  assert.equal(result.action, "discover");
  assert.equal(result.items[0].name, "Cowboy Bebop");
});

test("TMDB excludes Japanese animation from both list endpoints and preserves live action and western animation", async () => {
  const fixture = { id: 66, name: "Live action", first_air_date: "2024-01-01", adult: false, original_language: "ja", origin_country: ["JP"] };
  const items = [
    { ...fixture, id: 1, name: "Anime", genre_ids: [16, 18] },
    { ...fixture, id: 2, name: "Anime coproduction", original_language: "en", genre_ids: [16] },
    { ...fixture, id: 3, name: "Western animation", original_language: "en", origin_country: ["US"], genre_ids: [16] },
    { ...fixture, id: 4, genre_ids: [18] },
  ];
  for (const action of ["search", "discover"] as const) {
    const common = { provider: "tmdb", mediaType: "series", language: "es-ES", page: 1 } as const;
    const request = action === "search" ? { ...common, action, query: "Animation" } : { ...common, action };
    const result = await fetchCatalog(request, { tmdbKey: "test", fetcher: async input => {
      const url = new URL(String(input));
      assert.equal(url.pathname, action === "search" ? "/3/search/tv" : "/3/tv/popular");
      assert.equal(url.searchParams.has("query"), action === "search");
      return Response.json({ page: 1, total_pages: 2, results: items });
    } });
    assert.equal(result.action, action);
    assert.deepEqual(result.items.map(item => item.externalId), ["3", "4"]);
    assert.equal(result.items[0].animated, true);
    assert.equal(result.hasNextPage, true);
  }
});
test("anime como en Astra original: series TMDB japonesas con temporadas en una sola ficha", async () => {
  const fixture = { id: 66, name: "Anime", first_air_date: "2017-10-03", adult: false, original_language: "ja", origin_country: ["JP"] };
  const items = [
    { ...fixture, id: 1, name: "Black Clover", genre_ids: [16, 10759] },
    { ...fixture, id: 3, name: "Western animation", original_language: "en", origin_country: ["US"], genre_ids: [16] },
    { ...fixture, id: 4, name: "Live action", genre_ids: [18] },
  ];
  for (const action of ["search", "discover"] as const) {
    const common = { provider: "tmdb", mediaType: "anime", language: "es-ES", page: 1 } as const;
    const request = action === "search" ? { ...common, action, query: "Black Clover" } : { ...common, action };
    const result = await fetchCatalog(request, { tmdbKey: "test", fetcher: async input => {
      const url = new URL(String(input));
      assert.equal(url.pathname, action === "search" ? "/3/search/tv" : "/3/discover/tv");
      if (action === "discover") {
        assert.equal(url.searchParams.get("with_genres"), "16");
        assert.equal(url.searchParams.get("with_original_language"), "ja");
      }
      return Response.json({ page: 1, total_pages: 1, results: items });
    } });
    assert.deepEqual(result.action !== "detail" && result.action !== "schedule" && result.action !== "season" && result.items.map(item => [item.externalId, item.mediaType, item.provider]), [["1", "anime", "tmdb"]]);
  }
  const detail = await fetchCatalog({ action: "detail", provider: "tmdb", mediaType: "anime", id: "73223", language: "es-ES" }, { tmdbKey: "test", fetcher: async input => {
    assert.equal(new URL(String(input)).pathname, "/3/tv/73223");
    return Response.json({ ...fixture, id: 73223, name: "Black Clover", genres: [{ id: 16, name: "Animación" }], number_of_seasons: 4,
      seasons: [{ id: 1, season_number: 1, name: "Temporada 1", episode_count: 51 }, { id: 2, season_number: 2, name: "Temporada 2", episode_count: 51 }] });
  } });
  assert.equal(detail.action, "detail"); if (detail.action !== "detail") return;
  assert.equal(detail.item.mediaType, "anime");
  assert.deepEqual(detail.item.seasons.map(season => season.number), [1, 2]);
  assert.equal(detail.item.sourceUrl, "https://www.themoviedb.org/tv/73223");
  assert.equal(parseCatalogRequest({ action: "season", provider: "tmdb", mediaType: "anime", id: "73223", season: 2, language: "es-ES" }).action, "season");
});
test("schedule: TMDB series reads last and next season episodes without shifting date-only air dates", async () => {
  const paths: string[] = [];
  const fetcher: Fetcher = async input => {
    const url = new URL(String(input)); paths.push(url.pathname);
    assert.equal(url.searchParams.get("api_key"), "only-server");
    if (url.pathname === "/3/tv/77") return Response.json({ id: 77, name: "Serie", status: "Returning Series", first_air_date: "2020-01-10",
      last_episode_to_air: { season_number: 2, episode_number: 3 }, next_episode_to_air: { season_number: 3, episode_number: 1 } });
    if (url.pathname === "/3/tv/77/season/2") return Response.json({ episodes: [{ season_number: 2, episode_number: 3, air_date: "2026-11-20", name: "Final" }] });
    if (url.pathname === "/3/tv/77/season/3") return Response.json({ episodes: [{ season_number: 3, episode_number: 2, air_date: "2026-12-17", name: "Dos" },
      { season_number: 3, episode_number: 1, air_date: "2026-12-10", name: "Uno" }, { season_number: 3, episode_number: 3, air_date: null, name: "Sin fecha" }] });
    return new Response(null, { status: 404 });
  };
  const result = await fetchCatalog({ action: "schedule", provider: "tmdb", mediaType: "series", id: "77", language: "es-ES" }, { fetcher, tmdbKey: "only-server" });
  assert.deepEqual(paths, ["/3/tv/77", "/3/tv/77/season/2", "/3/tv/77/season/3"]);
  assert.equal(result.action, "schedule"); if (result.action !== "schedule") return;
  assert.equal(result.status, "Returning Series");
  assert.deepEqual(result.events.map(event => [event.date, event.airingAt, event.season, event.episode]),
    [["2026-11-20", null, 2, 3], ["2026-12-10", null, 3, 1], ["2026-12-17", null, 3, 2]]);
  const movieSchedule = await fetchCatalog({ action: "schedule", provider: "tmdb", mediaType: "movie", id: "593", language: "es-ES" }, { tmdbKey: "k", fetcher: async () => Response.json(movie) });
  assert.deepEqual(movieSchedule.action === "schedule" && movieSchedule.events, [{ kind: "release", date: "1972-03-20", airingAt: null, season: null, episode: null, name: null }]);
  const unannounced = await fetchCatalog({ action: "schedule", provider: "tmdb", mediaType: "movie", id: "593", language: "es-ES" }, { tmdbKey: "k", fetcher: async () => Response.json({ ...movie, release_date: "" }) });
  assert.deepEqual(unannounced.action === "schedule" && unannounced.events, []);
});
test("schedule: AniList returns exact instants from a bounded window and rejects foreign media", async () => {
  let sent: { query: string; variables: { id: number; from: number } } | undefined;
  const now = Date.parse("2026-12-09T12:00:00Z");
  const request: CatalogRequest = { action: "schedule", provider: "anilist", mediaType: "anime", id: "21", language: "es-ES" };
  const result = await fetchCatalog(request, { now: () => now, fetcher: async (_input, init) => {
    sent = JSON.parse(String(init?.body));
    return Response.json({ data: { Media: { id: 21, status: "RELEASING", startDate: { year: 1999, month: 10, day: 20 } },
      Page: { airingSchedules: [{ mediaId: 21, airingAt: 1765335600, episode: 1160 }] } } });
  } });
  assert.equal(sent?.variables.id, 21); assert.equal(sent?.variables.from, now / 1000 - 60 * 86400);
  assert.deepEqual(result.action === "schedule" && result.events, [{ kind: "episode", date: "2025-12-10", airingAt: "2025-12-10T03:00:00.000Z", season: null, episode: 1160, name: null }]);
  await assert.rejects(fetchCatalog(request, { fetcher: async () => Response.json({ data: { Media: { id: 21 }, Page: { airingSchedules: [{ mediaId: 99, airingAt: 1, episode: 1 }] } } }) }), CatalogError);
  await assert.rejects(fetchCatalog(request, { fetcher: async () => Response.json({ data: { Media: null, Page: { airingSchedules: [] } } }) }), (error: unknown) => error instanceof CatalogError && error.code === "title_not_found");
});
test("schedule requests are validated, cached under their own key and never register titles", async () => {
  const h = harness();
  const schedule = { action: "schedule", provider: "anilist", mediaType: "anime", id: "21", language: "es-ES" } as const;
  assert.deepEqual(parseCatalogRequest(schedule), schedule);
  for (const invalid of [{ ...schedule, id: "21/x" }, { ...schedule, query: "x" }, { ...schedule, mediaType: "series" }]) assert.throws(() => parseCatalogRequest(invalid), CatalogError);
  assert.equal(catalogCacheKey(schedule), "v1:schedule:anime:21");
  let registered = false;
  h.backend.register = async () => { registered = true; throw new Error("not expected"); };
  h.reply(() => Response.json({ data: { Media: { id: 21, status: "RELEASING" }, Page: { airingSchedules: [] } } }));
  const first = await h.send(schedule); assert.equal(first.status, 200);
  const body = await first.json(); assert.equal(body.data.action, "schedule"); assert.equal(body.meta.cache, "miss");
  assert.equal(Date.parse(body.meta.expiresAt) - Date.parse("2026-12-03T12:00:00Z"), 10800 * 1000);
  assert.equal((await (await h.send(schedule)).json()).meta.cache, "hit");
  assert.equal(h.stats().calls, 1); assert.equal(registered, false);
});
test("season: TMDB episodes are validated, deduplicated and only allowed for series", async () => {
  const request = { action: "season", provider: "tmdb", mediaType: "series", id: "77", season: 2, language: "en-US" } as const;
  assert.deepEqual(parseCatalogRequest(request), request);
  for (const invalid of [{ ...request, mediaType: "movie" }, { ...request, provider: "anilist", mediaType: "anime" }, { ...request, season: -1 }, { ...request, season: 1.5 }, { ...request, extra: 1 }])
    assert.throws(() => parseCatalogRequest(invalid), CatalogError);
  assert.notEqual(catalogCacheKey(request), catalogCacheKey({ ...request, season: 3 }));
  let path = "", language = "";
  const result = await fetchCatalog(request, { tmdbKey: "k", fetcher: async input => {
    const url = new URL(String(input)); path = url.pathname; language = url.searchParams.get("language") ?? "";
    return Response.json({ episodes: [{ episode_number: 2, name: "Two", air_date: "2026-12-20", overview: "" },
      { episode_number: 1, name: "One", air_date: "2026-12-13", overview: "First" }, { episode_number: 1, name: "Dup" }, { episode_number: 0 }] });
  } });
  assert.equal(path, "/3/tv/77/season/2"); assert.equal(language, "en-US");
  assert.deepEqual(result.action === "season" && result.episodes, [
    { number: 1, name: "One", airDate: "2026-12-13", overview: "First" }, { number: 2, name: "Two", airDate: "2026-12-20", overview: null }]);
});

test("catalog responses are reused in memory and identical requests share one call", async () => {
  const { requestCatalog, clearCatalogCache } = await import("./catalog-client.ts");
  clearCatalogCache();
  let calls = 0;
  const item = { provider: "tmdb", mediaType: "movie", externalId: "77", name: "Caché", originalName: null, overview: null, posterUrl: null, backdropUrl: null, releaseDate: null, year: null,
    genres: [], providerScore: null, providerVoteCount: null, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: "https://www.themoviedb.org/movie/77" };
  let fail = true;
  const client = { functions: { invoke: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 5));
    if (fail) { fail = false; return { data: null, error: new Error("down") }; }
    return { data: { data: { action: "detail", item }, meta: { provider: "tmdb", language: "es-ES", cache: "miss", expiresAt: "2026-12-14T00:00:00Z" } }, error: null }; } } };
  const request = { action: "detail", provider: "tmdb", mediaType: "movie", id: "77", language: "es-ES" } satisfies CatalogRequest;
  await assert.rejects(requestCatalog(client as never, request));
  // A failure is never cached: the retry reaches the provider.
  const [first, second] = await Promise.all([requestCatalog(client as never, request), requestCatalog(client as never, request)]);
  assert.equal(calls, 2); assert.equal(first, second);
  await requestCatalog(client as never, request);
  assert.equal(calls, 2);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(requestCatalog(client as never, request, controller.signal), { name: "AbortError" });
  clearCatalogCache();
});

test("public catalog answers survive a reload on this device and sign-out forgets them", async () => {
  const data = new Map<string, string>();
  const storage = { get length() { return data.size; }, key: (index: number) => [...data.keys()][index] ?? null, getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  try {
    const item = { provider: "tmdb", mediaType: "movie", externalId: "88", name: "Persistida", originalName: null, overview: null, posterUrl: null, backdropUrl: null, releaseDate: null, year: null,
      genres: [], providerScore: null, providerVoteCount: null, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: "https://www.themoviedb.org/movie/88" };
    let calls = 0;
    const client = { functions: { invoke: async () => { calls++;
      return { data: { data: { action: "detail", item }, meta: { provider: "tmdb", language: "es-ES", cache: "miss", expiresAt: "2026-12-14T00:00:00Z" } }, error: null }; } } };
    const detail = { action: "detail", provider: "tmdb", mediaType: "movie", id: "88", language: "es-ES" } satisfies CatalogRequest;
    const search = { action: "search", provider: "tmdb", mediaType: "movie", query: "privada", page: 1, language: "es-ES" } satisfies CatalogRequest;
    // Each query string loads a fresh module, like a new page load.
    type Client = typeof import("./catalog-client.ts");
    const fresh = (tag: string) => import(`./catalog-client.ts?${tag}`) as Promise<Client>;
    const first = await fresh("first");
    await first.requestCatalog(client as never, detail);
    await first.requestCatalog(client as never, search).catch(() => undefined);
    await new Promise(resolve => setTimeout(resolve, 900));
    const saved = data.get("astra-catalog-cache-v1") ?? "";
    assert.match(saved, /Persistida/); assert.doesNotMatch(saved, /privada/);
    // A new page load paints the known title at once and does not ask the provider again.
    const reloaded = await fresh("reloaded");
    assert.equal(reloaded.peekCatalog(detail)?.data.action, "detail");
    calls = 0; await reloaded.requestCatalog(client as never, detail); assert.equal(calls, 0);
    reloaded.clearCatalogCache();
    assert.equal(data.has("astra-catalog-cache-v1"), false);
  } finally { Reflect.deleteProperty(globalThis, "localStorage"); }
});

test("AST-058: la ficha trae reparto y equipo con foto de TMDB y personajes con seiyū de AniList", async () => {
  let asked = "";
  const credits = { cast: [{ name: "Natalya Bondarchuk", character: "Hari", profile_path: "/hari.jpg" }, { name: "", character: "x" }],
    crew: [{ name: "Andrei Tarkovsky", job: "Director", profile_path: "/at.jpg" }, { name: "Andrei Tarkovsky", job: "Screenplay", profile_path: "/at.jpg" },
      { name: "Eduard Artemyev", job: "Original Music Composer", profile_path: null }, { name: "Grip", job: "Key Grip", profile_path: null }] };
  const result = await fetchCatalog({ action: "detail", provider: "tmdb", mediaType: "movie", id: "593", language: "es-ES" }, { tmdbKey: "k",
    fetcher: async input => { asked = String(input); return Response.json({ ...movie, credits }); } });
  assert.equal(new URL(asked).searchParams.get("append_to_response"), "credits");
  assert.ok(result.action === "detail");
  if (result.action !== "detail") return;
  assert.deepEqual(result.item.credits?.cast, [{ name: "Natalya Bondarchuk", character: "Hari", person: null, photoUrl: "https://image.tmdb.org/t/p/w185/hari.jpg" }]);
  assert.deepEqual(result.item.credits?.crew, [
    { name: "Andrei Tarkovsky", jobs: ["director", "writer"], photoUrl: "https://image.tmdb.org/t/p/w185/at.jpg" },
    { name: "Eduard Artemyev", jobs: ["music"], photoUrl: null }]);

  const series = await fetchCatalog({ action: "detail", provider: "tmdb", mediaType: "anime", id: "73223", language: "es-ES" }, { tmdbKey: "k",
    fetcher: async input => { asked = String(input); return Response.json({ id: 73223, name: "Black Clover", seasons: [],
      created_by: [{ name: "Yūki Tabata", profile_path: "/yt.jpg" }],
      aggregate_credits: { cast: [{ name: "Gakuto Kajiwara", roles: [{ character: "Asta" }], profile_path: "/gk.jpg" }],
        crew: [{ name: "Tatsuya Yoshihara", jobs: [{ job: "Director" }], profile_path: null }] } }); } });
  assert.equal(new URL(asked).searchParams.get("append_to_response"), "aggregate_credits");
  assert.ok(series.action === "detail");
  if (series.action !== "detail") return;
  assert.equal(series.item.credits?.cast[0].character, "Asta");
  assert.deepEqual(series.item.credits?.crew.map(person => [person.name, person.jobs]), [["Yūki Tabata", ["creator"]], ["Tatsuya Yoshihara", ["director"]]]);

  const photo = "https://s4.anilist.co/file/anilistcdn/character/medium/1.png";
  const media = { ...anime, characters: { edges: [{ role: "MAIN", node: { name: { full: "Spike Spiegel" }, image: { medium: photo } }, voiceActors: [{ name: { full: "Kōichi Yamadera" } }] },
    { role: "MAIN", node: { name: { full: "Faye" }, image: { medium: "https://evil.example/x.png" } }, voiceActors: [] }] },
    staff: { edges: [{ role: "Director", node: { name: { full: "Shinichirō Watanabe" }, image: { medium: null } } }, { role: "Music (OP)", node: { name: { full: "Yoko Kanno" }, image: { medium: null } } },
      { role: "In-Between Animation", node: { name: { full: "Nadie" }, image: { medium: null } } }] } };
  const anilist = await fetchCatalog({ action: "detail", provider: "anilist", mediaType: "anime", id: "1", language: "es-ES" }, { fetcher: async () => Response.json({ data: { Media: media } }) });
  assert.ok(anilist.action === "detail");
  if (anilist.action !== "detail") return;
  assert.deepEqual(anilist.item.credits?.cast, [
    { name: "Spike Spiegel", character: null, person: "Kōichi Yamadera", photoUrl: photo },
    { name: "Faye", character: null, person: null, photoUrl: null }]);
  assert.deepEqual(anilist.item.credits?.crew.map(person => [person.name, person.jobs]), [["Shinichirō Watanabe", ["director"]], ["Yoko Kanno", ["music"]]]);
});
