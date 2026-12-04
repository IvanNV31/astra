import { createCatalogBackend } from "../_shared/catalog-backend.ts";
import { createCatalogHandler } from "../_shared/catalog-handler.ts";

// Runtime API declaration keeps this entrypoint typecheckable by the repository's TypeScript too.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };
const backend = createCatalogBackend({
  url: Deno.env.get("SUPABASE_URL") ?? "",
  publicKey: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
  serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
});
// The platform checks JWTs; the handler additionally verifies Auth before any privileged cache access.
Deno.serve(createCatalogHandler({ backend, tmdbKey: Deno.env.get("TMDB_API_KEY") }));
