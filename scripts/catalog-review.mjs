// Local HTTP review harness. Generated files are ignored and removed by the next production build.
// Uses the installed SDK and the preview's own session; never extracts or prints credentials.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import webpack from "next/dist/compiled/webpack/webpack.js";
import { publicSupabaseConfig } from "../lib/supabase-config.ts";

const config = publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
if (!config) throw new Error("Set the two public Supabase variables; this harness refuses privileged keys");
const root = process.cwd();
await mkdir(path.join(root, "test-results"), { recursive: true });
const entry = path.join(root, "test-results/catalog-review-entry.mjs");
await writeFile(entry, `import { createClient } from "@supabase/supabase-js";
const config = ${JSON.stringify(config)};
const client = createClient(config.url, config.publishableKey, { auth: { storageKey: "astra-auth:" + new URL(config.url).host, detectSessionInUrl: false } });
const button = document.querySelector("button");
const status = document.querySelector("[role=status]");
const rows = document.querySelector("tbody");
const summary = [];
function cell(row, value) { const element = document.createElement("td"); element.textContent = String(value); row.append(element); }
async function call(label, body, expected) {
  const { data, error, response } = await client.functions.invoke("catalog", { body, timeout: 45000 });
  const result = { label, status: response?.status ?? error?.context?.status ?? 0, cache: data?.meta?.cache ?? null,
    count: data?.data?.action === "search" ? data.data.items.length : data?.data?.item ? 1 : 0,
    names: data?.data?.action === "search" ? data.data.items.slice(0, 2).map(x => x.name) : data?.data?.item ? [data.data.item.name] : [],
    hasNextPage: data?.data?.hasNextPage ?? null, error: error ? "Solicitud rechazada o proveedor no disponible" : null };
  summary.push(result);
  const row = document.createElement("tr");
  for (const value of [label, result.status, result.cache ?? "—", result.count, result.names.join(" · ") || result.error || "Sin resultados"]) cell(row, value);
  rows.append(row);
  if (error || result.status !== 200 || (expected && result.cache !== expected)) throw new Error(label + ": la comprobación falló");
  return data.data;
}
button.addEventListener("click", async () => {
  button.disabled = true; rows.replaceChildren(); summary.length = 0;
  status.textContent = "Verificando sesión…";
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new Error("Abre Astra e inicia sesión antes de esta revisión.");
    const requests = [
      ["Películas · TMDB", { action: "search", provider: "tmdb", mediaType: "movie", query: "Solaris", page: 1, language: "es-ES" }],
      ["Series · TMDB", { action: "search", provider: "tmdb", mediaType: "series", query: "Dark", page: 1, language: "es-ES" }],
      ["Anime · AniList", { action: "search", provider: "anilist", mediaType: "anime", query: "Cowboy Bebop", page: 1, language: "es-ES" }]
    ];
    for (const [label, request] of requests) {
      status.textContent = "Consultando " + label + "…";
      const first = await call(label + " · búsqueda", request);
      await call(label + " · caché", request, "hit");
      if (!first.items.length) throw new Error(label + ": se esperaban títulos reales");
      const detail = { action: "detail", provider: request.provider, mediaType: request.mediaType, id: first.items[0].externalId, language: request.language };
      await call(label + " · detalle", detail); await call(label + " · detalle en caché", detail, "hit");
    }
    await call("TMDB · página 2", { action: "search", provider: "tmdb", mediaType: "movie", query: "Star", page: 2, language: "es-ES" });
    await call("TMDB · idioma en-US", { action: "search", provider: "tmdb", mediaType: "movie", query: "Solaris", page: 1, language: "en-US" });
    for (const [provider, mediaType] of [["tmdb", "movie"], ["anilist", "anime"]]) {
      const request = { action: "search", provider, mediaType, query: "zzqxa8943nowhere", page: 1, language: "es-ES" };
      const empty = await call(provider + " · sin resultados", request);
      if (empty.items.length) throw new Error("La consulta vacía devolvió títulos inesperados");
      await call(provider + " · vacío en caché", request, "hit");
    }
    status.textContent = "Completado: " + summary.length + " consultas correctas. Proveedores, Auth y caché alojados reales. Sesión conservada.";
  } catch (error) { status.textContent = error.message; }
  finally { document.querySelector("pre").textContent = JSON.stringify({ checkedAt: new Date().toISOString(), project: new URL(config.url).hostname, results: summary }, null, 2); button.disabled = false; }
});
`);
await new Promise((resolve, reject) => webpack.webpack({ mode: "production", optimization: { minimize: false }, target: "web", entry, output: { path: path.join(root, "out"), filename: "__catalog-review.js" } },
  (error, stats) => error || stats?.hasErrors() ? reject(error || new Error(stats.toString({ all: false, errors: true }))) : resolve()));
await writeFile(path.join(root, "out/__catalog-review.html"), `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AST-007 · Revisión del backend</title>
<style>body{font:16px system-ui;max-width:1180px;margin:32px auto;padding:16px;background:#fbf3ec;color:#332d29}h1{font-size:28px}button,a{padding:12px 16px;display:inline-block}button{background:#bd2d27;color:white;border:0;border-radius:12px;font:inherit;cursor:pointer}button:disabled{opacity:.6}table{width:100%;border-collapse:collapse;background:white}th,td{padding:10px;text-align:left;border-bottom:1px solid #ddd}pre{font-size:12px;white-space:pre-wrap}p[role=status]{padding:16px;background:white;border-radius:12px}</style>
<h1>AST-007 · Revisión del backend</h1><p>Comprobación local de Auth, proveedores y caché de catálogo alojados. La interfaz de búsqueda se integra en AST-013.</p><button>Comprobar proveedores</button> <a href="/">Volver a Astra</a><p role="status">Lista para verificar con tu sesión actual.</p><table><thead><tr><th>Consulta</th><th>HTTP</th><th>Caché</th><th>Títulos</th><th>Resultado</th></tr></thead><tbody></tbody></table><details><summary>Resultados públicos sin credenciales</summary><pre></pre></details><script src="/__catalog-review.js" defer></script></html>`);
console.log("Review ready at http://127.0.0.1:4173/__catalog-review.html (npm start). Rebuild removes it.");
