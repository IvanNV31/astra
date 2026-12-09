// AST-055: genera out/sw.js tras `next build`. La versión es un hash del contenido exportado,
// así cada despliegue con cambios instala una caché nueva y borra la anterior al activarse.
import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out/", import.meta.url));
// Solo recursos públicos del shell. Nada de Supabase, Edge Functions ni respuestas con sesión.
const SHELL = ["/", "/manifest.webmanifest", "/astra-logo-2.2.png", "/astra-logo.png", "/astra-logo-dark.png", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png"];

async function files(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await files(full));
    else result.push(full);
  }
  return result;
}

try { await stat(path.join(root, "index.html")); }
catch { console.error("build-sw: falta out/index.html; ejecuta next build primero."); process.exit(1); }

const statics = (await files(path.join(root, "_next", "static"))).map(file => `/${path.relative(root, file).split(path.sep).join("/")}`)
  .filter(url => !url.endsWith(".map")).sort();
const precache = [...SHELL, ...statics];
const hash = createHash("sha256");
for (const url of precache) {
  hash.update(url);
  hash.update(await readFile(path.join(root, url === "/" ? "index.html" : url.slice(1))));
}
const version = hash.digest("hex").slice(0, 12);
const template = await readFile(new URL("./sw-template.js", import.meta.url), "utf8");
const output = template.replace("\"__ASTRA_VERSION__\"", JSON.stringify(version)).replace("[] /* __ASTRA_PRECACHE__ */", JSON.stringify(precache));
if (output.includes("__ASTRA_")) throw new Error("build-sw: plantilla sin reemplazar");
await writeFile(path.join(root, "sw.js"), output);
console.log(`build-sw: versión ${version}, ${precache.length} recursos públicos en caché`);
