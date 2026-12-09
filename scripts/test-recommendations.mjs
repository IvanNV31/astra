// AST-026: actual local Auth, ratings, RLS, catalog cache and quota RPC; explicit upstream fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { createRecommendationBackend } from "../supabase/functions/_shared/recommendation-backend.ts";
import { createRecommendationHandler } from "../supabase/functions/_shared/recommendation-handler.ts";
import { rankRecommendations } from "../supabase/functions/_shared/recommendation-llm.ts";
import { titleKey } from "../supabase/functions/_shared/recommendation-contract.ts";

const status = spawnSync("supabase", ["status", "-o", "json"], { encoding: "utf8", timeout: 20000 });
if (status.status !== 0) throw new Error("Start the local Auth stack before recommendation tests");
const settings = JSON.parse(status.stdout), url = settings.API_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Refusing hosted test target");
const publicKey = settings.PUBLISHABLE_KEY || settings.ANON_KEY, serviceKey = settings.SERVICE_ROLE_KEY || settings.SECRET_KEY;
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = [], titles = [];
const external = 1750000000 + Math.floor(Math.random() * 10000000);
const fixture = id => ({ provider: "tmdb", mediaType: "movie", externalId: String(id), name: `QA recommendations ${id}`, originalName: null, overview: null,
  posterUrl: null, backdropUrl: null, releaseDate: null, year: null, genres: ["Drama"], providerScore: null, providerVoteCount: null, status: null,
  episodeCount: null, seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: `https://www.themoviedb.org/movie/${id}` });
const backend = createRecommendationBackend({ url, publicKey, serviceKey, tmdbKey: "fixture-key", catalogFetcher: async () => Response.json({ page: 5, total_pages: 5,
  results: [0, 1, 2, 3].map(index => ({ id: external + index, title: `QA recommendations ${external + index}`, adult: false, genre_ids: [18] })) }) });
let llmCalls = 0;
const handler = createRecommendationHandler({ backend, rank: rankRecommendations, llm: { apiKey: "fixture-llm-key", fetcher: async (_url, init) => {
  llmCalls++;
  const body = JSON.parse(String(init.body)), prompt = JSON.parse(body.contents[0].parts[0].text);
  assert.equal(prompt.history.length, 3);
  assert.ok(prompt.history.every(row => row.key !== `tmdb:movie:${external + 3}`));
  const key = `tmdb:movie:${external + 3}`;
  assert.ok(prompt.candidates.some(item => item.key === key));
  assert.ok(prompt.candidates.every(item => !prompt.history.some(row => row.key === item.key)));
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ recommendations: [{ key,
    explanation: "Comparte el drama de las películas de tu historial.", basedOn: [prompt.history[0].key] }] }) }] } }] });
} } });
const send = (token, target = handler) => target(new Request(`${url}/recommendations`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: '{"selection":5}' }));
const check = async (name, action) => { await action(); console.log(`PASS: ${name}`); };
try {
  for (let i = 0; i < 2; i++) {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12), password = `QA-${randomUUID()}-A1!`;
    const email = `recommendations-${suffix}@example.test`;
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username: `qa_rec_${suffix}` } });
    assert.equal(created.error, null); accounts.push({ id: created.data.user.id });
    const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await client.auth.signInWithPassword({ email, password }); assert.equal(signed.error, null);
    Object.assign(accounts[i], { client, token: signed.data.session.access_token });
  }
  for (let i = 0; i < 4; i++) {
    const item = fixture(external + i);
    const registered = await admin.rpc("register_catalog_title", { p_item: item }); assert.equal(registered.error, null);
    titles.push({ ...registered.data, item });
  }
  for (let i = 0; i < 3; i++) assert.equal((await accounts[0].client.rpc("set_personal_rating", { p_title: titles[i].id, p_season: null, p_score: i + 3 })).error, null);
  await check("actual Auth rejects forged JWT without LLM spend", async () => { assert.equal((await send("invalid.user.token")).status, 401); assert.equal(llmCalls, 0); });
  await check("JWT-bound history reads only the authenticated account; cannot read B as A", async () => {
    const a = await backend.history(accounts[0].token, accounts[0].id); assert.equal(a.length, 3);
    assert.equal((await backend.history(accounts[1].token, accounts[1].id)).length, 0);
    assert.equal((await backend.history(accounts[0].token, accounts[1].id)).length, 0);
  });
  await check("real ratings + catalog cache + structured fixture LLM return an unscored candidate", async () => {
    const response = await send(accounts[0].token); assert.equal(response.status, 200);
    const body = await response.json(); assert.equal(body.data.status, "ready"); assert.equal(body.data.items[0].item.externalId, String(external + 3));
    const reference = body.data.items[0].basedOn[0]; assert.equal(reference.score, 5); assert.equal(reference.name, titles[2].item.name); assert.equal(llmCalls, 1);
  });
  await check("empty account does not inherit history or request the LLM", async () => {
    const response = await send(accounts[1].token); assert.equal(response.status, 200);
    assert.equal((await response.json()).data.status, "insufficient_history"); assert.equal(llmCalls, 1);
  });
  await check("public clients cannot bypass server quotas", async () => {
    assert.ok((await accounts[0].client.rpc("recommendations_take_budget", { p_user: accounts[1].id })).error);
  });
  await check("Gemini quota fixture returns normal real-catalog candidates without invented AI prose", async () => {
    const limited = createRecommendationHandler({ backend, rank: rankRecommendations, llm: { apiKey: "fixture-key", fetcher: async () => {
      llmCalls++; return Response.json({ error: { status: "RESOURCE_EXHAUSTED" } }, { status: 429 });
    } } });
    const response = await send(accounts[0].token, limited); assert.equal(response.status, 200);
    const body = await response.json(); assert.equal(body.data.mode, "basic"); assert.equal(body.data.fallbackReason, "quota_exhausted");
    assert.equal(body.data.items[0].item.externalId, String(external + 3));
    assert.equal(body.data.items[0].explanation, "Selección normal por afinidad de tipo y género con tu historial."); assert.equal(llmCalls, 2);
  });
  await check("atomic persisted quota spans backend instances and returns normal selection on exhaustion", async () => {
    const other = createRecommendationBackend({ url, publicKey, serviceKey });
    assert.equal(await other.takeBudget(accounts[0].id), 0);
    const response = await send(accounts[0].token); assert.equal(response.status, 200); const body = await response.json(); assert.equal(body.data.mode, "basic"); assert.equal(body.data.fallbackReason, "quota_exhausted"); assert.equal(body.data.items[0].item.externalId, String(external + 3)); assert.equal(llmCalls, 2);
  });
  console.log("7 local recommendation integration checks passed (upstream responses are fixtures)");
} finally {
  for (const account of accounts) assert.equal((await admin.auth.admin.deleteUser(account.id)).error, null);
  if (titles.length) assert.equal((await admin.from("titles").delete().in("id", titles.map(row => row.id))).error, null);
  // Only remove this randomized test page if it contains this run's fixture identity.
  const rows = await admin.from("catalog_cache").select("provider,cache_key,language,payload").eq("provider", "tmdb").eq("cache_key", "v1:discover:movie:5");
  for (const row of rows.data ?? []) if (row.payload?.items?.some(item => titleKey(item) === `tmdb:movie:${external}`))
    assert.equal((await admin.from("catalog_cache").delete().eq("provider", row.provider).eq("cache_key", row.cache_key).eq("language", row.language)).error, null);
}
