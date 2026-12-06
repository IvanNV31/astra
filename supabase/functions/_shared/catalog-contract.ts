// AST-007: public contract only. No credentials or provider implementation in the client.
export type CatalogProvider = "tmdb" | "anilist";
export type CatalogMediaType = "movie" | "series" | "anime";
export type CatalogLanguage = "es-ES" | "en-US";
export type CatalogRequest = {
  provider: CatalogProvider;
  mediaType: CatalogMediaType;
  language: CatalogLanguage;
} & ({ action: "search"; query: string; page: number } | { action: "discover"; page: number } | { action: "detail"; id: string });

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
}
export interface CatalogRegistration {
  id: string;
  ratingMode: "title" | "season";
  seasons: { id: string; externalId: string; number: number | null; name: string; episodeCount: number | null }[];
}
export type CatalogData =
  | { action: "search" | "discover"; items: CatalogTitle[]; page: number; hasNextPage: boolean }
  | { action: "detail"; item: CatalogTitle; registration?: CatalogRegistration };
export interface CatalogResponse {
  data: CatalogData;
  meta: { provider: CatalogProvider; language: CatalogLanguage; cache: "hit" | "miss"; expiresAt: string };
}
