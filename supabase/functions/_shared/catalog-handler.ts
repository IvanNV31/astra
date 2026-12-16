import type { CatalogData, CatalogProvider, CatalogRequest, CatalogResponse, CatalogRegistration, CatalogTitle } from "./catalog-contract.ts";
import { CatalogError, fetchCatalog, type Fetcher } from "./catalog-provider.ts";

export interface CacheEntry { payload: CatalogData; expiresAt: string }
export interface CatalogBackend {
  register(item: CatalogTitle): Promise<CatalogRegistration>;
  authenticate(token: string): Promise<string>;
  read(request: CatalogRequest, key: string): Promise<CacheEntry | null>;
  write(request: CatalogRequest, key: string, entry: CacheEntry, createdAt: string): Promise<void>;
  takeBudget(bucket: string): Promise<number>;
  backoff(provider: CatalogProvider, seconds: number): Promise<void>;
}
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, x-client-info, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-expose-headers": "retry-after",
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};
function invalid(): never { throw new CatalogError(400, "invalid_request", "Revisa el proveedor, tipo, idioma y parámetros de catálogo."); }
export function parseCatalogRequest(value: unknown): CatalogRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const body = value as Record<string, unknown>;
  const { provider, mediaType, action } = body;
  const language = body.language ?? "es-ES";
  if (!((provider === "tmdb" && (mediaType === "movie" || mediaType === "series" || mediaType === "anime")) || (provider === "anilist" && mediaType === "anime"))) invalid();
  if (language !== "es-ES" && language !== "en-US") invalid();
  const allowed = ["provider", "mediaType", "action", "language"];
  if (action === "search") allowed.push("query", "page");
  else if (action === "discover") allowed.push("page");
  else if (action === "detail" || action === "schedule") allowed.push("id");
  else if (action === "season") allowed.push("id", "season");
  else invalid();
  if (Object.keys(body).some(key => !allowed.includes(key))) invalid();

  if (action === "search" || action === "discover") {
    const page = body.page ?? 1;
    if (!Number.isInteger(page) || Number(page) < 1 || Number(page) > (provider === "anilist" ? 250 : 500)) invalid();
    if (action === "discover") return { action, provider, mediaType, language, page: Number(page) };
    if (typeof body.query !== "string" || /[\p{Cc}\p{Cf}]/u.test(body.query)) invalid();
    const query = body.query.normalize("NFC").trim().replace(/\s+/gu, " ");
    if (Array.from(query).length < 2 || Array.from(query).length > 100) invalid();
    return { action, provider, mediaType, language, query, page: Number(page) };
  }
  if (action === "season") {
    if (provider !== "tmdb" || (mediaType !== "series" && mediaType !== "anime") || typeof body.id !== "string" || !/^[1-9][0-9]{0,9}$/.test(body.id)
      || Number(body.id) > 2147483647 || !Number.isInteger(body.season) || Number(body.season) < 0 || Number(body.season) > 1000) invalid();
    return { action, provider, mediaType, language, id: body.id, season: Number(body.season) };
  }
  if ((action !== "detail" && action !== "schedule") || typeof body.id !== "string" || !/^[1-9][0-9]{0,9}$/.test(body.id) || Number(body.id) > 2147483647) invalid();
  return { action, provider, mediaType, language, id: body.id };
}
export function catalogCacheKey(request: CatalogRequest): string {
  // Namespace and version prevent movie/TV/GraphQL collisions. Language is a separate PK column.
  if (request.action === "detail") return `v3:detail:${request.mediaType}:${request.id}`; // v3: incluye reparto y equipo.
  if (request.action === "schedule") return `v1:schedule:${request.mediaType}:${request.id}`;
  if (request.action === "season") return `v1:season:${request.mediaType}:${request.id}:${request.season}`;
  if (request.action === "discover") return `v1:discover:${request.mediaType}:${request.page}`;
  return `v2:search:${request.mediaType}:${request.page}:${encodeURIComponent(request.query)}`;
}
async function readBody(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new CatalogError(415, "unsupported_media_type", "Envía una solicitud JSON.");
  if (Number(request.headers.get("content-length")) > 2048) throw new CatalogError(413, "request_too_large", "La solicitud es demasiado grande.");
  const reader = request.body?.getReader();
  if (!reader) invalid();
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 2048) { await reader.cancel(); throw new CatalogError(413, "request_too_large", "La solicitud es demasiado grande."); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    invalid();
  } finally { reader.releaseLock(); }
}
export function createCatalogHandler(options: { backend: CatalogBackend; fetcher?: Fetcher; tmdbKey?: string; now?: () => number; timeoutMs?: number }) {
  const { backend } = options;
  const now = options.now ?? Date.now;
  // Coalesce identical misses within an isolate. DB budgets/backoff also span isolates.
  // `saved` lets the response wait for the cache write alongside title registration instead of after it.
  type Loaded = { entry: CacheEntry; saved: Promise<void> };
  const pending = new Map<string, Promise<Loaded>>();
  async function load(request: CatalogRequest, key: string): Promise<Loaded> {
    const retry = await backend.takeBudget(`provider:${request.provider}`);
    if (retry > 0) throw new CatalogError(429, "provider_rate_limited", "El catálogo está ocupado. Espera antes de reintentar.", retry);
    let data: CatalogData;
    try { data = await fetchCatalog(request, options); }
    catch (error) {
      if (error instanceof CatalogError && error.code === "provider_rate_limited") await backend.backoff(request.provider, error.retryAfter ?? 60);
      throw error;
    }
    const created = now();
    // Schedules change with broadcasts and delays: refresh them more often than title details.
    const ttl = data.action === "detail" || data.action === "season" ? 21600 : data.action === "schedule" ? 10800 : !data.items.length ? 300 : data.action === "discover" ? 1800 : 900;
    const entry = { payload: data, expiresAt: new Date(created + ttl * 1000).toISOString() };
    const saved = backend.write(request, key, entry, new Date(created).toISOString());
    saved.catch(() => {}); // Every caller awaits it below; this only avoids an unhandled rejection in between.
    return { entry, saved };
  }
  return async (httpRequest: Request): Promise<Response> => {
    if (httpRequest.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      if (httpRequest.method !== "POST") return Response.json({ error: { code: "method_not_allowed", message: "Usa POST para consultar el catálogo." } }, { status: 405, headers: { ...headers, allow: "POST, OPTIONS" } });
      const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(httpRequest.headers.get("authorization") ?? "")?.[1];
      if (!token) throw new CatalogError(401, "unauthorized", "Inicia sesión para consultar el catálogo.");
      const request = parseCatalogRequest(await readBody(httpRequest));
      const userId = await backend.authenticate(token);
      const key = catalogCacheKey(request);
      // Only after authentication: the user's budget and the shared cache are read at the same time.
      const [userRetry, cached] = await Promise.all([backend.takeBudget(`user:${userId}`), backend.read(request, key)]);
      if (userRetry > 0) throw new CatalogError(429, "request_rate_limited", "Has realizado muchas consultas. Espera antes de reintentar.", userRetry);
      let entry: CacheEntry;
      let saved: Promise<void> = Promise.resolve();
      let cache: "hit" | "miss" = "hit";
      if (cached && Date.parse(cached.expiresAt) > now()) entry = cached;
      else {
        cache = "miss";
        const pendingKey = `${request.provider}:${request.language}:${key}`;
        let promise = pending.get(pendingKey);
        if (!promise) {
          // Bound memory even if many different authenticated requests arrive concurrently.
          if (pending.size >= 64) throw new CatalogError(503, "catalog_busy", "El catálogo está ocupado. Intenta de nuevo.", 5);
          promise = load(request, key).finally(() => pending.delete(pendingKey));
          pending.set(pendingKey, promise);
        }
        ({ entry, saved } = await promise);
      }
      const [registration] = await Promise.all([entry.payload.action === "detail" ? backend.register(entry.payload.item) : null, saved]);
      const data = entry.payload.action === "detail" ? { ...entry.payload, registration: registration! } : entry.payload;
      const result: CatalogResponse = { data, meta: { provider: request.provider, language: request.language, cache, expiresAt: entry.expiresAt } };
      return Response.json(result, { headers });
    } catch (error) {
      const safe = error instanceof CatalogError ? error : new CatalogError(503, "catalog_unavailable", "El catálogo no está disponible. Intenta de nuevo más tarde.");
      return Response.json({ error: { code: safe.code, message: safe.message, ...(safe.retryAfter ? { retryAfter: safe.retryAfter } : {}) } },
        { status: safe.status, headers: { ...headers, ...(safe.retryAfter ? { "retry-after": String(safe.retryAfter) } : {}) } });
    }
  };
}
