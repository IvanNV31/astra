// AST-007: public contract only. No credentials or provider implementation in the client.
export type CatalogProvider = "tmdb" | "anilist";
export type CatalogMediaType = "movie" | "series" | "anime";
export type CatalogLanguage = "es-ES" | "en-US";
export type CatalogRequest = {
  provider: CatalogProvider;
  mediaType: CatalogMediaType;
  language: CatalogLanguage;
} & ({ action: "search"; query: string; page: number } | { action: "discover"; page: number } | { action: "detail"; id: string } | { action: "schedule"; id: string } | { action: "season"; id: string; season: number });

export interface CatalogTitle {
  provider: CatalogProvider;
  externalId: string;
  mediaType: CatalogMediaType;
  name: string;
  format?: string | null; // AniList release format; never a season number.
  animated?: boolean;
  aliases?: string[];
  originalName: string | null;
  overview: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string | null;
  year: number | null;
  genres: string[];
  providerScore: number | null; // 0–10, never a personal Astra rating.
  providerVoteCount: number | null;
  status: string | null;
  episodeCount: number | null;
  seasonCount: number | null;
  runtimeMinutes: number | null;
  seasons: { externalId: string; number: number; name: string; episodeCount: number | null }[];
  sourceUrl: string;
  credits?: CatalogCredits; // Only on detail responses.
}
// AST-058: cast and main crew of a title. Anime from AniList lists characters (photo of the
// character) with their Japanese voice actor as `person`.
export type CatalogCrewJob = "creator" | "director" | "writer" | "original" | "music" | "photography" | "producer" | "editor" | "design";
export interface CatalogCastMember { name: string; character: string | null; person: string | null; photoUrl: string | null }
export interface CatalogCrewMember { name: string; jobs: CatalogCrewJob[]; photoUrl: string | null }
export interface CatalogCredits { cast: CatalogCastMember[]; crew: CatalogCrewMember[] }
export interface CatalogRegistration {
  id: string;
  ratingMode: "title" | "season";
  seasons: { id: string; externalId: string; number: number | null; name: string; episodeCount: number | null }[];
}
// AST-044: public release data for one title. TMDB gives calendar dates without time
// (kept as dates); AniList gives an instant (airingAt) that the client shows in its own time zone.
export interface CatalogScheduleEvent {
  kind: "episode" | "release";
  date: string; // YYYY-MM-DD; for instants, the UTC day (the client recalculates the local day).
  airingAt: string | null; // ISO instant when the provider publishes an exact time.
  season: number | null;
  episode: number | null;
  name: string | null;
}
// AST-058: episodes of one TMDB season, for per-episode ratings.
export interface CatalogEpisode {
  number: number;
  name: string | null;
  airDate: string | null; // YYYY-MM-DD
  overview: string | null;
}
export type CatalogData =
  | { action: "search" | "discover"; items: CatalogTitle[]; page: number; hasNextPage: boolean }
  | { action: "detail"; item: CatalogTitle; registration?: CatalogRegistration }
  | { action: "schedule"; id: string; status: string | null; events: CatalogScheduleEvent[] }
  | { action: "season"; id: string; season: number; episodes: CatalogEpisode[] };
export interface CatalogResponse {
  data: CatalogData;
  meta: { provider: CatalogProvider; language: CatalogLanguage; cache: "hit" | "miss"; expiresAt: string };
}
