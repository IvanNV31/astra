import type { CatalogTitle } from "./catalog-contract.ts";

export interface RatedTitle { title: CatalogTitle; score: number }
export interface Recommendation { item: CatalogTitle; explanation: string; basedOn: { name: string; score: number }[] }
export interface RecommendationResponse {
  data: { status: "ready" | "insufficient_history" | "empty"; items: Recommendation[];
    mode?: "ai" | "basic"; fallbackReason?: "quota_exhausted" | "not_configured" };
}
export const titleKey = (item: Pick<CatalogTitle, "provider" | "mediaType" | "externalId">) => `${item.provider}:${item.mediaType}:${item.externalId}`;
