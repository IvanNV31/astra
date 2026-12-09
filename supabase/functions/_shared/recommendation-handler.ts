import type { CatalogRequest, CatalogTitle } from "./catalog-contract.ts";
import type { RatedTitle, Recommendation, RecommendationResponse } from "./recommendation-contract.ts";
import { titleKey } from "./recommendation-contract.ts";
import { CatalogError } from "./catalog-provider.ts";
import { rankRecommendations } from "./recommendation-llm.ts";

export interface RecommendationBackend {
  authenticate(token: string): Promise<string>;
  history(token: string, userId: string): Promise<RatedTitle[]>;
  takeBudget(userId: string): Promise<number>;
  discover(request: CatalogRequest, token: string): Promise<CatalogTitle[]>;
}
const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, x-client-info, content-type",
  "access-control-allow-methods": "POST, OPTIONS", "access-control-expose-headers": "retry-after", "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff" };

async function selection(request: Request): Promise<number> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new CatalogError(415, "invalid_request", "Envía JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw new CatalogError(400, "invalid_request", "Solicitud no válida.");
  let body = "", size = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length; if (size > 256) { await reader.cancel(); throw new Error("too_large"); }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.keys(parsed).some(key => key !== "selection")
      || !Number.isInteger(parsed.selection ?? 1) || (parsed.selection ?? 1) < 1 || (parsed.selection ?? 1) > 5) throw new Error("invalid");
    return parsed.selection ?? 1;
  } catch { throw new CatalogError(400, "invalid_request", "Solicitud no válida."); }
  finally { reader.releaseLock(); }
}

export function createRecommendationHandler(options: { backend: RecommendationBackend; rank: typeof rankRecommendations; llm: Parameters<typeof rankRecommendations>[2] }) {
  const { backend } = options;
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      if (request.method !== "POST") throw new CatalogError(405, "method_not_allowed", "Usa POST.");
      const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
      if (!token) throw new CatalogError(401, "unauthorized", "Inicia sesión para consultar recomendaciones.");
      const page = await selection(request);
      const user = await backend.authenticate(token);
      const retry = await backend.takeBudget(user);
      const history = await backend.history(token, user);
      if (history.length < 3) return Response.json({ data: { status: "insufficient_history", items: [] } } satisfies RecommendationResponse, { headers });
      // One opinion per title. Bound prompt size; keep ALL rated identities for exclusion.
      const preferences = [...history].sort((a, b) => b.score - a.score || titleKey(a.title).localeCompare(titleKey(b.title))).slice(0, 40);
      const kinds = [...new Set(preferences.map(row => row.title.mediaType))];
      const results = await Promise.all(kinds.map(mediaType => backend.discover({ action: "discover", provider: mediaType === "anime" ? "anilist" : "tmdb", mediaType, language: "es-ES", page }, token)));
      const excluded = new Set(history.map(row => titleKey(row.title)));
      const candidates = [...new Map(results.flat().filter(item => !excluded.has(titleKey(item))).map(item => [titleKey(item), item])).values()]
        .sort((a, b) => affinity(b, preferences) - affinity(a, preferences) || titleKey(a).localeCompare(titleKey(b))).slice(0, 24);
      let mode: "ai" | "basic" = "ai";
      let fallbackReason: "quota_exhausted" | "not_configured" | undefined;
      let items: Recommendation[];
      if (retry || !options.llm.apiKey) {
        mode = "basic"; fallbackReason = !options.llm.apiKey ? "not_configured" : "quota_exhausted";
        items = basicRecommendations(candidates, preferences);
      } else if (!candidates.length) items = [];
      else {
        try { items = await options.rank(candidates, preferences, options.llm); }
        catch (error) {
          if (!(error instanceof CatalogError) || error.code !== "llm_rate_limited") throw error;
          mode = "basic"; fallbackReason = "quota_exhausted";
          items = basicRecommendations(candidates, preferences);
        }
      }
      // Recheck the account's current ratings after the LLM finishes (another tab may rate a title).
      const latest = new Set((await backend.history(token, user)).map(row => titleKey(row.title)));
      const filtered = items.filter(row => !latest.has(titleKey(row.item)));
      return Response.json({ data: { status: filtered.length ? "ready" : "empty", items: filtered, mode,
        ...(fallbackReason ? { fallbackReason } : {}) } } satisfies RecommendationResponse, { headers });
    } catch (error) {
      const safe = error instanceof CatalogError ? error : new CatalogError(503, "recommendations_unavailable", "No pudimos consultar las recomendaciones.");
      return Response.json({ error: { code: safe.code, message: safe.message, ...(safe.retryAfter ? { retryAfter: safe.retryAfter } : {}) } },
        { status: safe.status, headers: { ...headers, ...(safe.retryAfter ? { "retry-after": String(safe.retryAfter) } : {}) } });
    }
  };
}
function affinity(item: CatalogTitle, history: RatedTitle[]): number {
  return history.reduce((sum, row) => sum + (row.score - 3) * (row.title.mediaType === item.mediaType ? 1 : 0)
    + (row.score - 3) * item.genres.filter(genre => row.title.genres.includes(genre)).length, 0);
}
export function basicRecommendations(candidates: CatalogTitle[], history: RatedTitle[]): Recommendation[] {
  const excluded = new Set(history.map(row => titleKey(row.title)));
  return [...new Map(candidates.filter(item => !excluded.has(titleKey(item))).map(item => [titleKey(item), item])).values()]
    .sort((a, b) => affinity(b, history) - affinity(a, history) || titleKey(a).localeCompare(titleKey(b))).slice(0, 6)
    .map(item => {
      const references = history.filter(row => row.title.mediaType === item.mediaType || item.genres.some(genre => row.title.genres.includes(genre)))
        .sort((a, b) => b.score - a.score || titleKey(a.title).localeCompare(titleKey(b.title))).slice(0, 3);
      return { item, explanation: "Selección normal por afinidad de tipo y género con tu historial.",
        basedOn: references.map(row => ({ name: row.title.name, score: row.score })) };
    });
}
