import type { CatalogCastMember, CatalogCredits, CatalogCrewJob, CatalogCrewMember, CatalogData, CatalogRequest, CatalogScheduleEvent, CatalogTitle } from "./catalog-contract.ts";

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
// AST-058: como Astra original, el anime es una serie TMDB (temporadas y episodios en una
// sola ficha). Estos indicadores de origen separan el anime de la animación occidental.
function isAnime(item: ObjectValue): boolean {
  const countries = Array.isArray(item.origin_country) ? item.origin_country : [];
  return tmdbAnimated(item) && (item.original_language === "ja" || countries.includes("JP")
    || (item.original_language === "ko" && countries.includes("KR"))
    || (item.original_language === "zh" && countries.includes("CN")));
}

// Los créditos son opcionales: si faltan o vienen mal formados, la ficha carga sin ellos.
function loose(value: unknown): ObjectValue {
  return value && typeof value === "object" && !Array.isArray(value) ? value as ObjectValue : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
// AST-058: reparto y equipo principal. Se limita la cantidad para que la ficha cargue rápido.
const CAST_LIMIT = 24;
const CREW_LIMIT = 12;
const CREW_ORDER: CatalogCrewJob[] = ["creator", "original", "director", "writer", "music", "photography", "design", "producer", "editor"];
const TMDB_JOBS: Record<string, CatalogCrewJob> = {
  Director: "director", Screenplay: "writer", Writer: "writer", "Series Composition": "writer", Novel: "original", Story: "original",
  "Original Music Composer": "music", Music: "music", "Director of Photography": "photography", Producer: "producer", "Executive Producer": "producer", Editor: "editor",
};
function crewList(entries: { name: string; job: CatalogCrewJob; photoUrl: string | null }[]): CatalogCrewMember[] {
  const people = new Map<string, CatalogCrewMember>();
  for (const entry of entries) {
    const person = people.get(entry.name) ?? { name: entry.name, jobs: [], photoUrl: entry.photoUrl };
    if (!person.jobs.includes(entry.job)) person.jobs.push(entry.job);
    person.photoUrl ??= entry.photoUrl;
    people.set(entry.name, person);
  }
  const rank = (person: CatalogCrewMember) => Math.min(...person.jobs.map(job => CREW_ORDER.indexOf(job)));
  // Por puesto; con muchos productores solo quedan los primeros para no tapar al resto.
  const sorted = [...people.values()].map(person => ({ ...person, jobs: [...person.jobs].sort((a, b) => CREW_ORDER.indexOf(a) - CREW_ORDER.indexOf(b)) }))
    .sort((a, b) => rank(a) - rank(b));
  let producers = 0;
  return sorted.filter(person => person.jobs[0] !== "producer" || ++producers <= 3).slice(0, CREW_LIMIT);
}
function tmdbCredits(item: ObjectValue, series: boolean): CatalogCredits {
  const source = loose(series ? item.aggregate_credits : item.credits);
  const cast: CatalogCastMember[] = list(source.cast).flatMap(value => {
    const member = loose(value);
    const name = text(member.name);
    if (!name) return [];
    const roles = list(member.roles).map(role => loose(role));
    const character = series ? text(roles[0]?.character) : text(member.character);
    return [{ name, character, person: null, photoUrl: image(member.profile_path, "tmdb", "w185") }];
  }).slice(0, CAST_LIMIT);
  const entries: { name: string; job: CatalogCrewJob; photoUrl: string | null }[] = [];
  for (const value of list(item.created_by)) {
    const creator = loose(value); const name = text(creator.name);
    if (name) entries.push({ name, job: "creator", photoUrl: image(creator.profile_path, "tmdb", "w185") });
  }
  for (const value of list(source.crew)) {
    const member = loose(value); const name = text(member.name);
    const jobs = series ? list(member.jobs).map(job => text(loose(job).job)) : [text(member.job)];
    for (const job of jobs) {
      const mapped = job ? TMDB_JOBS[job] : undefined;
      if (name && mapped) entries.push({ name, job: mapped, photoUrl: image(member.profile_path, "tmdb", "w185") });
    }
  }
  return { cast, crew: crewList(entries) };
}
function anilistJob(role: string): CatalogCrewJob | null {
  const value = role.replace(/\s*\(.*\)\s*$/, "").trim();
  if (value === "Director") return "director";
  if (value === "Original Creator" || value === "Original Story" || value === "Original Work") return "original";
  if (value === "Series Composition" || value === "Script" || value === "Screenplay") return "writer";
  if (value === "Music") return "music";
  if (value === "Character Design") return "design";
  if (value === "Director of Photography") return "photography";
  return null;
}
function anilistCredits(item: ObjectValue): CatalogCredits {
  const cast: CatalogCastMember[] = list(loose(item.characters).edges).flatMap(value => {
    const edge = loose(value); const node = loose(edge.node);
    const name = text(loose(node.name).full);
    if (!name) return [];
    const actor = loose(list(edge.voiceActors)[0]);
    return [{ name, character: null, person: text(loose(actor.name).full), photoUrl: image(loose(node.image).medium, "anilist") }];
  }).slice(0, CAST_LIMIT);
  const entries = list(loose(item.staff).edges).flatMap(value => {
    const edge = loose(value); const node = loose(edge.node);
    const name = text(loose(node.name).full); const job = anilistJob(text(edge.role) ?? "");
    return name && job ? [{ name, job, photoUrl: image(loose(node.image).medium, "anilist") }] : [];
  });
  return { cast, crew: crewList(entries) };
}
function tmdbTitle(value: unknown, request: CatalogRequest): CatalogTitle {
  const item = object(value);
  const externalId = id(item.id);
  const series = request.mediaType !== "movie";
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
const ANILIST_CREDITS = `characters(sort: [ROLE, RELEVANCE, ID], perPage: 24) { edges { role node { name { full } image { medium } } voiceActors(language: JAPANESE, sort: [RELEVANCE, ID]) { name { full } } } }
  staff(sort: [RELEVANCE, ID], perPage: 25) { edges { role node { name { full } image { medium } } } }`;
export const ANILIST_DETAIL = `query AstraDetail($id: Int!) { Media(id: $id, type: ANIME, isAdult: false) { ${ANILIST_FIELDS} ${ANILIST_CREDITS} } }`;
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
export const ANILIST_SCHEDULE = `query AstraSchedule($id: Int!, $from: Int!) {
  Media(id: $id, type: ANIME, isAdult: false) { id status startDate { year month day } }
  Page(page: 1, perPage: 50) { airingSchedules(mediaId: $id, airingAt_greater: $from, sort: TIME) { mediaId airingAt episode } }
}`;
const SCHEDULE_LIMIT = 120;
const SCHEDULE_PAST_DAYS = 60;
function scheduleEvents(events: CatalogScheduleEvent[]): CatalogScheduleEvent[] {
  const seen = new Set<string>();
  return events.filter(event => {
    const key = `${event.kind}:${event.season}:${event.episode}:${event.airingAt ?? event.date}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).sort((a, b) => (a.airingAt ?? a.date).localeCompare(b.airingAt ?? b.date) || (a.episode ?? 0) - (b.episode ?? 0)).slice(0, SCHEDULE_LIMIT);
}
async function fetchSchedule(request: CatalogRequest & { action: "schedule" }, options: { fetcher: Fetcher; tmdbKey?: string; timeoutMs: number; now: number }): Promise<CatalogData> {
  const { fetcher, timeoutMs } = options;
  if (request.provider === "tmdb") {
    if (!options.tmdbKey) throw new CatalogError(503, "provider_not_configured", "El catálogo de películas y series aún no está configurado.");
    const tmdb = (path: string) => {
      const url = new URL(`https://api.themoviedb.org/3/${path}`);
      url.searchParams.set("api_key", options.tmdbKey!);
      url.searchParams.set("language", request.language);
      return providerJson(fetcher, url, { headers: { accept: "application/json" } }, timeoutMs).then(object);
    };
    if (request.mediaType === "movie") {
      const body = await tmdb(`movie/${request.id}`);
      if (body.adult === true) throw new CatalogError(404, "title_not_found", "No encontramos ese título en el catálogo.");
      if (id(body.id) !== request.id) throw unavailable();
      const release = date(body.release_date);
      return { action: "schedule", id: request.id, status: text(body.status),
        events: release ? [{ kind: "release", date: release, airingAt: null, season: null, episode: null, name: null }] : [] };
    }
    const body = await tmdb(`tv/${request.id}`);
    if (body.adult === true) throw new CatalogError(404, "title_not_found", "No encontramos ese título en el catálogo.");
    if (id(body.id) !== request.id) throw unavailable();
    // Only the season that aired last and the one that airs next are relevant to a release calendar.
    const seasonNumbers = [...new Set([body.last_episode_to_air, body.next_episode_to_air]
      .map(value => value && typeof value === "object" ? count((value as ObjectValue).season_number) : null)
      .filter((value): value is number => value !== null))].slice(0, 2);
    const events: CatalogScheduleEvent[] = [];
    for (const number of seasonNumbers) {
      const season = await tmdb(`tv/${request.id}/season/${number}`);
      for (const value of Array.isArray(season.episodes) ? season.episodes : []) {
        const episode = object(value);
        const airDate = date(episode.air_date);
        if (airDate) events.push({ kind: "episode", date: airDate, airingAt: null, season: count(episode.season_number) ?? number,
          episode: count(episode.episode_number), name: text(episode.name) });
      }
    }
    const premiere = date(body.first_air_date);
    if (!events.length && premiere) events.push({ kind: "release", date: premiere, airingAt: null, season: null, episode: null, name: null });
    return { action: "schedule", id: request.id, status: text(body.status), events: scheduleEvents(events) };
  }
  const from = Math.floor(options.now / 1000) - SCHEDULE_PAST_DAYS * 86400;
  const body = object(await providerJson(fetcher, "https://graphql.anilist.co", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query: ANILIST_SCHEDULE, variables: { id: Number(request.id), from } }) }, timeoutMs));
  if (Array.isArray(body.errors) && body.errors.length) {
    if (body.errors.some(value => object(value).status === 404)) throw new CatalogError(404, "title_not_found", "No encontramos ese anime en el proveedor.");
    if (body.errors.some(value => object(value).status === 429)) throw new CatalogError(429, "provider_rate_limited", "El proveedor alcanzó su límite temporal.", 60);
    throw unavailable();
  }
  const data = object(body.data);
  if (data.Media === null) throw new CatalogError(404, "title_not_found", "No encontramos ese anime en el proveedor.");
  const media = object(data.Media);
  if (id(media.id) !== request.id) throw unavailable();
  const events: CatalogScheduleEvent[] = array(object(data.Page).airingSchedules).map(value => {
    const node = object(value);
    const seconds = count(node.airingAt);
    if (id(node.mediaId) !== request.id || seconds === null || seconds > 8_000_000_000) throw unavailable();
    const instant = new Date(seconds * 1000).toISOString();
    return { kind: "episode", date: instant.slice(0, 10), airingAt: instant, season: null, episode: count(node.episode), name: null };
  });
  const start = media.startDate ? object(media.startDate) : {};
  const premiere = count(start.year) && count(start.month) && count(start.day)
    ? date(`${start.year}-${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`) : null;
  if (!events.length && premiere) events.push({ kind: "release", date: premiere, airingAt: null, season: null, episode: null, name: null });
  return { action: "schedule", id: request.id, status: text(media.status), events: scheduleEvents(events) };
}
async function fetchSeason(request: CatalogRequest & { action: "season" }, options: { fetcher: Fetcher; tmdbKey?: string; timeoutMs: number }): Promise<CatalogData> {
  if (!options.tmdbKey) throw new CatalogError(503, "provider_not_configured", "El catálogo de películas y series aún no está configurado.");
  const url = new URL(`https://api.themoviedb.org/3/tv/${request.id}/season/${request.season}`);
  url.searchParams.set("api_key", options.tmdbKey);
  url.searchParams.set("language", request.language);
  const body = object(await providerJson(options.fetcher, url, { headers: { accept: "application/json" } }, options.timeoutMs));
  const seen = new Set<number>();
  const episodes = array(body.episodes).map(value => {
    const episode = object(value);
    const number = count(episode.episode_number);
    if (number === null || number < 1 || number > 10000 || seen.has(number)) return null;
    seen.add(number);
    return { number, name: text(episode.name), airDate: date(episode.air_date), overview: text(episode.overview) };
  }).filter((value): value is NonNullable<typeof value> => value !== null).sort((a, b) => a.number - b.number).slice(0, 2000);
  return { action: "season", id: request.id, season: request.season, episodes };
}
export async function fetchCatalog(request: CatalogRequest, options: { fetcher?: Fetcher; tmdbKey?: string; timeoutMs?: number; now?: () => number } = {}): Promise<CatalogData> {
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  if (request.action === "season") return fetchSeason(request, { fetcher, tmdbKey: options.tmdbKey, timeoutMs });
  if (request.action === "schedule") return fetchSchedule(request, { fetcher, tmdbKey: options.tmdbKey, timeoutMs, now: (options.now ?? Date.now)() });
  if (request.provider === "tmdb") {
    if (!options.tmdbKey) throw new CatalogError(503, "provider_not_configured", "El catálogo de películas y series aún no está configurado.");
    const media = request.mediaType === "movie" ? "movie" : "tv";
    const anime = request.mediaType === "anime";
    const path = request.action === "detail" ? `${media}/${request.id}`
      : request.action === "search" ? `search/${media}` : anime ? "discover/tv" : `${media}/popular`;
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.searchParams.set("api_key", options.tmdbKey);
    url.searchParams.set("language", request.language);
    if (request.action === "detail") url.searchParams.set("append_to_response", media === "tv" ? "aggregate_credits" : "credits");
    if (request.action !== "detail") url.searchParams.set("page", String(request.page));
    if (request.action === "search") {
      url.searchParams.set("query", request.query);
      url.searchParams.set("include_adult", "false");
    }
    if (anime && request.action === "discover") {
      url.searchParams.set("with_genres", String(TMDB_ANIMATION));
      url.searchParams.set("with_original_language", "ja");
      url.searchParams.set("sort_by", "popularity.desc");
      url.searchParams.set("include_adult", "false");
    }
    const body = object(await providerJson(fetcher, url, { headers: { accept: "application/json" } }, timeoutMs));
    if (request.action === "detail") {
      if (body.adult === true) throw new CatalogError(404, "title_not_found", "No encontramos ese título en el catálogo.");
      const item = { ...tmdbTitle(body, request), credits: tmdbCredits(body, media === "tv") };
      if (item.externalId !== request.id) throw unavailable();
      return { action: "detail", item };
    }
    if (body.page !== request.page || count(body.total_pages) === null) throw unavailable();
    const items = array(body.results).filter(value => {
      const item = object(value);
      // Series excluye el anime y Animes solo lo conserva; las películas de anime siguen en Películas.
      return item.adult !== true && (request.mediaType === "movie" || isAnime(item) === anime);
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
    const item = { ...anilistTitle(data.Media), credits: anilistCredits(loose(data.Media)) };
    if (item.externalId !== request.id) throw unavailable();
    return { action: "detail", item };
  }
  const page = object(data.Page);
  const pageInfo = object(page.pageInfo);
  if (typeof pageInfo.hasNextPage !== "boolean") throw unavailable();
  return { action: request.action, items: array(page.media).filter(value => object(value).isAdult !== true).map(anilistTitle),
    page: request.page, hasNextPage: request.page < 250 && pageInfo.hasNextPage };
}
