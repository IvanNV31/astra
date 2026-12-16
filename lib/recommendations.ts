import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecommendationResponse } from "../supabase/functions/_shared/recommendation-contract.ts";
export type { RecommendationResponse } from "../supabase/functions/_shared/recommendation-contract.ts";
import { titleKey } from "../supabase/functions/_shared/recommendation-contract.ts";

const messages: Record<string, string> = {
  unauthorized: "Tu sesión ha caducado. Vuelve a iniciar sesión.",
  llm_not_configured: "Las recomendaciones no están disponibles ahora.",
  llm_timeout: "Las recomendaciones tardaron demasiado. Puedes reintentar.",
  llm_rate_limited: "El servicio alcanzó su límite temporal. Espera antes de reintentar.",
  request_rate_limited: "Has solicitado muchas recomendaciones. Espera antes de reintentar.",
  history_too_large: "Tu historial supera el límite actual de recomendaciones.",
  invalid_recommendations: "No pudimos validar la selección. Vuelve a intentarlo.",
};
export class RecommendationError extends Error {
  readonly retryAfter: number;
  readonly code: string;
  constructor(code = "unavailable", retryAfter = 0) {
    super(Object.hasOwn(messages, code) ? messages[code] : "No pudimos generar recomendaciones. Comprueba tu conexión y vuelve a intentarlo.");
    this.code = code; this.retryAfter = Number.isFinite(retryAfter) ? Math.max(0, Math.min(86400, Math.ceil(retryAfter))) : 0;
  }
}
export function validateRecommendations(value: unknown): RecommendationResponse {
  const body = value as RecommendationResponse;
  if (!body || !["ready", "empty", "insufficient_history"].includes(body.data?.status) || !Array.isArray(body.data?.items)
    || body.data.items.length > 6 || (body.data.status === "ready" ? !body.data.items.length : !!body.data.items.length)) throw new RecommendationError("invalid_recommendations");
  const { mode, fallbackReason } = body.data;
  if ((body.data.status === "ready" && !["ai", "basic"].includes(mode ?? ""))
    || (mode !== undefined && !["ai", "basic"].includes(mode))
    || (mode === "basic" ? !["quota_exhausted", "not_configured"].includes(fallbackReason ?? "") : fallbackReason !== undefined)) throw new RecommendationError("invalid_recommendations");
  const seen = new Set<string>();
  for (const row of body.data.items) {
    const item = row?.item;
    if (!item || !((item.provider === "tmdb" && ["movie", "series", "anime"].includes(item.mediaType)) || (item.provider === "anilist" && item.mediaType === "anime"))
      || !/^[1-9][0-9]{0,9}$/.test(item.externalId) || typeof item.name !== "string" || !item.name.trim()
      || !Array.isArray(item.genres) || !Array.isArray(item.seasons) || typeof row.explanation !== "string" || row.explanation.length < 15 || row.explanation.length > 400
      || !Array.isArray(row.basedOn) || !row.basedOn.length || row.basedOn.length > 3
      || row.basedOn.some(ref => !ref || typeof ref.name !== "string" || typeof ref.score !== "number" || !Number.isFinite(ref.score) || ref.score < 1 || ref.score > 5)
      || seen.has(titleKey(item))) throw new RecommendationError("invalid_recommendations");
    seen.add(titleKey(item));
  }
  return body;
}
export async function requestRecommendations(client: Pick<SupabaseClient, "functions">, selection: number, signal: AbortSignal): Promise<RecommendationResponse> {
  const result = await client.functions.invoke("recommendations", { body: { selection }, signal, timeout: 45000 });
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  if (result.error) {
    const response = result.response ?? (result.error as { context?: unknown }).context;
    let code = response instanceof Response && response.status === 401 ? "unauthorized" : "unavailable", retry = 0;
    if (response instanceof Response) {
      try {
        const body = await response.clone().json();
        if (typeof body?.error?.code === "string") code = body.error.code;
        retry = Number(response.headers.get("retry-after") ?? body?.error?.retryAfter ?? 0);
      } catch { /* Gateway responses may be non-JSON. */ }
    }
    throw new RecommendationError(code, retry);
  }
  return validateRecommendations(result.data);
}
