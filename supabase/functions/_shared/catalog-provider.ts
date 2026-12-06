import type { CatalogData, CatalogRequest, CatalogTitle } from "./catalog-contract.ts";

export class CatalogError extends Error {
  status: number;
  code: string;
  retryAfter?: number;
  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}
export type Fetcher = typeof fetch;
type ObjectValue = Record<string, unknown>;
function object(value: unknown): ObjectValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw unavailable();
  return value as ObjectValue;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw unavailable();
  return value;
}
function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}
function score(value: unknown, divisor = 1): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10 * divisor
    ? value / divisor : null;
}
function id(value: unknown): string {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw unavailable();
  return String(value);
}
function unavailable() {
  return new CatalogError(502, "provider_unavailable", "El proveedor de catálogo no está disponible. Intenta de nuevo más tarde.");
}
function date(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
}
function image(value: unknown, provider: "tmdb" | "anilist", size = "w500"): string | null {
  if (typeof value !== "string") return null;
  if (provider === "tmdb") return /^\/[a-zA-Z0-9_.-]+$/.test(value) ? `https://image.tmdb.org/t/p/${size}${value}` : null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "s4.anilist.co" ? url.href : null;
  } catch { return null; }
}
// AniList is asked for plain text; remove residual markup. Consumers render this as text, never HTML.
function plain(value: unknown): string | null {
  const source = text(value);
  return source?.replace(/<br\s*\/?\s*>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() || null;
}
export function retrySeconds(value: string | null, now = Date.now()): number {
  const seconds = value && /^\d+$/.test(value) ? Number(value) : value ? Math.ceil((Date.parse(value) - now) / 1000) : NaN;
  return Number.isFinite(seconds) ? Math.max(1, Math.min(3600, seconds)) : 60;
}
export async function timedFetch(fetcher: Fetcher, url: string | URL, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    // The timeout remains active while the body is read in providerJson below.
    return await fetcher(url, { ...init, signal: AbortSignal.timeout(timeoutMs), redirect: "error" });
  } catch (error) {
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) {
      throw new CatalogError(504, "provider_timeout", "El proveedor tardó demasiado. Intenta de nuevo.");
    }
    throw unavailable();
  }
}
async function providerJson(fetcher: Fetcher, url: URL | string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const response = await timedFetch(fetcher, url, init, timeoutMs);
  if (response.status === 429) throw new CatalogError(429, "provider_rate_limited", "El proveedor alcanzó su límite temporal. Espera antes de reintentar.", retrySeconds(response.headers.get("retry-after")));
  if (response.status === 404) throw new CatalogError(404, "title_not_found", "No encontramos ese título en el proveedor.");
  if (!response.ok) throw unavailable();
  try { return await response.json(); }
  catch (error) {
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) throw new CatalogError(504, "provider_timeout", "El proveedor tardó demasiado. Intenta de nuevo.");
    throw unavailable();
  }
}

// TMDB genre 16 is Animation in both namespaces. Origin metadata distinguishes
// titles routed to AniList from live-action adaptations and western animation.
const TMDB_ANIMATION = 16;
function tmdbAnimated(item: ObjectValue): boolean {
  return (Array.isArray(item.genre_ids) && item.genre_ids.includes(TMDB_ANIMATION))
    || (Array.isArray(item.genres) && item.genres.some(genre => object(genre).id === TMDB_ANIMATION));
}
function routesToAniList(item: ObjectValue): boolean {
  const countries = Array.isArray(item.origin_country) ? item.origin_country : [];
  return tmdbAnimated(item) && (item.original_language === "ja" || countries.includes("JP")
    || (item.original_language === "ko" && countries.includes("KR"))
    || (item.original_language === "zh" && countries.includes("CN")));
}

function tmdbTitle(value: unknown, request: CatalogRequest): CatalogTitle {
  const item = object(value);
  const externalId = id(item.id);
  const series = request.mediaType === "series";
  const name = text(series ? item.name : item.title);
  if (!name || item.adult === true) throw unavailable();
  const releaseDate = date(series ? item.first_air_date : item.release_date);
  const seasons = Array.isArray(item.seasons) ? item.seasons.map(value => {
    const season = object(value);
    const number = count(season.season_number);
    const seasonName = text(season.name);
    if (number === null || !seasonName) throw unavailable();
    return { externalId: id(season.id), number, name: seasonName, episodeCount: count(season.episode_count) };
  }) : [];
  return {
    provider: "tmdb", externalId, mediaType: request.mediaType, name, animated: tmdbAnimated(item),
    originalName: text(series ? item.original_name : item.original_title), overview: text(item.overview),
    posterUrl: image(item.poster_path, "tmdb"), backdropUrl: image(item.backdrop_path, "tmdb", "w1280"),
    releaseDate, year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    genres: Array.isArray(item.genres) ? item.genres.map(value => text(object(value).name)).filter((value): value is string => !!value) : [],
    providerScore: score(item.vote_average), providerVoteCount: count(item.vote_count), status: text(item.status),
    episodeCount: count(item.number_of_episodes), seasonCount: count(item.number_of_seasons),
    runtimeMinutes: count(item.runtime) ?? (Array.isArray(item.episode_run_time) ? count(item.episode_run_time[0]) : null), seasons,
    sourceUrl: `https://www.themoviedb.org/${series ? "tv" : "movie"}/${externalId}`,
  };
}
const ANILIST_FIELDS = `id type format isAdult title { romaji english native } description(asHtml: false)
  coverImage { large } bannerImage startDate { year month day } genres averageScore status episodes duration`;
