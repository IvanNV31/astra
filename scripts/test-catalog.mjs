// AST-007: real local Auth + PostgREST/cache/RPCs. Provider responses are explicit fixtures.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { createClient } from "@supabase/supabase-js";
import { createCatalogBackend } from "../supabase/functions/_shared/catalog-backend.ts";
import { createCatalogHandler, catalogCacheKey, parseCatalogRequest } from "../supabase/functions/_shared/catalog-handler.ts";
import { fetchCatalog } from "../supabase/functions/_shared/catalog-provider.ts";

const status = spawnSync("supabase", ["status", "-o", "json"], { encoding: "utf8", timeout: 20000 });
if (status.status !== 0) throw new Error("Start the local Auth stack before catalog tests");
const settings = JSON.parse(status.stdout);
const url = settings.API_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Catalog tests refuse a hosted Supabase target");
const publicKey = settings.PUBLISHABLE_KEY || settings.ANON_KEY;
const serviceKey = settings.SERVICE_ROLE_KEY || settings.SECRET_KEY;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
const backend = createCatalogBackend({ url, publicKey, serviceKey });
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const email = `catalog-${suffix}@example.test`, password = `Test-${randomUUID()}-A1!`;
const query = `ASTRA_catalog_${suffix}`;
const body = { action: "search", provider: "tmdb", mediaType: "movie", query, page: 1, language: "es-ES" };
const touched = [];
const registeredIds = [];
let userId, server, sessionToken, calls = 0, providerCooldownUntil = 0;
let reply = () => Response.json({ page: 1, total_pages: 2, results: [{ id: 593, title: "Local catalog fixture", adult: false }] });
const fetcher = async () => { calls++; return reply(); };
const handler = createCatalogHandler({ backend, fetcher, tmdbKey: "fixture-not-a-real-key" });
async function send(requestBody = body, token) {
  const request = parseCatalogRequest(requestBody);
  touched.push({ provider: request.provider, cache_key: catalogCacheKey(request), language: request.language });
  return handler(new Request("http://catalog.local/catalog", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token ?? sessionToken}` }, body: JSON.stringify(requestBody) }));
}
async function check(name, run) { await run(); console.log(`PASS: ${name}`); }
try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true,
    user_metadata: { username: `qa_cat_${suffix}`, display_name: "Catálogo QA" } });
  assert.equal(created.error, null); userId = created.data.user?.id; assert.ok(userId);
  const signed = await client.auth.signInWithPassword({ email, password });
  assert.equal(signed.error, null);
  const token = signed.data.session.access_token;
  // Kept in process only; never printed, persisted to a fixture, or passed to a browser build.
  sessionToken = token;
  await check("real Auth rejects a forged JWT before privileged reads", async () => {
    assert.equal((await send(body, "invalid.user.token")).status, 401); assert.equal(calls, 0);
  });
  await check("real PostgREST persists a miss; a new handler/adapter reads the same cache", async () => {
    const first = await send(); assert.equal(first.status, 200); assert.equal((await first.json()).meta.cache, "miss");
    const independent = createCatalogHandler({ backend: createCatalogBackend({ url, publicKey, serviceKey }), fetcher: async () => { throw new Error("Cache hit must not call upstream"); } });
    const result = await independent(new Request("http://catalog.local/catalog", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body) }));
    assert.equal(result.status, 200); assert.equal((await result.json()).meta.cache, "hit"); assert.equal(calls, 1);
  });
  await check("a signed-in browser cannot directly read or poison catalog_cache or quotas", async () => {
    assert.ok((await client.from("catalog_cache").select("*")).error);
    assert.ok((await client.from("catalog_cache").upsert({ provider: "tmdb", cache_key: "poison", payload: {}, expires_at: new Date(Date.now() + 60000).toISOString() })).error);
    assert.ok((await client.rpc("catalog_take_budget", { p_bucket: "provider:tmdb" })).error);
  });
  await check("page, language and movie/series namespace persist independently", async () => {
    reply = () => Response.json({ page: 2, total_pages: 2, results: [] });
    let result = await send({ ...body, page: 2 }); assert.equal(result.status, 200); assert.deepEqual((await result.json()).data.items, []);
    reply = () => Response.json({ page: 1, total_pages: 1, results: [{ id: 593, title: "English fixture", name: "Series fixture" }] });
    for (const variant of [{ ...body, language: "en-US" }, { ...body, mediaType: "series" }]) {
      result = await send(variant); assert.equal(result.status, 200); assert.equal((await result.json()).meta.cache, "miss");
    }
  });
  await check("expired row refreshes through the actual database", async () => {
    const key = touched[0];
    const expired = await admin.from("catalog_cache").update({ created_at: "2020-01-01T00:00:00Z", expires_at: "2020-01-02T00:00:00Z" })
      .eq("provider", key.provider).eq("cache_key", key.cache_key).eq("language", key.language);
    assert.equal(expired.error, null);
    const result = await send(); assert.equal(result.status, 200); assert.equal((await result.json()).meta.cache, "miss");
  });
  await check("real detail registration is idempotent, service-only and preserves actual season identities", async () => {
    const externalId = String(1000000000 + Math.floor(Math.random() * 500000000));
    const detail = { action: "detail", provider: "tmdb", mediaType: "series", id: externalId, language: "es-ES" };
    reply = () => Response.json({ id: Number(externalId), name: "Verified series fixture", adult: false, seasons: [{ id: Number(externalId) + 1, season_number: 1, name: "Actual season", episode_count: 8 }] });
    const first = await send(detail); assert.equal(first.status, 200);
    const value = await first.json(); registeredIds.push(value.data.registration.id);
    assert.equal(value.data.registration.ratingMode, "season"); assert.equal(value.data.registration.seasons.length, 1);
    assert.equal(value.data.registration.seasons[0].externalId, String(Number(externalId) + 1));
    const again = await send(detail); assert.equal(again.status, 200);
    const cached = await again.json(); assert.equal(cached.meta.cache, "hit");
    assert.deepEqual(cached.data.registration, value.data.registration);
    assert.ok((await client.rpc("register_catalog_title", { p_item: value.data.item })).error);
    const saved = await client.rpc("set_personal_rating", { p_title: value.data.registration.id, p_season: value.data.registration.seasons[0].id, p_score: 4.5 });
    assert.equal(saved.error, null);
    const concurrent = await Promise.all(Array.from({ length: 8 }, (_, index) => client.rpc("set_personal_rating", { p_title: value.data.registration.id, p_season: value.data.registration.seasons[0].id, p_score: index % 2 ? 4.5 : 5 })));
    assert.ok(concurrent.every(result => !result.error));
    const notes = await client.from("ratings").select("id").eq("title_id", value.data.registration.id);
    assert.equal(notes.data.length, 1);
    assert.equal((await client.rpc("set_personal_rating", { p_title: value.data.registration.id, p_season: value.data.registration.seasons[0].id, p_score: 4.5 })).error, null);
    assert.equal((await client.from("ratings").select("score").eq("title_id", value.data.registration.id)).data[0].score, 4.5);
  });
  await check("provider outage returns a sanitized failure and does not cache an error", async () => {
    reply = () => new Response("private upstream diagnostic", { status: 503 });
    const failedBody = { ...body, query: `${query}_outage` };
    const result = await send(failedBody); assert.equal(result.status, 502); assert.equal((await result.text()).includes("private"), false);
    const row = await admin.from("catalog_cache").select("cache_key").eq("cache_key", catalogCacheKey(parseCatalogRequest(failedBody)));
    assert.equal(row.error, null); assert.equal(row.data.length, 0);
  });
  await check("provider cooldown persists across handlers and returns Retry-After", async () => {
    reply = () => new Response("limited", { status: 429, headers: { "retry-after": "2" } });
    const limitedBody = { ...body, query: `${query}_limited` };
    const first = await send(limitedBody); assert.equal(first.status, 429);
    providerCooldownUntil = Date.now() + Number(first.headers.get("retry-after") ?? 2) * 1000;
    const before = calls;
    const second = await createCatalogHandler({ backend: createCatalogBackend({ url, publicKey, serviceKey }), fetcher, tmdbKey: "fixture" })(new Request("http://catalog.local/catalog", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(limitedBody) }));
    assert.equal(second.status, 429); assert.ok(Number(second.headers.get("retry-after")) >= 1); assert.equal(calls, before);
  });
  await check("upstream timeout also covers a delayed response body over real HTTP", async () => {
    server = createServer((_request, response) => { response.writeHead(200, { "content-type": "application/json" }); response.write('{"partial":'); });
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    const port = server.address().port;
    await assert.rejects(fetchCatalog(parseCatalogRequest(body), { tmdbKey: "fixture", timeoutMs: 100,
      fetcher: (_url, init) => fetch(`http://127.0.0.1:${port}`, init) }), error => error.code === "provider_timeout");
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); server = undefined;
  });
  if (process.argv.includes("--edge")) {
    await check("local Edge runtime verifies Auth, validates input and uses persisted cache", async () => {
      const edge = (value, bearer = token) => fetch(`${url}/functions/v1/catalog`, { method: "POST", headers: { "content-type": "application/json", apikey: publicKey, authorization: `Bearer ${bearer}` }, body: JSON.stringify(value) });
      assert.equal((await edge(body, publicKey)).status, 401);
      assert.equal((await edge({ ...body, provider: "bad" })).status, 400);
      const cached = await edge(body); assert.equal(cached.status, 200); assert.equal((await cached.json()).meta.cache, "hit");
    });
  }
  console.log("Catalog integration passed. Auth/cache/RPCs were local and real; upstream success/error payloads were fixtures.");
} finally {
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  const cleanupErrors = [];
  async function cleanup(operation, label) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { const result = await operation(); if (!result.error) return; } catch { /* retry local transport */ }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
    }
    cleanupErrors.push(new Error(label));
  }
  for (const key of new Map(touched.map(key => [JSON.stringify(key), key])).values()) {
    await cleanup(() => admin.from("catalog_cache").delete().eq("provider", key.provider).eq("cache_key", key.cache_key).eq("language", key.language), "Could not remove this run's local catalog cache fixture");
  }
  for (const id of registeredIds) await cleanup(() => admin.from("titles").delete().eq("id", id), "Could not remove this run's registered title");
  if (userId) {
    await cleanup(() => admin.auth.admin.deleteUser(userId), "Could not remove this run's local Auth fixture");
    // Exact UUID generated above, local container only; no shared/provider budget is removed.
    const cleaned = spawnSync("docker", ["exec", "-i", "supabase_db_astra", "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"],
      { input: `delete from private.catalog_limits where bucket = 'user:${userId}';`, encoding: "utf8", timeout: 15000 });
    if (cleaned.status !== 0) cleanupErrors.push(new Error("Could not remove this run's local user budget"));
  }
  // Leave the real shared provider budget intact, but let this test's own cooldown expire
  // before the next integration suite starts. Never clear another request's backoff.
  const remainingCooldown = providerCooldownUntil - Date.now();
  if (remainingCooldown > 0) await new Promise(resolve => setTimeout(resolve, remainingCooldown + 50));
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "Local catalog fixture cleanup was incomplete");
}
