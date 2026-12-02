export interface PublicSupabaseConfig { url: string; publishableKey: string }

// Only publicable keys belong in browser code. Legacy anon keys support the local CLI.
export function isPublicSupabaseKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try {
    const payload = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return key.split(".").length === 3 && payload.role === "anon";
  } catch { return false; }
}

export function publicSupabaseConfig(url: string | undefined, key: string | undefined): PublicSupabaseConfig | null {
  if (!url || !key || !isPublicSupabaseKey(key)) return null;
  try {
    const parsed = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") return null;
    return { url: parsed.origin, publishableKey: key };
  } catch { return null; }
}
