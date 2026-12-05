import type { CatalogData, CatalogProvider, CatalogRequest, CatalogRegistration } from "./catalog-contract.ts";
import type { CacheEntry, CatalogBackend } from "./catalog-handler.ts";
import { CatalogError, type Fetcher } from "./catalog-provider.ts";

export function createCatalogBackend(options: { url: string; publicKey: string; serviceKey: string; fetcher?: Fetcher }): CatalogBackend {
  const fetcher = options.fetcher ?? fetch;
  const base = new URL(options.url);
  if (!options.publicKey || !options.serviceKey || !["http:", "https:"].includes(base.protocol)) throw new Error("Catalog server configuration is incomplete");
  async function call(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
    const key = token ? options.publicKey : options.serviceKey;
    try {
      return await fetcher(new URL(path, base), { ...init, signal: AbortSignal.timeout(5000), redirect: "error",
        headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${token ?? key}`, ...init.headers } });
    } catch { throw new CatalogError(503, "backend_unavailable", "El catálogo no está disponible. Intenta de nuevo más tarde."); }
  }
  async function json(response: Response): Promise<unknown> {
    try { return await response.json(); }
    catch { throw new CatalogError(503, "backend_unavailable", "El catálogo no está disponible. Intenta de nuevo más tarde."); }
  }
  function fail(): never { throw new CatalogError(503, "backend_unavailable", "El catálogo no está disponible. Intenta de nuevo más tarde."); }
  return {
    async register(item) {
      const response = await call("/rest/v1/rpc/register_catalog_title", { method: "POST", body: JSON.stringify({ p_item: item }) });
      if (!response.ok) fail();
      const result = await json(response) as CatalogRegistration;
      if (!result || typeof result.id !== "string" || !["title", "season"].includes(result.ratingMode) || !Array.isArray(result.seasons)) fail();
      return result;
    },
    async authenticate(token) {
      const response = await call("/auth/v1/user", { method: "GET" }, token);
      if ([401, 403].includes(response.status)) throw new CatalogError(401, "unauthorized", "Tu sesión no es válida. Vuelve a iniciar sesión.");
      if (!response.ok) fail();
      const user = await json(response) as { id?: unknown; is_anonymous?: boolean };
      if (!user || typeof user.id !== "string" || !/^[0-9a-f-]{36}$/i.test(user.id) || user.is_anonymous === true) throw new CatalogError(401, "unauthorized", "Inicia sesión para consultar el catálogo.");
      return user.id;
    },
    async read(request, key) {
      const params = new URLSearchParams({ provider: `eq.${request.provider}`, cache_key: `eq.${key}`, language: `eq.${request.language}`, select: "payload,expires_at", limit: "1" });
      const response = await call(`/rest/v1/catalog_cache?${params}`);
      if (!response.ok) fail();
      const rows = await json(response) as { payload: CatalogData; expires_at: string }[];
      if (!Array.isArray(rows)) fail();
      if (!rows.length) return null;
      const row = rows[0];
      if (!row.payload || row.payload.action !== request.action || !Number.isFinite(Date.parse(row.expires_at))) fail();
      return { payload: row.payload, expiresAt: row.expires_at };
    },
    async write(request: CatalogRequest, key: string, entry: CacheEntry, createdAt: string) {
      const response = await call("/rest/v1/catalog_cache?on_conflict=provider,cache_key,language", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ provider: request.provider, cache_key: key, language: request.language, payload: entry.payload, created_at: createdAt, expires_at: entry.expiresAt }) });
      if (!response.ok) fail();
    },
    async takeBudget(bucket) {
      const response = await call("/rest/v1/rpc/catalog_take_budget", { method: "POST", body: JSON.stringify({ p_bucket: bucket }) });
      if (!response.ok) fail();
      const retry = await json(response);
      if (typeof retry !== "number" || !Number.isInteger(retry) || retry < 0 || retry > 3600) fail();
      return retry;
    },
    async backoff(provider: CatalogProvider, seconds: number) {
      const response = await call("/rest/v1/rpc/catalog_provider_backoff", { method: "POST", body: JSON.stringify({ p_provider: provider, p_seconds: seconds }) });
      if (!response.ok) fail();
    },
  };
}
