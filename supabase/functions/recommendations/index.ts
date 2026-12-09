import { createRecommendationBackend } from "../_shared/recommendation-backend.ts";
import { createRecommendationHandler } from "../_shared/recommendation-handler.ts";
import { rankRecommendations } from "../_shared/recommendation-llm.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };
const backend = createRecommendationBackend({ url: Deno.env.get("SUPABASE_URL") ?? "", publicKey: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
  serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", tmdbKey: Deno.env.get("TMDB_API_KEY") });
Deno.serve(createRecommendationHandler({ backend, rank: rankRecommendations,
  llm: { apiKey: Deno.env.get("OPENAI_API_KEY"), model: Deno.env.get("OPENAI_RECOMMENDATION_MODEL") ?? "gpt-4o-mini" } }));
