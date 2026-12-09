import type { CatalogTitle } from "./catalog-contract.ts";
import type { RatedTitle } from "./recommendation-contract.ts";
import type { RecommendationBackend } from "./recommendation-handler.ts";
import { createCatalogBackend } from "./catalog-backend.ts";
import { createCatalogHandler } from "./catalog-handler.ts";
import { CatalogError, type Fetcher } from "./catalog-provider.ts";

export function createRecommendationBackend(options: { url: string; publicKey: string; serviceKey: string; tmdbKey?: string; fetcher?: Fetcher; catalogFetcher?: Fetcher }): RecommendationBackend {
  const fetcher = options.fetcher ?? fetch;
  const catalog = createCatalogBackend(options);
  const catalogHandler = createCatalogHandler({ backend: catalog, tmdbKey: options.tmdbKey, fetcher: options.catalogFetcher });
  const fail = (): never => { throw new CatalogError(503, "backend_unavailable", "No pudimos leer tus notas. Vuelve a intentarlo."); };
  async function call(path: string, init: RequestInit, token?: string): Promise<unknown> {
    try {
      const response = await fetcher(new URL(path, options.url), { ...init, redirect: "error", signal: AbortSignal.timeout(5000),
        headers: { "content-type": "application/json", apikey: token ? options.publicKey : options.serviceKey, authorization: `Bearer ${token ?? options.serviceKey}` } });
      if (response.status === 401 || response.status === 403) throw new CatalogError(401, "unauthorized", "Tu sesión ha caducado.");
      if (!response.ok) fail();
      return await response.json();
    } catch (error) { if (error instanceof CatalogError) throw error; return fail(); }
  }
  return {
    authenticate: catalog.authenticate,
    async takeBudget(userId) {
      const result = await call("/rest/v1/rpc/recommendations_take_budget", { method: "POST", body: JSON.stringify({ p_user: userId }) });
      if (!Number.isInteger(result) || Number(result) < 0 || Number(result) > 86400) fail();
      return Number(result);
    },
    async history(token, userId) {
      const grouped = new Map<string, { title: CatalogTitle; sum: number; count: number }>();
      for (let offset = 0; ; offset += 500) {
        // Pin the JWT and authenticated ID. Never read personal notes using the service role.
        const params = new URLSearchParams({ select: "title_id,score,titles!inner(metadata)", user_id: `eq.${userId}`, order: "id.asc", limit: "500", offset: String(offset) });
        const rows = await call(`/rest/v1/ratings?${params}`, { method: "GET" }, token);
        if (!Array.isArray(rows)) fail();
        for (const row of rows as { title_id: string; score: number; titles: { metadata: CatalogTitle } }[]) {
          const title = row.titles?.metadata;
          if (!title || !["tmdb", "anilist"].includes(title.provider) || !["movie", "series", "anime"].includes(title.mediaType)
            || typeof title.name !== "string" || !Array.isArray(title.genres) || typeof row.score !== "number" || row.score < 1 || row.score > 5) fail();
          const existing = grouped.get(row.title_id);
          if (existing) { existing.sum += row.score; existing.count++; }
          else grouped.set(row.title_id, { title, sum: row.score, count: 1 });
        }
        if ((rows as unknown[]).length < 500) break;
        // Fail explicitly instead of silently omitting rated titles from exclusions.
        if (offset >= 9500) throw new CatalogError(422, "history_too_large", "Tu historial supera el límite actual de recomendaciones.");
      }
      return [...grouped.values()].map(row => ({ title: row.title, score: row.sum / row.count } satisfies RatedTitle));
    },
    async discover(request, token) {
      const response = await catalogHandler(new Request(new URL("/catalog", options.url), { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(request) }));
      const body = await response.json();
      if (!response.ok) throw new CatalogError(response.status, body.error?.code ?? "catalog_unavailable", "No pudimos obtener candidatos del catálogo.", body.error?.retryAfter);
      if (!Array.isArray(body.data?.items)) fail();
      return body.data.items;
    },
  };
}