export const ANILIST_SEARCH = `query AstraSearch($query: String!, $page: Int!) {
  Page(page: $page, perPage: 20) { pageInfo { hasNextPage } media(search: $query, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${ANILIST_FIELDS} } }
}`;
export const ANILIST_DISCOVER = `query AstraDiscover($page: Int!) {
  Page(page: $page, perPage: 20) { pageInfo { hasNextPage } media(type: ANIME, isAdult: false, sort: TRENDING_DESC) { ${ANILIST_FIELDS} } }
}`;
export const ANILIST_DETAIL = `query AstraDetail($id: Int!) { Media(id: $id, type: ANIME, isAdult: false) { ${ANILIST_FIELDS} } }`;
function anilistTitle(value: unknown): CatalogTitle {
  const item = object(value);
  const externalId = id(item.id);
  if (item.type !== "ANIME" || item.isAdult !== false) throw unavailable();
  const title = object(item.title);
  // AniList does not provide Spanish translations. Keep the provider's English/Romaji name.
  const name = text(title.english) || text(title.romaji) || text(title.native);
  if (!name) throw unavailable();
  const start = item.startDate ? object(item.startDate) : {};
  const year = count(start.year);
  const releaseDate = year && count(start.month) && count(start.day)
    ? date(`${year}-${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`) : null;
  const cover = item.coverImage ? object(item.coverImage) : {};
  return {
    provider: "anilist", externalId, mediaType: "anime", name, format: text(item.format), originalName: text(title.native) || text(title.romaji),
    aliases: [...new Set([text(title.english), text(title.romaji), text(title.native)].filter((value): value is string => !!value))],
    overview: plain(item.description), posterUrl: image(cover.large, "anilist"), backdropUrl: image(item.bannerImage, "anilist"),
    releaseDate, year, genres: Array.isArray(item.genres) ? item.genres.filter((v): v is string => typeof v === "string") : [],
    providerScore: score(item.averageScore, 10), providerVoteCount: null, status: text(item.status),
    episodeCount: count(item.episodes), seasonCount: null, runtimeMinutes: count(item.duration), seasons: [],
    sourceUrl: `https://anilist.co/anime/${externalId}`,
  };
}
export async function fetchCatalog(request: CatalogRequest, options: { fetcher?: Fetcher; tmdbKey?: string; timeoutMs?: number } = {}): Promise<CatalogData> {
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  if (request.provider === "tmdb") {
    if (!options.tmdbKey) throw new CatalogError(503, "provider_not_configured", "El catálogo de películas y series aún no está configurado.");
    const media = request.mediaType === "series" ? "tv" : "movie";
    const path = request.action === "detail" ? `${media}/${request.id}`
      : request.action === "search" ? `search/${media}` : `${media}/popular`;
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.searchParams.set("api_key", options.tmdbKey);
    url.searchParams.set("language", request.language);
    if (request.action !== "detail") url.searchParams.set("page", String(request.page));
    if (request.action === "search") {
      url.searchParams.set("query", request.query);
      url.searchParams.set("include_adult", "false");
    }
    const body = object(await providerJson(fetcher, url, { headers: { accept: "application/json" } }, timeoutMs));
    if (request.action === "detail") {
      if (body.adult === true) throw new CatalogError(404, "title_not_found", "No encontramos ese título en el catálogo.");
      const item = tmdbTitle(body, request);
      if (item.externalId !== request.id) throw unavailable();
      return { action: "detail", item };
    }
    if (body.page !== request.page || count(body.total_pages) === null) throw unavailable();
    const items = array(body.results).filter(value => {
      const item = object(value);
      return item.adult !== true && !routesToAniList(item);
    }).map(value => tmdbTitle(value, request));
    return { action: request.action, items,
      page: request.page, hasNextPage: request.page < Math.min(Number(body.total_pages), 500) };
  }
  const body = object(await providerJson(fetcher, "https://graphql.anilist.co", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query: request.action === "detail" ? ANILIST_DETAIL : request.action === "search" ? ANILIST_SEARCH : ANILIST_DISCOVER,
      variables: request.action === "detail" ? { id: Number(request.id) }
        : request.action === "search" ? { query: request.query, page: request.page } : { page: request.page } }) }, timeoutMs));
  if (Array.isArray(body.errors) && body.errors.length) {
    if (body.errors.some(value => object(value).status === 404)) throw new CatalogError(404, "title_not_found", "No encontramos ese anime en el proveedor.");
    if (body.errors.some(value => object(value).status === 429)) throw new CatalogError(429, "provider_rate_limited", "El proveedor alcanzó su límite temporal.", 60);
    throw unavailable();
  }
  const data = object(body.data);
  if (request.action === "detail") {
    if (data.Media === null) throw new CatalogError(404, "title_not_found", "No encontramos ese anime en el proveedor.");
    const item = anilistTitle(data.Media);
    if (item.externalId !== request.id) throw unavailable();
    return { action: "detail", item };
  }
  const page = object(data.Page);
  const pageInfo = object(page.pageInfo);
  if (typeof pageInfo.hasNextPage !== "boolean") throw unavailable();
  return { action: request.action, items: array(page.media).filter(value => object(value).isAdult !== true).map(anilistTitle),
    page: request.page, hasNextPage: request.page < 250 && pageInfo.hasNextPage };
}
