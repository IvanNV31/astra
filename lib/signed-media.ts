import { ACCOUNT_CACHE_PREFIX } from "./account-store.ts";

// URL firmadas de fotos privadas (avatar y portadas). Las rutas son inmutables, así que la
// misma URL sirve hasta poco antes de caducar. Se guarda por cuenta en localStorage para que,
// al recargar, la imagen salga de la caché HTTP del navegador sin esperar una nueva firma.
// La clave usa el prefijo de cuenta: se borra al cerrar sesión o al cambiar de cuenta.
export const SIGNED_SECONDS = 24 * 3600;
const MARGIN_MS = 3600 * 1000;
const LIMIT = 200;
type Entry = { url: string; until: number };
type Store = Pick<Storage, "getItem" | "setItem">;

const memory = new Map<string, Entry>();
let owner: string | null = null;
const storageKey = (id: string) => ACCOUNT_CACHE_PREFIX + id + ":media";
const store = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

function loadOwner(id: string) {
  if (owner === id) return;
  owner = id; memory.clear();
  try {
    const saved = JSON.parse(store()?.getItem(storageKey(id)) ?? "{}") as Record<string, Entry>;
    const now = Date.now();
    for (const [key, entry] of Object.entries(saved))
      if (typeof entry?.url === "string" && typeof entry.until === "number" && entry.until > now) memory.set(key, entry);
  } catch { /* Caché solo en memoria. */ }
}

export function cachedSignedUrl(id: string, bucket: string, path: string): string | null {
  loadOwner(id);
  const entry = memory.get(bucket + "/" + path);
  return entry && entry.until > Date.now() ? entry.url : null;
}

export function rememberSignedUrls(id: string, bucket: string, rows: { path: string; url: string }[]) {
  loadOwner(id);
  const until = Date.now() + SIGNED_SECONDS * 1000 - MARGIN_MS;
  for (const row of rows) memory.set(bucket + "/" + row.path, { url: row.url, until });
  const now = Date.now();
  const kept = [...memory].filter(([, entry]) => entry.until > now).slice(-LIMIT);
  try { store()?.setItem(storageKey(id), JSON.stringify(Object.fromEntries(kept))); } catch { /* Caché solo en memoria. */ }
}
