import test from "node:test";
import assert from "node:assert/strict";
import { basicRecommendations, createRecommendationHandler, type RecommendationBackend } from "../supabase/functions/_shared/recommendation-handler.ts";
import { validateRanking, rankRecommendations } from "../supabase/functions/_shared/recommendation-llm.ts";
import { titleKey } from "../supabase/functions/_shared/recommendation-contract.ts";
import { RecommendationError, validateRecommendations } from "./recommendations.ts";
import { CatalogError } from "../supabase/functions/_shared/catalog-provider.ts";
import type { CatalogTitle } from "./catalog-client.ts";
import { createRecommendationBackend } from "../supabase/functions/_shared/recommendation-backend.ts";

const title = (id: string, mediaType: CatalogTitle["mediaType"] = "movie"): CatalogTitle => ({ provider: mediaType === "anime" ? "anilist" : "tmdb", mediaType, externalId: id,
  name: `Título ${id}`, originalName: null, overview: null, posterUrl: null, backdropUrl: null, releaseDate: null, year: 2026, genres: ["Drama"], providerScore: null,
  providerVoteCount: null, status: null, episodeCount: null, seasonCount: null, runtimeMinutes: null, seasons: [], sourceUrl: "https://www.themoviedb.org/movie/4" });
const history = [1, 2, 3].map(id => ({ title: title(String(id)), score: id + 2 }));
const candidate = title("4");
const ranking = () => ({ recommendations: [{ key: titleKey(candidate), explanation: "Comparte el género de tus historias favoritas.", basedOn: [titleKey(history[0].title)] }] });
function harness() {
  const calls = { auth: 0, history: 0, catalog: 0, rank: 0, quota: 0 };
  let notes = history;
  const backend: RecommendationBackend = {
    async authenticate(token) { calls.auth++; if (token !== "valid.user.token") throw new CatalogError(401, "unauthorized", "Sesión inválida"); return "user-a"; },
    async history(token, user) { calls.history++; assert.equal(token, "valid.user.token"); assert.equal(user, "user-a"); return notes; },
    async takeBudget(user) { calls.quota++; assert.equal(user, "user-a"); return 0; },
    async discover(request) { calls.catalog++; assert.equal(request.action, "discover"); return [history[0].title, candidate]; },
  };
  const options: Parameters<typeof createRecommendationHandler>[0] = { backend, llm: { apiKey: "test-server-key" }, rank: async () => { calls.rank++; return validateRanking(ranking(), [candidate], history); } };
  const handler = createRecommendationHandler(options);
  const send = (body: unknown = {}, token = "valid.user.token") => handler(new Request("http://local/recommendations", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { calls, backend, options, send, handler, setHistory(value: typeof history) { notes = value; } };
}
test("recommendations reject forged auth and caller-supplied history/account/keys before spending quota", async () => {
  const h = harness();
  assert.equal((await h.send({}, "forged.user.token")).status, 401);
  for (const body of [{ userId: "b" }, { history }, { apiKey: "x" }, { selection: 0 }, { selection: 6 }, { selection: 1.5 }, [], null, { selection: "1" }]) assert.equal((await h.send(body)).status, 400);
  assert.equal(h.calls.quota, 0); assert.equal(h.calls.history, 0); assert.equal(h.calls.rank, 0);
  assert.equal((await h.handler(new Request("http://local", { method: "OPTIONS" }))).status, 204);
  assert.equal((await h.handler(new Request("http://local"))).status, 405);
});
test("three distinct titles required; insufficient history never calls catalog or LLM", async () => {
  const h = harness(); h.setHistory(history.slice(0, 2));
  const result = await h.send(); assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).data, { status: "insufficient_history", items: [] });
  assert.equal(h.calls.catalog, 0); assert.equal(h.calls.rank, 0);
});
test("server excludes rated identities, returns verified metadata/references and no-store", async () => {
  const h = harness(); h.options.rank = async (candidates, preferences) => {
    assert.deepEqual(candidates.map(titleKey), [titleKey(candidate)]);
    assert.equal(preferences.length, 3);
    return validateRanking(ranking(), candidates, preferences);
  };
  const result = await h.send({ selection: 2 }); assert.equal(result.status, 200); assert.equal(result.headers.get("cache-control"), "no-store");
  const body = validateRecommendations(await result.json());
  assert.equal(body.data.items[0].item.externalId, "4");
  assert.deepEqual(body.data.items[0].basedOn, [{ name: "Título 1", score: 3 }]);
  assert.equal(JSON.stringify(body).includes("test-server-key"), false);
});
test("title rated in another tab while LLM works is excluded before returning", async () => {
  const h = harness(); h.options.rank = async () => { h.setHistory([...history, { title: candidate, score: 4 }]); return validateRanking(ranking(), [candidate], history); };
  const result = await h.send(); assert.deepEqual((await result.json()).data, { status: "empty", items: [], mode: "ai" });
});
test("shared quota automatically returns basic candidates without calling the LLM", async () => {
  const h = harness(); h.backend.takeBudget = async () => 120;
  const result = await h.send(); assert.equal(result.status, 200);
  const body = validateRecommendations(await result.json());
  assert.equal(body.data.mode, "basic"); assert.equal(body.data.fallbackReason, "quota_exhausted");
  assert.equal(body.data.items[0].item.externalId, "4"); assert.equal(h.calls.rank, 0);
  h.backend.takeBudget = async () => 0;
  const recovered = validateRecommendations(await (await h.send()).json());
  assert.equal(recovered.data.mode, "ai"); assert.equal(recovered.data.fallbackReason, undefined); assert.equal(h.calls.rank, 1);
});
test("Gemini quota exhaustion returns basic recommendations; other failures remain explicit", async () => {
  const h = harness(); h.options.rank = async () => { throw new CatalogError(429, "llm_rate_limited", "Quota exhausted", 60); };
  const response = await h.send(); const body = validateRecommendations(await response.json());
  assert.equal(response.status, 200); assert.equal(body.data.mode, "basic"); assert.equal(body.data.fallbackReason, "quota_exhausted");
  h.options.rank = async () => { throw new CatalogError(503, "llm_unavailable", "Servicio no disponible"); };
  assert.equal((await h.send()).status, 503);
});
test("normal recommendations remain available without a key and never fabricate LLM prose", async () => {
  const h = harness(); h.options.llm.apiKey = "";
  const body = validateRecommendations(await (await h.send()).json());
  assert.equal(body.data.mode, "basic"); assert.equal(body.data.fallbackReason, "not_configured"); assert.equal(h.calls.rank, 0);
  assert.equal(body.data.items[0].explanation, "Selección normal por afinidad de tipo y género con tu historial.");
  h.backend.takeBudget = async () => 30;
  assert.equal((await (await h.send()).json()).data.fallbackReason, "not_configured");
  const sorted = basicRecommendations([candidate, history[0].title, candidate], history);
  assert.equal(sorted.length, 1); assert.equal(sorted[0].item.externalId, "4"); assert.equal(sorted[0].basedOn[0].score, 5);
});
test("empty catalog stays empty; provider failures never manufacture a candidate", async () => {
  const h = harness(); h.backend.discover = async () => [];
  assert.deepEqual((await (await h.send()).json()).data, { status: "empty", items: [], mode: "ai" }); assert.equal(h.calls.rank, 0);
  h.backend.discover = async () => { throw new Error("private provider trace"); };
  const response = await h.send(); assert.equal(response.status, 503); assert.equal((await response.text()).includes("private"), false);
});
test("ranking validation rejects invented, duplicate, rated identities and false references", () => {
  const valid = ranking(); assert.equal(validateRanking(valid, [candidate], history).length, 1);
  for (const value of [null, {}, { recommendations: [] }, { recommendations: Array(7).fill(valid.recommendations[0]) },
    { recommendations: [valid.recommendations[0], valid.recommendations[0]] },
    ...[{ key: "tmdb:movie:99" }, { key: "tmdb:movie:1" }, { basedOn: ["other:user:9"] }, { basedOn: [] }, { explanation: "x" }, { explanation: "x".repeat(401) }, { explanation: "Bad\ncontrol string" }, { extra: "untrusted" }]
      .map(change => ({ recommendations: [{ ...valid.recommendations[0], ...change }] }))]) assert.throws(() => validateRanking(value, [candidate, history[0].title], history));
});
test("Gemini uses the fixed free-tier model, JSON schema, private header and no tools", async () => {
  const result = await rankRecommendations([candidate], history, { apiKey: "server-secret", fetcher: async (url, init) => {
    assert.equal(String(url), "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "server-secret");
    assert.equal(String(url).includes("server-secret"), false);
    const body = JSON.parse(String(init?.body)); assert.equal(body.generationConfig.maxOutputTokens, 1800);
    assert.equal(body.generationConfig.responseMimeType, "application/json"); assert.equal(body.generationConfig.candidateCount, 1);
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, "MINIMAL"); assert.equal(body.tools, undefined);
    assert.deepEqual(body.generationConfig.responseJsonSchema.properties.recommendations.items.properties.key.enum, [titleKey(candidate)]);
    const prompt = JSON.parse(body.contents[0].parts[0].text); assert.equal(prompt.history.length, 3);
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(ranking()) }] } }] });
  } }); assert.equal(result[0].item.name, candidate.name);
});
test("Gemini rejects truncation, safety blocks, thoughts, invalid JSON and upstream errors", async () => {
  const content = { parts: [{ text: JSON.stringify(ranking()) }] };
  for (const [status, body, expected] of [[200, { candidates: [{ finishReason: "MAX_TOKENS", content }] }, "invalid_recommendations"],
    [200, { promptFeedback: { blockReason: "SAFETY" } }, "invalid_recommendations"],
    [200, { candidates: [{ finishReason: "SAFETY", content }] }, "invalid_recommendations"],
    [200, { candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "private thinking" }] } }] }, "invalid_recommendations"],
    [200, { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "garbage" }] } }] }, "invalid_recommendations"],
    [429, { error: "secret" }, "llm_rate_limited"], [500, { error: "secret" }, "llm_unavailable"]] as const) {
    await assert.rejects(rankRecommendations([candidate], history, { apiKey: "server-secret", fetcher: async () => Response.json(body, { status }) }),
      (error: unknown) => error instanceof CatalogError && error.code === expected && !error.message.includes("secret"));
  }
});
test("LLM timeout covers reading response body", async () => {
  await assert.rejects(rankRecommendations([candidate], history, { apiKey: "key", timeoutMs: 15, fetcher: async (_url, init) => {
    return new Response(new ReadableStream({ start(controller) { init?.signal?.addEventListener("abort", () => controller.error(new Error("aborted")), { once: true }); } }));
  } }), (error: unknown) => error instanceof CatalogError && error.code === "llm_timeout");
});
test("client rejects malformed/duplicate results and sanitizes untrusted errors", () => {
  const items = validateRanking(ranking(), [candidate], history);
  assert.equal(validateRecommendations({ data: { status: "ready", mode: "ai", items } }).data.items.length, 1);
  for (const body of [{ data: { status: "ready", items } }, { data: { status: "ready", mode: "basic", items } }, { data: { status: "ready", mode: "ai", fallbackReason: "quota_exhausted", items } }, { data: { status: "ready", mode: "ai", items: [] } }, { data: { status: "empty", items } }, { data: { status: "ready", mode: "ai", items: [items[0], items[0]] } },
    { data: { status: "ready", mode: "ai", items: [{ ...items[0], basedOn: [{ name: "x", score: 100 }] }] } }]) assert.throws(() => validateRecommendations(body));
  assert.equal(new RecommendationError("private diagnostic").message.includes("private"), false);
  assert.equal(new RecommendationError("request_rate_limited", 999999).retryAfter, 86400);
});
test("history paginates with the originating JWT and averages seasons into one title opinion", async () => {
  let calls = 0;
  const backend = createRecommendationBackend({ url: "http://127.0.0.1:54321", publicKey: "public-test", serviceKey: "server-test", fetcher: async (input, init) => {
    const url = new URL(String(input)); calls++;
    assert.equal(url.searchParams.get("user_id"), "eq.account-a");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer account-a-token");
    assert.equal(new Headers(init?.headers).get("apikey"), "public-test");
    const row = (id: string, score: number) => ({ title_id: id, score, titles: { metadata: title(id) } });
    return Response.json(url.searchParams.get("offset") === "0" ? [row("1", 3), row("1", 5), ...Array.from({ length: 498 }, (_, i) => row(String(i + 2), 4))] : [row("500", 2)]);
  } });
  const result = await backend.history("account-a-token", "account-a");
  assert.equal(calls, 2); assert.equal(result.length, 500); assert.equal(result[0].score, 4); assert.equal(result.at(-1)?.title.externalId, "500");
});
