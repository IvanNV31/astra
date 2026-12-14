import type { SupabaseClient } from "@supabase/supabase-js";
import type { CatalogRequest, CatalogResponse, CatalogScheduleEvent, CatalogTitle } from "../supabase/functions/_shared/catalog-contract.ts";

export type { CatalogRequest, CatalogResponse, CatalogScheduleEvent, CatalogTitle } from "../supabase/functions/_shared/catalog-contract.ts";
const MESSAGES: Record<string, string> = { unauthorized: "Tu sesión ha caducado. Vuelve a iniciar sesión.", invalid_request: "Revisa el texto de la búsqueda.",
  provider_not_configured: "El catálogo de películas y series no está disponible ahora.", title_not_found: "Este título ya no está disponible.",
  provider_timeout: "La consulta tardó demasiado. Puedes volver a intentarlo.", provider_rate_limited: "El proveedor alcanzó su límite temporal.",
  request_rate_limited: "Has realizado muchas consultas. Espera antes de reintentar." };
export class CatalogRequestError extends Error {
  code: string;
  retryAfter: number;
  constructor(code = "unavailable", retryAfter = 0) {
    super(Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : "No pudimos consultar el catálogo. Comprueba tu conexión y vuelve a intentarlo.");
    this.code = code; this.retryAfter = Number.isFinite(retryAfter) ? Math.max(0, Math.min(3600, Math.ceil(retryAfter))) : 0;
  }
}
export const catalogTitleKey = (title: Pick<CatalogTitle, "provider" | "mediaType" | "externalId">) => `${title.provider}:${title.mediaType}:${title.externalId}`;
function validTitle(value: unknown, request: CatalogRequest): value is CatalogTitle {
  if (!value || typeof value !== "object") return false;
  const item = value as CatalogTitle;
  return item.provider === request.provider && item.mediaType === request.mediaType && /^[1-9][0-9]*$/.test(item.externalId)
    && typeof item.name === "string" && !!item.name.trim() && Array.isArray(item.genres) && Array.isArray(item.seasons);
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function validEvent(value: unknown): value is CatalogScheduleEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as CatalogScheduleEvent;
  return (event.kind === "episode" || event.kind === "release") && typeof event.date === "string" && DAY.test(event.date)
    && (event.airingAt === null || (typeof event.airingAt === "string" && Number.isFinite(Date.parse(event.airingAt))))
    && (event.season === null || Number.isSafeInteger(event.season)) && (event.episode === null || Number.isSafeInteger(event.episode))
    && (event.name === null || typeof event.name === "string");
}
// Como clientRequestCache del original: el catálogo es público, así que una ficha, temporada o búsqueda
// ya consultada en esta pestaña se reutiliza al volver a ella, y dos pantallas que piden lo mismo a la
// vez comparten la petición. Solo en memoria; nunca guarda datos personales ni errores.
const CATALOG_TTL_MS: Record<CatalogRequest["action"], number> = { detail: 30 * 60_000, season: 30 * 60_000, schedule: 15 * 60_000, discover: 10 * 60_000, search: 5 * 60_000 };
const catalogCache = new Map<string, { value: CatalogResponse; expiresAt: number }>();
const catalogPending = new Map<string, Promise<CatalogResponse>>();
const MAX_CATALOG_ENTRIES = 300;
export function clearCatalogCache() { catalogCache.clear(); catalogPending.clear(); }

export async function requestCatalog(client: Pick<SupabaseClient, "functions">, request: CatalogRequest, signal?: AbortSignal): Promise<CatalogResponse> {
  if (signal?.aborted) throw new DOMException("Query cancelled", "AbortError");
  const key = JSON.stringify(request);
  const cached = catalogCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  let shared = catalogPending.get(key);
  if (!shared) {
    shared = fetchCatalog(client, request).then(value => {
      catalogCache.delete(key); catalogCache.set(key, { value, expiresAt: Date.now() + CATALOG_TTL_MS[request.action] });
      if (catalogCache.size > MAX_CATALOG_ENTRIES) catalogCache.delete(catalogCache.keys().next().value!);
      return value;
    }).finally(() => catalogPending.delete(key));
    catalogPending.set(key, shared);
  }
  if (!signal) return shared;
  // Quien cancela deja de esperar, pero la petición compartida sigue para las demás pantallas.
  return new Promise<CatalogResponse>((resolve, reject) => {
    const abort = () => reject(new DOMException("Query cancelled", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

async function fetchCatalog(client: Pick<SupabaseClient, "functions">, request: CatalogRequest): Promise<CatalogResponse> {
  const result = await client.functions.invoke<CatalogResponse>("catalog", { body: request, timeout: 15000 });
  if (result.error) {
    const response = result.response ?? (result.error as { context?: unknown }).context;
    let code = response instanceof Response && response.status === 401 ? "unauthorized" : "unavailable", retry = 0;
    if (response instanceof Response) {
      try {
        const body = await response.clone().json();
        if (typeof body?.error?.code === "string") code = body.error.code;
        const retryValue = Number(response.headers.get("retry-after") ?? body?.error?.retryAfter ?? 0);
        if (Number.isFinite(retryValue)) retry = retryValue;
      } catch { /* Gateways need not use the function's JSON contract. */ }
    }
    throw new CatalogRequestError(code, retry);
  }
  const value = result.data;
  if (!value || value.meta?.provider !== request.provider || value.meta?.language !== request.language || value.data?.action !== request.action) throw new CatalogRequestError();
  if (value.data.action === "season") {
    if (request.action !== "season" || value.data.id !== request.id || value.data.season !== request.season || !Array.isArray(value.data.episodes)
      || !value.data.episodes.every(episode => Number.isSafeInteger(episode?.number) && (episode.name === null || typeof episode.name === "string")
        && (episode.airDate === null || /^\d{4}-\d{2}-\d{2}$/.test(episode.airDate)) && (episode.overview === null || typeof episode.overview === "string"))) throw new CatalogRequestError();
  } else if (value.data.action === "schedule") {
    if (request.action !== "schedule" || value.data.id !== request.id || !Array.isArray(value.data.events) || !value.data.events.every(validEvent)) throw new CatalogRequestError();
  } else if (value.data.action !== "detail") {
    if ((request.action !== "search" && request.action !== "discover") || value.data.page !== request.page || typeof value.data.hasNextPage !== "boolean"
      || !Array.isArray(value.data.items) || !value.data.items.every(item => validTitle(item, request))) throw new CatalogRequestError();
  } else if (request.action !== "detail" || !validTitle(value.data.item, request) || value.data.item.externalId !== request.id) throw new CatalogRequestError();
  return value;
}
